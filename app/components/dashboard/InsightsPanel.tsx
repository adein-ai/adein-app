"use client";

import { apiFetch } from "@/lib/auth-client";
import type { Ga4Traffic } from "@/lib/ga4";
import type { DashboardPayload } from "@/lib/types";
import { formatScorePercent } from "@/lib/visibility/v3/ui-labels";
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

function DeltaLine({ visits, previous, pct }: { visits: number; previous: number | null; pct: number | null }) {
  if (previous === null) return null;
  const diff = visits - previous;
  if (diff === 0) return <div className="rd-delta">No change vs previous 30 days</div>;
  const down = diff < 0;
  return (
    <div className="rd-delta">
      <i className={down ? "dn" : "up"} aria-hidden="true">{down ? "▼" : "▲"}</i>
      <span>
        {num(Math.abs(diff))}
        {pct !== null ? ` (${Math.abs(pct)}%)` : ""} vs previous 30 days
      </span>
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

export function InsightsPanel({ viewData, dateRangeLabel, onOpen }: InsightsPanelProps) {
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
    "Connect Google Analytics 4 to ClerAEO",
    `1. In Google Analytics: Admin, Property access management, add ${serviceEmail ?? "the ClerAEO service account email"} as Viewer.`,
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
      <div className="rd-sh">
        <div>
          <h2 id="tv-three">Answers, citations and visits</h2>
          <p>Three separate counts, not steps of one funnel.</p>
        </div>
      </div>
      <div className="rd-cd tv-three">
        <div className="tv-col">
          <div className="tv-col-h">Answers that name you</div>
          <div className={`tv-col-v${answersKnown ? "" : " is-none"}`}>
            {answersKnown ? formatScorePercent(viewData!.scoreDisplay) : "No data"}
          </div>
          <div className="rd-note">
            {answersKnown
              ? `${v3 && v3.sampleCount > 0 ? `Of ${num(v3.sampleCount)} analysed answers` : "Share of analysed answers"} · ${dateRangeLabel}`
              : "Run a scan to measure this"}
          </div>
          <button type="button" className="rd-link" onClick={() => onOpen("insights", "visibility")}>View visibility</button>
        </div>
        <div className="tv-col">
          <div className="tv-col-h">Citations that point to your site</div>
          <div className={`tv-col-v${ownedCount === null || v3Empty ? " is-none" : ""}`}>
            {ownedCount === null || v3Empty ? "No data" : num(ownedCount)}
          </div>
          <div className="rd-note">
            {ownedCount === null || v3Empty ? "No stored answers to count citations in" : dateRangeLabel}
          </div>
          <button type="button" className="rd-link" onClick={() => onOpen("insights", "sources")}>View sources</button>
        </div>
        <div className="tv-col">
          <div className="tv-col-h">Visits from AI sources</div>
          <div className={`tv-col-v${traffic ? "" : " is-none"}`}>{traffic ? num(traffic.visits) : "No data"}</div>
          <div className="rd-note">
            {traffic ? "Google Analytics 4 · last 30 days" : "Connect Google Analytics to count them"}
          </div>
        </div>
      </div>
    </section>
  );

  const floorNote = (
    <section className="rd-s" aria-labelledby="tv-floor">
      <div className="rd-cd tv-floor">
        <h2 id="tv-floor">These counts are a floor</h2>
        <p>
          Most AI assistants do not pass a referrer, so many AI-driven visits are filed as Direct in Google
          Analytics. Industry-wide, about 70% land there. The visits counted here are a minimum, not the total.
        </p>
        {traffic && (traffic.unknownAiLikeSources ?? []).length > 0 ? (
          <p>We also spotted AI-like sources we do not count yet: {(traffic.unknownAiLikeSources ?? []).join(", ")}.</p>
        ) : null}
        {floorOpen ? (
          <p>
            To capture more of it, keep your brand name and domain consistent in AI answers so typed-in visits
            line up with scans, and use UTM-tagged links in any content AI assistants cite.
          </p>
        ) : null}
        <button type="button" className="rd-link" aria-expanded={floorOpen} onClick={() => setFloorOpen((v) => !v)}>
          {floorOpen ? "Read less" : "Read more"}
        </button>
      </div>
    </section>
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

          {/* KPI row */}
          <div className="rd-kp">
            <div className="rd-cd tv-kc">
              <div className="rd-kh"><span>AI visits</span></div>
              <div className="rd-kv tv-kv" title={num(traffic.visits)}>{num(traffic.visits)}</div>
              <DeltaLine visits={traffic.visits} previous={traffic.previousVisits} pct={traffic.momChangePct} />
              <div className="rd-ks">Last 30 days</div>
            </div>
            <div className="rd-cd tv-kc">
              <div className="rd-kh"><span>Users</span></div>
              <div className="rd-kv tv-kv" title={num(traffic.users)}>{num(traffic.users)}</div>
              <div className="rd-ks">Last 30 days</div>
            </div>
            {traffic.trafficSharePct !== null ? (
              <div className="rd-cd tv-kc">
                <div className="rd-kh"><span>Share of all traffic</span></div>
                <div className="rd-kv tv-kv">{traffic.trafficSharePct}%</div>
                <div className="rd-ks">Of all visits to your site</div>
              </div>
            ) : null}
            <div className="rd-cd tv-kc">
              <div className="rd-kh"><span>Top assistant</span></div>
              <div className={`rd-kv tv-kv${topAssistant ? "" : " is-none"}`} title={topAssistant?.name}>
                {topAssistant ? topAssistant.name : "None"}
              </div>
              <div className="rd-ks">
                {topAssistant && traffic.visits > 0
                  ? `${Math.round((topAssistant.visits / traffic.visits) * 100)}% of AI visits`
                  : "No AI visits in this period"}
              </div>
            </div>
          </div>

          {threeCounts}

          {/* Visits by AI assistant */}
          <section className="rd-s" aria-labelledby="tv-assist">
            <div className="rd-sh">
              <div>
                <h2 id="tv-assist">Visits by AI assistant</h2>
                <p>Last 30 days</p>
              </div>
            </div>
            {traffic.visits === 0 ? (
              <div className="rd-cd rd-empty">
                Google Analytics is connected. It recorded 0 visits from AI assistants in the last 30 days.
              </div>
            ) : (
              <div className="rd-cd tv-rows">
                {assistants.filter((a) => a.visits > 0).map((a) => {
                  const share = traffic.visits > 0 ? (a.visits / traffic.visits) * 100 : 0;
                  return (
                    <div key={a.name} className="tv-r">
                      <div className="tv-lab" title={`${a.name} · ${a.domains.join(", ")}`}>
                        <span className="tv-name">{a.name}</span>
                        <span className="tv-dom">{a.domains.join(", ")}</span>
                      </div>
                      <div className="rd-bar" aria-hidden="true">
                        <i style={{ width: `${Math.min(100, Math.max(0, share))}%` }} />
                      </div>
                      <span className="tv-pct">{Math.round(share)}%</span>
                      <span className="tv-val">{num(a.visits)}</span>
                    </div>
                  );
                })}
              </div>
            )}
            {traffic.visits > 0 ? (
              <p className="rd-note tv-foot">
                {TRACKED_ASSISTANT_COUNT - sendingCount > 0
                  ? `The other ${TRACKED_ASSISTANT_COUNT - sendingCount} AI sources we track sent no visits in this period.`
                  : "Every AI source we track sent visits in this period."}
              </p>
            ) : null}
          </section>

          {/* Where AI visitors land */}
          <section className="rd-s" aria-labelledby="tv-land">
            <div className="rd-sh">
              <div>
                <h2 id="tv-land">Where AI visitors land</h2>
                {pages.length > 0 ? (
                  <p>Top {pages.length} pages · {num(pageVisits)} of {num(traffic.visits)} AI visits</p>
                ) : null}
              </div>
            </div>
            {pages.length === 0 ? (
              <div className="rd-cd rd-empty">
                {traffic.visits === 0 ? "No AI visits, so no landing pages yet." : "No landing pages were returned for this period."}
              </div>
            ) : (
              <div className="rd-cd rd-tbl">
                <table className="tv-table">
                  <thead>
                    <tr>
                      <th>Page</th>
                      <th className="tv-share-h">Share of AI visits</th>
                      {showCited ? <th className="num tv-cited-h">Cited in AI answers</th> : null}
                      <th className="num tv-visits-h">Visits</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pages.map((row) => {
                      const share = traffic.visits > 0 ? (row.visits / traffic.visits) * 100 : 0;
                      const cited = owned?.byPath.get(normalisePath(row.page)) ?? 0;
                      return (
                        <tr key={row.page}>
                          <td className="b"><span className="tv-path" title={row.page}>{row.page}</span></td>
                          <td>
                            <span className="tv-share">
                              <span className="rd-bar" aria-hidden="true">
                                <i style={{ width: `${Math.min(100, Math.max(0, share))}%` }} />
                              </span>
                              {Math.round(share)}%
                            </span>
                          </td>
                          {showCited ? (
                            <td className="num">{cited > 0 ? `${num(cited)} answer${cited === 1 ? "" : "s"}` : "None"}</td>
                          ) : null}
                          <td className="num tv-strong">{num(row.visits)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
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
