// Turning stored answers into a publishable headline.
//
// The unit that gets published is the rolling reporting window (28 days on Standard, 14 on
// Pro), recomputed when a scheduled batch completes. The completing batch supplies the
// identity, so one completed batch produces at most one publication.
//
// What never enters it: fresh checks, onboarding runs, canary and shadow rows, indeterminate
// answers, and secondary collection-method series. Branded prompts count (2026-09-29).
import { METHODOLOGY_VERSION, feedsPublishedHeadline, type EngineId } from "./constants";
import { computeProminence, computeVisibility, smoothProminence, type AnswerObservation } from "./metrics";
import type { V3ActiveBatch, V3EngineTile, V3PublishedPoint } from "@/lib/types";
import type { CandidateHeadline } from "./publication";
import { analysisIndeterminate, isObservedRow, isOpenRunStatus, splitSeries, type V3ReadRow } from "./read-model";
import { promptClassFromFlag } from "./prompt-classifier";

/**
 * Every stored row (any status) of the settled scheduled batches, the batches a published
 * headline may be computed from. The reporting scope shows these rows on every surface.
 */
export function settledScheduledBatchRows(
  rows: V3ReadRow[],
  runs: Array<Pick<V3ReadRow["run"], "batch_id" | "kind" | "status">> = rows.map((row) => row.run)
): V3ReadRow[] {
  // Only scheduled runs. A fresh check reports itself and never the rolling figure.
  const settled = new Set(["completed", "partial", "failed", "cancelled", "expired"]);
  const blocked = new Set(runs.filter((run) => feedsPublishedHeadline(run.kind) && !settled.has(run.status)).map((run) => run.batch_id));
  return rows.filter((row) => feedsPublishedHeadline(row.run.kind)
    && settled.has(row.run.status) && !blocked.has(row.run.batch_id));
}

/** Rows a published headline may be computed from. */
export function settledScheduledRows(
  rows: V3ReadRow[],
  runs: Array<Pick<V3ReadRow["run"], "batch_id" | "kind" | "status">> = rows.map((row) => row.run)
): V3ReadRow[] {
  return settledScheduledBatchRows(rows, runs).filter(isObservedRow);
}

export function headlineEligibleRows(
  rows: V3ReadRow[],
  runs?: Array<Pick<V3ReadRow["run"], "batch_id" | "kind" | "status">>
): V3ReadRow[] {
  const observed = settledScheduledRows(rows, runs);
  // One collection method per engine, so an API fallback series is never merged into the
  // collector trend and cannot silently change the headline's instrument mid-window.
  return splitSeries(observed).primary;
}

/**
 * One analysed answer as the metrics see it.
 *
 * An indeterminate answer ("I don't know") is not an observation of absence and is dropped
 * from the denominator. A no_surface row is a real observation that the surface did not
 * appear, so it counts as analysed and unmentioned.
 */
export function toObservations(rows: V3ReadRow[]): AnswerObservation[] {
  const observations: AnswerObservation[] = [];
  for (const row of rows) {
    const noSurface = row.raw.status === "no_surface";
    if (!noSurface && analysisIndeterminate(row.analysis)) continue;
    if (!noSurface && !row.analysis) continue;
    const mentioned = noSurface ? false : Boolean(row.analysis?.brand_mentioned);
    observations.push({
      mentioned,
      position: mentioned ? row.analysis?.brand_position ?? null : null,
      branded: Boolean(row.raw.is_branded),
      promptClass: promptClassFromFlag(row.raw.is_branded, row.raw.prompt_text),
    });
  }
  return observations;
}

export interface CandidateInput {
  workspaceId: string;
  rows: V3ReadRow[];
  /** Full run inventory includes queued siblings with no answer yet. */
  runs?: Array<Pick<V3ReadRow["run"], "batch_id" | "kind" | "status">>;
  periodStart: Date;
  periodEnd: Date;
  /** batch_id of the scheduled batch whose completion triggered this publication. */
  batchKey: string;
  /** True only when every run in that batch reached a terminal delivered state. */
  batchComplete: boolean;
  observedAt: Date;
}

export interface CandidateBuild {
  candidate: CandidateHeadline | null;
  /** Why no candidate could be built, when that is the case. */
  reason: "no_analysed_answers" | null;
  positionUnavailable: number;
}

