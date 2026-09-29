// Visibility and prominence, v3.
//
// Replaces the 0.5/0.3/0.2 composite. That composite had a genuine inversion (position
// quality was averaged over mentioned answers only, so gaining a mention could lower the
// score) and a 32-point single-answer cliff, both verified against real data on 2026-09-08.
//
// Two separate numbers now, never blended:
//   Visibility  = how often the brand appears at all.
//   Prominence  = how early it appears when it does.
//
// Both are reported to two decimal places. That is a presentation choice for a stable-looking
// number, not a claim of precision: at ~360 answers the smallest possible move is 0.28 points,
// so the second decimal cannot change on its own. Sample counts travel with every figure.
import { rateOf, weightedByClass, type ClassBreakdown, type PromptClass } from "../prompt-class";

/** One analysed answer, already filtered to the reporting window and the selected prompts. */
export interface AnswerObservation {
  mentioned: boolean;
  /**
   * Mention order within the answer. null means the brand was mentioned but no position could
   * be determined, which is NOT the same as absence and must never be silently scored as one.
   */
  position: number | null;
  /** Informational only: branded prompts count in visibility like every other prompt (2026-09-29). */
  branded: boolean;
  /** Market Visibility class; absent reads as Discovery. */
  promptClass?: PromptClass;
}

export interface VisibilityResult {
  /** Market Visibility: each class's mention rate blended 80 / 10 / 10; null when nothing was analysed. */
  visibility: number | null;
  mentionedAnswers: number;
  analysedAnswers: number;
  /** Mention rate per prompt class, 0..100. */
  byClass: ClassBreakdown;
}

export interface ProminenceResult {
  /** 100 x sum(1/position) / analysedAnswers, or null when nothing usable was analysed. */
  prominence: number | null;
  analysedAnswers: number;
  mentionedAnswers: number;
  /**
   * Answers where the brand was mentioned but its position is unknown. These are excluded from
   * the prominence denominator rather than counted as zero, and the count is surfaced so the
   * dashboard can say the index is computed over fewer answers than visibility.
   */
  positionUnavailable: number;
  /** False when any mention had no determinable position. */
  complete: boolean;
}

/** Every tracked prompt counts, branded included (founder call 2026-09-29, matches Peec / Profound). */
export function discoveryAnswers(answers: AnswerObservation[]): AnswerObservation[] {
  return answers;
}

export function computeVisibility(answers: AnswerObservation[]): VisibilityResult {
  const scope = discoveryAnswers(answers);
  const analysedAnswers = scope.length;
  const mentionedAnswers = scope.filter((a) => a.mentioned).length;
  const weighted = weightedByClass(scope, (a) => a.promptClass, (group) => rateOf(group, (a) => a.mentioned));
  if (analysedAnswers === 0) {
    return { visibility: null, mentionedAnswers: 0, analysedAnswers: 0, byClass: weighted.byClass };
  }
  return {
    visibility: weighted.value,
    mentionedAnswers,
    analysedAnswers,
    byClass: weighted.byClass,
  };
}

/**
 * Position-weighted prominence. An earlier mention is worth more: position 1 contributes 1,
 * position 2 contributes 0.5, and so on. An absent brand contributes zero and stays in the
 * denominator, which is what makes the index monotonic: gaining a mention always helps and
 * ranking higher always helps. This is the property the old positionQuality lacked.
 */
export function computeProminence(answers: AnswerObservation[]): ProminenceResult {
  const scope = discoveryAnswers(answers);
  const mentionedAnswers = scope.filter((a) => a.mentioned).length;
  const positionUnavailable = scope.filter((a) => a.mentioned && !isUsablePosition(a.position)).length;
  // Answers whose position is unknown are removed from both sides rather than scored as absent.
  const usable = scope.filter((a) => !a.mentioned || isUsablePosition(a.position));
  const analysedAnswers = usable.length;
  if (analysedAnswers === 0) {
    return {
      prominence: null,
      analysedAnswers: 0,
      mentionedAnswers,
      positionUnavailable,
      complete: positionUnavailable === 0,
    };
  }
  const weighted = usable.reduce(
    (sum, a) => (a.mentioned && isUsablePosition(a.position) ? sum + 1 / (a.position as number) : sum),
    0
  );
  return {
    prominence: (100 * weighted) / analysedAnswers,
    analysedAnswers,
    mentionedAnswers,
    positionUnavailable,
    complete: positionUnavailable === 0,
  };
}

function isUsablePosition(position: number | null): boolean {
  return typeof position === "number" && Number.isFinite(position) && position >= 1;
}

/**
 * Exponential smoothing, applied to the prominence trend only and never to visibility.
 *
 * `0.3` is a starting parameter chosen for a roughly three-publication response, not a proven
 * optimum: it has not been fitted against our own series. Revisit it once the validation test
 * has produced comparable rounds.
 *
 * This is NOT a 28-day rolling average and must never be labelled as one. It is a weighted
 * carry-forward of every previous published value.
 */
export const PROMINENCE_SMOOTHING_ALPHA = 0.3;

export function smoothProminence(
  latestProminence: number,
  previousSmoothed: number | null,
  alpha: number = PROMINENCE_SMOOTHING_ALPHA
): number {
  if (previousSmoothed === null) return latestProminence;
  return alpha * latestProminence + (1 - alpha) * previousSmoothed;
}

// --- presentation -----------------------------------------------------------------------

/** Two decimal places, e.g. "54.32%". Null renders as an em-free placeholder, never "0%". */
export function formatPercent(value: number | null, placeholder = "Not measured"): string {
  if (value === null || !Number.isFinite(value)) return placeholder;
  return `${value.toFixed(2)}%`;
}

/** Two decimal places, unitless index, e.g. "23.72". */
export function formatIndex(value: number | null, placeholder = "Not measured"): string {
  if (value === null || !Number.isFinite(value)) return placeholder;
  return value.toFixed(2);
}

/**
 * Deltas are always in percentage points, never as a relative percentage change, unless a
 * caller explicitly labels otherwise. "+2.30 pts" is unambiguous; "+12% better" is not.
 */
export function formatPointsDelta(delta: number | null, placeholder = "Not measured"): string {
  if (delta === null || !Number.isFinite(delta)) return placeholder;
  // Round before choosing the sign, so a delta of -0.001 prints "0.00 pts", not "-0.00 pts".
  const rounded = Number(delta.toFixed(2));
  const sign = rounded > 0 ? "+" : rounded < 0 ? "-" : "";
  return `${sign}${Math.abs(rounded).toFixed(2)} pts`;
}

/**
 * A prominence change is not a percentage-point change: prominence is an index, not a share of
 * anything. It gets its own unit so the two are never confused on one card.
 */
export function formatProminenceDelta(delta: number | null, placeholder = "Not measured"): string {
  if (delta === null || !Number.isFinite(delta)) return placeholder;
  const rounded = Number(delta.toFixed(2));
  const sign = rounded > 0 ? "+" : rounded < 0 ? "-" : "";
  return `${sign}${Math.abs(rounded).toFixed(2)} prominence points`;
}
