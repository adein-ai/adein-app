import {
  WEIGHT_LLM_COVERAGE,
  WEIGHT_MENTION,
  WEIGHT_POSITION,
} from "./constants";
import type { VisibilityComponents } from "./types";

export function harmonicPositionScore(position: number): number {
  if (position <= 0 || !Number.isFinite(position)) return 0;
  return 100 / position;
}

export function computeMentionRate(
  mentionedCount: number,
  eligibleCount: number
): number {
  if (eligibleCount <= 0) return 0;
  return (mentionedCount / eligibleCount) * 100;
}

export function computePositionQuality(positions: number[]): number {
  if (positions.length === 0) return 0;
  const total = positions.reduce(
    (sum, position) => sum + harmonicPositionScore(position),
    0
  );
  return total / positions.length;
}

export function computeLlmCoverage(
  llmsWithMention: number,
  trackedLlmCount: number
): number {
  if (trackedLlmCount <= 0) return 0;
  return (llmsWithMention / trackedLlmCount) * 100;
}

export function computeCompositeScore(components: VisibilityComponents): number {
  const raw =
    components.mentionRate * WEIGHT_MENTION +
    components.positionQuality * WEIGHT_POSITION +
    components.llmCoverage * WEIGHT_LLM_COVERAGE;
  return Number(raw.toFixed(1));
}

export function acmeWorkedExample(): {
  components: VisibilityComponents;
  score: number;
} {
  const components: VisibilityComponents = {
    mentionRate: 75,
    positionQuality: 72,
    llmCoverage: 80,
  };
  return { components, score: computeCompositeScore(components) };
}
