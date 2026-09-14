"use client";

import { apiFetch } from "@/lib/auth-client";
import { CompetitorBattleground } from "@/app/components/dashboard/CompetitorBattleground";
import type {
  CitationShare,
  CompetitorBattles,
  DetectedBrand,
  EngineEdgeRow,
  GapGroup,
  LeaderboardRow,
} from "@/lib/competitor-analysis";
import { useCallback, useEffect, useState } from "react";

interface AnalysisPayload {
  brandName: string;
  /** null when the reporting scope is shown instead of a rolling window. */
  windowDays: number | null;
  /** v3 reporting scope: the same answers the Overview figure is computed from. */
  scope?: { mode: string; label: string } | null;
  pipeline?: "v3" | "legacy";
  leaderboard: LeaderboardRow[];
  gaps: GapGroup[];
  detected: DetectedBrand[];
  sampleCount: number;
  mentionTotals?: { totalMentions: number; eligibleResponses: number };
  battles?: CompetitorBattles[];
  engineEdge?: Record<string, EngineEdgeRow[]>;
  citationShare?: CitationShare | null;
}

function initialsOf(name: string): string {
  return (
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "CP"
  );
}

function dash(value: number | null, suffix = ""): string {
  return value === null ? "—" : `${value}${suffix}`;
}

export function CompetitorsPanel() {
  const [data, setData] = useState<AnalysisPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // null = the server's default: the reporting scope on v3 (no picker, it matches the Overview
  // figure), 7 days on legacy workspaces, which keep their 7d / 30d toggle.
  const [windowDays, setWindowDays] = useState<number | null>(null);
  const [showDetected, setShowDetected] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);

  const load = useCallback(async (days: number | null) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch(
        days === null
          ? "/api/workspace/competitors-analysis"
          : `/api/workspace/competitors-analysis?windowDays=${days}`
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to load analysis");
      setData(json as AnalysisPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load analysis");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(windowDays);
  }, [windowDays, load]);

  async function addCompetitor(name: string) {
    setAdding(name);
    try {
      const res = await apiFetch("/api/workspace/competitors", {
        method: "POST",
        body: JSON.stringify({ companyName: name }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to add competitor");
      await load(windowDays);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add competitor");
    } finally {
      setAdding(null);
    }
  }

  return (
    <div className="dash-prompts-page">
      <header className="dash-page-header">
        <h1 className="dash-page-title">Competitors</h1>
        <p className="dash-page-sub">
          How you rank against competitors inside AI answers, mentions,
          position, and Share of Voice.
        </p>
      </header>

      {!loading && data && data.sampleCount > 0 ? (
        <CompetitorBattleground
          brandName={data.brandName}
          leaderboard={data.leaderboard}
          battles={data.battles ?? []}
          engineEdge={data.engineEdge ?? {}}
          citationShare={data.citationShare ?? null}
        />
      ) : null}

      <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <div className="dash-card-title">Brand leaderboard</div>
            <div
              className="dash-card-sub"
              title={
                data?.mentionTotals
                  ? `Calculated from ${data.mentionTotals.totalMentions} brand mentions across ${data.mentionTotals.eligibleResponses} AI responses`
                  : undefined
              }
            >
              Share of Voice = your mentions ÷ all tracked brands&apos; mentions
              {data?.scope ? ` · ${data.scope.label}` : ""}
              {data?.mentionTotals && data.mentionTotals.totalMentions > 0
                ? ` · from ${data.mentionTotals.totalMentions} mentions across ${data.mentionTotals.eligibleResponses} AI responses`
                : ""}
            </div>
          </div>
          {data?.pipeline === "legacy" ? (
            <div className="dash-window-toggle">
              {[7, 30].map((days) => (
                <button
                  key={days}
                  type="button"
                  className={`dash-btn ${(windowDays ?? data.windowDays) === days ? "dash-btn-primary" : ""}`}
                  onClick={() => setWindowDays(days)}
                  disabled={loading}
                >
                  {days}d
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {error ? <p className="dash-prompts-error">{error}</p> : null}
        {loading ? <p className="dash-page-sub">Loading analysis…</p> : null}

        {!loading && data && data.sampleCount === 0 ? (
          <p className="dash-page-sub">
            No scan data yet, run a scan from the Visibility page first.
          </p>
        ) : null}

        {!loading && data && data.sampleCount > 0 ? (
          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th className="dash-th-rank">#</th>
                  <th>Brand</th>
                  <th>Mentions</th>
                  <th>Avg Position</th>
                  <th>Share of Voice</th>
                  <th>Visibility</th>
                  <th>W/W</th>
                </tr>
              </thead>
              <tbody>
                {data.leaderboard.map((row) => (
                  <tr
                    key={row.name}
                    className={`dash-table-row${row.isYou ? " you" : ""}`}
                  >
                    <td className="dash-td-rank">{row.rank}</td>
                    <td>
                      <div className="dash-brand-cell">
                        <span
                          className={`dash-brand-avatar${row.isYou ? " is-you" : " is-rival"}`}
                        >
                          {initialsOf(row.name)}
                        </span>
                        <span className="dash-brand-name">{row.name}</span>
                        {row.isYou ? (
                          <span className="dash-you-tag">YOU</span>
                        ) : null}
                        {row.coldStart ? (
                          <span
                            className="dash-early-tag"
                            title={`Based on ${row.dataDays} day${row.dataDays === 1 ? "" : "s"} of data, figures settle after ${row.requiredDays} days.`}
                          >
                            Day {row.dataDays}/{row.requiredDays}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td>{row.mentions}</td>
                    <td>{dash(row.avgPosition)}</td>
                    <td
                      title={
                        row.sov === null
                          ? "Not enough mentions to calculate Share of Voice."
                          : undefined
                      }
                    >
                      {dash(row.sov, "%")}
                    </td>
                    <td>{dash(row.visibility, "%")}</td>
                    <td>
                      {row.wwChange === null ? (
                        <span
                          title="Week-over-week needs 14 days of history."
                          className="dash-muted"
                        >
                          —
                        </span>
                      ) : (
                        <span
                          className={`dash-change ${row.wwChange >= 0 ? "pos" : "neg"}`}
                        >
                          {row.wwChange >= 0 ? "+" : ""}
                          {row.wwChange} pts
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {!loading && data && data.detected.length > 0 ? (
          <div className="dash-detected">
            <button
              type="button"
              className="dash-btn"
              onClick={() => setShowDetected((prev) => !prev)}
            >
              {showDetected ? "Hide" : `+${data.detected.length} more`} detected
              brands
            </button>
            {showDetected ? (
              <div className="dash-table-wrap">
                <table className="dash-table">
                  <tbody>
                    {data.detected.map((brand) => (
                      <tr key={brand.name} className="dash-table-row">
                        <td>
                          <div className="dash-brand-cell">
                            <span className="dash-brand-avatar is-rival">
                              {initialsOf(brand.name)}
                            </span>
                            <span className="dash-brand-name">{brand.name}</span>
                          </div>
                        </td>
                        <td>{brand.mentions} mentions</td>
                        <td>
                          <button
                            type="button"
                            className="dash-btn dash-btn-primary"
                            onClick={() => void addCompetitor(brand.name)}
                            disabled={adding !== null}
                          >
                            {adding === brand.name
                              ? "Adding…"
                              : "Add as competitor"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

    </div>
  );
}
