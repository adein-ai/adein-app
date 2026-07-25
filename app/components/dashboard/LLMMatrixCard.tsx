"use client";

import type { DashboardMatrixBrandRow } from "@/lib/types";
import { useState } from "react";

interface LLMMatrixCardProps {
  platforms: string[];
  brands: DashboardMatrixBrandRow[];
  values: Array<Array<number | null>>;
  matrixReady?: boolean;
}

// Cell ramp goes through CSS variables so it re-tunes per theme
// (light: mint→teal on paper; dark: deep teal wells → bright teal).
function cellColor(value: number | null): string {
  if (value === null) return "var(--matrix-15)";
  if (value >= 81) return "var(--matrix-90)";
  if (value >= 66) return "var(--matrix-75)";
  if (value >= 51) return "var(--matrix-60)";
  if (value >= 36) return "var(--matrix-45)";
  if (value >= 21) return "var(--matrix-30)";
  return "var(--matrix-15)";
}

function cellTextColor(value: number | null): string {
  if (value === null) return "var(--ink-700)";
  return value >= 51 ? "#ffffff" : "var(--matrix-cell-ink)";
}

export function LLMMatrixCard({
  platforms,
  brands,
  values,
  matrixReady = true,
}: LLMMatrixCardProps) {
  const [hovered, setHovered] = useState<{ row: number; col: number } | null>(
    null
  );

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div className="dash-card-title">LLM Matrix</div>
        <div className="dash-card-sub">Per-platform visibility, last 7 days</div>
      </div>

      {!matrixReady ? (
        <p className="dash-empty-copy">
          Run a scan to populate the LLM matrix for your connected platforms.
        </p>
      ) : (
        <div className="dash-matrix-wrap">
          <div className="dash-matrix-table">
            <div
              className="dash-matrix-head-row"
              style={{
                gridTemplateColumns: `160px repeat(${platforms.length}, 1fr)`,
              }}
            >
              <div className="dash-matrix-corner" />
              {platforms.map((p) => (
                <div key={p} className="dash-matrix-head">
                  {p}
                </div>
              ))}
            </div>

            {brands.map((brand, rowIdx) => (
              <div
                key={brand.name}
                className={`dash-matrix-row${brand.isYou ? " you" : ""}`}
                style={{
                  gridTemplateColumns: `160px repeat(${platforms.length}, 1fr)`,
                }}
              >
                <div className="dash-matrix-brand">
                  <span
                    className="dash-brand-avatar"
                    style={{ background: brand.color }}
                  >
                    {brand.initials}
                  </span>
                  <span className="dash-brand-name">{brand.name}</span>
                  {brand.isYou ? <span className="dash-you-tag">YOU</span> : null}
                </div>
                {values[rowIdx]?.map((value, colIdx) => {
                  const isHovered =
                    hovered?.row === rowIdx && hovered?.col === colIdx;

                  return (
                    <button
                      key={`${brand.name}-${platforms[colIdx]}`}
                      type="button"
                      className={`dash-matrix-cell${isHovered ? " hovered" : ""}${brand.isYou ? " you" : ""}`}
                      style={{
                        background: cellColor(value),
                        color: cellTextColor(value),
                      }}
                      onMouseEnter={() =>
                        setHovered({ row: rowIdx, col: colIdx })
                      }
                      onMouseLeave={() => setHovered(null)}
                      onFocus={() => setHovered({ row: rowIdx, col: colIdx })}
                      onBlur={() => setHovered(null)}
                      aria-label={`${brand.name} on ${platforms[colIdx]}: ${value ?? "no data"}`}
                    >
                      {value === null ? "—" : value}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          {hovered ? (
            <p className="dash-matrix-hint" aria-live="polite">
              {brands[hovered.row]?.name} · {platforms[hovered.col]}:{" "}
              {values[hovered.row]?.[hovered.col] ?? "—"} visibility
            </p>
          ) : (
            <p className="dash-matrix-hint muted">
              Hover a cell to compare brand visibility across LLMs
            </p>
          )}
        </div>
      )}
    </div>
  );
}
