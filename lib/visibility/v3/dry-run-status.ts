// Daily dry-run status (founder request 2026-09-27): one email at 12:00 UTC saying, per brand,
// whether today's scan ran, answers per engine, fallbacks used and spend against the caps.
// Reads only; the send is best-effort and never touches the scan pipeline.
import { dayOffset, DRY_RUN_ENGINES, dryRunStartDay, isDryRunReason, isDryRunScanDay } from "./dry-run";
import type { PipelineDeps } from "./deps";

type Db = NonNullable<PipelineDeps["supabase"]>;

export const DRY_RUN_BRAND_CAP_USD = 20;
export const DRY_RUN_FLEET_CAP_USD = 140;
const DONE = new Set(["completed", "partial"]);
const SPEND_PAGE = 1000;
const OPEN = new Set(["queued", "submitted", "running", "analysing"]);

export interface StatusRun {
  engine: string;
  kind: string;
  status: string;
  collection_method: string | null;
  expected_count: number | null;
  ok_count: number | null;
  fallback_of: string | null;
}

export interface EngineLine {
  engine: string;
  ok: number;
  expected: number;
  state: "ok" | "short" | "failed" | "running" | "missing";
  viaFallback: boolean;
}

export interface BrandStatus {
  name: string;
  day: number | null;
  scanDay: boolean;
  engines: EngineLine[];
  /** Null when the spend ledger could not be read: unknown, never $0. */
  spendUsd: number | null;
  /** Reads that failed for this brand; any entry makes the report ATTENTION. */
  readErrors?: string[];
  problems: string[];
}

/**
 * One line per engine from today's runs. A failed collector run rescued by its API fallback counts as
 * the fallback's result. When a scan ran today, every expected engine gets a line, so an engine that
 * never started shows as "missing" instead of silently dropping out of the report.
 */
