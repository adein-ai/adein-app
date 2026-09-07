import type { TrackedPlatformId } from "./constants";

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
  /** v3 only: api | browser_collector | api_fallback. Series with different methods never mix. */
  collectionMethod?: string;
  /** v3 only: visibility_raw_answers.id, so a sample can be traced to its verbatim answer. */
  sourceId?: string;
  /** v3 only: analysis sentiment when the brand was mentioned. */
  sentiment?: string | null;
}

export interface VisibilityComponents {
  mentionRate: number;
  positionQuality: number;
  llmCoverage: number;
}

export interface VisibilityAggregateResult {
  score: number | null;
  scoreVersion: string;
  components: VisibilityComponents;
  confidence: ConfidenceTier;
  confidenceMargin: number | null;
  sampleCount: number;
  eligibleCount: number;
  daysOfData: number;
  message: string | null;
  trackedLlmCount: number;
  llmsWithMention: number;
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
