// Turning stored answers into a publishable headline.
//
// The unit that gets published is the rolling reporting window (28 days on Standard, 14 on
// Pro), recomputed when a scheduled batch completes. The completing batch supplies the
// identity, so one completed batch produces at most one publication.
//
// What never enters it: fresh checks, onboarding runs, canary and shadow rows, branded
// prompts, indeterminate answers, and secondary collection-method series.
import { METHODOLOGY_VERSION, feedsPublishedHeadline } from "./constants";
import { computeProminence, computeVisibility, type AnswerObservation } from "./metrics";
import type { CandidateHeadline } from "./publication";
import { analysisIndeterminate, isObservedRow, splitSeries, type V3ReadRow } from "./read-model";

/** Rows a published headline may be computed from. */
export function headlineEligibleRows(rows: V3ReadRow[]): V3ReadRow[] {
  // Only scheduled runs. A fresh check reports itself and never the rolling figure.
  const scheduled = rows.filter((row) => feedsPublishedHeadline(row.run.kind));
  const observed = scheduled.filter(isObservedRow);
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
    });
  }
  return observations;
}

export interface CandidateInput {
  workspaceId: string;
  rows: V3ReadRow[];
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
  const eligible = headlineEligibleRows(input.rows);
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
 * Scores a single fresh check. Deliberately a separate function from the headline path: these
 * numbers share a formula with the headline but never share its storage, its smoothing state
 * or its change indicator.
 */
export function buildFreshCheck(rows: V3ReadRow[], observedAt: Date): FreshCheckResult {
  const observed = rows.filter((row) => row.run.kind === "on_demand").filter(isObservedRow);
  const observations = toObservations(splitSeries(observed).primary);
  const visibility = computeVisibility(observations);
  const prominence = computeProminence(observations);
  return {
    runKind: "on_demand",
    observedAt: observedAt.toISOString(),
    visibility: visibility.visibility,
    mentionedAnswers: visibility.mentionedAnswers,
    analysedAnswers: visibility.analysedAnswers,
    prominence: prominence.prominence,
    positionUnavailable: prominence.positionUnavailable,
  };
}
