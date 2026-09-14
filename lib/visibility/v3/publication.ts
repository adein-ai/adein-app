// The published rolling headline: what a customer sees as "their number".
//
// Three rules this module exists to enforce, from the 2026-09-08 scan rebuild:
//
//  1. The headline changes only on a complete scheduled batch. A manual fresh check and a
//     half-finished batch never move it, however many times they are run.
//  2. A movement of 10 percentage points or more is verified before it is published. The
//     previous verified result stays on screen, with its timestamp, while that happens.
//     Verification is a check, not a cap: confirmed movement gets published in full.
//  3. No significance language until a real comparison of two estimates exists. Until then a
//     change we cannot stand behind is labelled "Change not yet confirmed", and the exact
//     delta is still available in the details.
//
// The trigger applies to the published rolling headline only, never to a single run or an
// engine tile: those are far noisier by construction and would fire constantly.
import { formatPointsDelta } from "./metrics";

/** Movement, in percentage points, that sends a candidate headline to verification. */
export const VERIFICATION_TRIGGER_POINTS = 10;

/**
 * Two periods are only compared when they rest on a similar amount of evidence. This is a
 * completeness rule about the samples, not a significance test and not a confidence margin:
 * it asks "were these two periods measured alike?", never "is this difference real?".
 * When they were not, the measured value is still shown and the direction is not asserted.
 */
export const COMPARABLE_SAMPLE_TOLERANCE = 0.25;

export type HeadlineState = "published" | "verifying";

export interface PublishedHeadline {
  workspaceId: string;
  /** Reporting window this figure covers. */
  periodStart: string;
  periodEnd: string;
  visibility: number;
  mentionedAnswers: number;
  analysedAnswers: number;
  prominence: number | null;
  smoothedProminence: number | null;
  methodologyVersion: string;
  /** Identity of the completed batch this figure came from. The idempotency key. */
  batchKey: string;
  state: HeadlineState;
  /** When this figure was last verified as publishable. */
  verifiedAt: string;
  /** Exact settled batches and primary answer rows behind this figure (new rows only). */
  cohortBatchIds?: string[] | null;
  cohortAnswerIds?: string[] | null;
}

export interface CandidateHeadline {
  workspaceId: string;
  periodStart: string;
  periodEnd: string;
  visibility: number;
  mentionedAnswers: number;
  analysedAnswers: number;
  prominence: number | null;
  methodologyVersion: string;
  batchKey: string;
  /** True only when every scheduled run in the batch finished. */
  batchComplete: boolean;
  observedAt: string;
  /** Frozen evidence identity carried through a verification hold into publication. */
  cohortBatchIds?: string[];
  cohortAnswerIds?: string[];
}

export type PublicationDecision =
  | { action: "hold"; reason: "batch_incomplete" }
  | { action: "noop"; reason: "already_published" }
  | { action: "noop"; reason: "verification_in_progress" }
  | { action: "publish"; headline: PublishedHeadline; methodologyChanged: boolean }
  | { action: "verify"; deltaPoints: number; retain: PublishedHeadline; candidate: CandidateHeadline };

/**
 * Decides what a completed batch does to the published headline.
 *
 * Idempotent on batchKey: replaying the same completed batch, or refreshing a page, never
 * republishes and never advances the smoothing state.
 */
export function decidePublication(
  candidate: CandidateHeadline,
  previous: PublishedHeadline | null
): PublicationDecision {
  if (!candidate.batchComplete) return { action: "hold", reason: "batch_incomplete" };

  if (previous && previous.batchKey === candidate.batchKey) {
    return previous.state === "verifying"
      ? { action: "noop", reason: "verification_in_progress" }
      : { action: "noop", reason: "already_published" };
  }

  const methodologyChanged = previous !== null && previous.methodologyVersion !== candidate.methodologyVersion;

  // A methodology change makes the two figures incomparable, so there is no delta to verify.
  // The new figure is published and the break is marked instead.
  if (previous && !methodologyChanged) {
    const deltaPoints = candidate.visibility - previous.visibility;
    if (Math.abs(deltaPoints) >= VERIFICATION_TRIGGER_POINTS) {
      return { action: "verify", deltaPoints, retain: previous, candidate };
    }
  }

  return {
    action: "publish",
    methodologyChanged,
    headline: {
      workspaceId: candidate.workspaceId,
      periodStart: candidate.periodStart,
      periodEnd: candidate.periodEnd,
      visibility: candidate.visibility,
      mentionedAnswers: candidate.mentionedAnswers,
      analysedAnswers: candidate.analysedAnswers,
      prominence: candidate.prominence,
      // Smoothing is advanced by the caller, which owns the previous smoothed value.
      smoothedProminence: null,
      methodologyVersion: candidate.methodologyVersion,
      batchKey: candidate.batchKey,
      state: "published",
      verifiedAt: candidate.observedAt,
      cohortBatchIds: candidate.cohortBatchIds,
      cohortAnswerIds: candidate.cohortAnswerIds,
    },
  };
}

export type VerificationCheck =
  | "sample_composition"
  | "batch_completion"
  | "collection_method"
  | "detection"
  | "raw_answers";

export const REQUIRED_VERIFICATION_CHECKS: VerificationCheck[] = [
  "sample_composition",
  "batch_completion",
  "collection_method",
  "detection",
  "raw_answers",
];

