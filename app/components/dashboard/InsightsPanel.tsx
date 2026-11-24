"use client";

import { apiFetch } from "@/lib/auth-client";
import { KpiCard } from "@/app/components/ds/ui";
import { seriesColor, useWidth } from "@/app/components/ds/charts";
import type { Ga4Traffic } from "@/lib/ga4";
import type { DashboardPayload } from "@/lib/types";
import { useCallback, useEffect, useMemo, useState } from "react";

/*
 * Traffic, redesigned per docs/Dashboard Redesign/CHANGES.md "Section - Traffic".
 * Presentation only. Data: /api/workspace/ga4 (Ga4Traffic) and, for the
 * "Cited in AI answers" column, the existing /api/workspace/sources payload
 * joined in the UI. The retired blocks (executive summary, LLM ranking,
 * competitor weakness radar, prompt performance ranking) are not rendered.
 * Null is never shown as zero; there is no trend line (GA4 is one 30-day
 * aggregate, so no real time series exists).
 */

interface Ga4Payload {
  state: string;
  serviceEmail: string | null;
  traffic?: Ga4Traffic;
  stale?: boolean;
  cacheAgeMs?: number;
}

interface InsightsPanelProps {
  viewData: DashboardPayload | null;
  dateRangeLabel: string;
  onOpen: (hub: string, tab: string) => void;
}

/** Owned citation occurrences per normalised path, or null when unknown. */
type OwnedCitations = { byPath: Map<string, number>; total: number } | null;

const ASSISTANT_NAMES: Record<string, string> = {
  "chatgpt.com": "ChatGPT",
  "chat.openai.com": "ChatGPT",
  "perplexity.ai": "Perplexity",
  "gemini.google.com": "Gemini",
  "bard.google.com": "Gemini",
  "copilot.microsoft.com": "Copilot",
  "claude.ai": "Claude",
  "you.com": "You.com",
  "phind.com": "Phind",
  "chat.deepseek.com": "DeepSeek",
};

const TRACKED_ASSISTANT_COUNT = new Set(Object.values(ASSISTANT_NAMES)).size;

const nf = new Intl.NumberFormat("en-US");
const num = (n: number) => nf.format(n);

