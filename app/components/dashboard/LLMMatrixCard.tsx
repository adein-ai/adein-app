"use client";

import type { DashboardMatrixBrandRow } from "@/lib/types";

interface LLMMatrixCardProps {
  /** Only the engines the scan actually queried. The matrix has one column
   *  per active engine, never a placeholder column for one we don't run. */
  activePlatforms: string[];
  brands: DashboardMatrixBrandRow[];
  values: Array<Array<number | null>>;
  matrixReady?: boolean;
}

/* Engine icon tiles, same signs as the 8a presence bars. Keyed by label
   (matrix platforms arrive as display labels) with a lowercase fallback.
   Only the engines we actually query are listed, a sign for an engine we
   never run implies a column that will never exist. */
const ENGINE_SIGNS: Record<string, { icon: string; color: string }> = {
  chatgpt: { icon: "ti-message-2", color: "#138A7E" },
  claude: { icon: "ti-sparkles", color: "#F59E0B" },
};

function engineSign(label: string): { icon: string; color: string } {
  return (
    ENGINE_SIGNS[label.toLowerCase()] ?? { icon: "ti-robot", color: "var(--accent)" }
  );
}

/* 12a tone ramp, deeper fill & longer bar = stronger score (theme-aware vars). */
function cellFill(value: number): string {
  if (value >= 81) return "var(--mx-5)";
  if (value >= 61) return "var(--mx-4)";
  if (value >= 41) return "var(--mx-3)";
  if (value >= 21) return "var(--mx-2)";
  return "var(--mx-1)";
}

export function LLMMatrixCard({
  activePlatforms,
  brands,
  values,
  matrixReady = true,
}: LLMMatrixCardProps) {
  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div className="dash-card-title">Visibility matrix</div>
        <div className="dash-card-sub">Score per brand across AI engines · last 7 days</div>
      </div>

      {!matrixReady ? (
        <p className="dash-empty-copy">
          Run a scan to populate the visibility matrix for your connected platforms.
        </p>
      ) : (
        <div className="mx12-wrap">
          <div
            className="mx12-grid"
            style={{
              gridTemplateColumns: `170px repeat(${activePlatforms.length}, minmax(120px, 1fr))`,
            }}
          >
            <div />
            {activePlatforms.map((p) => {
              const sign = engineSign(p);
              return (
                <div key={p} className="mx12-engine">
                  <span className="mx12-engine-tile" style={{ color: sign.color }}>
                    <i className={`ti ${sign.icon}`} aria-hidden="true" />
                  </span>
                  <span className="mx12-engine-name">{p}</span>
                </div>
              );
            })}

            {brands.map((brand, rowIdx) => (
              <div key={brand.name} className="mx12-row-contents" style={{ display: "contents" }}>
                <div className="mx12-brand">
                  <span className="mx12-brand-name">{brand.name}</span>
                  {brand.isYou ? <span className="mx12-you">YOU</span> : null}
                </div>
                {values[rowIdx]?.map((value, colIdx) => (
                  <div
                    key={`${brand.name}-${activePlatforms[colIdx]}`}
                    className="mx12-cell"
                    role="img"
                    aria-label={`${brand.name} on ${activePlatforms[colIdx]}: ${value ?? "no data"}`}
                  >
                    {value === null ? (
                      <span className="mx12-cell-empty">—</span>
                    ) : (
                      <>
                        <div
                          className="mx12-cell-bar"
                          style={{ width: `${value}%`, background: cellFill(value) }}
                        />
                        <span className="mx12-cell-score">{value}</span>
                      </>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>

          <div className="mx12-legend">
            <span>Low</span>
            <i style={{ background: "var(--mx-1)" }} />
            <i style={{ background: "var(--mx-2)" }} />
            <i style={{ background: "var(--mx-3)" }} />
            <i style={{ background: "var(--mx-4)" }} />
            <i style={{ background: "var(--mx-5)" }} />
            <span>High · deeper fill &amp; longer bar = stronger score</span>
            <span className="mx12-legend-note">Scrolls as brands grow</span>
          </div>
        </div>
      )}
    </div>
  );
}
