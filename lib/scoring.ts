import type { PromptResult } from "./types";
import { activeScoreVersion } from "./visibility/config";

/**
 * Per-answer visibility, on the same scale as the headline: 100 when the answer mentions the
 * brand, 0 when it does not. Averaging it over answers gives exactly the mention rate
 * (mentioned answers / analysed answers x 100), so a prompt's or a topic's number is the same
 * formula as the headline. The old blend (45-point mention base + rank + sentiment) was removed
 * on 2026-09-14; rank and sentiment are shown beside the answer, never folded into the number.
 */
export function computePromptScore(result: PromptResult): number {
  return result.mentioned ? 100 : 0;
}

export { activeScoreVersion };
