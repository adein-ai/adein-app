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
  trackedPlatforms?: TrackedPlatformId[];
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
