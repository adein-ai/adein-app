"use client";

import type { DashboardRankingRow } from "@/lib/types";
import { useState } from "react";

interface IndustryRankingCardProps {
  rows: DashboardRankingRow[];
  onViewAll?: () => void;
}

/* Series palette, read as theme tokens so a re-theme moves the avatars too.
   Slot 0 is always you, competitors take 1..n in roster order, the same
   slots the stored colorIndex points at. */
const SERIES_COLORS = [
  "var(--accent)",
  "var(--dv-blue)",
  "var(--dv-cit)",
  "var(--dv-rank)",
  "var(--dv-sov)",
  "var(--dv-neg)",
];

function seriesColor(colorIndex: number): string {
  const slot = Math.abs(Math.trunc(colorIndex)) % SERIES_COLORS.length;
  return SERIES_COLORS[slot];
}

export function IndustryRankingCard({ rows, onViewAll }: IndustryRankingCardProps) {
  const [selectedRank, setSelectedRank] = useState<number | null>(null);

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div>
          <div className="dash-card-title">Industry Ranking</div>
          <div className="dash-card-sub">Brands with highest visibility</div>
        </div>
        {onViewAll ? (
          <button type="button" className="dash-btn" onClick={onViewAll}>
            View all →
          </button>
        ) : null}
      </div>

      <div className="dash-table-wrap">
        <table className="dash-table">
          <thead>
            <tr>
              <th className="dash-th-rank">#</th>
              <th>Brand</th>
              <th>Mentions</th>
              <th>Position</th>
              <th>SoV</th>
              <th>Change</th>
              <th>Visibility</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const isSelected = selectedRank === row.rank;
              const changePositive = row.change >= 0;

              return (
                <tr
                  key={row.name}
                  className={`dash-table-row${row.isYou ? " you" : ""}${isSelected ? " selected" : ""}`}
                  onClick={() =>
                    setSelectedRank(isSelected ? null : row.rank)
                  }
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedRank(isSelected ? null : row.rank);
                    }
                  }}
                  role="button"
                  aria-pressed={isSelected}
                >
                  <td className="dash-td-rank">{row.rank}</td>
                  <td>
                    <div className="dash-brand-cell">
                      <span
                        className="dash-brand-avatar"
                        style={{ background: seriesColor(row.colorIndex) }}
                      >
                        {row.initials}
                      </span>
                      <span className="dash-brand-name">{row.name}</span>
                      {row.isYou ? <span className="dash-you-tag">YOU</span> : null}
                    </div>
                  </td>
                  <td>{row.mentions}</td>
                  <td>{row.position > 0 ? row.position.toFixed(2) : "—"}</td>
                  <td>
                    {typeof row.sov === "number" ? `${row.sov}%` : "—"}
                  </td>
                  <td>
                    <span
                      className={`dash-change ${changePositive ? "pos" : "neg"}`}
                    >
                      {changePositive ? "+" : ""}
                      {row.change.toFixed(2)}
                    </span>
                  </td>
                  <td className="dash-td-visibility">
                    {row.visibility === null ? (
                      // Unscored, not zero: an empty ring beside 0.0% reads as
                      // a brand we measured and found invisible.
                      <span className="ov8-score-cell">—</span>
                    ) : (
                      <span className="ov8-score-cell">
                        <svg viewBox="0 0 28 28" className="ov8-score-ring" aria-hidden="true">
                          <circle cx="14" cy="14" r="11" fill="none" stroke="var(--ink-100)" strokeWidth="3.2" />
                          <circle
                            cx="14"
                            cy="14"
                            r="11"
                            fill="none"
                            stroke={row.visibility >= 70 ? "var(--accent)" : row.visibility >= 40 ? "var(--warn)" : "var(--neg)"}
                            strokeWidth="3.2"
                            strokeDasharray={`${((row.visibility / 100) * 69.1).toFixed(1)} 69.1`}
                            strokeLinecap="round"
                            transform="rotate(-90 14 14)"
                          />
                        </svg>
                        {row.visibility.toFixed(2)}%
                      </span>
                    )}
                    {"insufficientData" in row && row.insufficientData ? (
                      <span
                        className="dash-early-tag"
                        title={`Based on ${row.dataDays ?? 1} day${(row.dataDays ?? 1) === 1 ? "" : "s"} of data, figures settle after ${row.requiredDays ?? 3} days.`}
                      >
                        Day {row.dataDays ?? 1}/{row.requiredDays ?? 3}
                      </span>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