export interface VerificationOutcome {
  /** Checks that passed. All five must pass before a triggering movement is published. */
  passed: VerificationCheck[];
  /** Checks that found a defect, with what was found. */
  failed: Array<{ check: VerificationCheck; detail: string }>;
}

export type VerificationResolution =
  | { action: "publish"; headline: PublishedHeadline }
  | { action: "explain"; reason: string; failed: VerificationOutcome["failed"] };

/**
 * Resolves a verification. Must be called within one scheduled reporting cycle of the trigger:
 * a headline may not sit in "Update being verified" indefinitely.
 *
 * A movement supported by genuine answers is published in full. It is never capped, damped or
 * hidden. Only a collection or detection defect blocks it, and then the failure is explained.
 */
export function resolveVerification(
  candidate: CandidateHeadline,
  outcome: VerificationOutcome,
  resolvedAt: string
): VerificationResolution {
  if (outcome.failed.length > 0) {
    return {
      action: "explain",
      reason: "The scheduled batch did not pass verification, so the previous result still stands.",
      failed: outcome.failed,
    };
  }
  const missing = REQUIRED_VERIFICATION_CHECKS.filter((check) => !outcome.passed.includes(check));
  if (missing.length > 0) {
    return {
      action: "explain",
      reason: `Verification is incomplete: ${missing.join(", ")} not checked.`,
      failed: [],
    };
  }
  return {
    action: "publish",
    headline: {
      workspaceId: candidate.workspaceId,
      periodStart: candidate.periodStart,
      periodEnd: candidate.periodEnd,
      visibility: candidate.visibility,
      mentionedAnswers: candidate.mentionedAnswers,
      analysedAnswers: candidate.analysedAnswers,
      prominence: candidate.prominence,
      smoothedProminence: null,
      methodologyVersion: candidate.methodologyVersion,
      batchKey: candidate.batchKey,
      state: "published",
      verifiedAt: resolvedAt,
      cohortBatchIds: candidate.cohortBatchIds,
      cohortAnswerIds: candidate.cohortAnswerIds,
    },
  };
}

// --- change reporting -------------------------------------------------------------------

export interface ChangeReport {
  /** Always present when both endpoints exist, always in percentage points. */
  deltaPoints: number | null;
  /** True only when the two figures are genuinely comparable. */
  confirmed: boolean;
  /** What the dashboard prints next to the headline. */
  label: string;
  /** What the details drawer prints. The exact delta is always reachable here. */
  detail: string;
}

export interface ChangeInputs {
  current: PublishedHeadline;
  previous: PublishedHeadline | null;
  /** True while a newer candidate is being verified. */
  verifying?: boolean;
}

/**
 * Describes the change between two published headlines.
 *
 * Deliberately contains no significance language. "Statistically significant" and "no
 * significant change" are not printed anywhere until a valid comparison of two estimates
 * exists that accounts for the overlapping rolling windows. The previous fixed confidence
 * margins were not statistical intervals and have been removed rather than reused here.
 */
export function describeChange({ current, previous, verifying = false }: ChangeInputs): ChangeReport {
  if (!previous) {
    return {
      deltaPoints: null,
      confirmed: false,
      label: "First published period",
      detail: `${current.analysedAnswers} answers analysed in this period. No earlier period to compare against.`,
    };
  }

  const deltaPoints = current.visibility - previous.visibility;
  const exact = `${formatPointsDelta(deltaPoints)} versus the previous period (${previous.visibility.toFixed(2)}% over ${previous.analysedAnswers} answers, ${current.visibility.toFixed(2)}% over ${current.analysedAnswers} answers).`;

  if (previous.methodologyVersion !== current.methodologyVersion) {
    return {
      deltaPoints,
      confirmed: false,
      label: "Methodology changed",
      detail: `These periods were measured differently and are not directly comparable. ${exact}`,
    };
  }

  if (verifying) {
    return {
      deltaPoints,
      confirmed: false,
      label: "Update being verified",
      detail: `A newer scheduled batch is being checked before it is published. ${exact}`,
    };
  }

  if (current.state === "verifying") {
    return {
      deltaPoints,
      confirmed: false,
      label: "Update being verified",
      detail: exact,
    };
  }

  // Periods built on very different numbers of answers are not compared as a direction. The
  // measured visibility stays on screen and the exact delta stays in the details; only the
  // improvement or decline claim is withheld.
  const larger = Math.max(current.analysedAnswers, previous.analysedAnswers);
  const smaller = Math.min(current.analysedAnswers, previous.analysedAnswers);
  const comparable = larger > 0 && (larger - smaller) / larger <= COMPARABLE_SAMPLE_TOLERANCE;
  if (!comparable) {
    return {
      deltaPoints,
      confirmed: false,
      label: "Change not yet confirmed",
      detail: `These periods were measured on different numbers of answers, so the direction is not asserted. ${exact}`,
    };
  }

  return {
    deltaPoints,
    confirmed: true,
    label: formatPointsDelta(deltaPoints),
    detail: exact,
  };
}

/** Wording for a fresh check, which reports itself and never the rolling headline. */
export const FRESH_CHECK_NOTICE =
  "Fresh check. This run has its own result and does not change your published visibility.";
