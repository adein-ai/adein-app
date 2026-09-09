// The step that actually publishes a headline.
//
// Runs from the tick, after runs have been driven. A scheduled batch whose runs have all
// reached a terminal state becomes a candidate publication for its workspace's reporting
// window. Everything about whether it may be published lives in publication.ts; this module
// only finds the batches and moves the results into storage.
//
// Safe to run repeatedly: the unique index on (workspace_id, batch_key) means a batch that was
// already published writes nothing, and an open verification is not reopened.
import type { PipelineDeps } from "./deps";
import { buildCandidateHeadline, settledScheduledRows } from "./headline";
import {
  closeVerification,
  loadCurrentHeadline,
  loadDueVerifications,
  loadOpenVerification,
  openVerification,
  publishHeadline,
} from "./headline-store";
import { decidePublication, resolveVerification } from "./publication";
import { runVerificationChecks } from "./verification-checks";
import { v3LimitsForPlan } from "./plans";
import { loadV3Samples, windowStartFor } from "./read-model";
import { loadWorkspaceRoster } from "./roster";
import { findStaleAnalyses } from "./reanalysis";
import type { RunRow } from "./types";
import type { RunStatus } from "./constants";

/**
 * Statuses that mean a run will produce nothing further. Taken from RUN_STATUSES: the worker
 * writes "completed" when every prompt was delivered without error, "partial" when only some
 * were, and "failed" when none were.
 */
const SETTLED_STATUSES = new Set<RunStatus>(["completed", "partial", "failed", "cancelled", "expired"]);

/** The only status that means a run delivered everything it was asked for. */
const FULLY_DELIVERED: RunStatus = "completed";

const RUN_PAGE_SIZE = 1000;
/** Above this the view is knowingly incomplete and the tick declines to publish at all. */
const MAX_SCHEDULED_RUNS_SCANNED = 20_000;

export interface PublishReport {
  considered: number;
  published: number;
  verifications: number;
  held: number;
  skipped: number;
}

export interface BatchGroup {
  workspaceId: string;
  batchId: string;
  /** Every run has settled: nothing further is coming for this batch. */
  settled: boolean;
  /** Runs in the batch, and how many delivered everything they were asked for. */
  totalRuns: number;
  completedRuns: number;
  newestAt: string;
}

/**
 * Groups scheduled runs into batches, recording whether every run has settled and how much of
 * the batch actually delivered.
 *
 * Settlement and completeness are kept apart deliberately. A batch with a run still in flight
 * must never publish, because more answers are coming. A batch that has settled with a failed
 * engine has stopped changing, and its completeness travels with the published figure so the
 * gap is visible rather than silently priced into the number.
 */
export function groupScheduledBatches(
  runs: Array<Pick<RunRow, "workspace_id" | "batch_id" | "kind" | "status" | "created_at">>
): BatchGroup[] {
  const byBatch = new Map<string, Omit<BatchGroup, "batchId">>();
  for (const run of runs) {
    if (run.kind !== "scheduled") continue;
    const settled = SETTLED_STATUSES.has(run.status);
    const delivered = run.status === FULLY_DELIVERED ? 1 : 0;
    const existing = byBatch.get(run.batch_id);
    if (!existing) {
      byBatch.set(run.batch_id, {
        workspaceId: run.workspace_id,
        settled,
        totalRuns: 1,
        completedRuns: delivered,
        newestAt: run.created_at,
      });
      continue;
    }
    // One run still in flight holds the whole batch back, whatever order the runs arrive in.
    existing.settled = existing.settled && settled;
    existing.totalRuns += 1;
    existing.completedRuns += delivered;
    if (run.created_at > existing.newestAt) existing.newestAt = run.created_at;
  }
  return [...byBatch.entries()].map(([batchId, value]) => ({ batchId, ...value }));
}

/**
 * One scheduled reporting cycle, used as the deadline for a verification hold. A hold opened
 * now must be resolved before the next scheduled publication, never left standing.
 */
export function verificationDueAt(now: Date, cadenceDays: number): Date {
  return new Date(now.getTime() + Math.max(1, cadenceDays) * 86_400_000);
}

/**
 * Scheduled runs recently enough to still be worth publishing. Bounded so the tick cannot
 * degrade into a full-table scan as history grows.
 */
