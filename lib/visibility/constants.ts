export const SCORE_VERSION_V1 = "v1_legacy" as const;
// Bumped from "v2_visibility": the LLM-coverage denominator now counts only
// wired engines (2, not 5), so every score computed after this point is on a
// different scale and must never be compared against older rows.
export const SCORE_VERSION_V2 = "v2_1_visibility" as const;

export const WEIGHT_MENTION = 0.5;
export const WEIGHT_POSITION = 0.3;
export const WEIGHT_LLM_COVERAGE = 0.2;

export const INDETERMINATE_MIN_LENGTH = 50;

export const INDETERMINATE_PHRASES = [
  "i don't know",
  "i do not know",
  "i cannot",
  "i can't",
  "no information",
  "don't have current",
  "do not have current",
  "unable to provide",
  "cannot provide",
] as const;

export const CONFIDENCE_LOW_MAX_DAYS = 2;
export const CONFIDENCE_MEDIUM_MAX_DAYS = 6;
// CONFIDENCE_MEDIUM_MARGIN and CONFIDENCE_HIGH_MARGIN were removed on 2026-09-08. They were
// fixed constants presented as measurement margins, which they never were.

export const DELTA_DISPLAY_THRESHOLD = 5;
export const MATRIX_MIN_DAYS = 5;
export const COMPETITOR_COLD_START_DAYS = 3;

export const SAMPLES_PER_DAY_DEFAULT = 2;
export const SAMPLES_WARMUP_DAYS = 2;
export const SAMPLES_WARMUP_COUNT = 3;

export const SAMPLE_SLOTS = ["morning", "evening"] as const;
export type SampleSlot = (typeof SAMPLE_SLOTS)[number];

export const TRACKED_PLATFORMS = [
  "chatgpt",
  "perplexity",
  "gemini",
  "claude",
  "copilot",
] as const;

export type TrackedPlatformId = (typeof TRACKED_PLATFORMS)[number];
