// The five-minute tick: schedule the day at 06:00 UTC, drive open runs, expire the late ones,
// raise operational alerts. Idempotent: every step is keyed or conditional, so overlapping ticks
// only waste a claim attempt.
import { raiseAlert } from "./alerts";
import { fallbackBudgetState } from "./budgets";
import { COLLECTOR_FAILURE_ALERT_RATIO, STUCK_RUN_ALERT_HOURS } from "./constants";
import type { PipelineDeps } from "./deps";
import { utcDay } from "./hash";
import { hasScheduledBatchForDay, listOpenRuns } from "./runs-store";
import { runScheduledBatches } from "./scheduler";
import type { RunRow } from "./types";
import { completeRun, executeRun, expireRun, isPastDeadline } from "./worker";

export const TICK_BUDGET_MS = 40_000;
export const TICK_OPEN_RUN_LIMIT = 25;
export const SCHEDULE_HOUR_UTC = 6;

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
  skipped: number;
  errors: number;
  extraJobs: number;
}

function stuckBefore(now: Date): number {
  return now.getTime() - STUCK_RUN_ALERT_HOURS * 3_600_000;
}

async function collectorFailureAlert(now: Date, deps: PipelineDeps): Promise<boolean> {
  if (!deps.supabase) return false;
  const since = new Date(now.getTime() - 24 * 3_600_000).toISOString();
  const { data, error } = await deps.supabase
    .from("visibility_runs")
    .select("status, engine")
    .eq("collection_method", "browser_collector")
    .in("status", ["completed", "partial", "failed", "expired"])
    .gte("created_at", since);
  if (error || !data) return false;
  const rows = data as Array<{ status: string }>;
  if (rows.length < 5) return false; // too few runs for a ratio to mean anything
  const failed = rows.filter((r) => r.status === "failed" || r.status === "expired").length;
  const ratio = failed / rows.length;
  if (ratio <= COLLECTOR_FAILURE_ALERT_RATIO) return false;
  return raiseAlert(
    {
      kind: "collector_failure_rate",
      severity: "warning",
      message: `Collector failure rate ${(ratio * 100).toFixed(0)}% over the last 24 h (${failed}/${rows.length} runs).`,
      context: { failed, total: rows.length, ratio },
      dedupeKey: `collector_failure_rate:${utcDay(now)}`,
    },
    deps
  );
}

async function fallbackBudgetAlerts(now: Date, deps: PipelineDeps): Promise<number> {
  if (!deps.supabase) return 0;
  // Only workspaces that actually spent on fallback this month can be near their budget.
  const { data } = await deps.supabase
    .from("visibility_runs")
    .select("workspace_id")
    .eq("collection_method", "api_fallback")
    .gte("created_at", `${now.toISOString().slice(0, 7)}-01T00:00:00.000Z`);
  const workspaceIds = [...new Set(((data ?? []) as Array<{ workspace_id: string }>).map((r) => String(r.workspace_id)))];
  let raised = 0;
  for (const workspaceId of workspaceIds.slice(0, 50)) {
    const state = await fallbackBudgetState(workspaceId, deps);
    if (!state.alert || state.reason === "unknown") continue;
    const global = state.reason === "global" || state.globalUsd > state.workspaceUsd;
    const ok = await raiseAlert(
      {
        workspaceId: global ? null : workspaceId,
        kind: state.allowed ? "fallback_budget_warning" : "fallback_budget_exhausted",
        severity: state.allowed ? "warning" : "critical",
        message: `Fallback spend at ${(state.ratio * 100).toFixed(0)}% of the ${global ? "global" : "workspace"} monthly budget.`,
        context: { workspaceId, ratio: state.ratio, workspaceUsd: state.workspaceUsd, globalUsd: state.globalUsd },
        dedupeKey: `fallback_budget:${global ? "global" : workspaceId}:${utcDay(now)}`,
      },
      deps
    );
    if (ok) raised += 1;
  }
  return raised;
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
    skipped: 0,
    errors: 0,
    extraJobs: 0,
  };
  if (!deps.supabase) return report;
  const startedAt = Date.now();
  const outOfTime = () => Date.now() - startedAt > TICK_BUDGET_MS;

  // 1) Daily schedule at 06:00 UTC, once: the run keys make a repeat a no-op anyway.
  if (now.getUTCHours() === SCHEDULE_HOUR_UTC) {
    try {
      if (!(await hasScheduledBatchForDay(day, deps))) {
        const scheduled = await runScheduledBatches(now, deps);
        report.scheduledBatches = scheduled.batches;
        report.scheduledRuns = scheduled.runs.length;
        report.executed += scheduled.executed;
      }
    } catch {
      report.errors += 1;
    }
  }

  // 2) Open runs: poll submitted, execute queued, expire late, alert stuck.
  const open = await listOpenRuns(deps, TICK_OPEN_RUN_LIMIT);
  for (const run of open) {
    if (outOfTime()) {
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
        if (isPastDeadline(run, now)) {
          after = await expireRun(run.id, deps);
        } else {
          after = await executeRun(run.id, deps);
          report.executed += 1;
        }
      } else if (isPastDeadline(run, now)) {
        // running / analysing past its deadline: only a dead worker leaves it here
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
