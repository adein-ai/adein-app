"use client";

import type { DashboardTrendPoint, VisibilityConfidence, VisibilityDelta } from "@/lib/types";
import { methodChangeMarkers } from "@/lib/visibility/v3/ui-labels";
import { useState } from "react";

type MethodChange = { date: string; engine: string; from: string; to: string };

interface VisibilityScoreCardProps {
  score: number;
  scoreDisplay: number | null;
  confidence: VisibilityConfidence;
  delta: number;
  deltaDisplay: VisibilityDelta;
  trend: DashboardTrendPoint[];
  dateRangeLabel: string;
  scoreVersion?: string;
  /** v3: dates where an engine's collection method changed, drawn as markers. */
  methodChanges?: MethodChange[];
}

export function VisibilityScoreCard({
  score,
  scoreDisplay,
  confidence,
  delta,
  deltaDisplay,
  trend,
  dateRangeLabel,
  scoreVersion,
  methodChanges = [],
}: VisibilityScoreCardProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const displayScore = scoreDisplay ?? score;
  const showScore = confidence.tier !== "low" || scoreDisplay !== null;
  // Margin intentionally not shown in the headline (UI_Fixes.md #2);
  // confidence tier/message still renders below.

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div className="dash-card-title">AI Visibility Score</div>
        <div className="dash-card-sub">Trend over {dateRangeLabel.toLowerCase()}</div>
      </div>

      <div className="dash-score-row">
        {showScore ? (
          <div className="dash-score-value">
            {displayScore.toFixed(2)}%
          </div>
        ) : (
          <div className="dash-score-value collecting">
            {confidence.message ?? "Collecting baseline..."}
          </div>
        )}
        <div className="dash-score-meta">
          {/* value can be null while a change is still being verified; never print
              a signed delta with no number behind it (same rule as DeltaChip). */}
          {deltaDisplay.value === null || deltaDisplay.label === "flat" ? (
            <span className="dash-delta flat">—</span>
          ) : (
            <span
              className={`dash-delta ${deltaDisplay.label === "up" ? "pos" : "neg"}`}
            >
              {deltaDisplay.label === "up" ? "+" : ""}
              {/* Percentage points, not a relative percentage change. */}
              {deltaDisplay.value?.toFixed(2)} pts
            </span>
          )}
          <span className="dash-delta-text">vs previous period</span>
          {scoreVersion ? (
            <span className="dash-delta-text">{scoreVersion}</span>
          ) : null}
        </div>
      </div>

      {showScore ? (
        <div className="dash-chart-wrap">
          <ScoreChart
            trend={trend}
            hoveredIndex={hoveredIndex}
            onHover={setHoveredIndex}
            methodChanges={methodChanges}
          />
          {methodChanges.length > 0 && trend.length >= 2 ? (
            <p className="dash-trend-note">
              Diamond markers: collection method changed on that day. Scores across the two paths are not directly
              comparable.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function ScoreChart({
  trend,
  hoveredIndex,
  onHover,
  methodChanges,
}: {
  trend: DashboardTrendPoint[];
  hoveredIndex: number | null;
  onHover: (index: number | null) => void;
  methodChanges: MethodChange[];
}) {
  const width = 520;
  const height = 170;
  const padX = 8;
  const padY = 16;
  const chartW = width - padX * 2;
  const chartH = height - padY * 2;

  // A sparkline requires a real time series. A workspace can have a published
  // headline and still have no analysed answers in this window, which yields an
  // empty trend. Draw nothing rather than a zero point or a flat line at zero.
  if (trend.length === 0) {
    return (
      <div className="dash-empty-state">
        <p className="dash-empty-copy">
          No trend to plot for this period. No answers were analysed in the window, so there is no
          time series behind the score yet. The chart appears once at least one day of results lands.
        </p>
      </div>
    );
  }

  const scores = trend.map((p) => p.score);
  const min = Math.max(0, Math.min(...scores) - 8);
  const max = Math.min(100, Math.max(...scores) + 8);
  const range = max - min || 1;

  const points = trend.map((p, i) => {
    const x = padX + (i / Math.max(trend.length - 1, 1)) * chartW;
    const y = padY + chartH - ((p.score - min) / range) * chartH;
    return { x, y, ...p, index: i };
  });

  // Non-empty by the guard above, so first/last are always defined here.
  const firstPoint = points[0];
  const lastPoint = points[points.length - 1];

  // One day is a single observation, not a trend: a one-point line/area path is
  // degenerate, so plot the point on its own instead of implying a movement.
  const hasSeries = points.length > 1;
  const linePath = hasSeries
    ? points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ")
    : "";
  const areaPath = hasSeries
    ? `${linePath} L${lastPoint.x},${height - padY} L${firstPoint.x},${height - padY} Z`
    : "";

  const yTicks = [100, 75, 50, 25].filter((t) => t >= min && t <= max);
  const markers = methodChangeMarkers(trend, methodChanges).map((m) => ({ ...m, px: padX + m.x * chartW }));

  return (
    <svg
      className="dash-chart-svg"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Visibility score trend chart"
    >
      {yTicks.map((tick) => {
        const y = padY + chartH - ((tick - min) / range) * chartH;
        return (
          <g key={tick}>
            <line
              x1={padX}
              y1={y}
              x2={width - padX}
              y2={y}
              className="dash-chart-grid"
            />
            <text x={width - padX + 4} y={y + 4} className="dash-chart-y-label">
              {tick}%
            </text>
          </g>
        );
      })}

      <defs>
        <linearGradient id="visTrendFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--dv-vis)" stopOpacity="0.32" />
          <stop offset="100%" stopColor="var(--dv-vis)" stopOpacity="0" />
        </linearGradient>
      </defs>

      {hasSeries ? (
        <>
          <path d={areaPath} className="dash-chart-area" fill="url(#visTrendFill)" />
          <path d={linePath} className="dash-chart-line" />
        </>
      ) : null}
      {markers.map((m) => (
        <g key={`${m.date}-${m.title}`} className="v3-method-marker">
          <title>{m.title}</title>
          <line x1={m.px} y1={padY} x2={m.px} y2={height - padY} strokeDasharray="3 4" />
          <path d={`M${m.px},${padY - 10} l5,5 l-5,5 l-5,-5 z`} />
        </g>
      ))}
      <g className="dash-chart-endpoint" aria-hidden>
        <circle cx={lastPoint.x} cy={lastPoint.y} r={7} className="dash-chart-endpoint-halo" />
        <circle cx={lastPoint.x} cy={lastPoint.y} r={3.6} className="dash-chart-endpoint-core" />
      </g>

      {points.map((p) => (
        <g key={p.date}>
          <circle
            cx={p.x}
            cy={p.y}
            r={hoveredIndex === p.index ? 6 : 4}
            className={`dash-chart-dot${hoveredIndex === p.index ? " active" : ""}`}
            onMouseEnter={() => onHover(p.index)}
            onMouseLeave={() => onHover(null)}
            onFocus={() => onHover(p.index)}
            onBlur={() => onHover(null)}
            tabIndex={0}
            role="button"
            aria-label={`${p.label}: ${p.score}%`}
          />
          {hoveredIndex === p.index ? (
            <g>
              <rect
                x={p.x - 34}
                y={p.y - 36}
                width={68}
                height={24}
                rx={5}
                className="dash-chart-tooltip"
              />
              <text x={p.x} y={p.y - 20} className="dash-chart-tooltip-text">
                {p.score}%
              </text>
            </g>
          ) : null}
        </g>
      ))}

      {points.map((p) => (
        <text
          key={`${p.date}-label`}
          x={p.x}
          y={height - 2}
          className="dash-chart-x-label"
          textAnchor="middle"
        >
          {p.label}
        </text>
      ))}
    </svg>
  );
}
