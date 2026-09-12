// The five-minute tick: schedule the day at 06:00 UTC, drive open runs, expire the late ones,
// raise operational alerts. Idempotent: every step is keyed or conditional, so overlapping ticks
// only waste a claim attempt.
import { isCampaignPaused, loadWorkspaceControls } from "./admin-controls";
import { raiseAlert } from "./alerts";
import { fallbackBudgetState } from "./budgets";
import { COLLECTOR_FAILURE_ALERT_RATIO, STALE_LOCK_MINUTES, STUCK_RUN_ALERT_HOURS } from "./constants";
import type { PipelineDeps } from "./deps";
import { utcDay } from "./hash";
import { fetchAllByIdKeyset, listInFlightRuns, listQueuedRuns } from "./runs-store";
import { loadRecentScheduledRuns, publishCompletedBatches, resolveOpenVerifications } from "./publish-job";
import { runReanalysisPass } from "./reanalysis";
import { runScheduledBatches } from "./scheduler";
import type { RunRow } from "./types";
import { completeRun, executeRun, expireRun, recoverClosedRuns } from "./worker";

export const TICK_BUDGET_MS = 40_000;
export const TICK_OPEN_RUN_LIMIT = 25;
export const TICK_QUEUED_RUN_LIMIT = 50;
export const SCHEDULE_HOUR_UTC = 6;
/** How far back the tick looks for a finished scheduled batch to publish. */
export const PUBLISH_LOOKBACK_HOURS = 72;
/** The longest reporting window any plan uses, so a backfill covers every plan's window. */
export const REANALYSIS_WINDOW_DAYS = 28;

export interface TickReport {
  day: string;
  scheduledBatches: number;
  scheduledRuns: number;
  executed: number;
  completed: number;
  polled: number;
  fallbacks: number;
  expired: number;
  stuck: number;
  alerts: number;
  /** Headlines published by this tick. */
  published: number;
  /** Verification holds opened by this tick. */
  verifications: number;
  /** Verification holds settled by this tick, whether published or explained. */
  verificationsResolved: number;
  /** Answers rescored under the current detection version by this tick. */
  reanalysed: number;
  skipped: number;
  errors: number;
  extraJobs: number;
}

function stuckBefore(now: Date): number {
  return now.getTime() - STUCK_RUN_ALERT_HOURS * 3_600_000;
}

/** Server-side counts (L18): two head requests instead of every row of the last 24 h. */
async function countCollectorRuns(deps: PipelineDeps, since: string, statuses: string[]): Promise<number | null> {
  if (!deps.supabase) return null;
  const { count, error } = await deps.supabase
    .from("visibility_runs")
    .select("id", { count: "exact", head: true })
    .eq("collection_method", "browser_collector")
    .in("status", statuses)
    .gte("created_at", since);
  if (error || typeof count !== "number") return null;
  return count;
}

async function collectorFailureAlert(now: Date, deps: PipelineDeps): Promise<boolean> {
  if (!deps.supabase) return false;
  const since = new Date(now.getTime() - 24 * 3_600_000).toISOString();
  const total = await countCollectorRuns(deps, since, ["completed", "partial", "failed", "expired"]);
  const failed = await countCollectorRuns(deps, since, ["failed", "expired"]);
  if (total === null || failed === null) return false;
  if (total < 5) return false; // too few runs for a ratio to mean anything
  const ratio = failed / total;
  if (ratio <= COLLECTOR_FAILURE_ALERT_RATIO) return false;
  return raiseAlert(
    {
      kind: "collector_failure_rate",
      severity: "warning",
      message: `Collector failure rate ${(ratio * 100).toFixed(0)}% over the last 24 h (${failed}/${total} runs).`,
      context: { failed, total, ratio },
      dedupeKey: `collector_failure_rate:${utcDay(now)}`,
    },
    deps
  );
}