export async function loadRecentScheduledRuns(
  now: Date,
  lookbackHours: number,
  deps: PipelineDeps
): Promise<Array<Pick<RunRow, "workspace_id" | "batch_id" | "kind" | "status" | "created_at">>> {
  if (!deps.supabase) return [];
  const since = new Date(now.getTime() - lookbackHours * 3_600_000).toISOString();
  const out: Array<Pick<RunRow, "workspace_id" | "batch_id" | "kind" | "status" | "created_at">> = [];
  // Paged, not capped. A single capped page would cut through the middle of a batch, and the
  // surviving rows could make an in-flight batch look settled and publish a partial one.
  for (let from = 0; from < MAX_SCHEDULED_RUNS_SCANNED; from += RUN_PAGE_SIZE) {
    const { data, error } = await deps.supabase
      .from("visibility_runs")
      .select("workspace_id, batch_id, kind, status, created_at")
      .eq("kind", "scheduled")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .range(from, from + RUN_PAGE_SIZE - 1);
    if (error) return [];
    const page = (data ?? []) as Array<Pick<RunRow, "workspace_id" | "batch_id" | "kind" | "status" | "created_at">>;
    out.push(...page);
    if (page.length < RUN_PAGE_SIZE) return out;
  }
  // The lookback produced more rows than we will scan. Publishing from a knowingly truncated
  // view could mark an in-flight batch settled, so publish nothing this tick instead.
  return [];
}

/**
 * The one batch per workspace that may produce a publication: the newest that has settled and
 * delivered something. A batch still in flight, or one that settled having delivered nothing,
 * is a hold rather than a candidate.
 */
export function newestPublishableBatchPerWorkspace(batches: BatchGroup[]): BatchGroup[] {
  const byWorkspace = new Map<string, BatchGroup>();
  for (const batch of batches) {
    if (!batch.settled || batch.completedRuns === 0) continue;
    const existing = byWorkspace.get(batch.workspaceId);
    if (!existing || batch.newestAt > existing.newestAt) byWorkspace.set(batch.workspaceId, batch);
  }
  return [...byWorkspace.values()];
}

/** True when this workspace already has a published figure for the current reporting interval. */
export function publishedThisCycle(periodEnd: string | null, now: Date, cadenceDays: number): boolean {
  if (!periodEnd) return false;
  const last = new Date(periodEnd).getTime();
  if (!Number.isFinite(last)) return false;
  return now.getTime() - last < Math.max(1, cadenceDays) * 86_400_000;
}

/**
 * Resolves every open verification hold.
 *
 * Rule 5 gives a hold one reporting cycle, so this runs every tick rather than waiting for the
 * deadline: as soon as the checks can be computed, the hold is settled. A hold that passes
 * publishes the candidate in full; one that fails is closed with the collection problem written
 * into it, and the previously verified headline stands.
 */
export async function resolveOpenVerifications(now: Date, deps: PipelineDeps): Promise<{ published: number; explained: number }> {
  const out = { published: 0, explained: 0 };
  const open = await loadDueVerifications(now, deps);
  for (const hold of open) {
    // Verify the frozen candidate interval, regardless of delay or a subsequent plan change.
    const periodStart = new Date(hold.candidate.periodStart);
    const periodEnd = new Date(hold.candidate.periodEnd);
    const windowDays = Math.ceil((periodEnd.getTime() - periodStart.getTime()) / 86_400_000);
    const loaded = await loadV3Samples(hold.workspaceId, windowDays,
      { supabase: deps.supabase, now: () => periodEnd }, periodStart);
    const rebuilt = buildCandidateHeadline({
      workspaceId: hold.workspaceId, rows: loaded.rows, runs: loaded.runs,
      periodStart, periodEnd, batchKey: hold.batchKey, batchComplete: true, observedAt: periodEnd,
    });
    const previous = await loadCurrentHeadline(hold.workspaceId, deps);

    const outcome = runVerificationChecks({
      rows: settledScheduledRows(loaded.rows, loaded.runs),
      batchRunsTotal: hold.batchRunsTotal,
      batchRunsCompleted: hold.batchRunsCompleted,
      previousAnalysedAnswers: previous?.analysedAnswers ?? null,
      candidateAnalysedAnswers: hold.candidate.analysedAnswers,
    });

    const actual = rebuilt.candidate;
    if (!actual || actual.methodologyVersion !== hold.candidate.methodologyVersion
      || actual.analysedAnswers !== hold.candidate.analysedAnswers
      || actual.mentionedAnswers !== hold.candidate.mentionedAnswers
      || Math.abs(actual.visibility - hold.candidate.visibility) > 0.000501
      || (actual.prominence === null) !== (hold.candidate.prominence === null)
      || (actual.prominence !== null && hold.candidate.prominence !== null
        && Math.abs(actual.prominence - hold.candidate.prominence) > 0.000501)) {
      outcome.failed.push({ check: "raw_answers", detail: "The stored candidate no longer matches its reporting-window evidence." });
    }
    const resolution = resolveVerification(hold.candidate, outcome, now.toISOString());
    if (resolution.action === "publish") {
      await publishHeadline(resolution.headline, hold.positionUnavailable, deps, {
        totalRuns: hold.batchRunsTotal,
        completedRuns: hold.batchRunsCompleted,
      });
      await closeVerification(hold.id, "published", "Movement checked and supported by the stored answers.", outcome, now, deps);
      out.published += 1;
      continue;
    }
    await closeVerification(hold.id, "explained", resolution.reason, outcome, now, deps);
    out.explained += 1;
  }
  return out;
}

