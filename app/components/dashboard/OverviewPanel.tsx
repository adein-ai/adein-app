"use client";

import { headlineSampleCaption } from "@/lib/visibility/v3/dashboard-publication";
import { apiFetch } from "@/lib/auth-client";
import { BrandBattleCard } from "@/app/components/dashboard/BrandBattleCard";
import { FreshCheckPanel } from "@/app/components/dashboard/FreshCheckPanel";
import { MetricTrendCard } from "@/app/components/dashboard/MetricTrendCard";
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
 * 4-KPI row (Visibility with real sparkline · Rank · Citations · Share of
 * voice with the signature 3D donut) → presence-by-engine bars → "Where we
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

/* SoV donut segment palette: you first (share-of-voice cyan), then rank order. */
const DONUT_COLORS = [
  {
    top: "url(#ov8SovGrad)",
    mid: "color-mix(in srgb, var(--dv-sov) 68%, black)",
    wall: "color-mix(in srgb, var(--dv-sov) 50%, black)",
    legend: "var(--dv-sov)",
  },
  {
    top: "var(--dv-rank)",
    mid: "color-mix(in srgb, var(--dv-rank) 72%, black)",
    wall: "color-mix(in srgb, var(--dv-rank) 54%, black)",
    legend: "var(--dv-rank)",
  },
  {
    top: "var(--dv-cit)",
    mid: "color-mix(in srgb, var(--dv-cit) 72%, black)",
    wall: "color-mix(in srgb, var(--dv-cit) 54%, black)",
    legend: "var(--dv-cit)",
  },
  {
    top: "var(--dv-blue)",
    mid: "color-mix(in srgb, var(--dv-blue) 72%, black)",
    wall: "color-mix(in srgb, var(--dv-blue) 54%, black)",
    legend: "var(--dv-blue)",
  },
];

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