export function summariseEngines(runs: StatusRun[], expectedEngines: readonly string[] = DRY_RUN_ENGINES): EngineLine[] {
  const byEngine = new Map<string, StatusRun[]>();
  if (runs.length > 0) for (const e of expectedEngines) byEngine.set(e, []);
  for (const r of runs) byEngine.set(r.engine, [...(byEngine.get(r.engine) ?? []), r]);
  const lines: EngineLine[] = [];
  for (const [engine, list] of [...byEngine.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const done = list.filter((r) => DONE.has(r.status));
    const best = done.sort((a, b) => (b.ok_count ?? 0) - (a.ok_count ?? 0))[0];
    const expected = Math.max(0, ...list.filter((r) => !r.fallback_of).map((r) => r.expected_count ?? 0));
    if (list.length === 0) {
      lines.push({ engine, ok: 0, expected: 0, state: "missing", viaFallback: false });
    } else if (best) {
      const ok = best.ok_count ?? 0;
      lines.push({ engine, ok, expected, state: ok >= expected ? "ok" : "short", viaFallback: best.collection_method === "api_fallback" });
    } else if (list.some((r) => OPEN.has(r.status))) {
      lines.push({ engine, ok: 0, expected, state: "running", viaFallback: false });
    } else {
      lines.push({ engine, ok: 0, expected, state: "failed", viaFallback: false });
    }
  }
  return lines;
}

export function brandProblems(b: Omit<BrandStatus, "problems">, capUsd = DRY_RUN_BRAND_CAP_USD): string[] {
  const problems: string[] = [];
  for (const what of b.readErrors ?? []) problems.push(`could not read ${what}`);
  if (b.day === null && !(b.readErrors ?? []).includes("scan history")) problems.push("no onboarding scan yet");
  if (b.scanDay && b.engines.length === 0) problems.push("scan day but no scan was created");
  for (const e of b.engines) {
    if (e.state === "missing") problems.push(`${e.engine} did not run`);
    if (e.state === "failed") problems.push(`${e.engine} failed`);
    if (e.state === "running") problems.push(`${e.engine} still running at report time`);
    if (e.state === "short") problems.push(`${e.engine} ${e.ok}/${e.expected} answers`);
  }
  if (b.spendUsd !== null) {
    if (b.spendUsd >= capUsd) problems.push(`spend cap reached ($${b.spendUsd.toFixed(2)})`);
    else if (b.spendUsd >= capUsd * 0.8) problems.push(`spend at ${Math.round((b.spendUsd / capUsd) * 100)}% of cap`);
  }
  return problems;
}

export function renderStatusEmail(day: string, brands: BrandStatus[]): { subject: string; text: string } {
  const fleet = brands.reduce((n, b) => n + (b.spendUsd ?? 0), 0);
  const fleetUnknown = brands.some((b) => b.spendUsd === null);
  const bad = brands.filter((b) => b.problems.length > 0);
  const fleetProblem = fleet >= DRY_RUN_FLEET_CAP_USD * 0.8;
  // All brands are meant to share one Day 0 (the capture job uses a single DRYRUN_DAY0 date).
  const startDays = new Set(brands.filter((b) => b.day !== null).map((b) => b.day));
  const staggered = startDays.size > 1;
  const allOk = bad.length === 0 && !fleetProblem && !staggered;
  const scanned = brands.filter((b) => b.scanDay).length;
  const subject = allOk
    ? `Dry run ${day}: all good (${scanned} of ${brands.length} brands scanned today)`
    : `Dry run ${day}: ATTENTION, ${bad.length === 0 ? "the fleet needs" : bad.length === 1 ? "1 brand needs" : `${bad.length} brands need`} a look`;
  const lines: string[] = [];
  if (!allOk) {
    lines.push("NEEDS A LOOK");
    for (const b of bad) lines.push(`- ${b.name}: ${b.problems.join("; ")}`);
    if (fleetProblem) lines.push(`- Fleet spend $${fleet.toFixed(2)} of $${DRY_RUN_FLEET_CAP_USD}`);
    if (staggered) lines.push("- Brands started on different days, so their scan days (and the capture) are out of step");
    lines.push("");
  }
  for (const b of brands) {
    const dayLabel = b.day === null ? "not started" : `Day ${b.day}${b.scanDay ? "" : " (no scan today)"}`;
    const spend = b.spendUsd === null ? "unknown (unreadable)" : `$${b.spendUsd.toFixed(2)}`;
    lines.push(`${b.name}: ${dayLabel}, spend ${spend} of $${DRY_RUN_BRAND_CAP_USD}`);
    for (const e of b.engines) {
      const note = e.state === "ok" || e.state === "short" ? `${e.ok}/${e.expected}` : e.state === "missing" ? "did not run" : e.state;
      lines.push(`  ${e.engine}: ${note}${e.viaFallback ? " (via fallback)" : ""}`);
    }
  }
  lines.push("", `Fleet spend: ${fleetUnknown ? "at least " : ""}$${fleet.toFixed(2)} of $${DRY_RUN_FLEET_CAP_USD}`);
  return { subject, text: lines.join("\n") };
}

export async function loadDryRunStatus(supabase: Db, now: Date): Promise<{ day: string; brands: BrandStatus[] }> {
  const day = now.toISOString().slice(0, 10);
  const { data: grants, error } = await supabase.from("entitlements").select("workspace_id, grant_reason");
  if (error) throw new Error(`entitlements unreadable: ${error.code ?? "unknown"}`);
  const ids = ((grants ?? []) as Array<{ workspace_id: string; grant_reason: unknown }>)
    .filter((g) => isDryRunReason(g.grant_reason))
    .map((g) => String(g.workspace_id));
  const brands: BrandStatus[] = [];
  for (const id of ids) {
    const readErrors: string[] = [];
    const [{ data: ws, error: wsError }, { data: profile, error: profileError }] = await Promise.all([
      supabase.from("workspaces").select("name").eq("id", id).maybeSingle(),
      supabase.from("brand_profiles").select("brand_name, spend_cap_since").eq("workspace_id", id).maybeSingle(),
    ]);
    if (wsError || profileError) readErrors.push("brand profile");
    let start: string | null = null;
    try {
      start = await dryRunStartDay(supabase, id);
    } catch {
      readErrors.push("scan history");
    }
    const offset = start ? dayOffset(start, day) : null;
    const scanDay = offset !== null && (offset === 0 || isDryRunScanDay(offset));
    const { data: runs, error: runsError } = await supabase
      .from("visibility_runs")
      .select("engine, kind, status, collection_method, expected_count, ok_count, fallback_of")
      .eq("workspace_id", id)
      .in("kind", ["scheduled", "onboarding", "on_demand"])
      .gte("created_at", `${day}T00:00:00Z`);
    if (runsError) readErrors.push("today's scans");
    const allRuns = (runs ?? []) as StatusRun[];
    const planned = allRuns.filter((r) => r.kind === "scheduled" || r.kind === "onboarding");
    const unexpected: string[] = [];
    if (allRuns.some((r) => r.kind === "on_demand")) unexpected.push("a Run Now scan ran today");
    if (!scanDay && planned.length > 0) unexpected.push("a scan ran on a non-scan day");
    let spendUsd: number | null = null;
    const since = (profile as { spend_cap_since?: string | null } | null)?.spend_cap_since;
    if (profileError) {
      readErrors.push("spend");
    } else {
      // Paged: PostgREST returns at most 1,000 rows per request and a brand passes that by Day 12.
      let total = 0;
      let failed = false;
      for (let from = 0; ; from += SPEND_PAGE) {
        let spendQuery = supabase.from("llm_spend_events").select("id, cost_estimate").eq("workspace_id", id);
        if (since) spendQuery = spendQuery.gte("created_at", since);
        const { data: spend, error: spendError } = await spendQuery.order("created_at", { ascending: true }).order("id", { ascending: true }).range(from, from + SPEND_PAGE - 1);
        if (spendError) { failed = true; break; }
        const rows = (spend ?? []) as Array<{ cost_estimate: unknown }>;
        total += rows.reduce((n, r) => n + (Number(r.cost_estimate) || 0), 0);
        if (rows.length < SPEND_PAGE) break;
      }
      if (failed) readErrors.push("spend");
      else spendUsd = total;
    }
    const name = String((profile as { brand_name?: string } | null)?.brand_name || (ws as { name?: string } | null)?.name || id);
    const partial = { name, day: offset, scanDay, engines: summariseEngines(planned), spendUsd, readErrors };
    brands.push({ ...partial, problems: [...brandProblems(partial), ...unexpected] });
  }
  brands.sort((a, b) => a.name.localeCompare(b.name));
  return { day, brands };
}

/** Sends through Resend. Returns false (never throws) when unconfigured or refused. */
export async function sendStatusEmail(message: { subject: string; text: string }, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const key = process.env.RESEND_API_KEY?.trim();
  const to = process.env.DRY_RUN_STATUS_EMAIL?.trim();
  if (!key || !to) return false;
  const from = process.env.DRY_RUN_STATUS_FROM?.trim() || "ClerAEO dry run <onboarding@resend.dev>";
  try {
    const response = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject: message.subject, text: message.text }),
    });
    return response.ok;
  } catch {
    return false;
  }
}