/**
 * Builds the candidate figure for the window. Returns no candidate when the window holds no
 * analysed discovery answers: a new account has a reporting window but not yet the history to
 * fill it, and that must read as "not measured", never as 0%.
 */
export function buildCandidateHeadline(input: CandidateInput): CandidateBuild {
  const eligible = headlineEligibleRows(input.rows, input.runs);
  const observations = toObservations(eligible);
  const visibility = computeVisibility(observations);
  const prominence = computeProminence(observations);

  if (visibility.visibility === null) {
    return { candidate: null, reason: "no_analysed_answers", positionUnavailable: prominence.positionUnavailable };
  }

  return {
    reason: null,
    positionUnavailable: prominence.positionUnavailable,
    candidate: {
      workspaceId: input.workspaceId,
      periodStart: input.periodStart.toISOString(),
      periodEnd: input.periodEnd.toISOString(),
      visibility: visibility.visibility,
      mentionedAnswers: visibility.mentionedAnswers,
      analysedAnswers: visibility.analysedAnswers,
      prominence: prominence.prominence,
      methodologyVersion: METHODOLOGY_VERSION,
      batchKey: input.batchKey,
      batchComplete: input.batchComplete,
      observedAt: input.observedAt.toISOString(),
      cohortBatchIds: [...new Set(settledScheduledBatchRows(input.rows, input.runs).map((row) => row.run.batch_id))],
      cohortAnswerIds: eligible.map((row) => row.raw.id),
    },
  };
}

/** The result of one manual fresh check, reported on its own and never aggregated. */
export interface FreshCheckResult {
  runKind: "on_demand";
  observedAt: string;
  visibility: number | null;
  mentionedAnswers: number;
  analysedAnswers: number;
  prominence: number | null;
  positionUnavailable: number;
}

/**
 * Scores the most recent fresh check: one run batch, not every manual run in the window.
 *
 * Pooling four separate checks into one figure and stamping it with the current time would make
 * "Latest scan" neither latest nor a scan, and would hand the customer a timestamp that belongs
 * to no observation. The batch's own newest answer supplies the timestamp.
 */
export function buildFreshCheck(rows: V3ReadRow[]): FreshCheckResult | null {
  const manual = rows.filter((row) => row.run.kind === "on_demand").filter(isObservedRow);
  if (manual.length === 0) return null;

  // Newest batch wins. Batch, not run, so a check that fanned out across four engines stays one
  // result rather than four.
  let newestBatch: string | null = null;
  let newestAt = "";
  for (const row of manual) {
    if (row.raw.generated_at > newestAt) {
      newestAt = row.raw.generated_at;
      newestBatch = row.run.batch_id;
    }
  }
  const batchRows = manual.filter((row) => row.run.batch_id === newestBatch);
  const observations = toObservations(splitSeries(batchRows).primary);
  const visibility = computeVisibility(observations);
  const prominence = computeProminence(observations);
  return {
    runKind: "on_demand",
    // The check's own time, taken from its newest stored answer.
    observedAt: newestAt,
    visibility: visibility.visibility,
    mentionedAnswers: visibility.mentionedAnswers,
    analysedAnswers: visibility.analysedAnswers,
    prominence: prominence.prominence,
    positionUnavailable: prominence.positionUnavailable,
  };
}

// ---- dry run: every scan is its own point -----------------------------------------------------
// Founder call 2026-09-14, dry-run workspaces only: the visibility number follows the newest scan
// (fresh check, onboarding or scheduled) and the trend shows one point per scan. Real customers keep
// the published rolling headline above; nothing here is written or published.
const RUN_SERIES_KINDS = new Set<string>(["scheduled", "on_demand", "onboarding"]);

function scanBatches(rows: V3ReadRow[]): Map<string, V3ReadRow[]> {
  const out = new Map<string, V3ReadRow[]>();
  for (const row of rows) {
    if (!RUN_SERIES_KINDS.has(row.run.kind) || !isObservedRow(row)) continue;
    const list = out.get(row.run.batch_id) ?? [];
    list.push(row);
    out.set(row.run.batch_id, list);
  }
  return out;
}

/**
 * One point per scan, oldest first. A scan with no analysed answer has no point. When
 * the run inventory is passed, a scan with any run still open is left out: only completed scans
 * are reported, so a half-landed batch never becomes "the latest scan".
 */
