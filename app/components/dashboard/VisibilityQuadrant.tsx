"use client";

import type { DashboardQuadrantRow } from "@/lib/types";
import { useMemo, useState } from "react";

interface VisibilityQuadrantProps {
  quadrant: DashboardQuadrantRow[];
}

/* One SVG scene in viewBox units, so gridlines, labels and points scale
   together instead of drifting apart at narrow widths. */
const VIEW_W = 720;
const VIEW_H = 470;
const PLOT_X0 = 58;
const PLOT_X1 = VIEW_W - 26;
const PLOT_Y0 = 22;
const PLOT_Y1 = VIEW_H - 52;
const PLOT_W = PLOT_X1 - PLOT_X0;
const PLOT_H = PLOT_Y1 - PLOT_Y0;
const TICKS = [0, 25, 50, 75, 100];
/** Interior gridlines only — the rounded frame already draws 0 and 100. */
const GRID_LINES = [25, 50, 75];
/** Point sits left of its label until it is this far right, then the label flips. */
const LABEL_FLIP_RATIO = 0.62;

/** Competitor palette, tokens only. The brand always draws in --accent, so
 *  slot 0 of the payload's colorIndex maps to the first competitor token. */
const SERIES_TOKENS = [
  "--dv-rank",
  "--dv-cit",
  "--dv-sov",
  "--dv-blue",
  "--dv-vis",
];

/** D2 corner wording, exactly as the founder locked it. */
const CORNERS: Array<{
  label: string;
  x: number;
  y: number;
  anchor: "start" | "end";
}> = [
  { label: "Niche Players", x: PLOT_X0 + 14, y: PLOT_Y0 + 20, anchor: "start" },
  { label: "Leaders", x: PLOT_X1 - 14, y: PLOT_Y0 + 20, anchor: "end" },
  { label: "Laggers", x: PLOT_X0 + 14, y: PLOT_Y1 - 12, anchor: "start" },
  { label: "Contenders", x: PLOT_X1 - 14, y: PLOT_Y1 - 12, anchor: "end" },
];

interface QuadrantPoint {
  row: DashboardQuadrantRow;
  visibility: number;
  positionStrength: number;
  x: number;
  y: number;
  color: string;
}

function clamp100(value: number): number {
  return Math.max(0, Math.min(100, value));
}

function scaleX(value: number): number {
  return PLOT_X0 + (clamp100(value) / 100) * PLOT_W;
}

function scaleY(value: number): number {
  return PLOT_Y1 - (clamp100(value) / 100) * PLOT_H;
}

function seriesColor(row: DashboardQuadrantRow): string {
  if (row.isBrand) return "var(--accent)";
  const slot = Math.max(0, row.colorIndex - 1) % SERIES_TOKENS.length;
  return `var(${SERIES_TOKENS[slot]})`;
}

/** Which corner a plotted brand falls in — the midlines split at 50/50. */
function cornerFor(visibility: number, positionStrength: number): string {
  if (positionStrength >= 50) return visibility >= 50 ? "Leaders" : "Niche Players";
  return visibility >= 50 ? "Contenders" : "Laggers";
}

/** Missing is missing: a null axis prints an em-dash, never a 0. */
function formatAxis(value: number | null, suffix = ""): string {
  return value === null ? "—" : `${value}${suffix}`;
}

