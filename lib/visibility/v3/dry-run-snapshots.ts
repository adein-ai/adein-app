// Dry-run scan record (2026-09-30): every finished scan of a dry-run brand is written to
// public.dry_run_scan_snapshots by the minute scheduler, so the dry run's data never depends on the
// GitHub screenshot job firing. Past scans are backfilled a few per tick; the dashboard payload is
// stored only for a brand's newest scan, because that is the scan its dashboard shows.
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadDashboardPayload } from "@/lib/scan-store";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { ANALYSIS_VERSION } from "./constants";
import { dayOffset, isDryRunReason } from "./dry-run";
import { computeVisibility, type AnswerObservation } from "./metrics";
import { promptClassFromFlag } from "./prompt-classifier";

const SERIES_KINDS = ["onboarding", "scheduled", "on_demand"];
const OPEN_STATUSES = new Set(["queued", "running", "submitted", "analysing"]);
const METHOD_ORDER = ["browser_collector", "api", "api_fallback"];
const PAYLOAD_MAX_BYTES = 3_000_000;

export interface SnapshotAnswer {
  engine: string;
  method: string;
  rawStatus: string;
  costUsd: number;
  isBranded: boolean | null;
  promptText: string;
  analysis: { status: string; mentioned: boolean; position: number | null; indeterminate: boolean } | null;
}

interface EngineSummary {
  method: string | null;
  visibility: number | null;
  byClass: ReturnType<typeof computeVisibility>["byClass"];
  analysedAnswers: number;
  mentionedAnswers: number;
  storedAnswers: number;
  errorAnswers: number;
}

/** An answer the dashboard counts: analysed and usable, or a real "no answer surface". */
function observation(a: SnapshotAnswer): AnswerObservation | null {
  const promptClass = promptClassFromFlag(a.isBranded, a.promptText);
  if (a.rawStatus === "no_surface") return { mentioned: false, position: null, branded: Boolean(a.isBranded), promptClass };
  if (a.rawStatus !== "ok" || !a.analysis || a.analysis.status !== "ok" || a.analysis.indeterminate) return null;
  return {
    mentioned: a.analysis.mentioned,
    position: a.analysis.mentioned ? a.analysis.position : null,
    branded: Boolean(a.isBranded),
    promptClass,
  };
}

/**
 * Scan metrics the same way the dashboard reads them: one collection method per engine (collector,
 * then API, then API fallback, among answers that count), Market Visibility blended by prompt type.
 */
export function summariseScan(answers: SnapshotAnswer[]) {
  const engines: Record<string, EngineSummary> = {};
  const primary: AnswerObservation[] = [];
  for (const engine of [...new Set(answers.map((a) => a.engine))].sort()) {
    const own = answers.filter((a) => a.engine === engine);
    const counted = (method: string) => own.filter((a) => a.method === method && observation(a) !== null);
    const method = METHOD_ORDER.find((m) => counted(m).length > 0) ?? null;
    const observations = method ? counted(method).map((a) => observation(a) as AnswerObservation) : [];
    const result = computeVisibility(observations);
    primary.push(...observations);
    engines[engine] = {
      method,
      visibility: result.visibility,
      byClass: result.byClass,
      analysedAnswers: result.analysedAnswers,
      mentionedAnswers: result.mentionedAnswers,
      storedAnswers: own.length,
      errorAnswers: own.filter((a) => a.rawStatus === "error").length,
    };
  }
  const overall = computeVisibility(primary);
  return {
    visibility: overall.visibility,
    byClass: overall.byClass,
    analysedAnswers: overall.analysedAnswers,
    mentionedAnswers: overall.mentionedAnswers,
    engines,
    fallbackEngines: Object.entries(engines).filter(([, e]) => e.method === "api_fallback").map(([engine]) => engine),
    costUsd: Math.round(answers.reduce((sum, a) => sum + (Number.isFinite(a.costUsd) ? a.costUsd : 0), 0) * 10_000) / 10_000,
  };
}

interface RunRow { id: string; batch_id: string; workspace_id: string; kind: string; status: string; created_at: string; completed_at: string | null; updated_at: string }

export async function batchAnswers(supabase: SupabaseClient, runIds: string[]): Promise<SnapshotAnswer[]> {
  const { data: raws, error } = await supabase
    .from("visibility_raw_answers")
    .select("id, engine, collection_method, status, cost_usd, is_branded, prompt_text")
    .in("run_id", runIds);
  if (error) throw new Error(`raw answers unreadable: ${error.code ?? "unknown"}`);
  const rows = (raws ?? []) as Array<{ id: string; engine: string; collection_method: string; status: string; cost_usd: number | null; is_branded: boolean | null; prompt_text: string }>;
  const analyses = new Map<string, { status: string; brand_mentioned: boolean | null; brand_position: number | null; indeterminate: boolean | null }>();
  for (let i = 0; i < rows.length; i += 200) {
    const { data, error: aError } = await supabase
      .from("visibility_analyses")
      .select("raw_answer_id, status, brand_mentioned, brand_position, indeterminate")
      .eq("analysis_version", ANALYSIS_VERSION)
      .in("raw_answer_id", rows.slice(i, i + 200).map((r) => r.id));
    if (aError) throw new Error(`analyses unreadable: ${aError.code ?? "unknown"}`);
    for (const a of (data ?? []) as Array<{ raw_answer_id: string; status: string; brand_mentioned: boolean | null; brand_position: number | null; indeterminate: boolean | null }>) {
      analyses.set(a.raw_answer_id, a);
    }
  }
  return rows.map((r) => {
    const a = analyses.get(r.id);
    return {
      engine: r.engine,
      method: r.collection_method,
      rawStatus: r.status,
      costUsd: Number(r.cost_usd ?? 0),
      isBranded: r.is_branded,
      promptText: r.prompt_text,
      analysis: a ? { status: a.status, mentioned: Boolean(a.brand_mentioned), position: a.brand_position, indeterminate: Boolean(a.indeterminate) } : null,
    };
  });
}

