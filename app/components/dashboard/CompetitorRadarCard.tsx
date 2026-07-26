"use client";

import type { DashboardRadar, DashboardRadarSeries } from "@/lib/types";
import { useMemo, useState } from "react";

interface CompetitorRadarCardProps {
  radar: DashboardRadar;
}

const GRID_LEVELS = 5;
const VIEW_SIZE = 460;
const CENTER = VIEW_SIZE / 2;
const MAX_RADIUS = 108;
const LABEL_RADIUS = 158;
const MIN_PLOT_RATIO = 0.1;
const ZOOM_MIN = 0.75;
const ZOOM_MAX = 2;
const ZOOM_STEP = 0.25;

const SERIES_STYLES = [
  { dash: undefined, strokeWidth: 3 },
  { dash: "10 5", strokeWidth: 2.5 },
  { dash: "5 4", strokeWidth: 2.5 },
  { dash: "2 3", strokeWidth: 2.5 },
  { dash: "8 4 2 4", strokeWidth: 2.5 },
];

type SelectionMode = "all" | number;

interface PlotPoint {
  axisIndex: number;
  value: number;
  x: number;
  y: number;
}

function polarPoint(
  cx: number,
  cy: number,
  radius: number,
  axisIndex: number,
  axisCount: number
): { x: number; y: number; angle: number } {
  const angle = -Math.PI / 2 + (axisIndex * 2 * Math.PI) / axisCount;
  return {
    x: cx + radius * Math.cos(angle),
    y: cy + radius * Math.sin(angle),
    angle,
  };
}

function polygonPath(
  cx: number,
  cy: number,
  radius: number,
  axisCount: number
): string {
  return Array.from({ length: axisCount }, (_, index) => {
    const point = polarPoint(cx, cy, radius, index, axisCount);
    return `${index === 0 ? "M" : "L"}${point.x},${point.y}`;
  }).join(" ");
}

function axisLabelOffset(angle: number): {
  dx: number;
  dy: number;
  anchor: "start" | "middle" | "end";
} {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  if (sin < -0.65) return { dx: 0, dy: -8, anchor: "middle" };
  if (sin > 0.65) return { dx: 0, dy: 12, anchor: "middle" };
  if (cos > 0.35) return { dx: 12, dy: 2, anchor: "start" };
  if (cos < -0.35) return { dx: -12, dy: 2, anchor: "end" };
  return { dx: 0, dy: 0, anchor: "middle" };
}

function valueToRadius(value: number, maxRadius: number): number {
  if (value <= 0) return 0;
  const scaled = (Math.min(100, value) / 100) * maxRadius;
  return Math.max(scaled, maxRadius * MIN_PLOT_RATIO);
}

function buildPlotPoints(
  series: DashboardRadarSeries,
  axisCount: number
): PlotPoint[] {
  const points: PlotPoint[] = [];

  series.values.forEach((value, axisIndex) => {
    if (value === null) return;
    const radius = valueToRadius(value, MAX_RADIUS);
    const polar = polarPoint(CENTER, CENTER, radius, axisIndex, axisCount);
    points.push({
      axisIndex,
      value,
      x: polar.x,
      y: polar.y,
    });
  });

  return points;
}

function buildSeriesPath(points: PlotPoint[]): string | null {
  if (points.length < 2) return null;
  const path = points
    .map((point, index) => `${index === 0 ? "M" : "L"}${point.x},${point.y}`)
    .join(" ");
  return points.length >= 3 ? `${path} Z` : path;
}

function formatMetric(
  value: number | null | undefined,
  axisKey?: string
): string {
  if (value === null || value === undefined) return "N/A";
  // Sentiment is a tone average (positive=100 / neutral=50 / negative=0):
  // show the verdict word, same scale for the brand and every competitor.
  if (axisKey === "sentiment") {
    if (value >= 70) return "Positive";
    if (value >= 30) return "Neutral";
    return "Negative";
  }
  return String(value);
}

function clampZoom(value: number): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, value));
}

