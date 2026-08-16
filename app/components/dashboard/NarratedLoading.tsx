"use client";

// Narrated loading: a slow AI task reads as trustworthy when it says what
// phase it's in, instead of a bare spinner/"Loading…". Same pattern as the
// onboarding ANALYZE_MILESTONES; adopted product-wide after the ClayHog
// teardown (2026-08-09), their outline generator narrates and it was the
// single best-feeling loading state we studied.
//
// Steps advance on a timer and HOLD on the last step (never loop back —
// looping reads as "stuck"). Phases are generic by design: we narrate the
// kind of work happening, we never claim a specific engine/step we can't
// verify from here.

import { useEffect, useState } from "react";

interface NarratedLineProps {
  steps: readonly string[];
  /** ms per step; tune so the sequence roughly matches the task's real length */
  intervalMs?: number;
  className?: string;
}

export function NarratedLine({
  steps,
  intervalMs = 2400,
  className,
}: NarratedLineProps) {
  const [index, setIndex] = useState(0);
  const key = steps.join("|");

  useEffect(() => {
    setIndex(0);
    const timer = setInterval(
      () => setIndex((prev) => Math.min(prev + 1, steps.length - 1)),
      intervalMs
    );
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, intervalMs]);

  const label = steps[Math.min(index, steps.length - 1)] ?? "";
  return (
    <span className={className} aria-live="polite">
      {label}
    </span>
  );
}