async function fallbackBudgetAlerts(now: Date, deps: PipelineDeps): Promise<number> {
  const supabase = deps.supabase;
  if (!supabase) return 0;
  // Only workspaces that actually spent on fallback this month can be near their budget. Paged (L18).
  const monthStart = `${now.toISOString().slice(0, 7)}-01T00:00:00.000Z`;
  const rows = await fetchAllByIdKeyset<{ id: string; workspace_id: string }>(() =>
    supabase.from("visibility_runs").select("id, workspace_id").eq("collection_method", "api_fallback").gte("created_at", monthStart)
  );
  const workspaceIds = [...new Set(rows.map((r) => String(r.workspace_id)))];
  let raised = 0;
  let globalRaised = false;
  for (const workspaceId of workspaceIds.slice(0, 50)) {
    const state = await fallbackBudgetState(workspaceId, deps);
    if (!state.alert || state.reason === "unknown") continue;
    const global = state.reason === "global" || state.globalUsd > state.workspaceUsd;
    if (global && globalRaised) continue;
    // A fleet-scoped alert carries fleet numbers only: no workspace id, no per-tenant spend (S2).
    const context = global
      ? { ratio: state.ratio, globalUsd: state.globalUsd, workspacesOnFallback: workspaceIds.length }
      : { workspaceId, ratio: state.ratio, workspaceUsd: state.workspaceUsd };
    const ok = await raiseAlert(
      {
        workspaceId: global ? null : workspaceId,
        kind: state.allowed ? "fallback_budget_warning" : "fallback_budget_exhausted",
        severity: state.allowed ? "warning" : "critical",
        message: `Fallback spend at ${(state.ratio * 100).toFixed(0)}% of the ${global ? "global" : "workspace"} monthly budget.`,
        context,
        dedupeKey: `fallback_budget:${global ? "global" : workspaceId}:${utcDay(now)}`,
      },
      deps
    );
    if (global) globalRaised = true;
    if (ok) raised += 1;
  }
  return raised;
}

function hasFreshLock(run: RunRow, now: Date): boolean {
  if (!run.locked_at) return false;
  return new Date(run.locked_at).getTime() > now.getTime() - STALE_LOCK_MINUTES * 60_000;
}

