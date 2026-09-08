"use client";

/* Visibility and Prominence, toggled.
   Each metric carries its own history, its own value and its own change indicator: switching
   the toggle switches the whole card, never just the line, so a Prominence chart can never be
   read against a Visibility delta. Points are published periods, not days, so the line moves
   only when something was actually published. */

import type { V3PublishedPoint } from "@/lib/types";
import { formatIndex, formatPercent, formatPointsDelta } from "@/lib/visibility/v3/metrics";
import {
  METHODOLOGY_BREAK_NOTE,
  METRIC_COPY,
  SMOOTHED_PROMINENCE_LABEL,
  SMOOTHED_PROMINENCE_NOTE,
  periodLine,
  type MetricKey,
} from "@/lib/visibility/v3/ui-labels";
import { useState } from "react";

interface MetricTrendCardProps {
  points: V3PublishedPoint[];
  /** Set when the newest scheduled batch is being checked before publication. */
  verifying?: boolean;
  changeLabel?: string;
  changeDetail?: string;
  changeConfirmed?: boolean;
}

const VIEW_W = 640;
const VIEW_H = 180;
const PAD_X = 12;
const PAD_Y = 16;

interface Series {
  values: Array<number | null>;
  max: number;
}

function seriesFor(points: V3PublishedPoint[], metric: MetricKey, smoothed: boolean): Series {
  const values = points.map((p) => {
    if (metric === "visibility") return p.visibility;
    return smoothed ? p.smoothedProminence : p.prominence;
  });
  const present = values.filter((v): v is number => typeof v === "number");
  // Visibility is a percentage and always scales 0..100 so periods stay comparable by eye.
  // Prominence has no ceiling of 100 in practice, so it scales to its own maximum.
  const max = metric === "visibility" ? 100 : Math.max(10, ...present) * 1.15;
  return { values, max };
}

function pathFor(series: Series): string {
  const n = series.values.length;
  if (n === 0) return "";
  const stepX = n === 1 ? 0 : (VIEW_W - PAD_X * 2) / (n - 1);
  const parts: string[] = [];
  let open = false;
  series.values.forEach((value, i) => {
    if (value === null) {
      // A period with no value breaks the line rather than being drawn as a zero.
      open = false;
      return;
    }
    const x = PAD_X + stepX * i;
    const y = VIEW_H - PAD_Y - (value / series.max) * (VIEW_H - PAD_Y * 2);
    parts.push(`${open ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`);
    open = true;
  });
  return parts.join(" ");
}

