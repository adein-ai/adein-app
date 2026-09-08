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
import { buildCandidateHeadline } from "./headline";
import {
  loadCurrentHeadline,
  loadOpenVerification,
  openVerification,
  publishHeadline,
} from "./headline-store";
import { decidePublication } from "./publication";
import { v3LimitsForPlan } from "./plans";
import { loadV3Samples, windowStartFor } from "./read-model";
import { loadWorkspaceRoster } from "./roster";
import type { RunRow } from "./types";

/** Run statuses that mean the run will produce nothing further. */
const TERMINAL_STATUSES = new Set(["done", "failed", "expired", "no_surface"]);

export interface PublishReport {
  considered: number;
  published: number;
  verifications: number;
  held: number;
  skipped: number;
}

interface BatchGroup {
  workspaceId: string;
  batchId: string;
  complete: boolean;
  newestAt: string;
}

/** Groups scheduled runs into batches and marks the ones with nothing outstanding. */
export function groupScheduledBatches(runs: Array<Pick<RunRow, "workspace_id" | "batch_id" | "kind" | "status" | "created_at">>): BatchGroup[] {
  const byBatch = new Map<string, { workspaceId: string; complete: boolean; newestAt: string }>();
  for (const run of runs) {
    if (run.kind !== "scheduled") continue;
    const existing = byBatch.get(run.batch_id);
    const terminal = TERMINAL_STATUSES.has(run.status);
    if (!existing) {
      byBatch.set(run.batch_id, { workspaceId: run.workspace_id, complete: terminal, newestAt: run.created_at });
      continue;
    }
    // One run still open makes the whole batch incomplete: a partial batch never publishes.
    existing.complete = existing.complete && terminal;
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
  const { data, error } = await deps.supabase
    .from("visibility_runs")
    .select("workspace_id, batch_id, kind, status, created_at")
    .eq("kind", "scheduled")
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(2000);
  if (error) return [];
  return (data ?? []) as Array<Pick<RunRow, "workspace_id" | "batch_id" | "kind" | "status" | "created_at">>;
}

export async function publishCompletedBatches(
  runs: Array<Pick<RunRow, "workspace_id" | "batch_id" | "kind" | "status" | "created_at">>,
  now: Date,
  deps: PipelineDeps
): Promise<PublishReport> {
  const report: PublishReport = { considered: 0, published: 0, verifications: 0, held: 0, skipped: 0 };
  const batches = groupScheduledBatches(runs);

  for (const batch of batches) {
    report.considered += 1;
    if (!batch.complete) {
      report.held += 1;
      continue;
    }

    // A workspace already waiting on a verification does not open another one.
    const open = await loadOpenVerification(batch.workspaceId, deps);
    if (open && open.batchKey !== batch.batchId) {
      report.skipped += 1;
      continue;
    }

    const roster = await loadWorkspaceRoster(batch.workspaceId, deps);
    const limits = v3LimitsForPlan(roster.plan);
    const windowDays = limits.windowDays;
    const loaded = await loadV3Samples(batch.workspaceId, windowDays, { supabase: deps.supabase, now: () => now });

    const build = buildCandidateHeadline({
      workspaceId: batch.workspaceId,
      rows: loaded.rows,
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

    const current = await loadCurrentHeadline(batch.workspaceId, deps);
    const decision = decidePublication(build.candidate, current);

    if (decision.action === "publish") {
      const result = await publishHeadline(decision.headline, build.positionUnavailable, deps);
      if (result.written) report.published += 1;
      else report.skipped += 1;
      continue;
    }
    if (decision.action === "verify") {
      const opened = await openVerification(
        {
          candidate: decision.candidate,
          deltaPoints: decision.deltaPoints,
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
