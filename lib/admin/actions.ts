// Write side of the dry-run command center. Every action is logged to visibility_admin_actions
// with the operator's user id before it returns. Paid actions (replacements) create queued runs
// only; the tick buys them, so the campaign/brand pause still applies.
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CAMPAIGN_SETTING_KEY } from "@/lib/visibility/v3/admin-controls";
import { COLLECTOR_ONLY_ENGINES, type EngineId } from "@/lib/visibility/v3/constants";
import { defaultDeps } from "@/lib/visibility/v3/deps";
import { utcDay } from "@/lib/visibility/v3/hash";
import { reanalyseWorkspace } from "@/lib/visibility/v3/reanalysis";
import { loadWorkspaceRoster, methodFor } from "@/lib/visibility/v3/roster";
import { createBatch, loadPromptJobs, vendorFor, type BatchEngine } from "@/lib/visibility/v3/runs-store";
import { completeRun } from "@/lib/visibility/v3/worker";
import { estimateReplacements, loadBrandRuns, loadCampaign, OPEN_RUN_STATUSES_ADMIN } from "./data";

export type AdminAction =
  | { action: "campaign.start" }
  | { action: "campaign.pause" }
  | { action: "brand.pause"; workspaceId: string }
  | { action: "brand.resume"; workspaceId: string }
  | { action: "brand.market"; workspaceId: string; market: string }
  | { action: "brand.cap"; workspaceId: string; capUsd: number | null }
  | { action: "brand.cap_reset_counter"; workspaceId: string }
  | { action: "run.collect"; runId: string }
  | { action: "brand.reprocess"; workspaceId: string }
  | { action: "brand.replace"; workspaceId: string; engines?: string[] }
  | { action: "reservations.sweep"; workspaceId?: string }
  | { action: "alert.ack"; alertId: string };

export interface ActionResult {
  ok: boolean;
  message: string;
  detail?: Record<string, unknown>;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MARKET_RE = /^[A-Z]{2}$/;

export function parseAction(body: unknown): AdminAction | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const action = typeof b.action === "string" ? b.action : "";
  const ws = typeof b.workspaceId === "string" && UUID_RE.test(b.workspaceId) ? b.workspaceId : null;
  switch (action) {
    case "campaign.start":
    case "campaign.pause":
      return { action };
    case "brand.pause":
    case "brand.resume":
    case "brand.cap_reset_counter":
    case "brand.reprocess":
      return ws ? { action, workspaceId: ws } : null;
    case "brand.market": {
      const market = typeof b.market === "string" ? b.market.trim().toUpperCase() : "";
      return ws && MARKET_RE.test(market) ? { action, workspaceId: ws, market } : null;
    }
    case "brand.cap": {
      if (!ws) return null;
      if (b.capUsd === null || b.capUsd === "" || b.capUsd === undefined) return { action, workspaceId: ws, capUsd: null };
      const cap = Number(b.capUsd);
      return Number.isFinite(cap) && cap > 0 && cap <= 100000 ? { action, workspaceId: ws, capUsd: Math.round(cap * 100) / 100 } : null;
    }
    case "brand.replace": {
      if (!ws) return null;
      const engines = Array.isArray(b.engines) ? b.engines.filter((e): e is string => typeof e === "string") : undefined;
      return { action, workspaceId: ws, engines };
    }
    case "run.collect":
      return typeof b.runId === "string" && UUID_RE.test(b.runId) ? { action, runId: b.runId } : null;
    case "reservations.sweep":
      return { action, workspaceId: ws ?? undefined };
    case "alert.ack":
      return typeof b.alertId === "string" && UUID_RE.test(b.alertId) ? { action, alertId: b.alertId } : null;
    default:
      return null;
  }
}

async function log(supabase: SupabaseClient, actor: string, input: AdminAction, payload: Record<string, unknown>) {
  const workspaceId = "workspaceId" in input && input.workspaceId ? input.workspaceId : null;
  await supabase.from("visibility_admin_actions").insert({ actor_user_id: actor, action: input.action, workspace_id: workspaceId, payload });
}

