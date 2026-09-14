"use client";

import { EngineLogo } from "@/app/components/dashboard/EngineLogo";
import type { DashboardMatrixBrandRow, V3EngineTile } from "@/lib/types";
import { engineLogoId, entitledTiles, formatSampleCount } from "@/lib/visibility/v3/ui-labels";

interface LLMMatrixCardProps {
  /** Only the engines the scan actually queried. The matrix has one column
   *  per active engine, never a placeholder column for one we don't run. */
  activePlatforms: string[];
  brands: DashboardMatrixBrandRow[];
  values: Array<Array<number | null>>;
  matrixReady?: boolean;
  /** v3 roster: columns become the entitled engines (add-ons and coming-soon
   *  engines are tiles, not columns) and each header carries its method. */
  roster?: V3EngineTile[] | null;
  windowDays?: number | null;
  /** v3: the reporting scope the matrix is computed over; wins over the window label. */
  periodLabel?: string | null;
}

interface MatrixColumn {
  key: string;
  label: string;
  /** Index into `values[row]`, null when the read model has no column for it. */
  valueIndex: number | null;
  tile: V3EngineTile | null;
}

function buildColumns(activePlatforms: string[], roster: V3EngineTile[] | null | undefined): MatrixColumn[] {
  if (!roster) {
    return activePlatforms.map((p, i) => ({ key: p, label: p, valueIndex: i, tile: null }));
  }
  const lower = activePlatforms.map((p) => p.toLowerCase());
  return entitledTiles(roster).map((tile) => {
    const idx = lower.findIndex((p) => p === tile.label.toLowerCase() || p === tile.engine.toLowerCase());
    return { key: tile.engine, label: tile.label, valueIndex: idx >= 0 ? idx : null, tile };
  });
}

/* Engine icon tiles, same signs as the 8a presence bars. Keyed by label
   (matrix platforms arrive as display labels) with a lowercase fallback.
   Only the engines we actually query are listed, a sign for an engine we
   never run implies a column that will never exist. */
const ENGINE_SIGNS: Record<string, { icon: string; color: string }> = {
  chatgpt: { icon: "ti-message-2", color: "var(--accent)" },
  claude: { icon: "ti-sparkles", color: "var(--dv-cit)" },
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
  roster = null,
  windowDays = null,
  periodLabel = null,
}: LLMMatrixCardProps) {
  const columns = buildColumns(activePlatforms, roster);
  const windowLabel = periodLabel ?? (roster && windowDays ? `last ${windowDays} days` : "last 7 days");
  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div className="dash-card-title">Visibility matrix</div>
        <div className="dash-card-sub">
          Visibility per brand across AI engines · {windowLabel}
          {roster ? " · entitled engines only, each column names its collection method" : ""}
        </div>
      </div>

      {!matrixReady ? (
        <p className="dash-empty-copy">
          Run a scan to populate the visibility matrix for your connected platforms.
        </p>
      ) : columns.length === 0 ? (
        <p className="dash-empty-copy">No entitled engines on the roster yet.</p>
      ) : (
        <div className="mx12-wrap">
          <div
            className="mx12-grid"
            style={{
              gridTemplateColumns: `170px repeat(${columns.length}, minmax(120px, 1fr))`,
            }}
          >
            <div />
            {columns.map((col) => {
              const sign = engineSign(col.label);
              return (
                <div key={col.key} className="mx12-engine">
                  <span className="mx12-engine-tile" style={{ color: col.tile ? "var(--ink-700)" : sign.color }}>
                    {col.tile ? (
                      <EngineLogo id={engineLogoId(col.key)} size={14} tone="mono" />
                    ) : (
                      <i className={`ti ${sign.icon}`} aria-hidden="true" />
                    )}
                  </span>
                  <span className="mx12-engine-name">{col.label}</span>
                  {col.tile ? (
                    <span className="mx12-engine-method" title={formatSampleCount(col.tile.sampleCount, col.tile.expectedCount)}>
                      {col.tile.methodLabel}
                    </span>
                  ) : null}
                </div>
              );
            })}

            {brands.map((brand, rowIdx) => (
              <div key={brand.name} className="mx12-row-contents" style={{ display: "contents" }}>
                <div className="mx12-brand">
                  <span className="mx12-brand-name">{brand.name}</span>
                  {brand.isYou ? <span className="mx12-you">YOU</span> : null}
                </div>
                {columns.map((col) => {
                  const value = col.valueIndex === null ? null : (values[rowIdx]?.[col.valueIndex] ?? null);
                  return (
                    <div
                      key={`${brand.name}-${col.key}`}
                      className="mx12-cell"
                      role="img"
                      aria-label={`${brand.name} on ${col.label}: ${value === null ? "not measured yet" : `${value}%`}`}
                    >
                      {value === null ? (
                        <span className="mx12-cell-empty" title="not measured yet">
                          {col.tile ? "not measured" : "·"}
                        </span>
                      ) : (
                        <>
                          <div
                            className="mx12-cell-bar"
                            style={{ width: `${value}%`, background: cellFill(value) }}
                          />
                          <span className="mx12-cell-score">{value}%</span>
                        </>
                      )}
                    </div>
                  );
                })}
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
            <span>High · deeper fill &amp; longer bar = stronger visibility</span>
            <span className="mx12-legend-note">Scrolls as brands grow</span>
          </div>
        </div>
      )}
    </div>
  );
}
