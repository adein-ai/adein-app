import type { TrackedPlatformId } from "./constants";
import type { ClassBreakdown, PromptClass } from "./prompt-class";

export type ConfidenceTier = "low" | "medium" | "high";

export interface VisibilitySampleInput {
  platform: TrackedPlatformId | string;
  topic: string;
  prompt: string;
  brandMentioned: boolean;
  position: number | null;
  indeterminate: boolean;
  sampledAt: string;
  citedUrls?: string[];
  competitorNames?: string[];
  /**
   * v3 only: each detected competitor's position in the answer text (1 = first brand named, the
   * same scale as `position`). Absent on legacy samples, whose position falls back to list order.
   */
  competitorPositions?: Array<{ name: string; position: number }>;
  /** v3 only: api | browser_collector | api_fallback. Series with different methods never mix. */
  collectionMethod?: string;
  /** v3 only: visibility_raw_answers.id, so a sample can be traced to its verbatim answer. */
  sourceId?: string;
  /** v3 only: analysis sentiment when the brand was mentioned. */
  sentiment?: string | null;
  /** v3 only: Market Visibility class of the prompt. Absent (legacy) reads as Discovery. */
  promptClass?: PromptClass;
}

/** Visibility is the mention rate and nothing else (founder ruling 2026-09-08). */
export interface VisibilityComponents {
  mentionRate: number;
}

export interface VisibilityAggregateResult {
  score: number | null;
  scoreVersion: string;
  components: VisibilityComponents;
  confidence: ConfidenceTier;
  sampleCount: number;
  eligibleCount: number;
  daysOfData: number;
  message: string | null;
  trackedLlmCount: number;
  llmsWithMention: number;
  /** Mention rate per prompt class, 0..100; `score` is their 80 / 10 / 10 blend. */
  byClass: ClassBreakdown;
}

export interface VisibilityAggregateFilters {
  platform?: string;
  topic?: string;
  prompt?: string;
  entityName?: string;
  entityIsBrand?: boolean;
}

export interface VisibilityAggregateOptions {
  windowDays?: number;
  /** Legacy roster ids or v3 engine ids; the coverage denominator is its length. */
  trackedPlatforms?: Array<TrackedPlatformId | string>;
  filters?: VisibilityAggregateFilters;
  now?: Date;
  allowSliceScore?: boolean;
}

export interface ParsedMentionResult {
  mentioned: boolean;
  position: number | null;
  indeterminate: boolean;
  citedWithoutMention: boolean;
  mentionWithoutCitation: boolean;
}