/** Records up to `limit` finished, unrecorded scans of dry-run brands. Returns how many it wrote. */
export async function recordDryRunSnapshots(limit = 2): Promise<number> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return 0;
  const { data: grants, error: gError } = await supabase.from("entitlements").select("workspace_id, grant_reason");
  if (gError) throw new Error(`grants unreadable: ${gError.code ?? "unknown"}`);
  const dryRun = ((grants ?? []) as Array<{ workspace_id: string; grant_reason: unknown }>).filter((g) => isDryRunReason(g.grant_reason)).map((g) => g.workspace_id);
  if (dryRun.length === 0) return 0;

  const { data: runData, error: rError } = await supabase
    .from("visibility_runs")
    .select("id, batch_id, workspace_id, kind, status, created_at, completed_at, updated_at")
    .in("workspace_id", dryRun)
    .in("kind", SERIES_KINDS);
  if (rError) throw new Error(`runs unreadable: ${rError.code ?? "unknown"}`);
  const runs = (runData ?? []) as RunRow[];
  const batches = new Map<string, RunRow[]>();
  for (const run of runs) batches.set(run.batch_id, [...(batches.get(run.batch_id) ?? []), run]);

  const { data: done, error: dError } = await supabase.from("dry_run_scan_snapshots").select("batch_id");
  if (dError) throw new Error(`snapshots unreadable: ${dError.code ?? "unknown"}`);
  const recorded = new Set(((done ?? []) as Array<{ batch_id: string }>).map((d) => d.batch_id));

  const settled = [...batches.entries()]
    .filter(([batchId, list]) => !recorded.has(batchId) && list.every((r) => !OPEN_STATUSES.has(r.status)))
    .map(([batchId, list]) => ({
      batchId,
      list,
      workspaceId: list[0].workspace_id,
      kind: list.find((r) => r.kind !== "on_demand")?.kind ?? list[0].kind,
      startedAt: list.map((r) => r.created_at).sort()[0],
      settledAt: list.map((r) => r.completed_at ?? r.updated_at).sort().at(-1) as string,
    }))
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt));

  let written = 0;
  for (const batch of settled.slice(0, limit)) {
    const brandRuns = runs.filter((r) => r.workspace_id === batch.workspaceId);
    const day0 = brandRuns.filter((r) => r.kind === "onboarding").map((r) => r.created_at).sort()[0] ?? null;
    const scanDate = batch.startedAt.slice(0, 10);
    const metrics = summariseScan(await batchAnswers(supabase, batch.list.map((r) => r.id)));

    // The dashboard shows a brand's newest finished scan, so its payload belongs to that scan only.
    const newestSettled = [...batches.values()]
      .filter((list) => list[0].workspace_id === batch.workspaceId && list.every((r) => !OPEN_STATUSES.has(r.status)))
      .map((list) => ({ id: list[0].batch_id, at: list.map((r) => r.created_at).sort()[0] }))
      .sort((a, b) => a.at.localeCompare(b.at))
      .at(-1);
    let dashboard: unknown = null;
    const { data: ws } = await supabase.from("workspaces").select("slug, name").eq("id", batch.workspaceId).maybeSingle();
    if (newestSettled?.id === batch.batchId && ws?.slug) {
      const { data: member } = await supabase.from("workspace_members").select("user_id").eq("workspace_id", batch.workspaceId).limit(1).maybeSingle();
      if (member?.user_id) {
        try {
          const payload = await loadDashboardPayload(String(ws.slug), String(member.user_id), 28);
          const text = payload ? JSON.stringify(payload) : null;
          dashboard = text && text.length <= PAYLOAD_MAX_BYTES ? JSON.parse(text) : null;
        } catch {
          dashboard = null; // the metrics still record the scan
        }
      }
    }

    const { error: iError } = await supabase.from("dry_run_scan_snapshots").insert({
      batch_id: batch.batchId,
      workspace_id: batch.workspaceId,
      brand_name: String(ws?.name ?? ""),
      kind: batch.kind,
      scan_date: scanDate,
      scan_day: day0 ? dayOffset(day0.slice(0, 10), scanDate) : null,
      settled_at: batch.settledAt,
      metrics,
      dashboard,
    });
    // A duplicate means a parallel tick wrote it first; anything else is a real fault.
    if (iError && iError.code !== "23505") throw new Error(`snapshot not written: ${iError.code ?? "unknown"}`);
    if (!iError) written += 1;
  }
  return written;
}
