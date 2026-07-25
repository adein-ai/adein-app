"use client";

import type React from "react";

import { apiFetch } from "@/lib/auth-client";
import type {
  CompetitorWeakness,
  LlmRanking,
  PresenceScore,
  PromptRanking,
  WhatChangedEntry,
} from "@/lib/insights";
import type { Ga4Traffic } from "@/lib/ga4";
import { useCallback, useEffect, useState } from "react";

interface InsightsPayload {
  insightVersion: string;
  generatedAt: string;
  sampleCount: number;
  presence: PresenceScore;
  summary: {
    visibilityState: string;
    biggestOpportunity: string | null;
    strongestArea: string | null;
    fastestGrowingPrompt: string | null;
  };
  whatChanged: WhatChangedEntry[];
  llmRanking: LlmRanking;
  weakness: CompetitorWeakness;
  promptRanking: PromptRanking;
}

interface Ga4Payload {
  state: string;
  serviceEmail: string | null;
  traffic?: Ga4Traffic;
  stale?: boolean;
  cacheAgeMs?: number;
}

function ago(iso: string): string {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 60) return `${Math.max(1, mins)} minutes ago`;
  const hours = Math.round(mins / 60);
  return hours < 24 ? `${hours} hours ago` : `${Math.round(hours / 24)} days ago`;
}

function TrendBadge({ pct }: { pct: number | null }) {
  if (pct === null) return <span className="dash-page-sub">—</span>;
  return (
    <span className={`dash-change ${pct >= 0 ? "pos" : "neg"}`}>
      {pct >= 0 ? "↑" : "↓"} {Math.abs(pct)}%
    </span>
  );
}