export async function publishCompletedBatches(
  runs: Array<Pick<RunRow, "workspace_id" | "batch_id" | "kind" | "status" | "created_at">>,
  now: Date,
  deps: PipelineDeps
): Promise<PublishReport> {
  const report: PublishReport = { considered: 0, published: 0, verifications: 0, held: 0, skipped: 0 };
  // One candidate per workspace: the newest batch that has settled with something delivered.
  // Publishing every settled daily batch would write several rows for the same reporting period
  // and advance the prominence smoothing once per day instead of once per interval.
  const batches = newestPublishableBatchPerWorkspace(groupScheduledBatches(runs));

  for (const batch of batches) {
    report.considered += 1;
    // A workspace already waiting on a verification does not open another one.
    const open = await loadOpenVerification(batch.workspaceId, deps);
    if (open && open.batchKey !== batch.batchId) {
      report.skipped += 1;
      continue;
    }

    const roster = await loadWorkspaceRoster(batch.workspaceId, deps);
    const limits = v3LimitsForPlan(roster.plan);
    const windowDays = limits.windowDays;

    const current = await loadCurrentHeadline(batch.workspaceId, deps);
    // The headline updates once per reporting interval, not once per daily batch.
    if (!open && publishedThisCycle(current?.periodEnd ?? null, now, limits.cadenceDays)) {
      report.skipped += 1;
      continue;
    }

    // A version backfill is bounded per tick. Wait for the whole window, rather than publish
    // the first corrected page as though the remaining stored answers did not exist.
    if ((await findStaleAnalyses(batch.workspaceId, windowStartFor(now, windowDays), 1, deps)).length > 0) {
      report.held += 1;
      continue;
    }
    const loaded = await loadV3Samples(batch.workspaceId, windowDays, { supabase: deps.supabase, now: () => now });

    const build = buildCandidateHeadline({
      workspaceId: batch.workspaceId,
      rows: loaded.rows,
      runs: loaded.runs,
      periodStart: windowStartFor(now, windowDays),
      periodEnd: now,
      batchKey: batch.batchId,
      batchComplete: true,
      observedAt: now,
    });
    if (!build.candidate) {
      report.skipped += 1;
      continue;
    }

    const decision = decidePublication(build.candidate, current);

    if (decision.action === "publish") {
      const result = await publishHeadline(decision.headline, build.positionUnavailable, deps, {
        totalRuns: batch.totalRuns,
        completedRuns: batch.completedRuns,
      });
      if (result.written) report.published += 1;
      else report.skipped += 1;
      continue;
    }
    if (decision.action === "verify") {
      const opened = await openVerification(
        {
          candidate: decision.candidate,
          deltaPoints: decision.deltaPoints,
          positionUnavailable: build.positionUnavailable,
          completeness: { totalRuns: batch.totalRuns, completedRuns: batch.completedRuns },
          retainedHeadlineId: current?.id ?? null,
          dueAt: verificationDueAt(now, limits.cadenceDays),
        },
        deps
      );
      if (opened.opened) report.verifications += 1;
      else report.skipped += 1;
      continue;
    }
    report.skipped += 1;
  }

  return report;
}
