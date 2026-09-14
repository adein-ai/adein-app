"use client";

/* The result of a manual run, on its own.
   It shares a formula with the published headline and nothing else: its own timestamp, its
   own counts, its own evidence. It never moves the published figure or the smoothing state,
   and the copy says so plainly rather than leaving the customer to work it out. */

import type { V3FreshCheck } from "@/lib/types";
import { formatPercent } from "@/lib/visibility/v3/metrics";
import { FRESH_CHECK_BLURB } from "@/lib/visibility/v3/ui-labels";

export function FreshCheckPanel({ check, engineFilterLabel }: { check: V3FreshCheck; engineFilterLabel?: string }) {
  const when = new Date(check.observedAt);
  return (
    <section className="fc-panel" aria-label="Unpublished fresh check result">
      <div className="fc-head">
        <span className="fc-title">Fresh check result <span className="fc-badge">Unpublished diagnostic</span></span>
        <span className="fc-note">
          {when.toLocaleString("en-GB", { timeZone: "UTC" })} UTC · {check.analysedAnswers} answer
          {check.analysedAnswers === 1 ? "" : "s"}
        </span>
      </div>
      <div className="fc-head">
        <span className="fc-value">{formatPercent(check.visibility)}</span>
        <span className="fc-note">
          {check.mentionedAnswers} of {check.analysedAnswers} analysed answer{check.analysedAnswers === 1 ? "" : "s"} mentioned you
        </span>
      </div>
      <p className="fc-note">This result covers only this check across all engines{engineFilterLabel ? `; it is not filtered to ${engineFilterLabel}` : ""}.</p>
      <p className="fc-note">{FRESH_CHECK_BLURB}</p>
    </section>
  );
}