export async function runTick(now: Date, deps: PipelineDeps): Promise<TickReport> {
  const day = utcDay(now);
  const report: TickReport = {
    day,
    scheduledBatches: 0,
    scheduledRuns: 0,
    executed: 0,
    completed: 0,
    polled: 0,
    fallbacks: 0,
    expired: 0,
    stuck: 0,
    alerts: 0,
    published: 0,
    verifications: 0,
    verificationsResolved: 0,
    reanalysed: 0,
    skipped: 0,
    errors: 0,
    extraJobs: 0,
  };
  if (!deps.supabase) return report;
  const startedAt = Date.now();
  const outOfTime = () => Date.now() - startedAt > TICK_BUDGET_MS;

  try { await deps.paidJournal.flush(); } catch { report.errors += 1; }

  // 1) Daily schedule from 06:00 UTC onwards (L11): the scheduler skips every workspace that already
  // has today's batch, so a late cron or a crash halfway through the fleet costs nothing but a query.
  if (now.getUTCHours() >= SCHEDULE_HOUR_UTC) {
    try {
      const scheduled = await runScheduledBatches(now, deps, 10, startedAt + TICK_BUDGET_MS);
      report.scheduledBatches = scheduled.batches;
      report.scheduledRuns = scheduled.runs.length;
      report.executed += scheduled.executed;
    } catch {
      report.errors += 1;
    }
  }

  // 2) Open runs, read as two sets (L2): in-flight rows soonest deadline first, then queued rows
  // oldest first, so a pile of 24 h Claude batches can never starve queued work. A queued run has
  // no deadline and is executed whenever it is reached. Fresh locks belong to a live worker: skip.
  const inFlight = await listInFlightRuns(deps, TICK_OPEN_RUN_LIMIT);
  const queued = await listQueuedRuns(deps, TICK_QUEUED_RUN_LIMIT);
  // Operator pause flags (admin panel), read once per tick and once per brand, not per run.
  const campaignPaused = queued.length > 0 ? await isCampaignPaused(deps.supabase) : false;
  const brandPaused = new Map<string, boolean>();
  const purchasingPaused = async (workspaceId: string) => {
    if (campaignPaused) return true;
    if (!brandPaused.has(workspaceId)) brandPaused.set(workspaceId, (await loadWorkspaceControls(workspaceId, deps.supabase)).paused);
    return brandPaused.get(workspaceId) === true;
  };
  for (const run of [...inFlight, ...queued]) {
    if (outOfTime()) {
      report.skipped += 1;
      continue;
    }
    if (hasFreshLock(run, now)) {
      report.skipped += 1;
      continue;
    }
    try {
      const lockedAt = run.locked_at ? new Date(run.locked_at).getTime() : null;
      if (lockedAt !== null && lockedAt < stuckBefore(now)) {
        const raised = await raiseAlert(
          {
            workspaceId: run.workspace_id,
            kind: "run_stuck",
            severity: "warning",
            message: `Run ${run.id} (${run.engine}, ${run.collection_method}) has held its lock for over ${STUCK_RUN_ALERT_HOURS} h.`,
            context: { runId: run.id, engine: run.engine, status: run.status, lockedAt: run.locked_at },
            dedupeKey: `run_stuck:${run.id}`,
          },
          deps
        );
        report.stuck += 1;
        if (raised) report.alerts += 1;
      }

      let after: RunRow | null = null;
      if (run.status === "submitted") {
        after = await completeRun(run.id, deps);
        report.polled += 1;
      } else if (run.status === "queued") {
        // A queued run has bought nothing yet. While the operator has the campaign or this brand
        // paused it stays queued; already-submitted runs above still collect what was paid for.
        if (await purchasingPaused(run.workspace_id)) {
          report.skipped += 1;
          continue;
        }
        after = await executeRun(run.id, deps);
        report.executed += 1;
      } else {
        // running / analysing without a fresh lock: only a dead worker leaves it here, so resume it now
        // (R2-L4) instead of waiting for a deadline that can be hours away. expireRun keeps every stored row.
        after = await expireRun(run.id, deps);
      }
      if (after) {
        if (after.status === "completed" || after.status === "partial") report.completed += 1;
        if (after.status === "expired") report.expired += 1;
        if (after.status === "failed" && after.fallback_reason && after.collection_method !== "api_fallback") report.fallbacks += 1;
      }
    } catch {
      report.errors += 1;
    }
  }

  if (!outOfTime()) {
    try { report.completed += await recoverClosedRuns(deps, startedAt + TICK_BUDGET_MS); }
    catch { report.errors += 1; }
  }

  // 3) + 4) Fleet-level alerts.
  try {
    if (await collectorFailureAlert(now, deps)) report.alerts += 1;
  } catch {
    report.errors += 1;
  }
  try {
    report.alerts += await fallbackBudgetAlerts(now, deps);
  } catch {
    report.errors += 1;
  }

  // 4a) Re-analyse answers still scored under an older detection version, before publishing, so
  // a batch completing mid-backfill is scored on corrected data. Costs nothing: the stored
  // extraction is reused and only the deterministic half re-runs.
  if (!outOfTime()) {
    try {
      const reanalysed = await runReanalysisPass(now, REANALYSIS_WINDOW_DAYS, deps);
      report.reanalysed = reanalysed.rewritten;
    } catch {
      report.errors += 1;
    }
  }

  // 4b) Publish any scheduled batch that finished. Idempotent, so a batch already published
  // costs one rejected insert and nothing else.
  if (!outOfTime()) {
    try {
      const scheduled = await loadRecentScheduledRuns(now, PUBLISH_LOOKBACK_HOURS, deps);
      const published = await publishCompletedBatches(scheduled, now, deps);
      report.published = published.published;
      report.verifications = published.verifications;
      // A hold may not outlive one reporting cycle, so resolve every open one each tick rather
      // than waiting for its deadline. Without this the headline freezes on the first big move.
      const resolved = await resolveOpenVerifications(now, deps);
      report.published += resolved.published;
      report.verificationsResolved = resolved.published + resolved.explained;
    } catch {
      report.errors += 1;
    }
  }

  // 5) Canary + shadow hook (owned by a later agent).
  for (const job of deps.extraTickJobs ?? []) {
    if (outOfTime()) break;
    try {
      await job(now);
      report.extraJobs += 1;
    } catch {
      report.errors += 1;
    }
  }
  return report;
}