export function InsightsPanel({ onOpenOpportunities }: { onOpenOpportunities?: () => void }) {
  const [data, setData] = useState<InsightsPayload | null>(null);
  const [ga4, setGa4] = useState<Ga4Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [propertyDraft, setPropertyDraft] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [range, setRange] = useState<"7" | "30" | "90">("30");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [insightsRes, ga4Res] = await Promise.all([
        apiFetch("/api/workspace/insights"),
        apiFetch("/api/workspace/ga4"),
      ]);
      const insightsJson = await insightsRes.json();
      if (!insightsRes.ok) throw new Error(insightsJson.error ?? "Failed to load");
      setData(insightsJson as InsightsPayload);
      const ga4Json = await ga4Res.json();
      if (ga4Res.ok) setGa4(ga4Json as Ga4Payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load insights");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function connectGa4() {
    setConnecting(true);
    setConnectError(null);
    try {
      const res = await apiFetch("/api/workspace/ga4", {
        method: "PUT",
        body: JSON.stringify({ propertyId: propertyDraft }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Could not connect");
      await load();
    } catch (err) {
      setConnectError(err instanceof Error ? err.message : "Could not connect");
    } finally {
      setConnecting(false);
    }
  }

  const traffic = ga4?.traffic;

  return (
    <div className="dash-prompts-page">
      <header className="dash-page-header">
        <h1 className="dash-page-title">AI Insights</h1>
        <p className="dash-page-sub">
          What&apos;s happening in your AI visibility — context and trends. For
          actions, see Opportunities.
        </p>
      </header>

      {error ? <p className="dash-prompts-error">{error}</p> : null}
      {loading ? <p className="dash-page-sub">Loading insights…</p> : null}

      {data ? (
        <>
          {/* Executive summary */}
          <div className="dash-card">
            <div className="dash-card-header">
              <div>
                <div className="dash-card-title">Executive summary</div>
                <div className="dash-card-sub">
                  Last updated {ago(data.generatedAt)} · {data.insightVersion}
                </div>
              </div>
              <div className="dash-window-toggle">
                {(["7", "30", "90"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={`dash-btn ${range === r ? "dash-btn-primary" : ""}`}
                    onClick={() => setRange(r)}
                    title={r === "30" ? "" : "Coming soon — 30 days is active"}
                    disabled={r !== "30"}
                  >
                    {r}d
                  </button>
                ))}
                <button type="button" className="dash-btn" disabled title="Coming soon">
                  Export
                </button>
              </div>
            </div>

            <div className="dash-summary-stats">
              <div title="Presence = 0.5×visibility + 0.3×share of voice + 0.2×platform coverage">
                <strong>
                  {data.presence.score ?? "—"}
                  {data.presence.score !== null ? "/100" : ""}
                </strong>
                <span>
                  AI Presence Score{" "}
                  {data.presence.trend.changePercentage !== null ? (
                    <TrendBadge pct={data.presence.trend.changePercentage} />
                  ) : null}
                </span>
              </div>
              <div>
                <strong>{data.summary.visibilityState}</strong>
                <span>AI visibility</span>
              </div>
              <div>
                <strong>{data.summary.strongestArea ?? "—"}</strong>
                <span>strongest platform</span>
              </div>
              <div>
                <strong>{traffic ? traffic.visits : "—"}</strong>
                <span>AI search visits (30d)</span>
              </div>
            </div>

            {data.whatChanged.length > 0 ? (
              <p className="dash-page-sub">
                Since last period:{" "}
                {data.whatChanged.map((entry, i) => (
                  <span key={entry.label}>
                    {i > 0 ? " · " : ""}
                    {entry.label} {entry.direction === "up" ? "↑" : "↓"} {entry.detail}
                  </span>
                ))}
              </p>
            ) : null}

            {data.summary.biggestOpportunity ? (
              <div className="dash-insight">
                Today&apos;s biggest opportunity — {data.summary.biggestOpportunity}{" "}
                {onOpenOpportunities ? (
                  <button type="button" className="dash-btn" onClick={onOpenOpportunities}>
                    Take Action →
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Traffic */}
          <div className="dash-card">
            <div className="dash-card-header">
              <div>
                <div className="dash-card-title">AI search traffic (GA4)</div>
                <div className="dash-card-sub">
                  {ga4?.state === "connected" && traffic
                    ? `GA4 Connected ✓ · Last synced ${ago(traffic.fetchedAt)}${ga4.stale ? " (stale — refresh failed)" : ""}`
                    : "Prove AI search is driving real visits."}
                </div>
              </div>
            </div>

            {ga4?.state === "connected" && traffic ? (
              <>
                <div className="dash-summary-stats">
                  <div>
                    <strong>{traffic.visits}</strong>
                    <span>AI search visits</span>
                  </div>
                  <div>
                    <strong>{traffic.users}</strong>
                    <span>users</span>
                  </div>
                  <div>
                    <strong>
                      <TrendBadge pct={traffic.momChangePct} />
                    </strong>
                    <span>vs previous month</span>
                  </div>
                  {traffic.trafficSharePct !== null ? (
                    <div>
                      <strong>{traffic.trafficSharePct}%</strong>
                      <span>of total traffic</span>
                    </div>
                  ) : null}
                </div>
                {traffic.bySource.length > 0 ? (
                  <div className="dash-dim-bars">
                    {traffic.bySource.slice(0, 6).map((row) => (
                      <div key={row.source} className="dash-dim-row">
                        <span>{row.source}</span>
                        <div className="dash-dim-track">
                          <div
                            className="dash-dim-fill"
                            style={{
                              width: `${Math.round((row.visits / Math.max(1, traffic.visits)) * 100)}%`,
                              "--bar-c": "var(--accent)",
                            } as React.CSSProperties}
                          />
                        </div>
                        <em>{row.visits}</em>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="dash-page-sub">
                    No AI-source visits recorded yet — this fills in as AI
                    assistants send traffic.
                  </p>
                )}
              </>
            ) : ga4?.state === "not_configured" ? (
              <p className="dash-page-sub">
                GA4 integration isn&apos;t configured on ClerAEO&apos;s side yet.
              </p>
            ) : (
              <div className="dash-ga4-connect">
                <p className="dash-page-sub">
                  Estimated setup time: 2 minutes.
                  <br />
                  1. In Google Analytics: Admin → Property access management →
                  add{" "}
                  <code>{ga4?.serviceEmail ?? "our service account"}</code> as{" "}
                  <strong>Viewer</strong>.
                  <br />
                  2. Paste your numeric GA4 property ID below (Admin → Property
                  details).
                </p>
                <div className="dash-ga4-form">
                  <input
                    placeholder="GA4 property ID, e.g. 123456789"
                    value={propertyDraft}
                    onChange={(e) => setPropertyDraft(e.target.value)}
                  />
                  <button
                    type="button"
                    className="dash-btn dash-btn-primary"
                    onClick={() => void connectGa4()}
                    disabled={connecting || !propertyDraft.trim()}
                  >
                    {connecting ? "Connecting…" : "Connect GA4"}
                  </button>
                </div>
                {connectError ? (
                  <p className="dash-prompts-error">{connectError}</p>
                ) : null}
              </div>
            )}
          </div>

          {/* Visibility */}
          <div className="dash-card">
            <div className="dash-card-header">
              <div>
                <div className="dash-card-title">LLM ranking</div>
                <div className="dash-card-sub" title="Per-platform visibility computed from your sample data via the standard visibility formula.">
                  {data.llmRanking.unlocked
                    ? `Best: ${data.llmRanking.best} · Weakest: ${data.llmRanking.weakest} · Largest gap: ${data.llmRanking.largestGap} · Confidence: High (${data.llmRanking.confidence})`
                    : "How is this calculated? Per-platform visibility from your samples."}
                </div>
              </div>
            </div>
            {data.llmRanking.unlocked ? (
              <>
                <div className="dash-dim-bars">
                  {data.llmRanking.entries.map((entry) => (
                    <div key={entry.platform} className="dash-dim-row">
                      <span>{entry.platform}</span>
                      <div className="dash-dim-track">
                        <div
                          className="dash-dim-fill"
                          style={{
                            width: `${entry.score}%`,
                            "--bar-c":
                              entry.platform === data.llmRanking.weakest
                                ? "var(--warn)"
                                : "var(--accent)",
                          } as React.CSSProperties}
                        />
                      </div>
                      <em>{entry.score}</em>
                    </div>
                  ))}
                </div>
                <p className="dash-page-sub">{data.llmRanking.insightCopy}</p>
              </>
            ) : (
              <p className="dash-page-sub">{data.llmRanking.requirement}</p>
            )}
          </div>

          {/* Competitors */}
          <div className="dash-card">
            <div className="dash-card-header">
              <div>
                <div className="dash-card-title">Competitor weakness radar</div>
                <div className="dash-card-sub">{data.weakness.trustCopy}</div>
              </div>
            </div>
            {!data.weakness.unlocked ? (
              <p className="dash-page-sub">{data.weakness.requirement}</p>
            ) : data.weakness.emptyMessage ? (
              <p className="dash-page-sub">{data.weakness.emptyMessage}</p>
            ) : (
              data.weakness.rows.map((row) => (
                <div key={row.competitor} className="dash-gap-group">
                  <div className="dash-gap-head">
                    <strong>{row.competitor}</strong>
                    <span className="dash-page-sub">
                      weakest on {row.weakestLlm} ({row.score}/100) — gap{" "}
                      {row.gapPct}% below their best
                    </span>
                    <span className="dash-source-tag">
                      {row.potentialGain} potential gain
                    </span>
                  </div>
                  {row.yourScoreSameLlm !== null ? (
                    <p className="dash-issue-rec">
                      → Your opportunity: you score {row.yourScoreSameLlm} on{" "}
                      {row.weakestLlm} vs their {row.score}. Consider doubling
                      down there.
                    </p>
                  ) : null}
                </div>
              ))
            )}
          </div>

          {/* Prompts */}
          <div className="dash-card">
            <div className="dash-card-header">
              <div>
                <div className="dash-card-title">Prompt performance ranking</div>
                <div className="dash-card-sub" title="Per-prompt visibility over the last 7 days, computed via the standard visibility formula. Prompts under 14 days old are excluded.">
                  {data.promptRanking.unlocked
                    ? `Confidence: High (${data.promptRanking.confidence})`
                    : "Which prompts you win — and where to focus."}
                </div>
              </div>
            </div>
            {!data.promptRanking.unlocked ? (
              <p className="dash-page-sub">
                {data.promptRanking.requirement} Current progress:{" "}
                {data.promptRanking.progress.current}/
                {data.promptRanking.progress.needed} prompts. Unlocks: top
                prompts, bottom prompts, trend analysis.
              </p>
            ) : (
              <div className="dash-prompt-rank-cols">
                <div>
                  <h3>Top performing</h3>
                  {data.promptRanking.top.map((entry, i) => (
                    <p key={entry.prompt} className="dash-rank-row">
                      {i + 1}. {entry.prompt} — <strong>{entry.score}</strong>{" "}
                      <TrendBadge pct={entry.trend.changePercentage} />
                    </p>
                  ))}
                </div>
                <div>
                  <h3>Weakest (your biggest opportunity)</h3>
                  {data.promptRanking.bottom.map((entry) => (
                    <p key={entry.prompt} className="dash-rank-row">
                      {entry.prompt} — <strong>{entry.score}</strong>{" "}
                      <TrendBadge pct={entry.trend.changePercentage} />
                    </p>
                  ))}
                </div>
                {data.promptRanking.fastestImproving || data.promptRanking.fastestDeclining ? (
                  <div>
                    <h3>Momentum</h3>
                    {data.promptRanking.fastestImproving ? (
                      <p className="dash-rank-row">
                        Fastest improving: {data.promptRanking.fastestImproving.prompt}{" "}
                        <TrendBadge
                          pct={data.promptRanking.fastestImproving.trend.changePercentage}
                        />
                      </p>
                    ) : null}
                    {data.promptRanking.fastestDeclining ? (
                      <p className="dash-rank-row">
                        Fastest declining: {data.promptRanking.fastestDeclining.prompt}{" "}
                        <TrendBadge
                          pct={data.promptRanking.fastestDeclining.trend.changePercentage}
                        />
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
