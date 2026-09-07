import type { PromptResult } from "./types";
import { activeScoreVersion } from "./visibility/config";

/**
 * Per-prompt score, 0-100 (UI_Fixes B2, smoother than the old 0/50/100·harmonic).
 * Blend: being mentioned earns a 45-point base; rank adds up to 35
 * (35/position, #1=35, #2=17.5, unknown rank a conservative 10);
 * sentiment adds 20 (positive) / 10 (neutral) / 0 (negative).
 * Examples: #1 positive=100 · #1 neutral=90 · #2 neutral=73 · unranked
 * neutral=65 · #1 negative=80 · not mentioned=0.
 */
export function computePromptScore(result: PromptResult): number {
  if (!result.mentioned) return 0;
  const positionTerm =
    result.position !== null && result.position > 0
      ? 35 / result.position
      : 10;
  const sentimentTerm =
    result.sentiment === "positive" ? 20 : result.sentiment === "negative" ? 0 : 10;
  return Math.min(100, Math.round(45 + positionTerm + sentimentTerm));
}

export { activeScoreVersion };
