"use client";

/* Visibility and Prominence, toggled.
   Each metric carries its own history, its own value and its own change indicator. Switching the
   toggle switches the whole card, so a prominence value is never read against a visibility
   delta, and a visibility judgement never styles a prominence one. Points are published periods,
   not days, so the line moves only when something was actually published. */

import type { V3PublishedChange, V3PublishedPoint } from "@/lib/types";
import { COMPARABLE_SAMPLE_TOLERANCE } from "@/lib/visibility/v3/publication";
import {
  formatIndex,
  formatPercent,
  formatPointsDelta,
  formatProminenceDelta,
} from "@/lib/visibility/v3/metrics";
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
  /** Visibility's own change report, computed server-side. Never applied to prominence. */
  change?: V3PublishedChange;
  /** True when the published series is all-engine but the page is filtered to one engine. */
  engineFilterLabel?: string | null;
}

const VIEW_W = 640;
const VIEW_H = 180;
const PAD_X = 12;
const PAD_Y = 16;
const DOT_R = 3;

function valueOf(point: V3PublishedPoint, metric: MetricKey, smoothed = false): number | null {
  if (metric === "visibility") return point.visibility;
  return smoothed ? point.smoothedProminence : point.prominence;
}

/**
 * One scale for the whole metric, shared by the raw and smoothed lines.
 *
 * Scaling each series to its own maximum made the two lines land on identical pixels whenever
 * the maximum was the final point, so smoothing appeared to do nothing.
 */
function scaleFor(points: V3PublishedPoint[], metric: MetricKey): number {
  if (metric === "visibility") return 100;
  const present = points
    .flatMap((p) => [p.prominence, p.smoothedProminence])
    .filter((v): v is number => typeof v === "number");
  return Math.max(10, ...present) * 1.15;
}

function xFor(index: number, count: number): number {
  const stepX = count <= 1 ? 0 : (VIEW_W - PAD_X * 2) / (count - 1);
  return count <= 1 ? VIEW_W / 2 : PAD_X + stepX * index;
}

function yFor(value: number, max: number): number {
  return VIEW_H - PAD_Y - (value / max) * (VIEW_H - PAD_Y * 2);
}

interface Plot {
  path: string;
  /** Points with no neighbour to join to. Drawn as dots, or a single period paints nothing. */
  dots: Array<{ x: number; y: number }>;
}

function plot(points: V3PublishedPoint[], metric: MetricKey, smoothed: boolean, max: number): Plot {
  const values = points.map((p) => valueOf(p, metric, smoothed));
  const parts: string[] = [];
  const dots: Array<{ x: number; y: number }> = [];
  let open = false;
  values.forEach((value, i) => {
    if (value === null) {
      // A period with no value breaks the line rather than being drawn as a zero.
      open = false;
      return;
    }
    const x = xFor(i, values.length);
    const y = yFor(value, max);
    parts.push(`${open ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`);
    const isolated = (i === 0 || values[i - 1] === null) && (i === values.length - 1 || values[i + 1] === null);
    if (isolated) dots.push({ x, y });
    open = true;
  });
  return { path: parts.join(" "), dots };
}

/** Indexes where the methodology changed, so the break can be drawn rather than only described. */
function breakIndexes(points: V3PublishedPoint[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < points.length; i += 1) {
    if (points[i].methodologyVersion !== points[i - 1].methodologyVersion) out.push(i);
  }
  return out;
}

/**
 * Prominence gets the same comparability rule as visibility, computed from its own history.
 * Without this, a prominence delta was asserted on exactly the periods the app had already
 * judged incomparable.
 */
function prominenceChange(points: V3PublishedPoint[]): { delta: number | null; confirmed: boolean; label: string } {
  if (points.length < 2) return { delta: null, confirmed: false, label: "First published period" };
  const current = points[points.length - 1];
  const previous = points[points.length - 2];
  if (current.prominence === null || previous.prominence === null) {
    return { delta: null, confirmed: false, label: "Not measured" };
  }
  const delta = current.prominence - previous.prominence;
  if (current.methodologyVersion !== previous.methodologyVersion) {
    return { delta, confirmed: false, label: "Methodology changed" };
  }
  const larger = Math.max(current.analysedAnswers, previous.analysedAnswers);
  const smaller = Math.min(current.analysedAnswers, previous.analysedAnswers);
  const comparable = larger > 0 && (larger - smaller) / larger <= COMPARABLE_SAMPLE_TOLERANCE;
  if (!comparable) return { delta, confirmed: false, label: "Change not yet confirmed" };
  return { delta, confirmed: true, label: formatProminenceDelta(delta) };
}