function greetingForNow(): { text: string; emoji: string } {
  const h = new Date().getHours();
  if (h < 12) return { text: "Good morning", emoji: "☀️" };
  if (h < 17) return { text: "Good afternoon", emoji: "🌤️" };
  return { text: "Good evening", emoji: "🌙" };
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

  const ownedCitationSources = viewData?.v3?.citationSummary?.ownedSourceCount ?? (viewData?.citations ?? []).filter(c => c.owned).length;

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

  const donut = useMemo(() => {
    const ranked = (viewData?.ranking ?? []).filter(
      (r) => typeof r.sov === "number" && r.sov !== null
    );
    if (ranked.length === 0) return null;
    const youFirst = [
      ...ranked.filter((r) => r.isYou),
      ...ranked.filter((r) => !r.isYou),
    ].slice(0, 3);
    const used = youFirst.reduce((s, r) => s + (r.sov ?? 0), 0);
    const others = Math.max(0, Math.round((100 - used) * 10) / 10);
    const segs = youFirst.map((r, i) => ({
      name: r.name,
      pct: r.sov ?? 0,
      isYou: !!r.isYou,
      colors: DONUT_COLORS[Math.min(i, DONUT_COLORS.length - 1)],
    }));
    if (others > 0.5) {
      segs.push({ name: "Others", pct: others, isYou: false, colors: DONUT_COLORS[3] });
    }
    return segs;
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

  const CIRC = 439.8; // 2π·70
  let donutAngle = -90;

  return (
    <div className="ov8-page">
      {/* Greeting */}
      <div>
        <div className="ov8-greeting">
          {greeting.text}, {greetingBrand || viewData.brandName}{" "}
          <span className="ov8-greeting-emoji">{greeting.emoji}</span>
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
          <div className="ov8-eyebrow" title={v3 ? "Share of analysed discovery answers that mention your brand: mentioned answers ÷ analysed answers × 100." : "0.5 × how often AI mentions you + 0.3 × how high you rank when mentioned + 0.2 × how many of your connected engines mention you. Full breakdown in Insights → Visibility."}>
            <span className="ov8-eyebrow-dot" style={{ background: "var(--dv-vis)" }} />
            Visibility score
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
                    <svg viewBox="0 0 320 98" preserveAspectRatio="none" className="ov8-spark-svg">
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
                Top engines: {topEngines.map((e) => `${e.label} ${e.value}`).join(" · ")}
              </span>
            ) : null}
          </div>
        </div>

        {/* Rank */}
        <div className="ov8-kpi ov8-kpi-rank">
          <div
            className="ov8-eyebrow"
            title="Your position among tracked brands, ordered by visibility score in this window."
          >
            <span className="ov8-eyebrow-dot" style={{ background: "var(--dv-rank)" }} />
            Rank
          </div>
          <div className="ov8-hero-row">
            <span className="ov8-hero">{you ? `#${you.rank}` : "—"}</span>
            <DeltaChip
              value={you && you.change !== 0 ? you.change : null}
              label={you && you.change > 0 ? "up" : you && you.change < 0 ? "down" : "flat"}
            />
          </div>
          <div className="ov8-kpi-body">
            <div className="ov8-kpi-caption">Among tracked brands · {dateRangeLabel.toLowerCase()}</div>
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
            title="How many times AI answers cited a source link about your category in this window, your own site and others."
          >
            <span className="ov8-eyebrow-dot" style={{ background: "var(--dv-cit)" }} />
            Citations
          </div>
          <div className="ov8-hero-row">
            <span className={`ov8-hero${v3Empty ? " is-unmeasured" : ""}`}>{v3Empty ? "\u2013" : citationsTotal}</span>
          </div>
          <div className="ov8-kpi-body">
            <div className="ov8-kpi-caption">Source links in AI answers · {dateRangeLabel.toLowerCase()}</div>
            {v3Empty ? (
              <div className="ov8-kpi-stat ov8-kpi-stat-muted">No answers stored yet, so no citations to count.</div>
            ) : (
              <div className="ov8-kpi-stat">
                Across <strong>{v3?.citationSummary?.sourceCount ?? viewData.citations.length}</strong> cited sources
                {ownedCitationSources > 0 ? (
                  <>
                    {" "}
                    · <strong>{ownedCitationSources}</strong> owned
                  </>
                ) : null}
              </div>
            )}
          </div>
          <div className="ov8-kpi-footer">
            <button type="button" className="ov8-link" onClick={() => onOpen("insights", "sources")}>
              View sources <i className="ti ti-arrow-right" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Share of voice */}
        <div className="ov8-kpi ov8-kpi-sov">
          <div
            className="ov8-eyebrow"
            title="Your mentions ÷ (your mentions + all tracked competitors' mentions) across the same answers."
          >
            <span className="ov8-eyebrow-dot" style={{ background: "var(--dv-sov)" }} />
            Share of voice
          </div>
          <div className="ov8-hero-row">
            <span className="ov8-hero">
              {you && typeof you.sov === "number" ? `${Math.round(you.sov)}%` : "—"}
            </span>
          </div>
          {donut ? (
            <>
              <div className="ov8-donut-stage">
                <div className="ov8-donut-tilt">
                  <svg viewBox="0 0 200 200" className="ov8-donut-svg">
                    <defs>
                      <linearGradient id="ov8SovGrad" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="color-mix(in srgb, var(--dv-sov) 70%, white)" />
                        <stop offset="100%" stopColor="color-mix(in srgb, var(--dv-sov) 85%, black)" />
                      </linearGradient>
                    </defs>
                    <ellipse cx="100" cy="150" rx="66" ry="11" fill="var(--ink-300)" opacity=".35" />
                    {/* depth wall */}
                    <g transform="translate(0,17)">
                      {(() => {
                        let a = -90;
                        return donut.map((s, i) => {
                          const dash = (s.pct / 100) * CIRC;
                          const el = (
                            <circle
                              key={`w${i}`}
                              cx="100"
                              cy="100"
                              r="70"
                              fill="none"
                              stroke={s.colors.wall}
                              strokeWidth="30"
                              strokeDasharray={`${dash.toFixed(1)} ${CIRC}`}
                              transform={`rotate(${a.toFixed(1)} 100 100)`}
                            />
                          );
                          a += (s.pct / 100) * 360;
                          return el;
                        });
                      })()}
                    </g>
                    {/* mid layer */}
                    <g transform="translate(0,8)" opacity=".55">
                      {(() => {
                        let a = -90;
                        return donut.map((s, i) => {
                          const dash = (s.pct / 100) * CIRC;
                          const el = (
                            <circle
                              key={`m${i}`}
                              cx="100"
                              cy="100"
                              r="70"
                              fill="none"
                              stroke={s.colors.mid}
                              strokeWidth="30"
                              strokeDasharray={`${dash.toFixed(1)} ${CIRC}`}
                              transform={`rotate(${a.toFixed(1)} 100 100)`}
                            />
                          );
                          a += (s.pct / 100) * 360;
                          return el;
                        });
                      })()}
                    </g>
                    {/* top face */}
                    {(() => {
                      donutAngle = -90;
                      return donut.map((s, i) => {
                        const dash = (s.pct / 100) * CIRC;
                        const el = (
                          <circle
                            key={`t${i}`}
                            cx="100"
                            cy="100"
                            r="70"
                            fill="none"
                            stroke={s.colors.top}
                            strokeWidth="30"
                            strokeDasharray={`${dash.toFixed(1)} ${CIRC}`}
                            transform={`rotate(${donutAngle.toFixed(1)} 100 100)`}
                          />
                        );
                        donutAngle += (s.pct / 100) * 360;
                        return el;
                      });
                    })()}
                    {/* highlight on your segment */}
                    {donut[0]?.isYou ? (
                      <circle
                        cx="100"
                        cy="100"
                        r="70"
                        fill="none"
                        stroke="color-mix(in srgb, var(--dv-sov) 35%, white)"
                        strokeWidth="4"
                        strokeDasharray={`${((donut[0].pct / 100) * CIRC).toFixed(1)} ${CIRC}`}
                        strokeLinecap="round"
                        transform="rotate(-90 100 100)"
                        opacity=".5"
                      />
                    ) : null}
                  </svg>
                </div>
                <div className="ov8-donut-center">
                  <span className="ov8-donut-value">
                    {you && typeof you.sov === "number" ? `${Math.round(you.sov)}%` : "—"}
                  </span>
                  <span className="ov8-donut-caption">Your share</span>
                </div>
              </div>
              <div className="ov8-donut-legend">
                {donut.map((s, i) => (
                  <span key={i} className="ov8-legend-item">
                    <span className="ov8-legend-swatch" style={{ background: s.colors.legend }} />
                    {s.name}
                    <strong>{Math.round(s.pct)}%</strong>
                  </span>
                ))}
              </div>
            </>
          ) : (
            <div className="ov8-collecting ov8-collecting-tall">
              Share of voice appears once competitor data is collected.
            </div>
          )}
        </div>
      </div>

      {/* v3: the engine roster replaces the legacy presence list, every tile
          carries its method, location and sample count. Brand Battle sits
          under it, measured separately and never in the headline. */}
      {v3 ? (
        <>
          <MetricTrendCard
            points={v3.publishedSeries ?? []}
            verifying={v3.headlineVerifying}
            change={v3.publishedChange}
            engineFilterLabel={v3.engineFilter?.label ?? null}
          />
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
                  <span className="ov8-engine-score">{e.value}</span>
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
                        ? `▲ ${e.delta}`
                        : e.delta < 0
                          ? `▼ ${Math.abs(e.delta)}`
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
              <span className="ov8-stand-rank">{you ? `#${you.rank}` : "—"}</span>
              {you && you.change !== 0 ? (
                <DeltaChip
                  value={you.change}
                  label={you.change > 0 ? "up" : "down"}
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
        <table className="ov8-table">
          <thead>
            <tr>
              <th className="ov8-th ov8-th-num">#</th>
              <th className="ov8-th">Brand</th>
              <th className="ov8-th">Status</th>
              <th className="ov8-th ov8-th-right">Mentions</th>
              <th className="ov8-th ov8-th-right">Avg position</th>
              <th className="ov8-th ov8-th-right">Change</th>
              <th className="ov8-th ov8-th-right">Score</th>
            </tr>
          </thead>
          <tbody>
            {viewData.ranking.map((row) => (
              <RankingRow key={row.name} row={row} />
            ))}
          </tbody>
        </table>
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
  // An unscored brand has no status and no ring, a null is not a zero and
  // "Behind" is a verdict we never earned.
  const visibility = row.visibility;
  const status =
    visibility === null
      ? null
      : visibility >= 70
        ? row.rank === 1
          ? { label: "Leading", cls: "is-teal" }
          : { label: "Strong", cls: "is-teal" }
        : visibility >= 40
          ? { label: "Competitive", cls: "is-amber" }
          : { label: "Behind", cls: "is-red" };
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
      <td className="ov8-td ov8-td-num">{row.rank}</td>
      <td className="ov8-td">
        <div className="ov8-brand-cell">
          <span className="ov8-brand-avatar" style={{ background: row.color }}>
            {row.initials}
          </span>
          <span className="ov8-brand-name">{row.name}</span>
          {row.isYou ? <span className="ov8-you-badge">YOU</span> : null}
          {row.insufficientData ? (
            <span title={`New brands need ${row.requiredDays ?? 3} days of scan data before their score is comparable, until then the number is still settling.`} className="ov8-early-badge">
              Day {row.dataDays ?? 0}/{row.requiredDays ?? 3}
            </span>
          ) : null}
        </div>
      </td>
      <td className="ov8-td">
        {status ? (
          <span className={`ov8-status ${status.cls}`}>{status.label}</span>
        ) : (
          "—"
        )}
      </td>
      <td className="ov8-td ov8-td-right">{row.mentions}</td>
      <td className="ov8-td ov8-td-right">{row.position > 0 ? row.position.toFixed(1) : "–"}</td>
      <td
        className={`ov8-td ov8-td-right ov8-td-change ${
          row.change > 0 ? "is-pos" : row.change < 0 ? "is-neg" : "is-flat"
        }`}
      >
        {row.change > 0
          ? `▲ ${row.change.toFixed(1)}`
          : row.change < 0
            ? `▼ ${Math.abs(row.change).toFixed(1)}`
            : "–"}
      </td>
      <td className="ov8-td ov8-td-right">
        {visibility === null ? (
          <span className="ov8-score-num">—</span>
        ) : (
          <span className="ov8-score-cell">
            <svg viewBox="0 0 28 28" className="ov8-score-ring">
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
            <span className="ov8-score-num">{visibility.toFixed(1)}</span>
          </span>
        )}
      </td>
    </tr>
  );
}