export function MetricTrendCard({
  points,
  verifying = false,
  changeLabel,
  changeDetail,
  changeConfirmed = false,
}: MetricTrendCardProps) {
  const [metric, setMetric] = useState<MetricKey>("visibility");
  const [showSmoothed, setShowSmoothed] = useState(true);
  const [showDetail, setShowDetail] = useState(false);

  const copy = METRIC_COPY[metric];
  const latest = points.length > 0 ? points[points.length - 1] : null;
  const previous = points.length > 1 ? points[points.length - 2] : null;

  const currentValue =
    latest === null ? null : metric === "visibility" ? latest.visibility : latest.prominence;
  const previousValue =
    previous === null ? null : metric === "visibility" ? previous.visibility : previous.prominence;

  // Every metric computes its own delta from its own history. Nothing is shared across the toggle.
  const delta =
    typeof currentValue === "number" && typeof previousValue === "number" ? currentValue - previousValue : null;

  const smoothingAvailable = metric === "prominence";
  const raw = seriesFor(points, metric, false);
  const smoothed = seriesFor(points, metric, true);
  const methodologyBreak = points.some(
    (p, i) => i > 0 && p.methodologyVersion !== points[i - 1].methodologyVersion
  );

  const formatValue = (value: number | null) =>
    metric === "visibility" ? formatPercent(value) : formatIndex(value);

  return (
    <div className="ov8-card mtc-card">
      <div className="ov8-card-head">
        <div>
          <div className="ov8-eyebrow">
            <span className="ov8-eyebrow-dot" style={{ background: "var(--dv-rank)" }} />
            {copy.label}
          </div>
          <div className="ov8-card-hint">{copy.blurb}</div>
        </div>
        <div className="mtc-toggle" role="tablist" aria-label="Choose a metric">
          {(Object.keys(METRIC_COPY) as MetricKey[]).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={metric === key}
              className={`mtc-toggle-btn${metric === key ? " is-on" : ""}`}
              onClick={() => setMetric(key)}
            >
              {METRIC_COPY[key].label}
            </button>
          ))}
        </div>
      </div>

      {points.length === 0 ? (
        <p className="ov8-collecting">
          Nothing published yet. Your first {copy.label.toLowerCase()} figure appears after a complete scheduled batch.
        </p>
      ) : (
        <>
          <div className="mtc-value-row">
            <span className={`mtc-value${currentValue === null ? " is-empty" : ""}`}>{formatValue(currentValue)}</span>
            <span className={`mtc-delta${changeConfirmed ? "" : " is-unconfirmed"}`}>
              {metric === "visibility" && changeLabel ? changeLabel : formatPointsDelta(delta, "No earlier period")}
            </span>
          </div>
          {latest ? (
            <div className="mtc-period">{periodLine(latest.periodStart, latest.periodEnd, latest.analysedAnswers)}</div>
          ) : null}
          {verifying ? (
            <p className="mtc-verifying">
              Update being verified. The figure above is the last verified result, from{" "}
              {latest ? new Date(latest.verifiedAt).toLocaleString("en-GB", { timeZone: "UTC" }) : "the previous period"} UTC.
            </p>
          ) : null}

          <svg className="mtc-chart" viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} role="img" aria-label={`${copy.label} by published period`}>
            <line x1={PAD_X} y1={VIEW_H - PAD_Y} x2={VIEW_W - PAD_X} y2={VIEW_H - PAD_Y} className="mtc-axis" />
            {smoothingAvailable && showSmoothed ? <path d={pathFor(smoothed)} className="mtc-line is-smoothed" /> : null}
            <path d={pathFor(raw)} className="mtc-line" />
          </svg>

          {smoothingAvailable ? (
            <label className="mtc-check">
              <input type="checkbox" checked={showSmoothed} onChange={(e) => setShowSmoothed(e.target.checked)} />
              <span>{SMOOTHED_PROMINENCE_LABEL}</span>
            </label>
          ) : null}
          {smoothingAvailable && showSmoothed ? <p className="mtc-note">{SMOOTHED_PROMINENCE_NOTE}</p> : null}
          {metric === "prominence" && latest && latest.positionUnavailable > 0 ? (
            <p className="mtc-note">
              {latest.positionUnavailable} mention{latest.positionUnavailable === 1 ? "" : "s"} in this period had no
              determinable position and are excluded from prominence.
            </p>
          ) : null}
          {methodologyBreak ? <p className="mtc-note is-break">{METHODOLOGY_BREAK_NOTE}</p> : null}

          <button type="button" className="mtc-detail-toggle" onClick={() => setShowDetail((v) => !v)}>
            {showDetail ? "Hide details" : "Details"}
          </button>
          {showDetail ? (
            <div className="mtc-detail">
              {metric === "visibility" && changeDetail ? <p>{changeDetail}</p> : null}
              <p>
                Exact change: {formatPointsDelta(delta, "no earlier published period")}. Percentage points, not a
                relative percentage.
              </p>
              <ul className="mtc-detail-list">
                {[...points].reverse().slice(0, 6).map((p) => (
                  <li key={p.batchKey}>
                    <span>{new Date(p.periodEnd).toLocaleDateString("en-GB", { timeZone: "UTC" })}</span>
                    <span>{metric === "visibility" ? formatPercent(p.visibility) : formatIndex(p.prominence)}</span>
                    <span>{p.analysedAnswers} answers</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