export async function performAdminAction(supabase: SupabaseClient, actorUserId: string, input: AdminAction): Promise<ActionResult> {
  const now = new Date();
  switch (input.action) {
    case "campaign.start":
    case "campaign.pause": {
      const current = await loadCampaign(supabase);
      const paused = input.action === "campaign.pause";
      const value = { paused, startedAt: current.startedAt ?? (paused ? null : now.toISOString()) };
      const { error } = await supabase.from("visibility_admin_settings").upsert({ key: CAMPAIGN_SETTING_KEY, value, updated_at: now.toISOString(), updated_by: actorUserId });
      if (error) return { ok: false, message: `Could not update campaign (${error.code ?? "unknown"}).` };
      await log(supabase, actorUserId, input, value);
      return { ok: true, message: paused ? "Campaign paused. Queued runs stay queued; in-flight collection still completes." : "Campaign running." };
    }
    case "brand.pause":
    case "brand.resume": {
      const paused = input.action === "brand.pause";
      const { error } = await supabase.from("brand_profiles").update({ visibility_paused: paused }).eq("workspace_id", input.workspaceId);
      if (error) return { ok: false, message: `Could not update brand (${error.code ?? "unknown"}).` };
      await log(supabase, actorUserId, input, { paused });
      return { ok: true, message: paused ? "Brand paused: no new purchases." : "Brand resumed." };
    }
    case "brand.market": {
      const { error } = await supabase.from("brand_profiles").update({ market: input.market }).eq("workspace_id", input.workspaceId);
      if (error) return { ok: false, message: `Could not update market (${error.code ?? "unknown"}).` };
      await log(supabase, actorUserId, input, { market: input.market });
      return { ok: true, message: `Market set to ${input.market}. Applies from the next run.` };
    }
    case "brand.cap": {
      // The counter start (spend_cap_since) is deliberately untouched: history is preserved.
      const { error } = await supabase.from("brand_profiles").update({ spend_cap_usd: input.capUsd }).eq("workspace_id", input.workspaceId);
      if (error) return { ok: false, message: `Could not update cap (${error.code ?? "unknown"}).` };
      await log(supabase, actorUserId, input, { capUsd: input.capUsd });
      return { ok: true, message: input.capUsd === null ? "Cap removed." : `Cap set to $${input.capUsd.toFixed(2)}. Spend already counted is kept.` };
    }
    case "brand.cap_reset_counter": {
      const { error } = await supabase.from("brand_profiles").update({ spend_cap_since: now.toISOString() }).eq("workspace_id", input.workspaceId);
      if (error) return { ok: false, message: `Could not reset counter (${error.code ?? "unknown"}).` };
      await log(supabase, actorUserId, input, { since: now.toISOString() });
      return { ok: true, message: "Cap counter restarted from now. The ledger itself is unchanged." };
    }
    case "run.collect": {
      const deps = defaultDeps();
      const { data: run } = await supabase.from("visibility_runs").select("id, status, workspace_id").eq("id", input.runId).maybeSingle();
      if (!run) return { ok: false, message: "Run not found." };
      if (run.status !== "submitted") return { ok: false, message: `Run is ${run.status}; only submitted runs can be collected.` };
      const after = await completeRun(input.runId, deps);
      await log(supabase, actorUserId, input, { workspaceId: run.workspace_id, status: after?.status ?? null });
      return { ok: true, message: after ? `Collect attempted: run is now ${after.status}.` : "Run was locked by another worker; try again shortly." };
    }
    case "brand.reprocess": {
      const deps = defaultDeps();
      const since = new Date(now.getTime() - 28 * 86_400_000);
      const report = await reanalyseWorkspace(input.workspaceId, since, deps, 200);
      await log(supabase, actorUserId, input, { ...report });
      return { ok: true, message: `Reprocessed stored answers: ${report.examined} examined, ${report.rewritten} rewritten, ${report.skipped} skipped. No vendor spend.`, detail: { ...report } };
    }
    case "brand.replace": {
      const deps = defaultDeps();
      const estimate = await estimateReplacements(supabase, input.workspaceId);
      const wanted = new Set(input.engines && input.engines.length ? input.engines : estimate.perEngine.map((e) => e.engine));
      const targets = estimate.perEngine.filter((e) => wanted.has(e.engine));
      if (!estimate.batchId || targets.length === 0) return { ok: false, message: "Nothing to replace in the latest scheduled batch." };
      const runs = await loadBrandRuns(supabase, input.workspaceId, 200);
      const batchRuns = runs.filter((r) => r.batch_id === estimate.batchId && wanted.has(r.engine) && !OPEN_RUN_STATUSES_ADMIN.includes(r.status));
      // Prompts still missing an ok answer in those runs: the run's prompt ids minus ok raw rows.
      const promptIds = new Set<string>();
      for (const run of batchRuns) {
        const { data: full } = await supabase.from("visibility_runs").select("prompt_ids").eq("id", run.id).maybeSingle();
        const ids = Array.isArray(full?.prompt_ids) ? (full!.prompt_ids as string[]) : [];
        const { data: okRows } = await supabase.from("visibility_raw_answers").select("prompt_id").eq("run_id", run.id).eq("status", "ok");
        const okIds = new Set((okRows ?? []).map((r) => String((r as { prompt_id: string | null }).prompt_id)));
        for (const id of ids) if (!okIds.has(id)) promptIds.add(id);
      }
      if (promptIds.size === 0) return { ok: false, message: "Every prompt in that batch already has an answer." };
      const roster = await loadWorkspaceRoster(input.workspaceId, deps);
      const engines: BatchEngine[] = targets
        .map((t) => t.engine)
        .filter((engine): engine is EngineId => roster.entitledEngines.includes(engine as EngineId))
        .map((engine) => {
          const collectionMethod = COLLECTOR_ONLY_ENGINES.includes(engine) ? "browser_collector" : methodFor(engine, "on_demand", roster);
          return { engine, collectionMethod, vendor: vendorFor(engine, collectionMethod, roster.market) };
        });
      if (engines.length === 0) return { ok: false, message: "None of those engines are entitled for this brand right now." };
      const promptJobs = await loadPromptJobs(input.workspaceId, [...promptIds], deps);
      // run_key prefix `admin-replace:` marks these so budgets.onDemandBatchesSince leaves the
      // customer's Run Now quota alone. Like every non-scheduled kind they never move the published
      // headline; they do show in the brand report and the dashboard's fresh check.
      const batchId = randomUUID();
      const created = await createBatch(
        { workspaceId: input.workspaceId, kind: "on_demand", engines, market: roster.market, language: roster.language, scheduledFor: utcDay(now), promptJobs, runKeyPrefix: `admin-replace:${batchId}`, batchId },
        deps
      );
      await log(supabase, actorUserId, input, { batchId: created.batchId, runs: created.runs.length, prompts: promptJobs.length, estimateUsd: estimate.totalUsd });
      return {
        ok: created.runs.length > 0,
        message: created.runs.length > 0
          ? `Queued ${created.runs.length} replacement run(s) for ${promptJobs.length} prompt(s). The tick buys them within 5 minutes unless paused.`
          : "No runs were created.",
        detail: { batchId: created.batchId },
      };
    }
    case "alert.ack": {
      const { data, error } = await supabase.from("visibility_alerts").update({ acknowledged_at: now.toISOString() }).eq("id", input.alertId).is("acknowledged_at", null).select("id, workspace_id, kind");
      if (error) return { ok: false, message: `Could not acknowledge (${error.code ?? "unknown"}).` };
      const row = (data ?? [])[0] as { id: string; workspace_id: string | null; kind: string } | undefined;
      if (!row) return { ok: false, message: "Alert not found or already acknowledged." };
      await log(supabase, actorUserId, input, { alertId: row.id, workspaceId: row.workspace_id, kind: row.kind });
      return { ok: true, message: "Alert acknowledged." };
    }
    case "reservations.sweep": {
      // Only reservations whose run is already closed: the vendor call can no longer resolve, so
      // the hold only blocks budget. In-flight runs keep theirs.
      let query = supabase.from("visibility_paid_operations").select("operation_key, workspace_id, run_id, cost_usd, ceiling_usd").eq("state", "reserved").limit(1000);
      if (input.workspaceId) query = query.eq("workspace_id", input.workspaceId);
      const { data } = await query;
      const rows = (data ?? []) as Array<{ operation_key: string; run_id: string; cost_usd: number | null; ceiling_usd: number }>;
      if (rows.length === 0) return { ok: true, message: "No open reservations." };
      const runIds = [...new Set(rows.map((r) => r.run_id))];
      const { data: runRows } = await supabase.from("visibility_runs").select("id, status").in("id", runIds);
      const closed = new Set((runRows ?? []).filter((r) => !["queued", "submitted", "running", "analysing"].includes(String((r as { status: string }).status))).map((r) => String((r as { id: string }).id)));
      const sweep = rows.filter((r) => closed.has(r.run_id));
      if (sweep.length === 0) return { ok: true, message: `${rows.length} reservation(s) belong to runs still in flight; nothing swept.` };
      const { error } = await supabase.from("visibility_paid_operations").delete().in("operation_key", sweep.map((r) => r.operation_key));
      if (error) return { ok: false, message: `Sweep failed (${error.code ?? "unknown"}).` };
      const released = sweep.reduce((a, r) => a + Number(r.cost_usd ?? r.ceiling_usd), 0);
      await log(supabase, actorUserId, input, { swept: sweep.length, releasedUsd: released, keys: sweep.map((r) => r.operation_key) });
      return { ok: true, message: `Swept ${sweep.length} stranded reservation(s), releasing $${released.toFixed(2)} of held budget.` };
    }
  }
}