function ago(iso: string): string {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (!Number.isFinite(mins)) return "recently";
  if (mins < 60) return `${Math.max(1, mins)} minute${mins <= 1 ? "" : "s"} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

function formatDay(iso: string): string | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** No query string, no fragment, leading slash, no trailing slash. */
function normalisePath(raw: string): string {
  let p = raw.trim();
  const cut = p.search(/[?#]/);
  if (cut >= 0) p = p.slice(0, cut);
  if (!p.startsWith("/")) p = `/${p}`;
  if (p.length > 1) p = p.replace(/\/+$/, "");
  return p || "/";
}

interface AssistantRow {
  name: string;
  domains: string[];
  visits: number;
}

/** Older addresses of one assistant are summed into a single row. */
function groupAssistants(bySource: Ga4Traffic["bySource"]): AssistantRow[] {
  const map = new Map<string, AssistantRow>();
  for (const row of bySource) {
    const key = row.source.trim().toLowerCase();
    const name = ASSISTANT_NAMES[key] ?? row.source;
    const existing = map.get(name);
    if (existing) {
      existing.visits += row.visits;
      if (!existing.domains.includes(row.source)) existing.domains.push(row.source);
    } else {
      map.set(name, { name, domains: [row.source], visits: row.visits });
    }
  }
  return [...map.values()].sort((a, b) => b.visits - a.visits);
}



/* AI visits over time: soft teal line + light fill for the last 30 days, thin dashed line for the 30 before.
   Only drawn from GA4's real daily series; never interpolated or invented. */
function VisitsChart({ daily }: { daily: Array<{ date: string; visits: number }> }) {
  const { ref, width } = useWidth<HTMLDivElement>(720);
  const cur = daily.slice(-30);
  const prev = daily.length >= 60 ? daily.slice(-60, -30) : [];
  const H = 260;
  const pad = { l: 36, r: 8, t: 12, b: 28 };
  const max = Math.max(1, ...cur.map((d) => d.visits), ...prev.map((d) => d.visits));
  const step = Math.pow(10, Math.floor(Math.log10(max)));
  const top = Math.ceil(max / step) * step;
  const x = (i: number) => pad.l + (i / Math.max(1, cur.length - 1)) * (width - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - v / top) * (H - pad.t - pad.b);
  const line = (arr: Array<{ visits: number }>) => arr.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(d.visits).toFixed(1)}`).join(" ");
  const area = `${line(cur)} L${x(cur.length - 1).toFixed(1)} ${y(0)} L${x(0).toFixed(1)} ${y(0)} Z`;
  const ticks = [0, top / 2, top];
  const label = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const xTicks = [0, Math.round((cur.length - 1) / 3), Math.round(((cur.length - 1) * 2) / 3), cur.length - 1];
  const last = cur[cur.length - 1];
  return (
    <div className="tx-chart">
      <div ref={ref}>
      <svg width={width} height={H} role="img" aria-label={`AI visits per day for the last ${cur.length} days`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} className="tx-grid" />
            <text x={pad.l - 10} y={y(t) + 4} textAnchor="end" className="tx-ax">{Math.round(t)}</text>
          </g>
        ))}
        {prev.length === cur.length ? <path d={line(prev)} className="tx-prev" /> : null}
        <path d={area} className="tx-area" />
        <path d={line(cur)} className="tx-line" />
        {last ? <circle cx={x(cur.length - 1)} cy={y(last.visits)} r="3.5" className="tx-dot" /> : null}
        {xTicks.map((i) =>
          cur[i] ? (
            <text key={i} x={x(i)} y={H - 6} textAnchor={i === 0 ? "start" : i === cur.length - 1 ? "end" : "middle"} className="tx-ax">
              {label(cur[i].date)}
            </text>
          ) : null
        )}
      </svg>
      </div>
    </div>
  );
}

