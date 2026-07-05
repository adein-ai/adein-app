"use client";

import type { DashboardRankingRow } from "@/lib/types";
import { useState } from "react";

interface IndustryRankingCardProps {
  rows: DashboardRankingRow[];
}

export function IndustryRankingCard({ rows }: IndustryRankingCardProps) {
  const [selectedRank, setSelectedRank] = useState<number | null>(null);

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div className="dash-card-title">Industry Ranking</div>
        <div className="dash-card-sub">Brands with highest visibility</div>
      </div>

      <div className="dash-table-wrap">
        <table className="dash-table">
          <thead>
            <tr>
              <th className="dash-th-rank">#</th>
              <th>Brand</th>
              <th>Mentions</th>
              <th>Position</th>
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
                        style={{ background: row.color }}
                      >
                        {row.initials}
                      </span>
                      <span className="dash-brand-name">{row.name}</span>
                      {row.isYou ? <span className="dash-you-tag">YOU</span> : null}
                    </div>
                  </td>
                  <td>{row.mentions}</td>
                  <td>{row.position.toFixed(1)}</td>
                  <td>
                    <span
                      className={`dash-change ${changePositive ? "pos" : "neg"}`}
                    >
                      {changePositive ? "+" : ""}
                      {row.change.toFixed(1)}
                    </span>
                  </td>
                  <td className="dash-td-visibility">
                    {"insufficientData" in row && row.insufficientData
                      ? "Collecting data..."
                      : `${row.visibility.toFixed(1)}%`}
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
