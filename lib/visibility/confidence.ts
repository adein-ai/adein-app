import {
  CONFIDENCE_HIGH_MARGIN,
  CONFIDENCE_LOW_MAX_DAYS,
  CONFIDENCE_MEDIUM_MARGIN,
  CONFIDENCE_MEDIUM_MAX_DAYS,
} from "./constants";
import type { ConfidenceTier } from "./types";

export function countDistinctDays(
  sampledAtValues: string[],
  now: Date = new Date()
): number {
  const windowStart = new Date(now);
  windowStart.setUTCDate(windowStart.getUTCDate() - 30);

  const days = new Set<string>();
  for (const iso of sampledAtValues) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) continue;
    if (d < windowStart) continue;
    days.add(d.toISOString().slice(0, 10));
  }
  return days.size;
}

export function computeConfidence(
  daysOfData: number,
  sampleCount: number
): { tier: ConfidenceTier; margin: number | null; message: string | null } {
  if (sampleCount === 0) {
    return {
      tier: "low",
      margin: null,
      message: "Collecting baseline...",
    };
  }

  if (daysOfData <= CONFIDENCE_LOW_MAX_DAYS && sampleCount < 5) {
    return {
      tier: "low",
      margin: null,
      message: "Collecting baseline...",
    };
  }

  if (daysOfData <= CONFIDENCE_MEDIUM_MAX_DAYS) {
    return {
      tier: "medium",
      margin: CONFIDENCE_MEDIUM_MARGIN,
      message: null,
    };
  }

  return {
    tier: "high",
    margin: CONFIDENCE_HIGH_MARGIN,
    message: null,
  };
}

export function formatDeltaDisplay(delta: number): {
  value: number | null;
  label: "up" | "down" | "flat";
} {
  const abs = Math.abs(delta);
  if (abs < 5) {
    return { value: null, label: "flat" };
  }
  return { value: Number(delta.toFixed(1)), label: delta >= 0 ? "up" : "down" };
}
