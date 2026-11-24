"use client";

import { apiFetch } from "@/lib/auth-client";
import { ClassBreakdownDetails } from "@/app/components/dashboard/ClassBreakdownDetails";
import { EngineLogo } from "@/app/components/dashboard/EngineLogo";
import { FreshCheckPanel } from "@/app/components/dashboard/FreshCheckPanel";
import { isPlatformConnected, type PlatformFilter } from "@/lib/dashboard-ui";
import type { DashboardPayload, DashboardRankingRow, V3EngineTile } from "@/lib/types";
import { rateOf, weightedByClass, type ClassBreakdown } from "@/lib/visibility/prompt-class";
import { ENGINE_IDS, ENGINE_LABELS } from "@/lib/visibility/v3/constants";
import {
  engineLogoId,
  formatScorePercent,
  liveTileCopy,
  presenceTierCopy,
  tileStatusCopy,
} from "@/lib/visibility/v3/ui-labels";
import { useEffect, useMemo, useState } from "react";

/*
 * Overview, redesigned per docs/Dashboard Redesign/CHANGES.md section 1.
 * Presentation only: every number below comes from the same payload fields the
 * previous Overview read. Null is never shown as zero; trend elements appear
 * only once a previous scan exists.
 */

interface OverviewPanelProps {
  viewData: DashboardPayload | null;
  dateRangeLabel: string;
  greetingBrand: string;
  onOpen: (hub: string, tab: string) => void;
}

interface NotificationItem {
  type: string;
  title: string;
  at: string;
  href: string;
}

type ActivityState = { status: "loading" } | { status: "error" } | { status: "ok"; items: NotificationItem[] };

interface EngineCard {
  key: string;
  label: string;
  /** null = no data; the card says so in words. */
  value: number | null;
  /** Shown instead of a value when the engine has no data (status wording). */
  statusLabel: string | null;
  detail: string | null;
  addon: boolean;
  /** Caption while a scan is running: this engine already updated, or is still updating. */
  live: string | null;
  /** The value shown is the previous scan's while this engine is still running. */
  stale: boolean;
  /** v3: Discovery / Comparison / Branded mention rates behind `value`. */
  byClass: ClassBreakdown | null;
}

function timeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return "";
  const mins = Math.max(1, Math.round((Date.now() - then) / 60000));
  if (mins < 60) return `${mins}m`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.round(hours / 24);
  return days === 1 ? "Yesterday" : `${days}d`;
}

