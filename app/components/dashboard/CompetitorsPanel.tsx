"use client";

import { apiFetch } from "@/lib/auth-client";
import { KpiCard } from "@/app/components/ds/ui";
import {
  HeadToHead,
  PromptsSkeleton,
  PromptsYouLose,
} from "@/app/components/dashboard/CompetitorBattleground";
import type {
  CitationShare,
  CompetitorBattles,
  DetectedBrand,
  EngineEdgeRow,
  GapGroup,
  LeaderboardRow,
} from "@/lib/competitor-analysis";
import { useCallback, useEffect, useRef, useState } from "react";

/*
 * Competitors, redesigned per docs/Dashboard Redesign/CHANGES.md section 5.
 * Presentation only: same endpoint, same add-competitor call, same payload fields.
 * Null is never shown as zero.
 */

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
  battlesState?: "measured" | "no_data_yet";
  engineEdge?: Record<string, EngineEdgeRow[]>;
  citationShare?: CitationShare | null;
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function CompetitorsSkeleton() {
  return (
    <div className="rd" aria-busy="true" aria-label="Loading competitors">
      <div className="rd-ttl">
        <div>
          <span
            className="rd-sk"
            style={{ width: 200, height: 22, marginBottom: 8 }}
          />
          <span className="rd-sk" style={{ width: 360 }} />
        </div>
      </div>
      <div className="cp-head" style={{ marginTop: 32 }}>
        <span className="rd-sk" style={{ width: 72, height: 34 }} />
        <span className="rd-sk" style={{ width: 300, marginTop: 10 }} />
        <span className="rd-sk" style={{ width: 240, marginTop: 10 }} />
      </div>
      <section className="rd-s">
        <div className="rd-sh">
          <h2>Share of voice</h2>
        </div>
        <div className="rd-cd cp-rows">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="cp-r">
              <span className="rd-sk" style={{ width: 16 }} />
              <span className="rd-sk" style={{ width: 120 }} />
              <span className="rd-sk" style={{ height: 8 }} />
              <span
                className="rd-sk"
                style={{ width: 40, marginLeft: "auto" }}
              />
            </div>
          ))}
        </div>
      </section>
      <section className="rd-s">
        <div className="rd-sh">
          <h2>Prompts you lose</h2>
        </div>
        <PromptsSkeleton />
      </section>
    </div>
  );
}