export function InsightsSkeleton() {
  return (
    <div className="rd" aria-busy="true" aria-label="Loading traffic">
      <div className="rd-ttl">
        <div>
          <span className="rd-sk" style={{ width: 120, height: 22, marginBottom: 8 }} />
          <span className="rd-sk" style={{ width: 360 }} />
        </div>
      </div>
      <div className="rd-kp">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rd-cd tv-kc">
            <span className="rd-sk" style={{ width: 90 }} />
            <span className="rd-sk" style={{ width: 100, height: 32, marginTop: 6 }} />
            <span className="rd-sk" style={{ width: 140, marginTop: 6 }} />
          </div>
        ))}
      </div>
      <section className="rd-s">
        <div className="rd-sh"><span className="rd-sk" style={{ width: 200, height: 16 }} /></div>
        <div className="rd-cd tv-rows">
          {[0, 1, 2].map((i) => (
            <div key={i} className="tv-skrow"><span className="rd-sk" /></div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function InsightsPanel({ viewData, onOpen }: InsightsPanelProps) {
  const [ga4, setGa4] = useState<Ga4Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [propertyDraft, setPropertyDraft] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [owned, setOwned] = useState<OwnedCitations>(null);
  const [copied, setCopied] = useState<"email" | "steps" | null>(null);
  const [floorOpen, setFloorOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const res = await apiFetch("/api/workspace/ga4");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to load");
      setGa4(json as Ga4Payload);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const connected = ga4?.state === "connected" && Boolean(ga4.traffic);
  const traffic = connected ? ga4?.traffic : undefined;

  // Existing sources endpoint, joined with topPages in the UI. A failure only
  // hides the "Cited in AI answers" column; nothing else depends on it.
  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const res = await apiFetch("/api/workspace/sources?windowDays=30", { signal: controller.signal });
        const json = await res.json();
        if (controller.signal.aborted || !res.ok) return;
        const byPath = new Map<string, number>();
        let total = 0;
        for (const row of (json.sources ?? []) as Array<{ owned: boolean; path: string; count: number }>) {
          if (!row.owned) continue;
          const key = normalisePath(row.path ?? "/");
          byPath.set(key, (byPath.get(key) ?? 0) + (row.count || 0));
          total += row.count || 0;
        }
        setOwned({ byPath, total });
      } catch {
        if (!controller.signal.aborted) setOwned(null);
      }
    })();
    return () => controller.abort();
  }, [connected]);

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

  async function copyText(text: string, which: "email" | "steps") {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(which);
      window.setTimeout(() => setCopied((c) => (c === which ? null : c)), 2000);
    } catch {
      setCopied(null);
    }
  }

  const assistants = useMemo(() => (traffic ? groupAssistants(traffic.bySource) : []), [traffic]);
  const sendingCount = assistants.filter((a) => a.visits > 0).length;
  const topAssistant = assistants[0] && assistants[0].visits > 0 ? assistants[0] : null;
  const pages = traffic?.topPages ?? [];
  const pageVisits = pages.reduce((sum, p) => sum + p.visits, 0);

  const brand = viewData?.brandName ?? "";
  const serviceEmail = ga4?.serviceEmail ?? null;
  const showCited = Boolean(owned && owned.total > 0);
  const state = ga4?.state ?? null;
  const isProblem = state === "no_access" || state === "bad_property";
  const showSetup = !loading && !loadFailed && Boolean(ga4) && !connected;

  const stepsText = [
    "Connect Google Analytics 4 to Adein",
    `1. In Google Analytics: Admin, Property access management, add ${serviceEmail ?? "the Adein service account email"} as Viewer.`,
    "2. Send the numeric property ID (Admin, Property details). It is numbers only, not the measurement ID that starts with G-.",
  ].join("\n");

  // Three separate counts: never divided into a conversion rate.
  const v3 = viewData?.v3 ?? null;
  const answersKnown = Boolean(viewData) && !(viewData!.scoreDisplay === null && v3) && viewData!.scoreDisplay !== null;
  const ownedCount = viewData
    ? v3?.citationSummary?.ownedCount ??
      (viewData.citations ?? []).filter((c) => c.owned).reduce((sum, c) => sum + (c.count || 0), 0)
    : null;
  const v3Empty = Boolean(v3) && v3!.sampleCount === 0;

  const scopeBits: string[] = [];
  if (connected && traffic) {
    if (brand) scopeBits.push(brand);
    scopeBits.push("Google Analytics 4");
    const day = formatDay(traffic.fetchedAt);
    scopeBits.push(day ? `last 30 days to ${day}` : "last 30 days");
    scopeBits.push(`synced ${ago(traffic.fetchedAt)}`);
  }

  if (loading && !ga4) return <InsightsSkeleton />;

  const setupCard = (
    <section className="rd-s tv-first" aria-labelledby="tv-setup">
      <div className="rd-cd tv-setup">
        <h2 id="tv-setup">{isProblem ? "Reconnect Google Analytics 4" : "Connect Google Analytics 4"}</h2>
        <p className="rd-note">Takes about 2 minutes. Google Analytics is the only source of the visit counts on this page.</p>
        <ol className="tv-steps">
          <li>
            <span>In Google Analytics, open Admin, then Property access management, and add this email as Viewer.</span>
            <div className="tv-copy">
              <input readOnly value={serviceEmail ?? "Service account email unavailable"} aria-label="Service account email" />
              {serviceEmail ? (
                <button type="button" className="rd-btn" onClick={() => void copyText(serviceEmail, "email")}>
                  {copied === "email" ? "Copied" : "Copy"}
                </button>
              ) : null}
            </div>
          </li>
          <li>
            <span>Paste the numeric property ID (Admin, then Property details).</span>
            <div className="tv-copy">
              <input
                inputMode="numeric"
                placeholder="123456789"
                aria-label="GA4 property ID"
                value={propertyDraft}
                onChange={(e) => setPropertyDraft(e.target.value)}
                aria-invalid={connectError ? true : undefined}
              />
              <button
                type="button"
                className="tv-btn"
                onClick={() => void connectGa4()}
                disabled={connecting || !propertyDraft.trim()}
              >
                {connecting ? "Connecting" : isProblem ? "Reconnect" : "Connect"}
              </button>
            </div>
            <span className="rd-note">Numbers only. This is not the measurement ID that starts with G-.</span>
            {connectError ? <span className="tv-field-err" role="alert">{connectError}</span> : null}
          </li>
        </ol>
        <div className="tv-aside">
          <span className="rd-note">Not the Google Analytics admin?</span>{" "}
          <button type="button" className="rd-link" onClick={() => void copyText(stepsText, "steps")}>
            {copied === "steps" ? "Copied" : "Copy these steps for them"}
          </button>
        </div>
        <div className="tv-see">
          <div className="tv-see-h">What you will see</div>
          <ul>
            <li>Visits AI assistants sent to your site, and the change from the previous 30 days</li>
            <li>Which assistant sent them</li>
            <li>The pages they landed on</li>
          </ul>
        </div>
      </div>
    </section>
  );

  const threeCounts = (
    <section className="rd-s" aria-labelledby="tv-three">
      <div className="rd-sh"><div><h2 id="tv-three">From answer to visit</h2></div></div>
      <div className="rd-cd tx-funnel">
        <div className="tx-step">
          <span className="tx-step-h">AI answers that name you</span>
          <b className={answersKnown ? undefined : "is-none"}>{answersKnown ? `${Number(viewData!.scoreDisplay).toFixed(1)}%` : "No data"}</b>
          <span className="tx-step-f">
            {answersKnown && v3 && v3.sampleCount > 0 ? <span>of {num(v3.sampleCount)} answers</span> : null}
            <button type="button" className="tx-link" onClick={() => onOpen("insights", "visibility")}>View visibility →</button>
          </span>
        </div>
        <i className="ti ti-chevron-right tx-arrow" aria-hidden="true" />
        <div className="tx-step">
          <span className="tx-step-h">Citations to your site</span>
          <b className={ownedCount === null || v3Empty ? "is-none" : undefined}>{ownedCount === null || v3Empty ? "No data" : num(ownedCount)}</b>
          <span className="tx-step-f">
            {ownedCount === null || v3Empty ? null : <span>links to your pages</span>}
            <button type="button" className="tx-link" onClick={() => onOpen("insights", "sources")}>View sources →</button>
          </span>
        </div>
        <i className="ti ti-chevron-right tx-arrow" aria-hidden="true" />
        <div className="tx-step">
          <span className="tx-step-h">Visits from AI</span>
          <b className={traffic ? "is-you" : "is-none"}>{traffic ? num(traffic.visits) : "No data"}</b>
          <span className="tx-step-f">
            <span>{traffic ? "Google Analytics 4" : "Connect Google Analytics"}</span>
            {traffic && pages.length > 0 ? (
              <button type="button" className="tx-link" onClick={() => document.getElementById("tv-land")?.scrollIntoView({ behavior: "smooth", block: "start" })}>View landing pages →</button>
            ) : null}
          </span>
        </div>
      </div>
    </section>
  );

  const floorNote = (
    <div className="tx-floor">
      <p>
        <b>These counts are a floor.</b> Many assistants don&apos;t pass a referrer, so some AI visits show up as &ldquo;Direct&rdquo;.{" "}
        <button type="button" className="tx-more" aria-expanded={floorOpen} onClick={() => setFloorOpen((v) => !v)}>
          {floorOpen ? "Read less" : "Read more"}
        </button>
      </p>
      {floorOpen ? (
        <p>
          Industry-wide, about 70% of AI-driven visits land in Direct, so the numbers here are a minimum. Keep your brand
          name and domain consistent and use UTM-tagged links in content AI cites to capture more of it.
          {traffic && (traffic.unknownAiLikeSources ?? []).length > 0
            ? ` We also spotted AI-like sources we don't count yet: ${(traffic.unknownAiLikeSources ?? []).join(", ")}.`
            : ""}
        </p>
      ) : null}
    </div>
  );

  return (
    <div className="rd">
      <div className="rd-ttl">
        <div>
          <h1>Traffic</h1>
          <p>Visits AI assistants sent to your site, and the pages they landed on.</p>
          {scopeBits.length > 0 ? <p className="tv-scope">{scopeBits.join(" · ")}</p> : null}
        </div>
      </div>

      {loadFailed ? (
        <div className="rd-cd rd-err tv-first">
          <span>Traffic could not be loaded.</span>
          <button type="button" className="rd-btn" onClick={() => void load()}>Try again</button>
        </div>
      ) : null}

      {state === "not_configured" ? (
        <div className="rd-cd tv-notice tv-first">
          <i className="rd-dot w" aria-hidden="true" />
          <span>
            Google Analytics is not available on our side yet, so visit counts cannot be shown. The two counts
            below still work.
          </span>
        </div>
      ) : null}
      {isProblem ? (
        <div className="rd-cd tv-notice tv-first" role="alert">
          <i className="rd-dot b" aria-hidden="true" />
          <span>
            {state === "no_access"
              ? "The Google Analytics connection was lost. Our service account no longer has Viewer access. Add it again below."
              : "Google Analytics property not found. Check the property ID below."}
          </span>
        </div>
      ) : null}
      {state === "api_error" ? (
        <div className="rd-cd tv-notice tv-first">
          <i className="rd-dot w" aria-hidden="true" />
          <span>Your property is connected, but the last sync failed. We retry automatically and there is nothing to do.</span>
        </div>
      ) : null}

      {showSetup ? setupCard : null}

      {traffic ? (
        <>
          {ga4?.stale ? (
            <div className="rd-cd tv-notice tv-first">
              <i className="rd-dot w" aria-hidden="true" />
              <span>The last sync failed. Showing the numbers from {ago(traffic.fetchedAt)}. We retry automatically.</span>
            </div>
          ) : null}

          <div className="rd-sh rc-summary-h"><div><h2>Visits</h2></div></div>
          <section className="ds-kpi-grid" aria-label="Key metrics">
            <KpiCard
              label="AI visits"
              icon="trend"
              value={num(traffic.visits)}
              change={traffic.previousVisits !== null && traffic.previousVisits !== undefined ? traffic.visits - traffic.previousVisits : null}
              digits={0}
              baseline={traffic.previousVisits !== null && traffic.previousVisits !== undefined ? `vs ${num(traffic.previousVisits)}` : null}
              title="Visits from AI assistants in the last 30 days, from Google Analytics."
            />
            <KpiCard label="Users" icon="user" value={num(traffic.users)} title="People who arrived from AI assistants in the last 30 days." />
            <KpiCard
              label="Share of traffic"
              icon="pie"
              value={traffic.trafficSharePct !== null ? `${traffic.trafficSharePct}%` : null}
              title="AI visits as a share of all visits to your site."
            />
            <KpiCard
              label="Top assistant"
              icon="spark"
              value={topAssistant ? topAssistant.name : null}
              baseline={topAssistant && traffic.visits > 0 ? `${Math.round((topAssistant.visits / traffic.visits) * 100)}% of AI visits` : null}
              title={topAssistant ? "The assistant sending the most visits." : "No AI visits in this period."}
            />
          </section>

          <div className="tx-row">
            <div className="rd-cd tx-time">
              <div className="tx-card-h">
                <h3>AI visits over time</h3>
                <span className="tx-legend"><i className="is-cur" />This period<i className="is-prev" />Previous</span>
              </div>
              {traffic.daily && traffic.daily.length >= 2 ? (
                <VisitsChart daily={traffic.daily} />
              ) : (
                <p className="tx-empty">Daily visits appear after the next Google Analytics sync.</p>
              )}
            </div>

            <div className="rd-cd tx-assist">
              <div className="tx-card-h"><h3>By assistant</h3></div>
              {traffic.visits === 0 ? (
                <p className="tx-empty">Google Analytics recorded 0 visits from AI assistants in the last 30 days.</p>
              ) : (
                <ul>
                  {assistants.filter((a) => a.visits > 0).map((a, i) => {
                    const share = traffic.visits > 0 ? (a.visits / traffic.visits) * 100 : 0;
                    return (
                      <li key={a.name}>
                        <div className="tx-a-top">
                          <i style={{ background: seriesColor(i) }} aria-hidden="true" />
                          <span className="tx-a-name">
                            <b>{a.name}</b>
                            <span>{a.domains.join(", ")}</span>
                          </span>
                          <b className="tx-a-v">{num(a.visits)}</b>
                          <span className="tx-a-p">{Math.round(share)}%</span>
                        </div>
                        <span className="tx-bar"><i style={{ width: `${(a.visits / Math.max(1, assistants[0]?.visits ?? 1)) * 100}%` }} /></span>
                      </li>
                    );
                  })}
                </ul>
              )}
              {traffic.visits > 0 && TRACKED_ASSISTANT_COUNT - sendingCount > 0 ? (
                <p className="tx-a-foot">{TRACKED_ASSISTANT_COUNT - sendingCount} other AI sources · no visits</p>
              ) : null}
            </div>
          </div>

          {threeCounts}

          <section className="rd-s">
            <div className="rd-sh"><div><h2>Landing pages</h2></div></div>
              <div className="rd-cd tx-land" id="tv-land">
                <div className="tx-card-h">
                  <h3>Where AI visitors land</h3>
                  {pages.length > 0 ? <span>Top {pages.length} pages · {num(pageVisits)} of {num(traffic.visits)} visits</span> : null}
                </div>
                {pages.length === 0 ? (
                  <p className="tx-empty">
                    {traffic.visits === 0 ? "No AI visits, so no landing pages yet." : "No landing pages were returned for this period."}
                  </p>
                ) : (
                  <>
                    <div className={`tx-lrow tx-lhead${showCited ? "" : " no-cite"}`} aria-hidden="true">
                      <span>Page</span><span>Share of AI visits</span>{showCited ? <span className="r">Cited in answers</span> : null}<span className="r">Visits</span>
                    </div>
                    {pages.map((row) => {
                      const share = traffic.visits > 0 ? (row.visits / traffic.visits) * 100 : 0;
                      const cited = owned?.byPath.get(normalisePath(row.page)) ?? 0;
                      return (
                        <div key={row.page} className={`tx-lrow${showCited ? "" : " no-cite"}`}>
                            <span className="tx-path" title={row.page}>{row.page}</span>
                            <span className="tx-share">
                              <span className="tx-bar"><i style={{ width: `${(row.visits / Math.max(1, pages[0]?.visits ?? 1)) * 100}%` }} /></span>
                              <span>{Math.round(share)}%</span>
                            </span>
                            {showCited ? (
                              <span className={`r tx-cite${cited > 0 ? "" : " is-not"}`}>
                                <i aria-hidden="true" />
                                {cited > 0 ? `${num(cited)} answer${cited === 1 ? "" : "s"}` : "Not cited"}
                              </span>
                            ) : null}
                            <b className="r">{num(row.visits)}</b>
                        </div>
                      );
                    })}
                  </>
                )}
              </div>
          </section>

          {floorNote}
        </>
      ) : (
        <>
          {threeCounts}
          {floorNote}
        </>
      )}
    </div>
  );
}
