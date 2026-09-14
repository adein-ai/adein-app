"use client";

import { headlineSampleCaption } from "@/lib/visibility/v3/dashboard-publication";
import { apiFetch } from "@/lib/auth-client";
import { BrandBattleCard } from "@/app/components/dashboard/BrandBattleCard";
import { FreshCheckPanel } from "@/app/components/dashboard/FreshCheckPanel";
import { EngineRoster } from "@/app/components/dashboard/EngineRoster";
import { isPlatformConnected, type PlatformFilter } from "@/lib/dashboard-ui";
import type {
  DashboardPayload,
  DashboardRankingRow,
  DashboardTrendPoint,
} from "@/lib/types";
import { ENGINE_IDS, ENGINE_LABELS } from "@/lib/visibility/v3/constants";
import {
  formatScorePercent,
  methodChangeMarkers,
  presenceTierCopy,
} from "@/lib/visibility/v3/ui-labels";
import { useEffect, useMemo, useState } from "react";

/*
 * Executive Overview v2, the locked "Turn 8b" design from Claude Design.
 * 3-KPI row (Visibility with real sparkline · competitive position combining
 * rank and share of voice · owned citations) → presence-by-engine bars → "Where we
 * stand" competitor table → bottom activity strip.
 *
 * Data honesty: only Visibility has a per-day series (trend[]), so it is the
 * only KPI with a sparkline. Rank/Citations/SoV render value + real delta.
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

/* Per-engine display config (Turn 8b), tokens only (U21): the data-viz accents
   are theme-constant by design, but they still flow through their tokens so a
   palette change edits one file. Darker gradient starts are mixed from the
   same token instead of a second literal. */
/* Labels come from ENGINE_LABELS so every engine the pipeline knows (all seven ids, the two
   Google surfaces included) gets a row, and "Gemini" is never captioned "AI Overview". */
const ENGINE_STYLE: Record<string, { icon: string; color: string; mix: number }> = {
  chatgpt: { icon: "ti-message-2", color: "var(--accent)", mix: 82 },
  claude: { icon: "ti-sparkles", color: "var(--dv-cit)", mix: 72 },
  perplexity: { icon: "ti-search", color: "var(--dv-rank)", mix: 72 },
  gemini: { icon: "ti-brand-google", color: "var(--dv-blue)", mix: 72 },
  ai_overview: { icon: "ti-brand-google", color: "var(--dv-blue)", mix: 72 },
  ai_mode: { icon: "ti-brand-google", color: "var(--dv-vis)", mix: 72 },
  copilot: { icon: "ti-brand-windows", color: "var(--dv-blue)", mix: 72 },
};
const ENGINE_META: Record<string, { label: string; icon: string; color: string; gradFrom: string }> =
  Object.fromEntries(
    ENGINE_IDS.map((id) => {
      const style = ENGINE_STYLE[id] ?? { icon: "ti-sparkles", color: "var(--ink-500)", mix: 72 };
      return [
        id,
        {
          label: ENGINE_LABELS[id],
          icon: style.icon,
          color: style.color,
          gradFrom: `color-mix(in srgb, ${style.color} ${style.mix}%, black)`,
        },
      ];
    })
  );

const NOTIF_ICON: Record<string, { icon: string; color: string }> = {
  scan: { icon: "ti-circle-check", color: "var(--accent)" },
  recommendation: { icon: "ti-bulb", color: "var(--dv-cit)" },
  task: { icon: "ti-trending-up", color: "var(--dv-pos)" },
  discovery: { icon: "ti-search", color: "var(--dv-rank)" },
};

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

