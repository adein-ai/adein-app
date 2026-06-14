"use client";

import { theme } from "@/lib/theme";
import { useState } from "react";

interface LLMMatrixCardProps {
  platforms: string[];
  topics: string[];
  values: number[][];
}

function cellColor(value: number): string {
  if (value >= 81) return theme.matrix[90];
  if (value >= 66) return theme.matrix[75];
  if (value >= 51) return theme.matrix[60];
  if (value >= 36) return theme.matrix[45];
  if (value >= 21) return theme.matrix[30];
  return theme.matrix[15];
}

function cellTextColor(value: number): string {
  return value >= 51 ? "#ffffff" : theme.ink700;
}

export function LLMMatrixCard({ platforms, topics, values }: LLMMatrixCardProps) {
  const [hovered, setHovered] = useState<{ row: number; col: number } | null>(
    null
  );

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div className="dash-card-title">LLM Matrix</div>
        <div className="dash-card-sub">Per-platform visibility, last 7 days</div>
      </div>

      <div className="dash-matrix-wrap">
        <div className="dash-matrix-table">
          <div
            className="dash-matrix-head-row"
            style={{
              gridTemplateColumns: `120px repeat(${platforms.length}, 1fr)`,
            }}
          >
            <div className="dash-matrix-corner" />
            {platforms.map((p) => (
              <div key={p} className="dash-matrix-head">
                {p}
              </div>
            ))}
          </div>

          {topics.map((topic, rowIdx) => (
            <div
              key={topic}
              className="dash-matrix-row"
              style={{
                gridTemplateColumns: `120px repeat(${platforms.length}, 1fr)`,
              }}
            >
              <div className="dash-matrix-topic">{topic}</div>
              {values[rowIdx]?.map((value, colIdx) => {
                const isHovered =
                  hovered?.row === rowIdx && hovered?.col === colIdx;

                return (
                  <button
                    key={`${topic}-${platforms[colIdx]}`}
                    type="button"
                    className={`dash-matrix-cell${isHovered ? " hovered" : ""}`}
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
                    aria-label={`${topic} on ${platforms[colIdx]}: ${value}%`}
                  >
                    {value}%
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {hovered ? (
          <p className="dash-matrix-hint" aria-live="polite">
            {topics[hovered.row]} · {platforms[hovered.col]}:{" "}
            {values[hovered.row]?.[hovered.col]}% visibility
          </p>
        ) : (
          <p className="dash-matrix-hint muted">
            Hover a cell to inspect platform-topic visibility
          </p>
        )}
      </div>
    </div>
  );
}