export function CompetitorsPanel() {
  const [data, setData] = useState<AnalysisPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [addError, setAddError] = useState<string | null>(null);
  // null = the server's default: the reporting scope on v3 (no picker, it matches the Overview
  // figure), 7 days on legacy workspaces, which keep their 7d / 30d toggle.
  const [windowDays, setWindowDays] = useState<number | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const h2hRef = useRef<HTMLElement | null>(null);

  const load = useCallback(async (days: number | null) => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiFetch(
        days === null
          ? "/api/workspace/competitors-analysis"
          : `/api/workspace/competitors-analysis?windowDays=${days}`,
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to load analysis");
      setData(json as AnalysisPayload);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Failed to load analysis",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(windowDays);
  }, [windowDays, load]);

  /** Adds each name through the existing endpoint, then reloads once. */
  async function addCompetitors(names: string[]): Promise<boolean> {
    setAddError(null);
    let ok = true;
    for (const name of names) {
      setAdding(name);
      try {
        const res = await apiFetch("/api/workspace/competitors", {
          method: "POST",
          body: JSON.stringify({ companyName: name }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Failed to add competitor");
      } catch (err) {
        setAddError(
          err instanceof Error ? err.message : "Failed to add competitor",
        );
        ok = false;
        break;
      }
    }
    setAdding(null);
    await load(windowDays);
    return ok;
  }

  async function submitNew(event: React.FormEvent) {
    event.preventDefault();
    const name = newName.trim();
    if (!name) return;
    if (await addCompetitors([name])) {
      setNewName("");
      setFormOpen(false);
    }
  }

  if (loading && !data) return <CompetitorsSkeleton />;

  if (!data) {
    return (
      <div className="rd">
        <div className="rd-ttl">
          <div>
            <h1>Competitors</h1>
            <p>How you rank against competitors inside AI answers.</p>
          </div>
        </div>
        <div className="rd-cd rd-err" style={{ marginTop: 32 }}>
          <span>{loadError ?? "This page couldn't load."}</span>
          <button
            type="button"
            className="rd-btn"
            onClick={() => void load(windowDays)}
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  const leaderboard = data.leaderboard;
  const you = leaderboard.find((r) => r.isYou) ?? null;
  const battles = data.battles;
  const threat = (battles ?? []).find((b) => b.theyWin > 0) ?? null;
  const hasBattleEntries = (battles ?? []).some((b) => b.entries.length > 0);
  const busy = adding !== null || loading;
  const totals = data.mentionTotals;
  const youWw = you?.wwChange ?? null;

  return (
    <div className="rd">
      <div className="rd-ttl">
        <div>
          <h1>Competitors</h1>
          <p>How you rank against competitors inside AI answers.</p>
        </div>
      </div>

      {loadError ? (
        <div className="rd-cd rd-err" style={{ marginTop: 24 }}>
          <span>{loadError}</span>
          <button
            type="button"
            className="rd-btn"
            onClick={() => void load(windowDays)}
          >
            Try again
          </button>
        </div>
      ) : null}

      {data.sampleCount === 0 ? (
        <div className="rd-cd rd-empty cp-none">
          <div>
            <div className="cp-none-t">No scan data yet</div>
            <div>
              Run a fresh check from the Visibility page to see how you compare.
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Performance: wordless KPI cards (design-system/), explanations in tooltips */}
          {you ? (
            <section className="ds-kpi-grid" aria-label="Key metrics">
              <KpiCard
                label="Rank"
                icon="position"
                value={`#${you.rank}`}
                baseline={`of ${plural(leaderboard.length, "brand")}`}
                title="Your place among tracked brands by share of voice."
              />
              <KpiCard
                label="Share of voice"
                icon="pie"
                value={you.sov !== null ? `${you.sov}%` : null}
                change={youWw}
                unit="pts"
                baseline={youWw !== null ? "week over week" : null}
                title="Your mentions as a share of all tracked-brand mentions."
              />
              <KpiCard
                label="Mentions"
                icon="at"
                value={
                  totals && totals.totalMentions > 0
                    ? String(totals.totalMentions)
                    : null
                }
                title="Times any tracked brand was named across the analysed answers."
              />
              {threat ? (
                <KpiCard
                  label="Most often ahead"
                  icon="users"
                  value={threat.competitor}
                  baseline={`in ${plural(threat.theyWin, "answer")}`}
                  title="The competitor that ranks ahead of you most often. Click to compare head to head."
                  onClick={() => {
                    setSelected(threat.competitor);
                    h2hRef.current?.scrollIntoView({
                      behavior: "smooth",
                      block: "start",
                    });
                  }}
                />
              ) : (
                <KpiCard
                  label="Most often ahead"
                  icon="users"
                  value={hasBattleEntries ? "None" : null}
                  title={
                    hasBattleEntries
                      ? "No competitor ranks ahead of you in any tracked answer."
                      : "Appears once answers name competitors."
                  }
                />
              )}
            </section>
          ) : null}

          {/* Share of voice */}
          <section className="rd-s" aria-labelledby="cp-sov">
            <div className="rd-sh">
              <div>
                <h2 id="cp-sov">Share of voice</h2>
                <p>
                  Tracked brand comparison
                  {data.scope ? ` · ${data.scope.label}` : ""}
                </p>
              </div>
              {data.pipeline === "legacy" ? (
                <div className="cp-seg" role="group" aria-label="Window">
                  {[7, 30].map((days) => (
                    <button
                      key={days}
                      type="button"
                      aria-pressed={(windowDays ?? data.windowDays) === days}
                      onClick={() => setWindowDays(days)}
                      disabled={loading}
                    >
                      {days}d
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="rd-cd">
              <div className="cp-rows">
                {leaderboard.map((row) => (
                  <div
                    key={row.name}
                    className={`cp-r${row.isYou ? " you" : ""}`}
                  >
                    <span className="cp-rank">{row.rank}</span>
                    <span className="cp-lab">
                      {row.name}
                      {row.isYou ? <span className="rd-you">You</span> : null}
                    </span>
                    <span className="cp-mid">
                      <span
                        className="cp-track"
                        role="img"
                        aria-label={
                          row.sov === null
                            ? `${row.name}: no share of voice data`
                            : `${row.name}: ${row.sov}% share of voice`
                        }
                      >
                        {row.sov !== null ? (
                          <i
                            style={{
                              width: `${Math.min(100, Math.max(0, row.sov))}%`,
                            }}
                          />
                        ) : null}
                      </span>
                      {/* Mention counts were dropped (the % says it); only your weekly move shows here. */}
                      {row.isYou && youWw !== null && youWw !== 0 ? (
                        <span className="cp-sub">
                          <>
                            <i
                              className={`cp-arrow ${youWw < 0 ? "dn" : "up"}`}
                              aria-hidden="true"
                            >
                              {youWw < 0 ? "▼" : "▲"}
                            </i>{" "}
                            {Math.abs(youWw)} pts week over week
                          </>
                        </span>
                      ) : null}
                    </span>
                    <span
                      className={`cp-val${row.sov === null ? " is-none" : ""}`}
                    >
                      {row.sov === null ? "No data" : `${row.sov}%`}
                    </span>
                  </div>
                ))}
              </div>

              <div className="cp-foot">
                {formOpen ? (
                  <form className="cp-add" onSubmit={(e) => void submitNew(e)}>
                    <input
                      className="cp-input"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="Competitor name"
                      aria-label="Competitor name"
                      autoFocus
                    />
                    <button
                      type="submit"
                      className="cp-cta"
                      disabled={busy || !newName.trim()}
                    >
                      {adding !== null && adding === newName.trim()
                        ? "Adding…"
                        : "Add"}
                    </button>
                    <button
                      type="button"
                      className="rd-btn"
                      onClick={() => {
                        setFormOpen(false);
                        setNewName("");
                        setAddError(null);
                      }}
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    className="cp-cta"
                    onClick={() => setFormOpen(true)}
                  >
                    Add competitor
                  </button>
                )}
                {data.detected.length > 0 ? (
                  <div className="cp-seen">
                    <span>Also seen in answers, not tracked:</span>
                    {data.detected.map((brand) => (
                      <button
                        key={brand.name}
                        type="button"
                        className="rd-link"
                        title={`Add ${brand.name} as a competitor (${plural(brand.mentions, "mention")})`}
                        onClick={() => void addCompetitors([brand.name])}
                        disabled={busy}
                      >
                        {adding === brand.name ? "Adding…" : brand.name}
                      </button>
                    ))}
                    {data.detected.length > 1 ? (
                      <button
                        type="button"
                        className="rd-link cp-add-all"
                        onClick={() =>
                          void addCompetitors(data.detected.map((b) => b.name))
                        }
                        disabled={busy}
                      >
                        Add these
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
              {addError ? (
                <p className="cp-add-err" role="alert">
                  {addError}
                </p>
              ) : null}
            </div>
          </section>

          <PromptsYouLose
            brandName={data.brandName}
            battles={battles}
            hasBattleData={data.battlesState !== "no_data_yet"}
            onRetry={() => void load(windowDays)}
          />

          <HeadToHead
            brandName={data.brandName}
            leaderboard={leaderboard}
            battles={battles ?? []}
            engineEdge={data.engineEdge ?? {}}
            citationShare={data.citationShare ?? null}
            selected={selected}
            onSelect={setSelected}
            sectionRef={h2hRef}
          />
        </>
      )}
    </div>
  );
}