export function MetricTrendCard({ points, verifying = false, change, engineFilterLabel = null }: MetricTrendCardProps) {
  const [metric, setMetric] = useState<MetricKey>("visibility");
  const [showSmoothed, setShowSmoothed] = useState(true);
  const [showDetail, setShowDetail] = useState(false);

  const copy = METRIC_COPY[metric];
  const latest = points.length > 0 ? points[points.length - 1] : null;
  const previous = points.length > 1 ? points[points.length - 2] : null;
  const currentValue = latest ? valueOf(latest, metric) : null;
  const previousValue = previous ? valueOf(previous, metric) : null;
  const rawDelta =
    typeof currentValue === "number" && typeof previousValue === "number" ? currentValue - previousValue : null;

  // Each metric answers for itself. Visibility uses the server's change report; prominence
  // computes the same rules over its own series.
  const prominence = prominenceChange(points);
  const isVisibility = metric === "visibility";
  const label = isVisibility
    ? change?.label ?? formatPointsDelta(rawDelta, "First published period")
    : prominence.label;
  const confirmed = isVisibility ? Boolean(change?.confirmed) : prominence.confirmed;
  const exactDelta = isVisibility ? formatPointsDelta(rawDelta, "no earlier published period") : formatProminenceDelta(prominence.delta, "no earlier published period");

  const smoothingAvailable = !isVisibility;
  const max = scaleFor(points, metric);
  const raw = plot(points, metric, false, max);
  const smoothed = plot(points, metric, true, max);
  const breaks = breakIndexes(points);

  const formatValue = (value: number | null) => (isVisibility ? formatPercent(value) : formatIndex(value));

  return (
    <div className="ov8-card mtc-card">
      <div className="ov8-card-head">
        <div className="mtc-headings">
          <div className="ov8-eyebrow">
            <span className="ov8-eyebrow-dot" style={{ background: "var(--dv-rank)" }} />
            {copy.label}
          </div>
          <div className="mtc-blurb">{copy.blurb}</div>
        </div>
        <div className="mtc-toggle" role="radiogroup" aria-label="Choose a metric">
          {(Object.keys(METRIC_COPY) as MetricKey[]).map((key) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={metric === key}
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
            <span className={`mtc-delta${confirmed ? "" : " is-unconfirmed"}`}>{label}</span>
          </div>
          {latest ? (
            <div className="mtc-period">{periodLine(latest.periodStart, latest.periodEnd, latest.analysedAnswers)}</div>
          ) : null}
          {engineFilterLabel ? (
            <p className="mtc-note">
              Published history is measured across every engine, so it is not filtered to {engineFilterLabel}.
            </p>
          ) : null}
          {verifying ? (
            <p className="mtc-verifying">
              Update being verified. The figure above is the last verified result, from{" "}
              {latest ? new Date(latest.verifiedAt).toLocaleString("en-GB", { timeZone: "UTC" }) : "the previous period"} UTC.
            </p>
          ) : null}

          <svg className="mtc-chart" viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} role="img" aria-label={`${copy.label} by published period`}>
            <line x1={PAD_X} y1={VIEW_H - PAD_Y} x2={VIEW_W - PAD_X} y2={VIEW_H - PAD_Y} className="mtc-axis" />
            {/* A methodology break is drawn, not only described: the periods either side are not
                one comparable trend and the chart must not read as though they are. */}
            {breaks.map((index) => (
              <line
                key={`break-${points[index].batchKey}`}
                x1={(xFor(index, points.length) + xFor(index - 1, points.length)) / 2}
                y1={PAD_Y / 2}
                x2={(xFor(index, points.length) + xFor(index - 1, points.length)) / 2}
                y2={VIEW_H - PAD_Y}
                className="mtc-break"
              />
            ))}
            {smoothingAvailable && showSmoothed ? <path d={smoothed.path} className="mtc-line is-smoothed" /> : null}
            <path d={raw.path} className="mtc-line" />
            {raw.dots.map((dot) => (
              <circle key={`${dot.x}-${dot.y}`} cx={dot.x} cy={dot.y} r={DOT_R} className="mtc-dot" />
            ))}
          </svg>

          {smoothingAvailable ? (
            <label className="mtc-check">
              <input type="checkbox" checked={showSmoothed} onChange={(e) => setShowSmoothed(e.target.checked)} />
              <span>{SMOOTHED_PROMINENCE_LABEL}</span>
            </label>
          ) : null}
          {smoothingAvailable && showSmoothed ? <p className="mtc-note">{SMOOTHED_PROMINENCE_NOTE}</p> : null}
          {!isVisibility && latest && latest.positionUnavailable > 0 ? (
            <p className="mtc-note">
              {latest.positionUnavailable} mention{latest.positionUnavailable === 1 ? "" : "s"} in this period had no
              determinable position and are excluded from prominence.
            </p>
          ) : null}
          {breaks.length > 0 ? <p className="mtc-note is-break">{METHODOLOGY_BREAK_NOTE}</p> : null}

          <button type="button" className="mtc-detail-toggle" onClick={() => setShowDetail((v) => !v)}>
            {showDetail ? "Hide details" : "Details"}
          </button>
          {showDetail ? (
            <div className="mtc-detail">
              {isVisibility && change?.detail ? <p>{change.detail}</p> : null}
              <p>
                Exact change: {exactDelta}.{" "}
                {isVisibility
                  ? "Percentage points, not a relative percentage."
                  : "Index points. Prominence is an index, not a share, so this is not a percentage-point change."}
              </p>
              <ul className="mtc-detail-list">
                {[...points].reverse().slice(0, 6).map((p) => (
                  <li key={p.batchKey}>
                    <span>{new Date(p.periodEnd).toLocaleDateString("en-GB", { timeZone: "UTC" })}</span>
                    <span>{isVisibility ? formatPercent(p.visibility) : formatIndex(p.prominence)}</span>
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
