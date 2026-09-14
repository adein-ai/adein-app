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
  /** v3: the reporting scope these numbers describe (same answers as the Overview figure). */
  scope?: { mode: string; label: string } | null;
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
  if (mins < 60) return `${Math.max(1, mins)} minute${mins === 1 ? "" : "s"} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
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
        <h1 className="dash-page-title">Traffic</h1>
        <p className="dash-page-sub">
          Proof that AI search sends real visitors, and where they land.
        </p>
      </header>

      {error ? <p className="dash-prompts-error">{error}</p> : null}
      {loading ? <p className="dash-page-sub">Loading insights…</p> : null}

      {data ? (
        <>
          {/* verdict strip */}
          {ga4?.state === "connected" && traffic ? (
            <div className="tf-verdict">
              <div className="tf-verdict-main">
                <span className="tf-verdict-num">{traffic.visits}</span>
                <span className="tf-verdict-copy">
                  visits from AI search in 30 days
                  {traffic.trafficSharePct !== null
                    ? ` · ${traffic.trafficSharePct}% of all traffic`
                    : ""}
                  {traffic.momChangePct !== null
                    ? ` · ${traffic.momChangePct >= 0 ? "▲" : "▼"} ${Math.abs(traffic.momChangePct)}% vs last month`
                    : ""}
                </span>
              </div>
            </div>
          ) : ga4 && ["no_access", "bad_property", "api_error"].includes(ga4.state) ? (
            <div className="tf-verdict tf-verdict-error">
              <div className="tf-verdict-main">
                <span className="tf-verdict-copy">
                  {ga4.state === "no_access"
                    ? "GA4 connection lost, our service account no longer has Viewer access. Re-add it below."
                    : ga4.state === "bad_property"
                      ? "GA4 property not found, double-check the property ID below."
                      : "GA4 is connected but the last sync failed, we'll retry automatically."}
                </span>
              </div>
            </div>
          ) : null}

          {/* Executive summary */}
          <div className="dash-card">
            <div className="dash-card-header">
              <div>
                <div className="dash-card-title">Executive summary</div>
                <div className="dash-card-sub">
                  Last updated {ago(data.generatedAt)} · {data.insightVersion}
                </div>
              </div>
              <span className="dash-page-sub">{data.scope?.label ?? "Last 30 days"}</span>
            </div>

            <div className="dash-summary-stats">
              <div title="Share of analysed answers that mention you">
                <strong>
                  {data.presence.score !== null ? `${data.presence.score.toFixed(2)}%` : "—"}
                </strong>
                <span>
                  Visibility{" "}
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
                Today&apos;s biggest opportunity, {data.summary.biggestOpportunity}{" "}
                {onOpenOpportunities ? (
                  <button type="button" className="dash-btn" onClick={onOpenOpportunities}>
                    Take Action →
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Traffic (GA4) */}
          <div className="dash-card">
            <div className="dash-card-header">
              <div>
                <div className="dash-card-title">AI search traffic (GA4)</div>
                <div className="dash-card-sub">
                  {ga4?.state === "connected" && traffic
                    ? `GA4 Connected ✓ · Last synced ${ago(traffic.fetchedAt)}${ga4.stale ? " (stale, refresh failed)" : ""}`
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
                    No AI-source visits recorded yet, this fills in as AI
                    assistants send traffic.
                  </p>
                )}

                {(traffic.topPages ?? []).length > 0 ? (
                  <div className="tf-pages">
                    <div className="tf-pages-title">Where AI visitors land</div>
                    {(traffic.topPages ?? []).map((row) => (
                      <div key={row.page} className="tf-page-row">
                        <span className="tf-page-path" title={row.page}>
                          {row.page}
                        </span>
                        <span className="tf-page-visits">{row.visits}</span>
                      </div>
                    ))}
                  </div>
                ) : null}
              </>
            ) : ga4?.state === "not_configured" ? (
              <p className="dash-page-sub">
                GA4 integration isn&apos;t configured on ClerAEO&apos;s side yet.
              </p>
            ) : !ga4 ? (
              <p className="dash-page-sub">
                Couldn&apos;t load traffic data right now, refresh to retry.
              </p>
            ) : ga4.state === "api_error" ? (
              <p className="dash-page-sub">
                Your GA4 property is connected; the last sync failed and will
                retry automatically. No action needed.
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

          {/* the honest-attribution card, nobody productizes this truth */}
          <div className="dash-card tf-honesty">
            <div className="dash-card-header">
              <div>
                <div className="dash-card-title">Your AI traffic is undercounted</div>
                <div className="dash-card-sub">
                  Industry-wide, ~70% of AI-referred visits land in analytics as
                  &quot;Direct&quot; because assistants strip referrer headers.
                </div>
              </div>
            </div>
            <p className="dash-page-sub">
              The numbers above are a floor, not a ceiling. To capture more of
              it: keep your brand name + domain consistent in AI answers (so
              typed-in visits correlate with scans), and use UTM-tagged links in
              any content AI assistants cite.
              {traffic && (traffic.unknownAiLikeSources ?? []).length > 0 ? (
                <>
                  {" "}
                  We also spotted AI-like sources we don&apos;t count yet:{" "}
                  {(traffic.unknownAiLikeSources ?? []).join(", ")}.
                </>
              ) : null}
            </p>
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
                    <div key={entry.platform} className="dash-dim-row tf-llm-row">
                      <span className="tf-llm-label">
                        <span className={`pp-echip pp-echip-${entry.platform.toLowerCase()}`}>
                          {entry.platform.toLowerCase() === "chatgpt"
                            ? "GPT"
                            : entry.platform.toLowerCase() === "claude"
                              ? "CLD"
                              : entry.platform.slice(0, 3).toUpperCase()}
                        </span>
                        {entry.platform.toLowerCase() === "chatgpt"
                          ? "ChatGPT"
                          : entry.platform.toLowerCase() === "claude"
                            ? "Claude"
                            : entry.platform}
                      </span>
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
                      <em>{entry.score}%</em>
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
                      weakest on {row.weakestLlm} ({row.score}% of answers), gap{" "}
                      {row.gapPct}% below their best
                    </span>
                    <span className="dash-source-tag">
                      {row.potentialGain} potential gain
                    </span>
                  </div>
                  {row.yourScoreSameLlm !== null ? (
                    <p className="dash-issue-rec">
                      → Your opportunity: {row.weakestLlm} mentions you in{" "}
                      {row.yourScoreSameLlm}% of answers vs {row.score}% for them.
                      Consider doubling down there.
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
                    : "Which prompts you win, and where to focus."}
                </div>
              </div>
            </div>
            {!data.promptRanking.unlocked ? (
              <div className="tf-unlock">
                <p className="dash-page-sub">
                  Your prompts are tracked, this ranking needs{" "}
                  <strong>14 days of history per prompt</strong> before the
                  numbers are trustworthy.{" "}
                  {data.promptRanking.progress.current}/
                  {data.promptRanking.progress.needed} prompts have enough
                  history so far. Unlocks: top prompts, bottom prompts, trend
                  analysis.
                </p>
                <div className="tf-unlock-track" role="img" aria-label={`${data.promptRanking.progress.current} of ${data.promptRanking.progress.needed} prompts ready`}>
                  <div
                    className="tf-unlock-fill"
                    style={{
                      width: `${Math.min(100, Math.round((data.promptRanking.progress.current / Math.max(1, data.promptRanking.progress.needed)) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            ) : (
              <div className="dash-prompt-rank-cols">
                <div>
                  <h3>Top performing</h3>
                  {data.promptRanking.top.map((entry, i) => (
                    <p key={entry.prompt} className="dash-rank-row">
                      {i + 1}. {entry.prompt}, <strong>{entry.score}%</strong>{" "}
                      <TrendBadge pct={entry.trend.changePercentage} />
                    </p>
                  ))}
                </div>
                <div>
                  <h3>Weakest (your biggest opportunity)</h3>
                  {data.promptRanking.bottom.map((entry) => (
                    <p key={entry.prompt} className="dash-rank-row">
                      {entry.prompt}, <strong>{entry.score}%</strong>{" "}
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
