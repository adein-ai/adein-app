"use client";

import type { DashboardRadar } from "@/lib/types";

interface CompetitorRadarCardProps {
  radar: DashboardRadar;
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

export function CompetitorRadarCard({ radar }: CompetitorRadarCardProps) {
  if (radar.series.length === 0) {
    return (
      <div className="dash-card">
        <div className="dash-card-header">
          <div className="dash-card-title">Competitor detail</div>
          <div className="dash-card-sub">
            Per-metric comparison across visibility dimensions
          </div>
        </div>
        <p className="dash-radar-empty">Run a scan to compare competitors.</p>
      </div>
    );
  }

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div className="dash-card-title">Competitor detail</div>
        <div className="dash-card-sub">
          Every tracked metric, brand by brand. The chart lives in the
          Visibility Quadrant, this is the exact reading behind it.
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
            {radar.series.map((series) => (
              <tr
                key={series.name}
                className={`dash-radar-table-row${series.isYou ? " you" : ""}`}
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
            ))}
          </tbody>
        </table>
      </div>

      <p className="dash-radar-footnote">
        Competitor position and sentiment come from per-answer analysis; N/A means no data yet for that brand (scans before 27 Jul don&apos;t include it).
      </p>
    </div>
  );
}