function greetingForNow(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function formatDay(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** "▲ 4.2 pts vs last scan", or null while there is no previous scan (never a flat zero). */
function DeltaLine({ value, label, suffix }: { value: number | null; label: "up" | "down" | "flat"; suffix: string }) {
  if (value === null || label === "flat") return null;
  const down = label === "down";
  return (
    <div className="rd-delta">
      <i className={down ? "dn" : "up"} aria-hidden="true">{down ? "▼" : "▲"}</i>
      <span>{Math.abs(value).toFixed(1)} {suffix} vs last scan</span>
    </div>
  );
}

function rosterCards(roster: V3EngineTile[]): EngineCard[] {
  return roster.map((tile) => {
    const copy = tileStatusCopy(tile.status, tile.engine);
    const hasValue = copy.showsData && tile.score !== null;
    return {
      key: tile.engine,
      label: tile.label,
      value: hasValue ? tile.score : null,
      statusLabel: hasValue ? null : copy.showsData ? "No data" : copy.label,
      detail: hasValue ? null : copy.detail,
      addon: tile.status === "addon",
      live: liveTileCopy(tile.liveState),
      stale: tile.liveState === "updating" || tile.liveState === "no_result",
      byClass: hasValue ? tile.byClass ?? null : null,
    };
  });
}

export function OverviewSkeleton() {
  return (
    <div className="rd" aria-busy="true" aria-label="Loading overview">
      <div className="rd-ttl">
        <div>
          <span className="rd-sk" style={{ width: 240, height: 22, marginBottom: 8 }} />
          <span className="rd-sk" style={{ width: 360 }} />
        </div>
      </div>
      <div className="rd-kp">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rd-cd rd-kc">
            <span className="rd-sk" style={{ width: 90 }} />
            <span className="rd-sk" style={{ width: 120, height: 32, marginTop: 6 }} />
            <span className="rd-sk" style={{ width: 150, marginTop: 6 }} />
          </div>
        ))}
      </div>
      <section className="rd-s">
        <div className="rd-sh"><h2>Engines</h2></div>
        <div className="rd-eng">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="rd-cd rd-ec">
              <span className="rd-sk" style={{ width: 80 }} />
              <span className="rd-sk" style={{ width: 70, height: 22 }} />
              <span className="rd-sk" style={{ height: 4 }} />
            </div>
          ))}
        </div>
      </section>
      <section className="rd-s">
        <div className="rd-sh"><h2>Where you stand</h2></div>
        <div className="rd-cd rd-tbl">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} style={{ padding: "16px 0", borderBottom: i === 4 ? 0 : "1px solid var(--rd-hr)" }}>
              <span className="rd-sk" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function OverviewPanel({ viewData, dateRangeLabel, greetingBrand, onOpen }: OverviewPanelProps) {
  const [activity, setActivity] = useState<ActivityState>({ status: "loading" });

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await apiFetch("/api/workspace/notifications");
        if (!res.ok) throw new Error("bad status");
        const json = await res.json();
        if (!cancelled) {
          setActivity({ status: "ok", items: ((json.notifications ?? []) as NotificationItem[]).slice(0, 4) });
        }
      } catch {
        if (!cancelled) setActivity({ status: "error" });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const you = useMemo(() => viewData?.ranking.find((r) => r.isYou) ?? null, [viewData]);

  const citationsTotal = useMemo(
    () =>
      viewData?.v3?.citationSummary?.totalCount ??
      (viewData?.citations ?? []).reduce((sum, c) => sum + (c.count || 0), 0),
    [viewData]
  );
  const ownedCitationCount =
    viewData?.v3?.citationSummary?.ownedCount ??
    (viewData?.citations ?? []).filter((c) => c.owned).reduce((sum, c) => sum + (c.count || 0), 0);
  const citationSources = viewData?.v3?.citationSummary?.sourceCount ?? viewData?.citations.length ?? 0;
  const ownedCitationShare = citationsTotal > 0 ? Math.round((ownedCitationCount / citationsTotal) * 1000) / 10 : null;

  // Share of answers placing the brand in the top 3, blended 70 / 15 / 15 by prompt class like
  // Visibility (2026-09-29). Legacy rows carry no class and read as Discovery.
  const top3Share = useMemo(() => {
    const rows = viewData?.promptAnalysis ?? [];
    if (rows.length === 0) return null;
    const share = weightedByClass(rows, (r) => r.promptClass, (group) =>
      rateOf(group, (r) => r.mentioned && r.position !== null && r.position <= 3)
    ).value;
    return share === null ? null : Math.round(share);
  }, [viewData]);

  // A scan is running for these cards: every card reserves its caption line so the grid does not
  // jump as engines finish, and one polite live region announces the count, not each card.
  const scanLive = Boolean(viewData?.v3?.liveRoster);
  const liveSummary = useMemo(() => {
    const live = viewData?.v3?.liveRoster;
    if (!live) return "";
    const inScan = live.filter((t) => t.liveState != null).length;
    const finished = live.filter((t) => t.liveState === "updated" || t.liveState === "no_result").length;
    return `Scan in progress: ${finished} of ${inScan} engines finished`;
  }, [viewData]);
  const engineCards: EngineCard[] = useMemo(() => {
    if (!viewData) return [];
    if (viewData.v3) return rosterCards(viewData.v3.liveRoster ?? viewData.v3.roster);
    const scores = viewData.platformScores ?? {};
    const active = viewData.activePlatforms ?? [];
    return ENGINE_IDS.filter(
      (key) =>
        isPlatformConnected(key as PlatformFilter, active) &&
        scores[key]?.hasData === true &&
        // A null score is "unknown", never 0.
        typeof scores[key]?.score === "number"
    ).map((key) => ({
      key,
      label: ENGINE_LABELS[key],
      value: Math.round(scores[key].score as number),
      statusLabel: null,
      detail: null,
      live: null,
      stale: false,
      addon: false,
      byClass: null,
    }));
  }, [viewData]);

  const v3 = viewData?.v3 ?? null;
  const v3Empty = Boolean(v3) && v3!.sampleCount === 0;
  const unmeasured = !viewData || viewData.scoreDisplay === null;
  const hasPrevious = viewData ? viewData.deltaDisplay.value !== null : false;
  const rankKnown = Boolean(you && you.visibility !== null);
  const brand = greetingBrand || viewData?.brandName || "";

  const scopeBits: string[] = [];
  if (viewData) scopeBits.push(viewData.brandName);
  if (v3) {
    const end = formatDay(v3.reportingScope?.end);
    scopeBits.push(end && v3.reportingScope?.mode !== "latest_scan" ? `${v3.windowDays}-day window to ${end}` : dateRangeLabel);
    if (v3.sampleCount > 0) scopeBits.push(`${v3.sampleCount} answers analysed`);
  } else if (viewData) {
    scopeBits.push(dateRangeLabel);
  }

  const presenceTier = presenceTierCopy(unmeasured ? null : viewData!.scoreDisplay ?? viewData!.score).label;

  return (
    <div className="rd">
      <div className="rd-ttl">
        <div>
          <h1>
            {greetingForNow()}
            {brand ? `, ${brand}` : ""}
          </h1>
          {scopeBits.length > 0 ? <p>{scopeBits.join(" · ")}</p> : null}
        </div>
      </div>

      {/* KPI row */}
      <div className="rd-kp">
        <div className="rd-cd rd-kc" style={{ "--rd-mk": "var(--rd-vis)" } as React.CSSProperties}>
          <div className="rd-kh">
            <span><i className="rd-dot" style={{ background: "var(--rd-vis)" }} />Visibility</span>
            <button type="button" className="rd-link" onClick={() => onOpen("insights", "visibility")}>View trend</button>
          </div>
          <div className={`rd-kv${!viewData || (unmeasured && v3) ? " is-none" : ""}`}>
            {!viewData || unmeasured
              ? v3 || !viewData
                ? "No data"
                : `${Math.round(viewData.score)}%`
              : formatScorePercent(viewData.scoreDisplay)}
          </div>
          {viewData && !(unmeasured && v3) ? (
            <DeltaLine value={viewData.deltaDisplay.value} label={viewData.deltaDisplay.label} suffix="pts" />
          ) : null}
          <div className="rd-ks">{viewData ? presenceTier : "Run your first scan to measure this"}</div>
        </div>

        <div className="rd-cd rd-kc" style={{ "--rd-mk": "var(--rd-rank)" } as React.CSSProperties}>
          <div className="rd-kh">
            <span><i className="rd-dot" style={{ background: "var(--rd-rank)" }} />Rank</span>
            <button type="button" className="rd-link" onClick={() => onOpen("insights", "competitors")}>View leaderboard</button>
          </div>
          <div className={`rd-kv${rankKnown ? "" : " is-none"}`}>{rankKnown ? `#${you!.rank}` : "No data"}</div>
          <div className="rd-ks">
            {top3Share !== null
              ? `Top 3 in ${top3Share}% of ${v3 ? "analysed answers" : "tracked prompts"}`
              : viewData
                ? v3
                  ? "No answers stored yet, so no prompt positions."
                  : "Run a scan to see prompt positions."
                : "Run your first scan to measure this"}
          </div>
        </div>

        <div className="rd-cd rd-kc" style={{ "--rd-mk": "var(--rd-sov)" } as React.CSSProperties}>
          <div className="rd-kh">
            <span><i className="rd-dot" style={{ background: "var(--rd-sov)" }} />Share of voice</span>
          </div>
          <div className={`rd-kv${rankKnown && typeof you!.sov === "number" ? "" : " is-none"}`}>
            {rankKnown && typeof you!.sov === "number" ? `${you!.sov.toFixed(1)}%` : "No data"}
          </div>
          <div className="rd-ks">{viewData ? "Among tracked brands" : "Run your first scan to measure this"}</div>
        </div>

        <div className="rd-cd rd-kc" style={{ "--rd-mk": "var(--rd-cit)" } as React.CSSProperties}>
          <div className="rd-kh">
            <span><i className="rd-dot" style={{ background: "var(--rd-cit)" }} />Owned citations</span>
            <button type="button" className="rd-link" onClick={() => onOpen("insights", "sources")}>View sources</button>
          </div>
          <div className={`rd-kv${!viewData || v3Empty ? " is-none" : ""}`}>{!viewData || v3Empty ? "No data" : ownedCitationCount}</div>
          <div className="rd-ks">
            {!viewData
              ? "Run your first scan to measure this"
              : v3Empty
                ? "No answers stored yet, so no citations to count."
                : ownedCitationShare !== null
                  ? `${ownedCitationShare.toFixed(1)}% of ${citationsTotal} citations across ${citationSources} sources`
                  : "No citations in this window"}
          </div>
        </div>
      </div>

      {v3?.latestFreshCheck ? (
        <div className="rd-s">
          <FreshCheckPanel check={v3.latestFreshCheck} engineFilterLabel={v3.engineFilter?.label} />
        </div>
      ) : null}

      {/* Engines */}
      <section className="rd-s" aria-labelledby="rd-ov-engines">
        <div className="rd-sh">
          <div>
            <h2 id="rd-ov-engines">Engines</h2>
            {v3 ? (
              <p>{v3.cadenceCopy}</p>
            ) : viewData ? (
              <p>Share of answers naming {viewData.brandName} · {dateRangeLabel}</p>
            ) : null}
          </div>
        </div>
        {v3?.previewNotice ? <p className="rd-note" style={{ marginBottom: 12 }}>{v3.previewNotice}</p> : null}
        {engineCards.length === 0 ? (
          <div className="rd-cd rd-empty">
            {viewData ? "No analysed answers per engine yet." : "Engine results appear after your first scan."}
          </div>
        ) : (
          <div className="rd-eng">
            {scanLive ? (
              <p className="rd-live" aria-live="polite">
                {liveSummary}
              </p>
            ) : null}
            {engineCards.map((e) => (
              <div key={e.key} className={`rd-cd rd-ec${e.stale ? " is-stale" : ""}`}>
                <div className="rd-en">
                  <EngineLogo id={engineLogoId(e.key)} size={16} tone="mono" />
                  {e.label}
                </div>
                {e.value === null ? (
                  <>
                    <div className="rd-ev is-none">{e.statusLabel ?? "No data"}</div>
                    {e.detail ? <p className="rd-note">{e.detail}</p> : null}
                    {e.addon ? (
                      <button type="button" className="rd-link" aria-label={`Add ${e.label}`} onClick={() => onOpen("workspace", "billing")}>
                        Add
                      </button>
                    ) : null}
                  </>
                ) : (
                  <>
                    <div className="rd-ev">{v3 ? formatScorePercent(e.value) : `${e.value}%`}</div>
                    <div className="rd-bar" aria-hidden="true">
                      <i style={{ width: `${Math.min(100, Math.max(0, e.value))}%` }} />
                    </div>
                    {e.byClass ? <ClassBreakdownDetails byClass={e.byClass} /> : null}
                  </>
                )}
                {scanLive ? <p className="rd-note">{e.live ?? "\u00a0"}</p> : null}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Where you stand */}
      <section className="rd-s" aria-labelledby="rd-ov-stand">
        <div className="rd-sh">
          <div>
            <h2 id="rd-ov-stand">Where you stand</h2>
            {viewData ? <p>Top {viewData.ranking.length} brands by AI visibility</p> : null}
          </div>
          <button type="button" className="rd-link" onClick={() => onOpen("insights", "competitors")}>Open Competitors</button>
        </div>
        {!viewData || viewData.ranking.length === 0 ? (
          <div className="rd-cd rd-empty">
            {viewData
              ? "No brands to compare yet."
              : "Run your first scan and your brand will be compared with the competitors you track."}
          </div>
        ) : (
          <div className="rd-cd rd-tbl">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Brand</th>
                  <th className="num">Mentions</th>
                  <th className="num">First mention</th>
                  <th className="num">Change</th>
                  <th className="num">Visibility</th>
                </tr>
              </thead>
              <tbody>
                {viewData.ranking.map((row) => (
                  <RankingRow key={row.name} row={row} hasPrevious={hasPrevious} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Recent activity */}
      <section className="rd-s" aria-labelledby="rd-ov-activity">
        <div className="rd-sh">
          <h2 id="rd-ov-activity">Recent activity</h2>
          <button
            type="button"
            className="rd-link"
            onClick={() => window.dispatchEvent(new CustomEvent("adein:open-notifications"))}
          >
            All notifications
          </button>
        </div>
        <div className="rd-cd">
          {activity.status === "loading" ? (
            <div className="rd-act" aria-busy="true">
              {[0, 1, 2].map((i) => (
                <div key={i}><span className="rd-sk" style={{ width: `${60 - i * 10}%` }} /></div>
              ))}
            </div>
          ) : activity.status === "error" ? (
            <div className="rd-err">
              <span>Recent activity could not be loaded.</span>
              <button type="button" className="rd-btn" onClick={() => {
                  setActivity({ status: "loading" });
                  setAttempt((n) => n + 1);
                }}>Try again</button>
            </div>
          ) : activity.items.length === 0 ? (
            <div className="rd-empty">No recent activity yet.</div>
          ) : (
            <div className="rd-act">
              {activity.items.map((n, i) => (
                <div key={i}>
                  <span>{n.title}</span>
                  <time dateTime={n.at}>{timeAgo(n.at)}</time>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function RankingRow({ row, hasPrevious }: { row: DashboardRankingRow; hasPrevious: boolean }) {
  // An unmeasured brand has no rank and no bar. Null is not a zero.
  const visibility = row.visibility;
  const change =
    !hasPrevious || row.change === null || row.change === 0 ? (
      "–"
    ) : (
      <span className={row.change > 0 ? "rd-tone-up" : "rd-tone-dn"}>
        {row.change > 0 ? "▲" : "▼"} {Math.abs(row.change).toFixed(1)} pts
      </span>
    );
  return (
    <tr className={row.isYou ? "you" : undefined}>
      <td>{visibility === null ? "–" : row.rank}</td>
      <td className="b">
        {row.name}
        {row.isYou ? <span className="rd-you">You</span> : null}
      </td>
      <td className="num">{row.mentions}</td>
      <td className="num">{typeof row.firstMentionShare === "number" ? `${Math.round(row.firstMentionShare)}%` : "–"}</td>
      <td className="num">{change}</td>
      <td className="num">
        {visibility === null ? (
          "No data"
        ) : (
          <span className="rd-vcell">
            <span className={`rd-bar${row.isYou ? " you" : ""}`} aria-hidden="true">
              <i style={{ width: `${Math.min(100, Math.max(0, visibility))}%` }} />
            </span>
            {visibility.toFixed(1)}%
          </span>
        )}
      </td>
    </tr>
  );
}