export function buildRunSeries(
  rows: V3ReadRow[],
  runs: Array<Pick<V3ReadRow["run"], "batch_id" | "status">> = []
): V3PublishedPoint[] {
  const open = new Set(runs.filter((run) => isOpenRunStatus(run.status)).map((run) => run.batch_id));
  const points: V3PublishedPoint[] = [];
  for (const [batchId, batchRows] of scanBatches(rows)) {
    if (open.has(batchId)) continue;
    const observations = toObservations(splitSeries(batchRows).primary);
    const visibility = computeVisibility(observations);
    if (visibility.visibility === null) continue;
    const prominence = computeProminence(observations);
    const times = batchRows.map((row) => row.raw.generated_at).sort();
    const end = times[times.length - 1];
    points.push({
      periodStart: times[0],
      periodEnd: end,
      visibility: visibility.visibility,
      mentionedAnswers: visibility.mentionedAnswers,
      analysedAnswers: visibility.analysedAnswers,
      prominence: prominence.prominence,
      smoothedProminence: null,
      positionUnavailable: prominence.positionUnavailable,
      methodologyVersion: METHODOLOGY_VERSION,
      batchKey: batchId,
      verifiedAt: end,
      byClass: visibility.byClass,
    });
  }
  points.sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
  let smoothed: number | null = null;
  for (const point of points) {
    if (point.prominence === null) continue;
    smoothed = smoothProminence(point.prominence, smoothed);
    point.smoothedProminence = smoothed;
  }
  return points;
}

/** Every stored row (any status) of one scan batch, of the kinds the run series reads. */
export function scanBatchRows(rows: V3ReadRow[], batchId: string): V3ReadRow[] {
  return rows.filter((row) => row.run.batch_id === batchId && RUN_SERIES_KINDS.has(row.run.kind));
}

/** One engine's visibility within one scan; null when that engine produced nothing usable in it. */
export function scanEngineVisibility(rows: V3ReadRow[], batchId: string, engine: string): number | null {
  const batchRows = rows.filter((row) => row.run.batch_id === batchId && row.raw.engine === engine && isObservedRow(row));
  return computeVisibility(toObservations(splitSeries(batchRows).primary)).visibility;
}

/**
 * While a scan is still running, engines that already finished in it show their new result on the
 * tile at once; engines still running keep the previous scan's figure and say they are updating.
 * The headline cards are untouched: they only move when the whole scan is complete, so a partial
 * scan can never be read as the brand's visibility. Callers apply this only where the tiles follow
 * the newest scan anyway (dry-run workspaces) or where nothing has been reported yet (onboarding).
 */
export function applyLiveEngineResults(
  tiles: V3EngineTile[],
  batch: V3ActiveBatch | null,
  rows: V3ReadRow[]
): V3EngineTile[] {
  // Only a scan somebody asked for (Run Now, first scan). A scheduled day-slice covers a few prompts
  // and would put a thin figure on the card under "Updated in this scan".
  if (!batch || batch.settled || (batch.kind !== "on_demand" && batch.kind !== "onboarding")) return tiles;
  const runsByEngine = new Map<string, V3ActiveBatch["runs"]>();
  for (const run of batch.runs) runsByEngine.set(run.engine, [...(runsByEngine.get(run.engine) ?? []), run]);
  if (!tiles.some((tile) => runsByEngine.has(tile.engine))) return tiles;
  return tiles.map((tile) => {
    const runs = runsByEngine.get(tile.engine);
    if (!runs) return tile;
    if (runs.some((run) => isOpenRunStatus(run.status))) return { ...tile, liveState: "updating" };
    const engineRows = rows.filter((row) => row.run.batch_id === batch.batchId && row.raw.engine === tile.engine && isObservedRow(row));
    const result = computeVisibility(toObservations(splitSeries(engineRows).primary));
    // Finished without a usable answer: keep the previous figure rather than print a new zero, and say so.
    if (result.visibility === null) return { ...tile, liveState: "no_result" };
    const method = splitSeries(engineRows).byEngine.get(tile.engine as EngineId)?.primaryMethod ?? null;
    const latest = engineRows.reduce<string | null>((max, row) => (max === null || row.raw.generated_at > max ? row.raw.generated_at : max), null);
    return {
      ...tile,
      status: "active",
      method: method ?? tile.method,
      score: result.visibility,
      mentionRate: result.visibility / 100,
      byClass: result.byClass,
      sampleCount: result.analysedAnswers,
      lastObservedAt: latest ?? tile.lastObservedAt,
      liveState: "updated",
    };
  });
}