/* Smooth bezier path through trend points inside a 320x98 viewBox. */
function sparklinePaths(trend: DashboardTrendPoint[]): {
  line: string;
  area: string;
  points: Array<{ x: number; y: number }>;
} {
  const xs = { min: 6, max: 314 };
  const yFor = (score: number) => 6 + (1 - Math.min(100, Math.max(0, score)) / 100) * 86;
  const n = trend.length;
  const points = trend.map((p, i) => ({
    x: n === 1 ? xs.max : xs.min + (i / (n - 1)) * (xs.max - xs.min),
    y: yFor(p.score),
  }));
  if (points.length === 0) return { line: "", area: "", points: [] };
  let line = `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const cur = points[i];
    const cx = (prev.x + cur.x) / 2;
    line += ` C${cx.toFixed(1)},${prev.y.toFixed(1)} ${cx.toFixed(1)},${cur.y.toFixed(1)} ${cur.x.toFixed(1)},${cur.y.toFixed(1)}`;
  }
  const last = points[points.length - 1];
  const area = `${line} L${last.x.toFixed(1)},98 L${points[0].x.toFixed(1)},98 Z`;
  return { line, area, points };
}

function DeltaChip({
  value,
  label,
  suffix = "",
}: {
  value: number | null;
  label: "up" | "down" | "flat";
  suffix?: string;
}) {
  if (value === null || label === "flat") {
    return <span className="ov8-chip ov8-chip-flat">–</span>;
  }
  const neg = label === "down";
  return (
    <span className={`ov8-chip ${neg ? "ov8-chip-neg" : "ov8-chip-pos"}`}>
      <i className={`ti ${neg ? "ti-caret-down-filled" : "ti-caret-up-filled"}`} aria-hidden="true" />
      {suffix === " pts" ? Math.abs(value).toFixed(2) : Math.abs(value)}
      {suffix}
    </span>
  );
}

export function OverviewPanel({ viewData, dateRangeLabel, greetingBrand, onOpen }: OverviewPanelProps) {
  const [recent, setRecent] = useState<NotificationItem[]>([]);

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiFetch("/api/workspace/notifications");
        if (res.ok) {
          const json = await res.json();
          setRecent(((json.notifications ?? []) as NotificationItem[]).slice(0, 4));
        }
      } catch {
        // best-effort
      }
    })();
  }, []);

  const you = useMemo(
    () => viewData?.ranking.find((r) => r.isYou) ?? null,
    [viewData]
  );

  const citationsTotal = useMemo(
    () => viewData?.v3?.citationSummary?.totalCount ?? (viewData?.citations ?? []).reduce((sum, c) => sum + (c.count || 0), 0),
    [viewData]
  );

  const ownedCitationCount = viewData?.v3?.citationSummary?.ownedCount
    ?? (viewData?.citations ?? []).filter((c) => c.owned).reduce((sum, c) => sum + (c.count || 0), 0);
  const ownedCitationSources = viewData?.v3?.citationSummary?.ownedSourceCount ?? (viewData?.citations ?? []).filter(c => c.owned).length;
  const ownedCitationShare = citationsTotal > 0 ? Math.round((ownedCitationCount / citationsTotal) * 1000) / 10 : null;

  const top3Share = useMemo(() => {
    const rows = viewData?.promptAnalysis ?? [];
    if (rows.length === 0) return null;
    const top3 = rows.filter((r) => r.mentioned && r.position !== null && r.position <= 3).length;
    return Math.round((top3 / rows.length) * 100);
  }, [viewData]);

  const engines = useMemo(() => {
    const scores = viewData?.platformScores ?? {};
    const active = viewData?.activePlatforms ?? [];
    /* Two gates, both required: the engine is one we actually query, and this
       window really has data for it. Keyed on the engine id, never the label. */
    return Object.entries(ENGINE_META)
      .filter(
        ([key]) =>
          isPlatformConnected(key as PlatformFilter, active) &&
          scores[key]?.hasData === true &&
          // score is null when the windowed slice was unscoreable even though
          // the engine ran — that's "unknown", never 0 (mentionRate is
          // documented to be 0 in exactly that case, so it's no substitute).
          typeof scores[key]?.score === "number"
      )
      .map(([key, meta]) => {
        const s = scores[key];
        const value = Math.round(s.score as number);
        return {
          key,
          ...meta,
          value,
          delta: Math.round(s.delta),
          // false only when the producer said so: an older payload without the flag stays a dash.
          hasPrevious: s.hasPrevious !== false,
          promptCount: s.promptCount,
        };
      });
  }, [viewData]);

  if (!viewData) {
    return (
      <div className="dash-stub">
        <h1 className="dash-page-title">Welcome{greetingBrand ? `, ${greetingBrand}` : ""}</h1>
        <p className="dash-page-sub">Run your first scan to populate your Overview.</p>
      </div>
    );
  }

  const greeting = greetingForNow();
  const spark = sparklinePaths(viewData.trend);
  const hasSpark = viewData.trend.length >= 2;
  const v3 = viewData.v3 ?? null;
  // Method-change markers sit on the sparkline's own x range (6..314).
  const sparkMarkers = v3
    ? methodChangeMarkers(viewData.trend, v3.methodChanges).map((m) => ({ ...m, px: 6 + m.x * 308 }))
    : [];
  // v3 with nothing stored yet: every "0" below would be a gap read as a fact (U12).
  const v3Empty = Boolean(v3) && v3!.sampleCount === 0;
  // A null scoreDisplay is "not measured yet" (U3), never 0% / Low presence / steady.
  const unmeasured = viewData.scoreDisplay === null;
  const trendLabels =
    viewData.trend.length >= 2
      ? [
          viewData.trend[0],
          viewData.trend[Math.floor((viewData.trend.length - 1) / 3)],
          viewData.trend[Math.floor(((viewData.trend.length - 1) * 2) / 3)],
          viewData.trend[viewData.trend.length - 1],
        ].filter((p, i, arr) => arr.findIndex((q) => q.label === p.label) === i)
      : [];
  const scoreText = unmeasured
    ? v3
      ? formatScorePercent(null)
      : `${Math.round(viewData.score)}%`
    : formatScorePercent(viewData.scoreDisplay);
  const statusLine = unmeasured && v3
    ? { text: "Visibility not measured yet", cls: "ov8-status-flat" }
    : viewData.deltaDisplay.value === null
      ? { text: "Your visibility snapshot", cls: "ov8-status-flat" }
    : viewData.deltaDisplay.label === "up"
      ? { text: "Visibility is up", cls: "ov8-status-up" }
      : viewData.deltaDisplay.label === "down"
        ? { text: "Visibility has dipped", cls: "ov8-status-down" }
        : { text: "Visibility is steady", cls: "ov8-status-flat" };
  const topEngines = engines.slice(0, 2);
  const presenceTier = presenceTierCopy(unmeasured && v3 ? null : viewData.scoreDisplay ?? viewData.score).label;

  return (
    <div className="ov8-page">
      {/* Greeting */}
      <div>
        <div className="ov8-greeting">
          {greeting}, {greetingBrand || viewData.brandName}
        </div>
        <div className="ov8-subline">
          <span className="ov8-subline-brand">{viewData.brandName}</span>
          <span className="ov8-subline-dot" />
          <span className={statusLine.cls}>{statusLine.text}</span>
        </div>
      </div>

      {/* KPI ROW */}
      <div className="ov8-kpis">
        {/* Visibility */}
        <div className="ov8-kpi ov8-kpi-vis">
          <div className="ov8-eyebrow" title="Share of analysed answers that mention your brand: mentioned answers ÷ analysed answers × 100.">
            <span className="ov8-eyebrow-dot" style={{ background: "var(--dv-vis)" }} />
            Visibility
          </div>
          <div className="ov8-hero-row">
            <span className={`ov8-hero${unmeasured && v3 ? " is-unmeasured" : ""}`}>{scoreText}</span>
            {unmeasured && v3 ? null : <DeltaChip value={viewData.deltaDisplay.value} label={viewData.deltaDisplay.label} suffix=" pts" />}
          </div>
          <div className="ov8-spark-block">
            <div className="ov8-spark-caption">{v3 ? "Live window trend · " : "vs "}{dateRangeLabel.toLowerCase()}</div>
            {hasSpark ? (
              <div className="ov8-spark-grid">
                <div className="ov8-spark-yaxis">
                  <span>100%</span>
                  <span>75%</span>
                  <span>50%</span>
                  <span>25%</span>
                  <span>0%</span>
                </div>
                <div className="ov8-spark-body">
                  <div className="ov8-spark-canvas">
                    <div className="ov8-spark-gridlines">
                      <div /><div /><div /><div /><div />
                    </div>
                    <svg
                      viewBox="0 0 320 98"
                      preserveAspectRatio="none"
                      className="ov8-spark-svg"
                      role="img"
                      aria-label={`Visibility trend with ${viewData.trend.length} points; latest ${viewData.trend.at(-1)?.score ?? "not measured"}%`}
                    >
                      <defs>
                        <linearGradient id="ov8SparkVis" x1="0" x2="0" y1="0" y2="1">
                          <stop offset="0%" stopColor="var(--dv-vis)" stopOpacity=".32" />
                          <stop offset="100%" stopColor="var(--dv-vis)" stopOpacity="0" />
                        </linearGradient>
                      </defs>
                      <path d={spark.area} fill="url(#ov8SparkVis)" />
                      <path
                        d={spark.line}
                        fill="none"
                        stroke="var(--dv-vis)"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {spark.points.slice(0, -1).map((p, i) => (
                        <circle key={i} cx={p.x} cy={p.y} r="2.6" fill="var(--dv-vis)" />
                      ))}
                      {spark.points.length > 0 ? (
                        <>
                          <circle
                            cx={spark.points[spark.points.length - 1].x}
                            cy={spark.points[spark.points.length - 1].y}
                            r="7"
                            fill="var(--dv-vis)"
                            opacity=".25"
                          />
                          <circle
                            cx={spark.points[spark.points.length - 1].x}
                            cy={spark.points[spark.points.length - 1].y}
                            r="3.6"
                            fill="var(--dv-vis)"
                          />
                        </>
                      ) : null}
                      {sparkMarkers.map((m) => (
                        <g key={`${m.date}-${m.title}`} className="v3-method-marker">
                          <title>{m.title}</title>
                          <line x1={m.px} y1="4" x2={m.px} y2="98" strokeDasharray="2 3" />
                          <path d={`M${m.px},2 l4,4 l-4,4 l-4,-4 z`} />
                        </g>
                      ))}
                    </svg>
                  </div>
                  <div className="ov8-spark-xaxis">
                    {trendLabels.map((p) => (
                      <span key={p.date}>{p.label}</span>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="ov8-collecting">
                {v3
                  ? "The trend appears once two or more days in the window hold stored answers."
                  : "Collecting daily data, the trend appears after a few scans."}
              </div>
            )}
          </div>
          <div className="ov8-kpi-footer">
            <span className="ov8-tier-chip">{presenceTier}</span>
            {v3 ? (
              <span className="ov8-kpi-footnote">
                {v3.engineFilter ? `${v3.engineFilter.label}: ` : ""}
                {headlineSampleCaption(v3)}
              </span>
            ) : topEngines.length > 0 ? (
              <span className="ov8-kpi-footnote">
                Top engines: {topEngines.map((e) => `${e.label} ${e.value}%`).join(" · ")}
              </span>
            ) : null}
          </div>
        </div>

        {/* Competitive position: rank and share of voice describe the same comparison story. */}
        <div className="ov8-kpi ov8-kpi-position">
          <div
            className="ov8-eyebrow"
            title="Your rank by visibility and your share of all mentions earned by tracked brands, over the same answers."
          >
            <span className="ov8-eyebrow-dot" style={{ background: "var(--dv-rank)" }} />
            Competitive position
          </div>
          <div className="ov8-position-values">
            <div>
              <span className="ov8-position-label">Rank</span>
              <span className="ov8-hero">{you && you.visibility !== null ? `#${you.rank}` : "—"}</span>
            </div>
            <div>
              <span className="ov8-position-label">Share of voice</span>
              <span className="ov8-hero">
                {you && you.visibility !== null && typeof you.sov === "number" ? `${you.sov.toFixed(1)}%` : "—"}
              </span>
            </div>
          </div>
          <div className="ov8-kpi-body">
            <div className="ov8-kpi-caption">Compared with tracked brands · {dateRangeLabel.toLowerCase()}</div>
            {top3Share !== null ? (
              <div className="ov8-kpi-stat">
                Top-3 position in <strong>{top3Share}%</strong> of {v3 ? "analysed answers" : "tracked prompts"}
              </div>
            ) : (
              <div className="ov8-kpi-stat ov8-kpi-stat-muted">
                {v3 ? "No answers stored yet, so no prompt positions." : "Run a scan to see prompt positions."}
              </div>
            )}
          </div>
          <div className="ov8-kpi-footer">
            <button
              type="button"
              className="ov8-link"
              onClick={() => onOpen("insights", "competitors")}
            >
              View leaderboard <i className="ti ti-arrow-right" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Citations */}
        <div className="ov8-kpi ov8-kpi-cit">
          <div
            className="ov8-eyebrow"
            title="Owned citations are source links pointing to your website. Citation share is owned citations divided by all citations in the same answers."
          >
            <span className="ov8-eyebrow-dot" style={{ background: "var(--dv-cit)" }} />
            Owned citations
          </div>
          <div className="ov8-hero-row">
            <span className={`ov8-hero${v3Empty ? " is-unmeasured" : ""}`}>{v3Empty ? "\u2013" : ownedCitationCount}</span>
            {v3Empty || ownedCitationShare === null ? null : (
              <span className="ov8-citation-share">{ownedCitationShare.toFixed(1)}% share</span>
            )}
          </div>
          <div className="ov8-kpi-body">
            <div className="ov8-kpi-caption">Links to your website · {dateRangeLabel.toLowerCase()}</div>
            {v3Empty ? (
              <div className="ov8-kpi-stat ov8-kpi-stat-muted">No answers stored yet, so no citations to count.</div>
            ) : (
              <div className="ov8-kpi-stat">
                <strong>{citationsTotal}</strong> total citations across <strong>{v3?.citationSummary?.sourceCount ?? viewData.citations.length}</strong> sources
                {ownedCitationSources > 0 ? <> · <strong>{ownedCitationSources}</strong> owned sources</> : null}
              </div>
            )}
          </div>
          <div className="ov8-kpi-footer">
            <button type="button" className="ov8-link" onClick={() => onOpen("insights", "sources")}>
              View sources <i className="ti ti-arrow-right" aria-hidden="true" />
            </button>
          </div>
        </div>

      </div>

      {/* v3: the engine roster replaces the legacy presence list, every tile
          carries its method, location and sample count. Brand Battle sits
          under it, measured separately and never in the headline. */}
      {v3 ? (
        <>
          {v3.latestFreshCheck ? <FreshCheckPanel check={v3.latestFreshCheck} engineFilterLabel={v3.engineFilter?.label} /> : null}
          <EngineRoster
            roster={v3.roster}
            cadenceCopy={v3.cadenceCopy}
            previewNotice={v3.previewNotice}
            onOpenBilling={() => onOpen("workspace", "billing")}
          />
          <BrandBattleCard battle={v3.brandBattle} brandName={viewData.brandName} />
        </>
      ) : null}

      {/* PRESENCE BY ENGINE (legacy pipeline only) */}
      {v3 ? null : (
      <div className="ov8-card">
        <div className="ov8-card-head">
          <div className="ov8-eyebrow">
            <span className="ov8-eyebrow-dot" style={{ background: "var(--accent)" }} />
            Presence by engine
          </div>
          <span className="ov8-card-hint">
            Share of answers naming {viewData.brandName} · {dateRangeLabel}
          </span>
        </div>
        {engines.length === 0 ? (
          <p className="ov8-collecting">No analysed answers per engine yet.</p>
        ) : (
          <>
            <div className="ov8-engines">
              {engines.map((e) => (
                <div key={e.key} className="ov8-engine-row">
                  <span className="ov8-engine-name">
                    <span className="ov8-engine-icon" style={{ color: e.color }}>
                      <i className={`ti ${e.icon}`} aria-hidden="true" />
                    </span>
                    {e.label}
                  </span>
                  <div className="ov8-engine-track">
                    <div
                      className="ov8-engine-fill"
                      style={{
                        width: `${Math.min(100, Math.max(0, e.value))}%`,
                        background: `linear-gradient(90deg,${e.gradFrom},${e.color})`,
                        boxShadow: `0 0 12px color-mix(in srgb, ${e.color} 33%, transparent), inset 0 1px 0 color-mix(in srgb, var(--white) 25%, transparent)`,
                      }}
                    />
                  </div>
                  <span className="ov8-engine-score">{e.value}%</span>
                  {/* promptCount is distinct prompts, not samples. A bare "n=" beside an
                      answer-denominated score read as the sample size (R4-U5), so the unit is
                      spelled out. */}
                  <span className="ov8-engine-n">
                    {e.promptCount > 0 ? `${e.promptCount} prompt${e.promptCount === 1 ? "" : "s"}` : ""}
                  </span>
                  <span
                    className={`ov8-engine-delta ${
                      !e.hasPrevious ? "is-flat" : e.delta > 0 ? "is-pos" : e.delta < 0 ? "is-neg" : "is-flat"
                    }`}
                    title={!e.hasPrevious ? "No previous window to compare against" : undefined}
                  >
                    {!e.hasPrevious
                      ? "no prior window"
                      : e.delta > 0
                        ? `▲ ${e.delta} pts`
                        : e.delta < 0
                          ? `▼ ${Math.abs(e.delta)} pts`
                          : "–"}
                  </span>
                </div>
              ))}
            </div>
            <div className="ov8-engine-axis">
              <span>0%</span>
              <span>25%</span>
              <span>50%</span>
              <span>75%</span>
              <span>100%</span>
            </div>
          </>
        )}
      </div>
      )}

      {/* WHERE WE STAND */}
      <div className="ov8-card">
        <div className="ov8-card-head">
          <div>
            <div className="ov8-eyebrow">
              <span className="ov8-eyebrow-dot" style={{ background: "var(--accent)" }} />
              Where we stand
            </div>
            <div className="ov8-stand-row">
              <span className="ov8-stand-rank">{you && you.visibility !== null ? `#${you.rank}` : "—"}</span>
              {you && you.change !== 0 ? (
                <DeltaChip
                  value={you.change}
                  label={you.change > 0 ? "up" : "down"}
                  suffix=" pts"
                />
              ) : null}
              <span className="ov8-card-hint">
                Top {viewData.ranking.length} brands by AI visibility
              </span>
            </div>
          </div>
          <button
            type="button"
            className="ov8-link"
            onClick={() => onOpen("insights", "competitors")}
          >
            Open Competitors <i className="ti ti-arrow-right" aria-hidden="true" />
          </button>
        </div>
        <div className="ov8-table-wrap">
          <table className="ov8-table">
            <thead>
              <tr>
                <th className="ov8-th ov8-th-num">#</th>
                <th className="ov8-th">Brand</th>
                <th className="ov8-th ov8-th-right">Mentions</th>
                <th className="ov8-th ov8-th-right">Avg position</th>
                <th className="ov8-th ov8-th-right">Change</th>
                <th className="ov8-th ov8-th-right">Visibility</th>
              </tr>
            </thead>
            <tbody>
              {viewData.ranking.map((row) => (
                <RankingRow key={row.name} row={row} />
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ACTIVITY STRIP */}
      <div className="ov8-strip">
        {recent.map((n, i) => {
          const meta = NOTIF_ICON[n.type] ?? NOTIF_ICON.scan;
          return (
            <span key={i} className="ov8-strip-pill">
              <i className={`ti ${meta.icon}`} style={{ color: meta.color }} aria-hidden="true" />
              {n.title}
              <span className="ov8-strip-time">{timeAgo(n.at)}</span>
            </span>
          );
        })}
        <div className="ov8-strip-spacer" />
        <button
          type="button"
          className="ov8-strip-cta"
          onClick={() =>
            window.dispatchEvent(new CustomEvent("cleraeo:open-notifications"))
          }
        >
          See all notifications <i className="ti ti-arrow-right" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

function RankingRow({ row }: { row: DashboardRankingRow }) {
  // An unmeasured brand has no rank and no ring. Null is not a zero.
  const visibility = row.visibility;
  const ringColor =
    visibility === null
      ? "var(--ink-400)"
      : visibility >= 70
        ? "var(--accent)"
        : visibility >= 40
          ? "var(--dv-cit)"
          : "var(--dv-neg)";
  const RING_CIRC = 69.1; // 2π·11
  const ringDash =
    ((visibility === null ? 0 : Math.min(100, Math.max(0, visibility))) / 100) *
    RING_CIRC;

  return (
    <tr className={row.isYou ? "ov8-tr ov8-tr-you" : "ov8-tr"}>
      <td className="ov8-td ov8-td-num">{visibility === null ? "—" : row.rank}</td>
      <td className="ov8-td">
        <div className="ov8-brand-cell">
          <span className="ov8-brand-avatar" style={{ background: row.color }}>
            {row.initials}
          </span>
          <span className="ov8-brand-name">{row.name}</span>
          {row.isYou ? <span className="ov8-you-badge">YOU</span> : null}
          {row.insufficientData ? (
            <span title={`New brands need ${row.requiredDays ?? 3} days of scan data before visibility is comparable; until then the number is still settling.`} className="ov8-early-badge">
              Day {row.dataDays ?? 0}/{row.requiredDays ?? 3}
            </span>
          ) : null}
        </div>
      </td>
      <td className="ov8-td ov8-td-right">{row.mentions}</td>
      <td className="ov8-td ov8-td-right">{row.position > 0 ? row.position.toFixed(1) : "–"}</td>
      <td
        className={`ov8-td ov8-td-right ov8-td-change ${
          row.change > 0 ? "is-pos" : row.change < 0 ? "is-neg" : "is-flat"
        }`}
      >
        {row.change > 0
          ? `▲ ${row.change.toFixed(1)} pts`
          : row.change < 0
            ? `▼ ${Math.abs(row.change).toFixed(1)} pts`
            : "–"}
      </td>
      <td className="ov8-td ov8-td-right">
        {visibility === null ? (
          <span className="ov8-score-num">—</span>
        ) : (
          <span className="ov8-score-cell">
            <svg viewBox="0 0 28 28" className="ov8-score-ring" aria-hidden="true">
              <circle cx="14" cy="14" r="11" fill="none" stroke="var(--track)" strokeWidth="3.2" />
              <circle
                cx="14"
                cy="14"
                r="11"
                fill="none"
                stroke={ringColor}
                strokeWidth="3.2"
                strokeDasharray={`${ringDash.toFixed(1)} ${RING_CIRC}`}
                strokeLinecap="round"
                transform="rotate(-90 14 14)"
              />
            </svg>
            <span className="ov8-score-num">{visibility.toFixed(1)}%</span>
          </span>
        )}
      </td>
    </tr>
  );
}