export function CompetitorRadarCard({ radar }: CompetitorRadarCardProps) {
  const [selection, setSelection] = useState<SelectionMode>("all");
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [zoom, setZoom] = useState(1);

  const axisCount = radar.axes.length;
  const isAllView = selection === "all";
  const focusIndex = isAllView ? hoveredIndex : selection;
  const detailSeries =
    focusIndex !== null ? radar.series[focusIndex] ?? null : null;

  const viewBoxSize = VIEW_SIZE / zoom;
  const viewBoxOffset = (VIEW_SIZE - viewBoxSize) / 2;
  const viewBox = `${viewBoxOffset} ${viewBoxOffset} ${viewBoxSize} ${viewBoxSize}`;

  const gridPolygons = useMemo(
    () =>
      Array.from({ length: GRID_LEVELS }, (_, level) => {
        const radius = ((level + 1) / GRID_LEVELS) * MAX_RADIUS;
        return `${polygonPath(CENTER, CENTER, radius, axisCount)} Z`;
      }),
    [axisCount]
  );

  function handleBrandSelect(index: number) {
    setSelection((current) => (current === index ? "all" : index));
  }

  if (radar.series.length === 0) {
    return (
      <div className="dash-card">
        <div className="dash-card-header">
          <div className="dash-card-title">Competitor Radar</div>
          <div className="dash-card-sub">
            Multi-axis comparison across visibility dimensions
          </div>
        </div>
        <p className="dash-radar-empty">Run a scan to compare competitors.</p>
      </div>
    );
  }

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div className="dash-card-title">Competitor Radar</div>
        <div className="dash-card-sub">
          All brands overlap by default. Select one to isolate, or zoom the chart
          for a closer look.
        </div>
      </div>

      <ul className="dash-radar-chips" aria-label="Competitor legend">
        <li>
          <button
            type="button"
            className={`dash-radar-chip dash-radar-chip-all${isAllView ? " pinned" : ""}`}
            onClick={() => {
              setSelection("all");
              setHoveredIndex(null);
            }}
            aria-pressed={isAllView}
          >
            All brands
          </button>
        </li>
        {radar.series.map((series, index) => {
          const style = SERIES_STYLES[index] ?? SERIES_STYLES[SERIES_STYLES.length - 1];
          const isPinned = selection === index;
          const isFocused = focusIndex === index;

          return (
            <li key={series.name}>
              <button
                type="button"
                className={`dash-radar-chip${isPinned ? " pinned" : ""}${isFocused ? " focused" : ""}${series.isYou ? " you" : ""}`}
                onClick={() => handleBrandSelect(index)}
                onMouseEnter={() => setHoveredIndex(index)}
                onMouseLeave={() => setHoveredIndex(null)}
                aria-pressed={isPinned}
              >
                <span className="dash-radar-chip-line" aria-hidden="true">
                  <svg width="22" height="8" viewBox="0 0 22 8">
                    <line
                      x1="0"
                      y1="4"
                      x2="22"
                      y2="4"
                      stroke={series.color}
                      strokeWidth={style.strokeWidth}
                      strokeDasharray={style.dash}
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
                <span>{series.name}</span>
                {series.isYou ? <span className="dash-you-tag">YOU</span> : null}
              </button>
            </li>
          );
        })}
      </ul>

      <div className="dash-radar-body">
        <div className="dash-radar-chart-col">
          <div className="dash-radar-chart-toolbar">
            <span className="dash-radar-zoom-label">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              className="dash-radar-zoom-btn"
              onClick={() => setZoom((value) => clampZoom(value - ZOOM_STEP))}
              disabled={zoom <= ZOOM_MIN}
              aria-label="Zoom out"
            >
              −
            </button>
            <button
              type="button"
              className="dash-radar-zoom-btn"
              onClick={() => setZoom(1)}
              disabled={zoom === 1}
              aria-label="Reset zoom"
            >
              Reset
            </button>
            <button
              type="button"
              className="dash-radar-zoom-btn"
              onClick={() => setZoom((value) => clampZoom(value + ZOOM_STEP))}
              disabled={zoom >= ZOOM_MAX}
              aria-label="Zoom in"
            >
              +
            </button>
          </div>

          <svg
            className="dash-radar-svg"
            viewBox={viewBox}
            role="img"
            aria-label="Competitor radar chart"
          >
            {gridPolygons.map((path, index) => (
              <path key={index} d={path} className="dash-radar-grid" fill="none" />
            ))}

            {Array.from({ length: GRID_LEVELS }, (_, index) => {
              const value = ((index + 1) / GRID_LEVELS) * 100;
              const tick = polarPoint(
                CENTER,
                CENTER,
                ((index + 1) / GRID_LEVELS) * MAX_RADIUS,
                0,
                axisCount
              );
              return (
                <text
                  key={value}
                  x={tick.x - 12}
                  y={tick.y + 3}
                  className="dash-radar-tick"
                  textAnchor="end"
                >
                  {value}
                </text>
              );
            })}

            {radar.axes.map((_, axisIndex) => {
              const outer = polarPoint(CENTER, CENTER, MAX_RADIUS, axisIndex, axisCount);
              return (
                <line
                  key={axisIndex}
                  x1={CENTER}
                  y1={CENTER}
                  x2={outer.x}
                  y2={outer.y}
                  className="dash-radar-axis-line"
                />
              );
            })}

            {radar.series.map((series, seriesIndex) => {
              const style = SERIES_STYLES[seriesIndex] ?? SERIES_STYLES[SERIES_STYLES.length - 1];
              const isIsolated = !isAllView && selection === seriesIndex;
              const isHovered = isAllView && hoveredIndex === seriesIndex;
              const dimmed = !isAllView && selection !== seriesIndex;
              const showValues = isIsolated || isHovered;
              const plotPoints = buildPlotPoints(series, axisCount);
              const path = buildSeriesPath(plotPoints);

              return (
                <g
                  key={series.name}
                  className={dimmed ? "dash-radar-series dimmed" : "dash-radar-series"}
                >
                  {isAllView && path ? (
                    <path
                      d={path}
                      fill={series.color}
                      fillOpacity={isHovered ? 0.18 : 0.07}
                      stroke="none"
                    />
                  ) : null}
                  {isIsolated && path ? (
                    <path
                      d={path}
                      fill={series.color}
                      fillOpacity={0.22}
                      stroke="none"
                    />
                  ) : null}
                  {path ? (
                    <path
                      d={path}
                      fill="none"
                      stroke={series.color}
                      strokeWidth={
                        isIsolated || isHovered
                          ? style.strokeWidth + 0.5
                          : style.strokeWidth
                      }
                      strokeDasharray={style.dash}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      style={{
                        filter: `drop-shadow(0 0 5px color-mix(in srgb, ${series.color} 40%, transparent))`,
                      }}
                    />
                  ) : null}
                  {plotPoints.map((point) => (
                    <g key={`${series.name}-${point.axisIndex}`}>
                      <circle
                        cx={point.x}
                        cy={point.y}
                        r={showValues ? 6 : 4.5}
                        fill={series.color}
                        stroke="var(--white)"
                        strokeWidth={2}
                      />
                      {showValues ? (
                        <text
                          x={point.x}
                          y={point.y - 10}
                          className="dash-radar-value-label"
                          textAnchor="middle"
                        >
                          {point.value}
                        </text>
                      ) : null}
                    </g>
                  ))}
                </g>
              );
            })}

            {radar.axes.map((axis, axisIndex) => {
              const labelPoint = polarPoint(
                CENTER,
                CENTER,
                LABEL_RADIUS,
                axisIndex,
                axisCount
              );
              const offset = axisLabelOffset(labelPoint.angle);

              return (
                <g key={axis.key}>
                  <title>{axis.description}</title>
                  <text
                    x={labelPoint.x + offset.dx}
                    y={labelPoint.y + offset.dy}
                    className="dash-radar-axis-label"
                    textAnchor={offset.anchor}
                    dominantBaseline="middle"
                  >
                    {axis.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="dash-radar-side">
          {isAllView && focusIndex === null ? (
            <div className="dash-radar-detail">
              <div className="dash-radar-detail-title">All brands</div>
              <p className="dash-radar-hint">
                Every competitor is shown together so you can compare overlap.
                Hover a brand for scores, or click one to isolate it.
              </p>
            </div>
          ) : detailSeries ? (
            <div className="dash-radar-detail" aria-live="polite">
              <div className="dash-radar-detail-title">{detailSeries.name}</div>
              <dl className="dash-radar-detail-grid">
                {radar.axes.map((axis, axisIndex) => (
                  <div key={axis.key} className="dash-radar-detail-row">
                    <dt title={axis.description}>{axis.label}</dt>
                    <dd>{formatMetric(detailSeries.values[axisIndex], axis.key)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : null}

          <p className="dash-radar-footnote">
            Competitor position and sentiment come from per-answer analysis; N/A means no data yet for that brand (scans before 27 Jul don't include it).
          </p>
        </div>
      </div>

      <div className="dash-radar-table-wrap">
        <table className="dash-radar-table">
          <thead>
            <tr>
              <th>Brand</th>
              {radar.axes.map((axis) => (
                <th key={axis.key} title={axis.description}>
                  {axis.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {radar.series.map((series, index) => {
              const isFocused = focusIndex === index;
              return (
                <tr
                  key={series.name}
                  className={`dash-radar-table-row${series.isYou ? " you" : ""}${isFocused ? " focused" : ""}`}
                  onMouseEnter={() => setHoveredIndex(index)}
                  onMouseLeave={() => setHoveredIndex(null)}
                  onClick={() => handleBrandSelect(index)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      handleBrandSelect(index);
                    }
                  }}
                >
                  <td>
                    <div className="dash-radar-table-brand">
                      <span
                        className="dash-radar-table-dot"
                        style={{ background: series.color }}
                      />
                      <span>{series.name}</span>
                      {series.isYou ? <span className="dash-you-tag">YOU</span> : null}
                    </div>
                  </td>
                  {series.values.map((value, valueIndex) => (
                    <td key={`${series.name}-${radar.axes[valueIndex]?.key ?? valueIndex}`}>
                      {formatMetric(value, radar.axes[valueIndex]?.key)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
