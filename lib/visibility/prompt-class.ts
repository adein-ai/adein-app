// Market Visibility (founder call 2026-09-29): every tracked prompt is Discovery, Comparison or
// Branded, and the customer-facing figures blend the three classes 80 / 10 / 10. Pure functions
// only, so the server metrics and the client cards compute from the same code.

export type PromptClass = "discovery" | "comparison" | "branded";

export const PROMPT_CLASSES: readonly PromptClass[] = ["discovery", "comparison", "branded"];

// 80 / 10 / 10 (founder call 2026-09-29, revised from 70 / 15 / 15): Branded and Comparison answers
// name the brand almost every time, so their combined weight sets a floor of about 20 points.
export const PROMPT_CLASS_WEIGHTS: Record<PromptClass, number> = {
  discovery: 0.8,
  comparison: 0.1,
  branded: 0.1,
};

export const PROMPT_CLASS_LABELS: Record<PromptClass, string> = {
  discovery: "Discovery",
  comparison: "Comparison",
  branded: "Branded",
};

/** One value per class; null when the class has nothing to measure. */
export type ClassBreakdown = Record<PromptClass, number | null>;

export function emptyBreakdown(): ClassBreakdown {
  return { discovery: null, comparison: null, branded: null };
}

/**
 * The weighted blend. A class with no value (no prompts of that class, or nothing measurable in
 * it) drops out and the remaining weights are rescaled to sum to 1, so a workspace with no
 * branded prompts is scored on the other two rather than penalised with a zero it never earned.
 * Null when no class has a value.
 */
export function combineByClass(values: ClassBreakdown): number | null {
  const present = PROMPT_CLASSES.filter((cls) => {
    const value = values[cls];
    return value !== null && Number.isFinite(value);
  });
  if (present.length === 0) return null;
  // One class is its own figure, exactly: no floating-point drift from scaling by w / w.
  if (present.length === 1) return values[present[0]];
  let weighted = 0;
  let weightSum = 0;
  for (const cls of present) {
    weighted += (values[cls] as number) * PROMPT_CLASS_WEIGHTS[cls];
    weightSum += PROMPT_CLASS_WEIGHTS[cls];
  }
  return weighted / weightSum;
}

/** Items without a class (legacy samples) are Discovery, so their figures are unchanged. */
export function splitByClass<T>(items: readonly T[], classOf: (item: T) => PromptClass | undefined): Record<PromptClass, T[]> {
  const out: Record<PromptClass, T[]> = { discovery: [], comparison: [], branded: [] };
  for (const item of items) out[classOf(item) ?? "discovery"].push(item);
  return out;
}

/** Compute a metric per class and blend it: `value` is the weighted figure, `byClass` its parts. */
export function weightedByClass<T>(
  items: readonly T[],
  classOf: (item: T) => PromptClass | undefined,
  compute: (items: T[]) => number | null
): { value: number | null; byClass: ClassBreakdown } {
  const groups = splitByClass(items, classOf);
  const byClass: ClassBreakdown = {
    discovery: groups.discovery.length > 0 ? compute(groups.discovery) : null,
    comparison: groups.comparison.length > 0 ? compute(groups.comparison) : null,
    branded: groups.branded.length > 0 ? compute(groups.branded) : null,
  };
  return { value: combineByClass(byClass), byClass };
}

/** Share of items matching `hit`, 0..100; null for an empty set. */
export function rateOf<T>(items: readonly T[], hit: (item: T) => boolean): number | null {
  if (items.length === 0) return null;
  return (items.filter(hit).length / items.length) * 100;
}

/** Mean of the usable (positive, finite) numbers; null when there are none. */
export function meanOf(values: ReadonlyArray<number | null | undefined>): number | null {
  const usable = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0);
  if (usable.length === 0) return null;
  return usable.reduce((sum, v) => sum + v, 0) / usable.length;
}

// ---- prompt limits -----------------------------------------------------------------------------
// At least 50% Discovery, at most 25% Branded, at most 25% Comparison. For 25 prompts: at least 13
// Discovery, at most 6 Branded, at most 6 Comparison.

export type ClassCounts = Record<PromptClass, number>;

export function countByClass(classes: readonly PromptClass[]): ClassCounts {
  const counts: ClassCounts = { discovery: 0, comparison: 0, branded: 0 };
  for (const cls of classes) counts[cls] += 1;
  return counts;
}

export interface PromptMixLimits {
  minDiscovery: number;
  maxComparison: number;
  maxBranded: number;
}

export function promptMixLimits(total: number): PromptMixLimits {
  const n = Math.max(0, Math.floor(total));
  return {
    minDiscovery: Math.ceil(n * 0.5),
    maxComparison: Math.floor(n * 0.25),
    maxBranded: Math.floor(n * 0.25),
  };
}

interface Shortfall {
  discovery: number;
  comparison: number;
  branded: number;
}

function shortfall(counts: ClassCounts): Shortfall {
  const total = counts.discovery + counts.comparison + counts.branded;
  const limits = promptMixLimits(total);
  return {
    discovery: Math.max(0, limits.minDiscovery - counts.discovery),
    comparison: Math.max(0, counts.comparison - limits.maxComparison),
    branded: Math.max(0, counts.branded - limits.maxBranded),
  };
}

function describe(counts: ClassCounts): string {
  const total = counts.discovery + counts.comparison + counts.branded;
  const limits = promptMixLimits(total);
  const gap = shortfall(counts);
  const lines: string[] = [];
  if (gap.discovery > 0) {
    lines.push(`at least ${limits.minDiscovery} of ${total} prompts must be Discovery (you have ${counts.discovery})`);
  }
  if (gap.branded > 0) {
    lines.push(`at most ${limits.maxBranded} of ${total} prompts can be Branded (you have ${counts.branded})`);
  }
  if (gap.comparison > 0) {
    lines.push(`at most ${limits.maxComparison} of ${total} prompts can be Comparison (you have ${counts.comparison})`);
  }
  return `Prompt mix limit: ${lines.join("; ")}.`;
}

/** Error message when the prompt set breaks a limit, otherwise null. */
export function promptMixError(counts: ClassCounts): string | null {
  const gap = shortfall(counts);
  return gap.discovery + gap.comparison + gap.branded > 0 ? describe(counts) : null;
}

/**
 * An edit to an existing prompt set is refused only when it moves the set further from a limit.
 * A set that is already over a limit (a competitor added later can turn a prompt into a
 * comparison) must still accept the edits that bring it back, or it could never be fixed.
 */
export function promptMixChangeError(before: ClassCounts, after: ClassCounts): string | null {
  const was = shortfall(before);
  const now = shortfall(after);
  const worse =
    now.discovery > was.discovery || now.comparison > was.comparison || now.branded > was.branded;
  return worse ? describe(after) : null;
}