export function VisibilityQuadrant({ quadrant }: VisibilityQuadrantProps) {
  const [hovered, setHovered] = useState<string | null>(null);

  const plotted = useMemo<QuadrantPoint[]>(
    () =>
      quadrant
        .filter(
          (row): row is DashboardQuadrantRow & {
            visibility: number;
            positionStrength: number;
          } => row.visibility !== null && row.positionStrength !== null
        )
        // The brand draws last so it is never hidden under a competitor dot.
        .sort((a, b) => Number(a.isBrand) - Number(b.isBrand))
        .map((row) => ({
          row,
          visibility: row.visibility,
          positionStrength: row.positionStrength,
          x: scaleX(row.visibility),
          y: scaleY(row.positionStrength),
          color: seriesColor(row),
        })),
    [quadrant]
  );

  const omitted = useMemo(
    () =>
      quadrant.filter(
        (row) => row.visibility === null || row.positionStrength === null
      ),
    [quadrant]
  );

  const omittedNote = useMemo(() => {
    if (omitted.length === 0) return null;
    const noPosition = omitted.filter(
      (row) => row.visibility !== null && row.positionStrength === null
    ).length;
    const noVisibility = omitted.filter(
      (row) => row.visibility === null && row.positionStrength !== null
    ).length;
    const neither = omitted.filter(
      (row) => row.visibility === null && row.positionStrength === null
    ).length;

    const reasons: string[] = [];
    if (noPosition > 0) {
      reasons.push(
        `${noPosition} ${noPosition === 1 ? "was" : "were"} never placed in a ranked answer, so position strength is unknown`
      );
    }
    if (noVisibility > 0) {
      reasons.push(
        `${noVisibility} ${noVisibility === 1 ? "has" : "have"} no visibility reading yet`
      );
    }
    if (neither > 0) {
      reasons.push(
        `${neither} ${neither === 1 ? "has" : "have"} neither reading yet`
      );
    }

    return `${omitted.length} of ${quadrant.length} tracked brands ${omitted.length === 1 ? "is" : "are"} not plotted: ${reasons.join("; ")}. A missing reading is not a zero, so they stay off the chart.`;
  }, [omitted, quadrant.length]);

  // Every row is measured across the same prompt set, so the caption reports
  // the one distinct count the rows agree on. Summing per-brand counts would
  // report the same prompts once per brand.
  const promptCount = useMemo(() => {
    const counts = new Set(
      quadrant.map((row) => row.promptCount).filter((count) => count > 0)
    );
    return counts.size === 1 ? [...counts][0] : null;
  }, [quadrant]);

  if (quadrant.length === 0) {
    return (
      <div className="dash-card">
        <div className="dash-card-header">
          <div className="dash-card-title">Visibility Quadrant</div>
          <div className="dash-card-sub">
            Visibility against position strength, for you and every tracked
            competitor.
          </div>
        </div>
        <p className="dash-quad-empty">Run a scan to plot the quadrant.</p>
      </div>
    );
  }

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div className="dash-card-title">Visibility Quadrant</div>
        <div className="dash-card-sub">
          How often AI answers mention a brand, against how high it lands when
          they do.
        </div>
      </div>

      <div className="dash-quad-body">
        <svg
          className="dash-quad-svg"
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          role="img"
          aria-label="Scatter chart: visibility on the horizontal axis, position strength on the vertical axis, split into Niche Players, Leaders, Laggers and Contenders"
        >
          <rect
            x={PLOT_X0}
            y={PLOT_Y0}
            width={PLOT_W}
            height={PLOT_H}
            rx={10}
            className="dash-quad-frame"
          />

          {GRID_LINES.map((tick) => (
            <line
              key={`gx-${tick}`}
              x1={scaleX(tick)}
              y1={PLOT_Y0}
              x2={scaleX(tick)}
              y2={PLOT_Y1}
              className={tick === 50 ? "dash-quad-mid" : "dash-quad-grid"}
            />
          ))}
          {GRID_LINES.map((tick) => (
            <line
              key={`gy-${tick}`}
              x1={PLOT_X0}
              y1={scaleY(tick)}
              x2={PLOT_X1}
              y2={scaleY(tick)}
              className={tick === 50 ? "dash-quad-mid" : "dash-quad-grid"}
            />
          ))}

          {CORNERS.map((corner) => (
            <text
              key={corner.label}
              x={corner.x}
              y={corner.y}
              textAnchor={corner.anchor}
              className="dash-quad-corner"
            >
              {corner.label}
            </text>
          ))}

          {TICKS.map((tick) => (
            <text
              key={`tx-${tick}`}
              x={scaleX(tick)}
              y={PLOT_Y1 + 18}
              textAnchor="middle"
              className="dash-quad-tick"
            >
              {tick}%
            </text>
          ))}
          {TICKS.map((tick) => (
            <text
              key={`ty-${tick}`}
              x={PLOT_X0 - 10}
              y={scaleY(tick) + 4}
              textAnchor="end"
              className="dash-quad-tick"
            >
              {tick}
            </text>
          ))}

          <text
            x={PLOT_X0 + PLOT_W / 2}
            y={VIEW_H - 12}
            textAnchor="middle"
            className="dash-quad-axis"
          >
            Visibility
          </text>
          <text
            x={16}
            y={PLOT_Y0 + PLOT_H / 2}
            textAnchor="middle"
            className="dash-quad-axis"
            transform={`rotate(-90 16 ${PLOT_Y0 + PLOT_H / 2})`}
          >
            Position strength
          </text>

          {plotted.map((point) => {
            const isHovered = hovered === point.row.name;
            const dimmed = hovered !== null && !isHovered;
            const flip = point.x > PLOT_X0 + PLOT_W * LABEL_FLIP_RATIO;
            return (
              <g
                key={point.row.name}
                className={`dash-quad-mark${dimmed ? " dimmed" : ""}`}
                onMouseEnter={() => setHovered(point.row.name)}
                onMouseLeave={() => setHovered(null)}
              >
                <title>
                  {`${point.row.name}: ${point.visibility}% visibility, position strength ${point.positionStrength}, ${cornerFor(point.visibility, point.positionStrength)}`}
                </title>
                {point.row.isBrand || isHovered ? (
                  <circle
                    cx={point.x}
                    cy={point.y}
                    r={point.row.isBrand ? 16 : 13}
                    fill={point.color}
                    className="dash-quad-halo"
                  />
                ) : null}
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={point.row.isBrand ? 9 : 6.5}
                  fill={point.color}
                  className={`dash-quad-point${point.row.isBrand ? " is-brand" : ""}`}
                />
                <text
                  x={flip ? point.x - 13 : point.x + 13}
                  y={point.y + 4}
                  textAnchor={flip ? "end" : "start"}
                  className={`dash-quad-label${point.row.isBrand ? " is-brand" : ""}`}
                >
                  {point.row.name}
                </text>
              </g>
            );
          })}
        </svg>

        {plotted.length === 0 ? (
          <p className="dash-quad-empty">
            Nothing is plotted yet, no tracked brand has both a visibility and a
            position reading.
          </p>
        ) : null}

        <ul className="dash-quad-legend" aria-label="Plotted brands">
          {plotted.map((point) => (
            <li key={point.row.name}>
              <button
                type="button"
                className={`dash-quad-chip${hovered === point.row.name ? " focused" : ""}`}
                onMouseEnter={() => setHovered(point.row.name)}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(point.row.name)}
                onBlur={() => setHovered(null)}
                onClick={() =>
                  setHovered((current) =>
                    current === point.row.name ? null : point.row.name
                  )
                }
                aria-pressed={hovered === point.row.name}
              >
                <span
                  className="dash-quad-chip-dot"
                  style={{ background: point.color }}
                  aria-hidden="true"
                />
                <span>{point.row.name}</span>
                {point.row.isBrand ? <span className="dash-you-tag">YOU</span> : null}
              </button>
            </li>
          ))}
        </ul>

        {omittedNote ? <p className="dash-quad-note">{omittedNote}</p> : null}

        {promptCount !== null ? (
          <p className="dash-quad-caption">
            Results based on {promptCount} prompt{promptCount === 1 ? "" : "s"}
          </p>
        ) : null}
      </div>

      <div className="dash-quad-table-wrap">
        <table className="dash-quad-table">
          <thead>
            <tr>
              <th>Brand</th>
              <th>Visibility</th>
              <th>Position strength</th>
              <th>Quadrant</th>
            </tr>
          </thead>
          <tbody>
            {quadrant.map((row) => (
              <tr
                key={row.name}
                className={`dash-quad-table-row${row.isBrand ? " you" : ""}${hovered === row.name ? " focused" : ""}`}
                onMouseEnter={() => setHovered(row.name)}
                onMouseLeave={() => setHovered(null)}
              >
                <td>
                  <span className="dash-quad-table-brand">
                    <span
                      className="dash-quad-chip-dot"
                      style={{ background: seriesColor(row) }}
                      aria-hidden="true"
                    />
                    <span>{row.name}</span>
                    {row.isBrand ? <span className="dash-you-tag">YOU</span> : null}
                  </span>
                </td>
                <td>{formatAxis(row.visibility, "%")}</td>
                <td>{formatAxis(row.positionStrength)}</td>
                <td>
                  {row.visibility === null || row.positionStrength === null
                    ? "Not plotted"
                    : cornerFor(row.visibility, row.positionStrength)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
