import type { V3DashboardExtras, V3PublishedChange, VisibilityDelta } from "@/lib/types";
import { periodLine, sampleLineFor, sampleSentence } from "./ui-labels";

/** Directional UI claims are earned only by the published comparison. */
export function publishedDeltaDisplay(change: V3PublishedChange | undefined): VisibilityDelta {
  const value = change?.confirmed ? change.deltaPoints : null;
  return { value, label: value === null || value === 0 ? "flat" : value > 0 ? "up" : "down" };
}

/** Explain the frozen publication, or the current engine/window when it owns the number. */
export function headlineSampleCaption(v3: V3DashboardExtras): string {
  const published = v3.headlineIsPublished && !v3.engineFilter ? v3.publishedSeries?.at(-1) : null;
  if (published) return `Published: ${periodLine(published.periodStart, published.periodEnd, published.analysedAnswers)}`;
  const sample = sampleLineFor(v3);
  return sampleSentence(sample.sampleCount, sample.engineCount, v3.windowDays);
}
