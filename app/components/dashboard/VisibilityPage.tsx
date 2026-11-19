"use client";

import { ClassBreakdownDetails } from "@/app/components/dashboard/ClassBreakdownDetails";
import { layoutQuadrantLabels } from "@/lib/visibility/quadrant-labels";
import { EngineLogo } from "@/app/components/dashboard/EngineLogo";
import { classifySourceType, SOURCE_TYPE_LABELS } from "@/lib/source-types";
import type { PlatformFilter } from "@/lib/dashboard-ui";
import type {
  DashboardCitationRow,
  DashboardPayload,
  DashboardQuadrantRow,
  DashboardTrendPoint,
  V3EngineTile,
} from "@/lib/types";
import { ENGINE_LABELS } from "@/lib/visibility/v3/constants";
import {
  COVERAGE_DENOMINATOR_NOTE,
  engineLogoId,
  entitledTiles,
  formatCoverage,
  formatSampleCount,
  formatScorePercent,
  methodChangeMarkers,
  missingEnginesCopy,
  observedEngineCount,
  presenceTierCopy,
  tileStatusCopy,
} from "@/lib/visibility/v3/ui-labels";
import { Component, useMemo, useState, type ErrorInfo, type ReactNode } from "react";

/*
 * Visibility, redesigned per docs/Dashboard Redesign/CHANGES.md section 3.
 * Presentation only: every figure is read from the same dashboard payload the
 * previous Visibility page read (score, trend, ranking, matrix, topics,
 * citations, quadrant, roster). Null is never shown as zero, trend elements
 * appear only when a real time series exists, and no verdict sentence is
 * generated.
 */

type Dimension = "engine" | "competitor" | "topic" | "source";

const DIMENSIONS: Array<{ id: Dimension; label: string }> = [
  { id: "engine", label: "By engine" },
  { id: "competitor", label: "By competitor" },
  { id: "topic", label: "By topic" },
  { id: "source", label: "By source" },
];

export interface VisibilityPageProps {
  viewData: DashboardPayload;
  dateRangeLabel: string;
  /** Existing page subtitle (engines collected from, never-a-zero wording). */
  subtitle: string;
  scanError: string | null;
  /** "2 of 4 runs left this month, resets 1 Oct", when the workspace has a quota line. */
  onDemandText: string | null;
  platform: PlatformFilter;
  platformOptions: Array<{ value: PlatformFilter; label: string; disabled?: boolean }>;
  onPlatformChange: (next: PlatformFilter) => void;
  onOpen: (hub: string, tab: string) => void;
  onOpenTopic: (topic: string) => void;
}

/* ------------------------------------------------------------------ */
/* Section error boundary: one module failing must not take the page.   */
/* ------------------------------------------------------------------ */

class SectionBoundary extends Component<
  { label: string; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Visibility section failed", this.props.label, error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="rd-cd rd-err">
        <span>{this.props.label} could not be shown.</span>
        <button type="button" className="rd-btn" onClick={() => this.setState({ failed: false })}>
          Try again
        </button>
      </div>
    );
  }
}

/* ------------------------------------------------------------------ */
/* Loading skeleton, in the final shape                                 */
/* ------------------------------------------------------------------ */

export function VisibilitySkeleton() {
  return (
    <div className="rd" aria-busy="true" aria-label="Loading visibility">
      <div className="rd-ttl">
        <div>
          <span className="rd-sk" style={{ width: 140, height: 22, marginBottom: 8 }} />
          <span className="rd-sk" style={{ width: 340 }} />
        </div>
      </div>
      <div className="rd-cd vz-head" style={{ marginTop: 32 }}>
        <span className="rd-sk" style={{ width: 160, height: 34 }} />
        <span className="rd-sk" style={{ height: 8, marginTop: 16 }} />
        <span className="rd-sk" style={{ width: 300, marginTop: 16 }} />
      </div>
      <section className="rd-s">
        <div className="rd-sh"><h2>Visibility over time</h2></div>
        <div className="rd-cd vz-chartwrap">
          <span className="rd-sk" style={{ height: 220 }} />
        </div>
      </section>
      <section className="rd-s">
        <div className="rd-sh"><h2>Break my visibility down</h2></div>
        <div className="rd-cd vz-rows">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="vz-r">
              <span className="rd-sk" style={{ width: 120 }} />
              <span className="rd-sk" style={{ height: 8 }} />
              <span className="rd-sk" style={{ width: 50, justifySelf: "end" }} />
            </div>
          ))}
        </div>
      </section>
      <section className="rd-s">
        <div className="rd-sh"><h2>Where you sit</h2></div>
        <div className="rd-cd vz-chartwrap">
          <span className="rd-sk" style={{ height: 300 }} />
        </div>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                  */
/* ------------------------------------------------------------------ */

export function VisibilityPage({
  viewData,
  dateRangeLabel,
  subtitle,
  scanError,
  onDemandText,
  platform,
  platformOptions,
  onPlatformChange,
  onOpen,
  onOpenTopic,
}: VisibilityPageProps) {
  const v3 = viewData.v3 ?? null;
  return (
    <div className="rd">
      <div className="rd-ttl">
        <div>
          <h1>Visibility</h1>
          {subtitle ? <p>{subtitle}</p> : null}
          {scanError ? <p className="vz-neg">{scanError}</p> : null}
          {v3 ? (
            <p className="vz-note">
              {v3.cadenceCopy}
              {viewData.lastScanAt ? ` · latest answer ${new Date(viewData.lastScanAt).toLocaleString()}` : ""}
              {onDemandText ? ` · ${onDemandText}` : ""}
            </p>
          ) : viewData.lastScanAt ? (
            <p className="vz-note">
              Latest scan: {new Date(viewData.lastScanAt).toLocaleString()} · scan #{viewData.scanCount}. Run now again to refresh all cards.
            </p>
          ) : null}
        </div>
        <label className="vz-filter">
          <span>AI engine</span>
          <select
            value={platform}
            onChange={(event) => onPlatformChange(event.target.value as PlatformFilter)}
            aria-label="Filter visibility by AI engine"
          >
            {platformOptions.map((option) => (
              <option key={option.value} value={option.value} disabled={option.disabled}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <SectionBoundary label="The headline">
        <HeadlineBand viewData={viewData} dateRangeLabel={dateRangeLabel} />
      </SectionBoundary>

      <section className="rd-s" aria-labelledby="vz-time">
        <div className="rd-sh">
          <div>
            <h2 id="vz-time">Visibility over time</h2>
            <p>
              {v3?.engineFilter ? `${v3.engineFilter.label} only · ` : ""}
              {dateRangeLabel}
            </p>
          </div>
        </div>
        <SectionBoundary label="The trend">
          <TrendBlock viewData={viewData} />
        </SectionBoundary>
      </section>

      <section className="rd-s" aria-labelledby="vz-break">
        <SectionBoundary label="The breakdown">
          <Breakdown viewData={viewData} onOpen={onOpen} onOpenTopic={onOpenTopic} />
        </SectionBoundary>
      </section>

      <section className="rd-s" aria-labelledby="vz-sit">
        <div className="rd-sh">
          <div>
            <h2 id="vz-sit">Where you sit</h2>
            <p>How often AI answers mention a brand, against how high it lands when they do.</p>
          </div>
        </div>
        <SectionBoundary label="The quadrant">
          <Quadrant quadrant={viewData.quadrant} />
        </SectionBoundary>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* No scan yet (replaces the old "No scans yet" stub)                   */
/* ------------------------------------------------------------------ */

export function VisibilityNoScan({
  timedOut,
  scanError,
  scanning,
  actionLabel,
  onRun,
}: {
  timedOut: boolean;
  scanError: string | null;
  scanning: boolean;
  actionLabel: string;
  onRun: () => void;
}) {
  return (
    <div className="rd">
      <div className="rd-ttl">
        <div>
          <h1>{timedOut ? "Scan is taking longer than expected" : "No scans yet"}</h1>
          <p>
            {timedOut
              ? "Your first scan hasn't finished yet, run a fresh check or check back shortly."
              : "Run your first scan to populate visibility with live results."}
          </p>
          {scanError ? <p className="vz-neg">{scanError}</p> : null}
        </div>
      </div>
      <div style={{ marginTop: 24 }}>
        <button type="button" className="vz-run" onClick={onRun} disabled={scanning}>
          {scanning ? "Scanning…" : actionLabel}
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 1. Headline band                                                      */
/* ------------------------------------------------------------------ */

function HeadlineBand({ viewData, dateRangeLabel }: { viewData: DashboardPayload; dateRangeLabel: string }) {
  const v3 = viewData.v3 ?? null;
  const measured = viewData.scoreDisplay !== null;
  // v3: an unmeasured window has no headline. Never print the legacy 0.
  const unmeasured = !measured && Boolean(v3);
  const score = measured ? (viewData.scoreDisplay as number) : v3 ? null : viewData.score;
  const tier = presenceTierCopy(score);
  const dot = score === null ? "" : score >= 70 ? "g" : "w";

  const you = viewData.ranking.find((r) => r.isYou) ?? null;
  const rankKnown = Boolean(you && you.visibility !== null);

  const facts: string[] = [];
  if (rankKnown && you) facts.push(`#${you.rank} of ${viewData.ranking.length}`);
  if (v3) {
    const answers = v3.engineFilter ? v3.engineFilter.sampleCount : v3.sampleCount;
    if (answers > 0) facts.push(`${answers} answer${answers === 1 ? "" : "s"}`);
    if (!v3.engineFilter) {
      const entitled = entitledTiles(v3.roster).length;
      if (entitled > 0) facts.push(`${observedEngineCount(v3.roster)} of ${entitled} engines`);
    }
  } else {
    const prompts = new Set((viewData.promptAnalysis ?? []).map((r) => r.prompt)).size;
    if (prompts > 0) facts.push(`${prompts} prompt${prompts === 1 ? "" : "s"}`);
  }
  // A previous scan is what makes a change exist. A null value means there is nothing to compare.
  const delta = unmeasured ? null : viewData.deltaDisplay.value;
  if (delta !== null) {
    facts.push(
      viewData.deltaDisplay.label === "flat"
        ? "flat vs previous"
        : `${viewData.deltaDisplay.label === "up" ? "▲" : "▼"} ${Math.abs(delta).toFixed(1)} pts vs previous`
    );
  }
  // The parts behind the figure shown: the selected engine's when an engine is filtered.
  const byClass = v3?.engineFilter
    ? v3.roster.find((tile) => tile.engine === v3.engineFilter?.engine)?.byClass ?? null
    : v3?.visibilityByClass ?? null;
  const scopeLabel = v3?.reportingScope?.label ?? dateRangeLabel;
  const missing = v3 && !v3.engineFilter && v3.coverage.ratio !== null && v3.coverage.ratio < 1 ? missingEnginesCopy(v3.roster) : null;

  return (
    <div className="rd-cd vz-head" style={{ marginTop: 32 }}>
      <div className="vz-headtop">
        <span className="vz-hlab">Visibility</span>
        {score !== null ? (
          <span className="vz-tier">
            <i className={`rd-dot ${dot}`} aria-hidden="true" />
            {tier.label}
          </span>
        ) : null}
      </div>
      <div className={`vz-big${score === null ? " is-none" : ""}`}>
        {score === null ? "No data" : v3 ? formatScorePercent(score) : `${Math.round(score)}%`}
      </div>
      <div className="rd-bar vz-prog" role="img" aria-label={score === null ? "No data" : `Visibility ${Math.round(score)} percent`}>
        {score !== null ? <i style={{ width: `${Math.min(100, Math.max(0, score))}%` }} /> : null}
      </div>
      {score !== null && byClass ? (
        <div style={{ marginTop: 10 }}>
          <ClassBreakdownDetails byClass={byClass} />
        </div>
      ) : null}
      {score === null && viewData.confidence.message ? (
        <p className="vz-note" style={{ marginTop: 12 }}>{viewData.confidence.message}</p>
      ) : null}
      {facts.length > 0 ? <p className="vz-facts">{facts.join(" · ")}</p> : null}
      <p className="vz-note">
        {scopeLabel}
        {v3 && !v3.engineFilter && v3.coverage.expected > 0 ? (
          <>
            {" · "}
            <span title={COVERAGE_DENOMINATOR_NOTE}>{formatCoverage(v3.coverage)}</span>
          </>
        ) : null}
        {missing ? ` · ${missing}` : ""}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 2. Visibility over time                                              */
/* ------------------------------------------------------------------ */

const T_W = 720;
const T_H = 264;
const T_L = 48;
const T_R = 84;
const T_T = 20;
const T_B = 32;

/** A step that gives 3 to 6 evenly spaced tick labels for a value span. */
/** "2026-10-01" as "Oct 1", read in UTC like the trend's own labels. */
function shortDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function niceStep(span: number): number {
  for (const step of [1, 2, 5, 10, 20, 25, 50]) {
    if (span / step <= 5) return step;
  }
  return 50;
}

function TrendBlock({ viewData }: { viewData: DashboardPayload }) {
  const trend: DashboardTrendPoint[] = viewData.trend;
  const changes = viewData.v3?.methodChanges ?? [];

  if (trend.length === 0) {
    return (
      <div className="rd-cd rd-empty">
        No trend to plot for this period. No answers were analysed in the window, so there is no visibility time series yet.
      </div>
    );
  }

  const scores = trend.map((p) => p.score);
  const lo0 = Math.min(...scores);
  const hi0 = Math.max(...scores);
  const step = niceStep(Math.max(10, hi0 - lo0 + 10));
  let lo = Math.max(0, Math.floor((lo0 - 5) / step) * step);
  let hi = Math.min(100, Math.ceil((hi0 + 5) / step) * step);
  if (hi - lo < step * 2) {
    hi = Math.min(100, lo + step * 2);
    lo = Math.max(0, hi - step * 2);
  }
  const ticks: number[] = [];
  for (let t = lo; t <= hi + 0.001; t += step) ticks.push(t);

  const plotW = T_W - T_L - T_R;
  const plotH = T_H - T_T - T_B;
  // Dates the next readings are due, after the newest one plotted. A lone reading gets one empty slot
  // to its left so its horizon band has room to fade in.
  const lastDate = trend[trend.length - 1].date;
  const upcoming = (viewData.v3?.upcomingReadings ?? []).filter((day) => day > lastDate).slice(0, 4);
  const lead = trend.length === 1 && upcoming.length > 0 ? 1 : 0;
  const slots = lead + trend.length + upcoming.length;
  const xAt = (i: number) => T_L + (slots === 1 ? plotW / 2 : (i / (slots - 1)) * plotW);
  const yAt = (v: number) => T_T + plotH - ((v - lo) / (hi - lo)) * plotH;
  const pts = trend.map((p, i) => ({ ...p, x: xAt(lead + i), y: yAt(p.score) }));
  const last = pts[pts.length - 1];
  const next = upcoming.map((day, i) => ({ day, label: shortDay(day), x: xAt(lead + trend.length + i) }));
  const horizon = pts.length === 1 && lead === 1;
  // The value chip sits above the newest point, clear of the line carried forward to the next readings.
  const chipY = last.y - 36 < T_T - 12 ? last.y + 12 : last.y - 36;
  const hasLine = pts.length > 1;
  const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const area = `${line} L${last.x.toFixed(1)},${T_T + plotH} L${pts[0].x.toFixed(1)},${T_T + plotH} Z`;
  const labelEvery = Math.max(1, Math.ceil(pts.length / 7));
  const markers = methodChangeMarkers(trend, changes).map((m) => ({ ...m, px: T_L + m.x * plotW }));
  const chipW = 62;

  return (
    <div className="rd-cd vz-chartwrap">
      <svg
        className="vz-chart"
        viewBox={`0 0 ${T_W} ${T_H}`}
        role="img"
        aria-label={`Visibility over time, ${pts.length} reading${pts.length === 1 ? "" : "s"}, latest ${Math.round(last.score)} percent`}
      >
        <defs>
          <linearGradient id="vz-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" style={{ stopColor: "var(--rd-vis)", stopOpacity: 0.22 }} />
            <stop offset="100%" style={{ stopColor: "var(--rd-vis)", stopOpacity: 0 }} />
          </linearGradient>
          {/* Mask ramp: white is fully shown, so the band and line fade in from the left edge. */}
          <linearGradient id="vz-fadein" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#fff" stopOpacity={0} />
            <stop offset="100%" stopColor="#fff" stopOpacity={1} />
          </linearGradient>
          <mask id="vz-fademask">
            <rect x={T_L} y={T_T} width={Math.max(0, last.x - T_L)} height={plotH + 2} fill="url(#vz-fadein)" />
          </mask>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={T_L} x2={T_L + plotW} y1={yAt(t)} y2={yAt(t)} className="vz-grid" />
            <text x={T_L - 10} y={yAt(t) + 4} textAnchor="end" className="vz-tick">{t}%</text>
          </g>
        ))}
        {hasLine ? (
          <>
            <path d={area} fill="url(#vz-area)" />
            <path d={line} className="vz-line" />
          </>
        ) : null}
        {horizon ? (
          <g mask="url(#vz-fademask)">
            <rect x={T_L} y={last.y} width={last.x - T_L} height={T_T + plotH - last.y} fill="url(#vz-area)" />
            <line x1={T_L} x2={last.x} y1={last.y} y2={last.y} className="vz-line" />
          </g>
        ) : null}
        {next.length > 0 ? (
          <g>
            <line x1={last.x} x2={next[next.length - 1].x} y1={last.y} y2={last.y} className="vz-ahead" />
            {next.map((n) => (
              <circle key={n.day} cx={n.x} cy={last.y} r={4} className="vz-next">
                <title>{`Next reading due ${n.label}`}</title>
              </circle>
            ))}
          </g>
        ) : null}
        {markers.map((m) => (
          <g key={`${m.date}-${m.title}`} className="vz-marker">
            <title>{m.title}</title>
            <line x1={m.px} x2={m.px} y1={T_T} y2={T_T + plotH} strokeDasharray="3 4" />
            <path d={`M${m.px},${T_T - 9} l5,5 l-5,5 l-5,-5 z`} />
          </g>
        ))}
        {pts.slice(0, -1).map((p) => (
          <circle key={p.date} cx={p.x} cy={p.y} r={3.5} className="vz-dot">
            <title>{`${p.label}: ${p.score}%`}</title>
          </circle>
        ))}
        <circle cx={last.x} cy={last.y} r={5} className="vz-pulse" aria-hidden="true" />
        <circle cx={last.x} cy={last.y} r={4.5} className="vz-end">
          <title>{`${last.label}: ${last.score}%`}</title>
        </circle>
        <g>
          <rect x={last.x - chipW / 2} y={chipY} width={chipW} height={24} rx={12} className="vz-chip" />
          <text x={last.x} y={chipY + 16} textAnchor="middle" className="vz-chiptx">
            {formatScorePercent(last.score, last.score % 1 === 0 ? 0 : 1)}
          </text>
        </g>
        {pts.map((p, i) =>
          i % labelEvery === 0 || i === pts.length - 1 ? (
            <text key={`${p.date}-x`} x={p.x} y={T_H - 8} textAnchor="middle" className="vz-tick">
              {p.label}
            </text>
          ) : null
        )}
        {next.map((n) => (
          <text key={`${n.day}-x`} x={n.x} y={T_H - 8} textAnchor="middle" className="vz-tick vz-tick-next">
            {n.label}
          </text>
        ))}
      </svg>
      {!hasLine ? (
        <p className="vz-note vz-chartnote">
          {next.length > 0
            ? `One reading so far. Next reading ${next[0].label}.`
            : "One reading so far. The line appears once there is a second."}
        </p>
      ) : next.length > 0 ? (
        <p className="vz-note vz-chartnote">Next reading {next[0].label}.</p>
      ) : null}
      {markers.length > 0 ? (
        <p className="vz-note vz-chartnote">
          Diamond markers: collection method changed on that day. Visibility across the two paths is not directly comparable.
        </p>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 3. Break my visibility down                                          */
/* ------------------------------------------------------------------ */

interface BarRow {
  key: string;
  label: string;
  logo?: string;
  /** null = no data; the row says so in words. */
  value: number | null;
  valueText: string;
  /** bar length, 0..100 */
  width: number;
  secondary?: string | null;
  you?: boolean;
  /** Small tag after the label; defaults to "You". */
  tag?: string;
  onClick?: () => void;
  detail?: ReactNode;
}

function listSentence(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function Breakdown({
  viewData,
  onOpen,
  onOpenTopic,
}: {
  viewData: DashboardPayload;
  onOpen: (hub: string, tab: string) => void;
  onOpenTopic: (topic: string) => void;
}) {
  const [dim, setDim] = useState<Dimension>("engine");
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [matrixOpen, setMatrixOpen] = useState(false);

  const v3 = viewData.v3 ?? null;

  const engine = useMemo(() => buildEngineRows(viewData), [viewData]);
  const competitor = useMemo(() => buildCompetitorRows(viewData), [viewData]);
  const topic = useMemo(() => buildTopicRows(viewData, onOpenTopic), [viewData, onOpenTopic]);
  const source = useMemo(() => buildSourceRows(viewData), [viewData]);

  const current = { engine, competitor, topic, source }[dim];

  function pick(next: Dimension) {
    setDim(next);
    setOpenKey(null);
  }

  return (
    <>
      <div className="rd-sh vz-shh">
        <div>
          <h2 id="vz-break">Break my visibility down</h2>
          <p>{current.caption}</p>
        </div>
        <div className="vz-seg" role="group" aria-label="Break down by">
          {DIMENSIONS.map((d) => (
            <button key={d.id} type="button" aria-pressed={dim === d.id} onClick={() => pick(d.id)}>
              {d.label}
            </button>
          ))}
        </div>
      </div>

      {current.rows.length === 0 ? (
        <div className="rd-cd rd-empty">{current.empty}</div>
      ) : (
        <div className="rd-cd vz-rows">
          {current.rows.map((row) => {
            const expanded = openKey === row.key;
            const expandable = Boolean(row.detail);
            const body = (
              <>
                <span className="vz-lab">
                  {row.logo ? <EngineLogo id={row.logo} size={16} tone="mono" /> : null}
                  <span className="vz-labtx">{row.label}</span>
                  {row.you ? <span className="rd-you">{row.tag ?? "You"}</span> : null}
                  {row.secondary ? <span className="vz-sec">{row.secondary}</span> : null}
                </span>
                <span className="rd-bar vz-trk" aria-hidden="true">
                  {row.value !== null ? <i style={{ width: `${Math.min(100, Math.max(0, row.width))}%` }} className={row.you ? "vz-you" : undefined} /> : null}
                </span>
                <span className={`vz-val${row.value === null ? " is-none" : ""}`}>{row.valueText}</span>
              </>
            );
            return (
              <div key={row.key} className={`vz-rw${row.you ? " you" : ""}`}>
                {expandable || row.onClick ? (
                  <button
                    type="button"
                    className="vz-r vz-rbtn"
                    aria-expanded={expandable ? expanded : undefined}
                    onClick={() => (expandable ? setOpenKey(expanded ? null : row.key) : row.onClick?.())}
                  >
                    {body}
                  </button>
                ) : (
                  <div className="vz-r">{body}</div>
                )}
                {expandable && expanded ? <div className="vz-dd">{row.detail}</div> : null}
              </div>
            );
          })}
        </div>
      )}

      {dim === "competitor" ? (
        <div className="vz-foot">
          <button type="button" className="rd-link" aria-expanded={matrixOpen} onClick={() => setMatrixOpen((o) => !o)}>
            {matrixOpen ? "Close matrix" : "Open matrix"}
          </button>
          <button type="button" className="rd-link" onClick={() => onOpen("insights", "competitors")}>Open Competitors</button>
        </div>
      ) : dim === "source" ? (
        <div className="vz-foot">
          <button type="button" className="rd-link" onClick={() => onOpen("insights", "sources")}>Open Sources</button>
        </div>
      ) : dim === "topic" ? (
        <div className="vz-foot">
          <button type="button" className="rd-link" onClick={() => onOpen("actions", "prompts")}>Open Prompts</button>
        </div>
      ) : null}

      {dim === "competitor" && matrixOpen ? <Matrix viewData={viewData} /> : null}

      {dim === "engine" && v3?.previewNotice ? <p className="vz-note vz-below">{v3.previewNotice}</p> : null}
    </>
  );
}

function buildEngineRows(viewData: DashboardPayload): { rows: BarRow[]; caption: string; empty: string } {
  const v3 = viewData.v3 ?? null;
  interface Src {
    key: string;
    label: string;
    score: number | null;
    detail: ReactNode;
    statusLabel: string | null;
  }
  const src: Src[] = [];
  if (v3) {
    for (const tile of entitledTiles(v3.roster)) {
      const copy = tileStatusCopy(tile.status, tile.engine);
      const hasValue = copy.showsData && tile.score !== null;
      src.push({
        key: tile.engine,
        label: tile.label,
        score: hasValue ? tile.score : null,
        statusLabel: hasValue ? null : copy.showsData ? "No data" : copy.label,
        detail: <EngineDetail tile={tile} statusDetail={copy.detail} />,
      });
    }
  } else {
    const scores = viewData.platformScores ?? {};
    const active = new Set((viewData.activePlatforms ?? []).map((l) => l.toLowerCase()));
    for (const [key, s] of Object.entries(scores)) {
      const label = (ENGINE_LABELS as Record<string, string>)[key] ?? key;
      if (!active.has(label.toLowerCase())) continue;
      const has = s.hasData === true && typeof s.score === "number";
      src.push({
        key,
        label,
        score: has ? Math.round(s.score as number) : null,
        statusLabel: has ? null : "No data",
        detail: has ? (
          <dl className="vz-dl">
            <div><dt>Prompts</dt><dd>{s.promptCount}</dd></div>
            <div><dt>Average position</dt><dd>{s.avgPosition !== null && s.avgPosition > 0 ? s.avgPosition.toFixed(1) : "No data"}</dd></div>
          </dl>
        ) : null,
      });
    }
  }
  const measured = src.filter((s) => s.score !== null).sort((a, b) => (b.score as number) - (a.score as number));
  const unmeasured = src.filter((s) => s.score === null);
  const rows: BarRow[] = [...measured, ...unmeasured].map((s) => ({
    key: s.key,
    label: s.label,
    logo: engineLogoId(s.key),
    value: s.score,
    valueText: s.score === null ? (s.statusLabel ?? "No data") : v3 ? formatScorePercent(s.score) : `${s.score}%`,
    width: s.score ?? 0,
    detail: s.detail,
  }));

  const named = measured.filter((s) => (s.score as number) > 0).map((s) => s.label);
  const zero = measured.filter((s) => s.score === 0).map((s) => s.label);
  const none = unmeasured.map((s) => s.label);
  const parts: string[] = [];
  if (named.length > 0) parts.push(`Named on ${listSentence(named)}`);
  if (zero.length > 0) parts.push(`not named on ${listSentence(zero)}`);
  if (none.length > 0) parts.push(`no data for ${listSentence(none)}`);
  const caption = parts.length > 0 ? `${parts.join("; ")}.` : "Share of analysed answers naming you, per engine.";
  return { rows, caption: caption.charAt(0).toUpperCase() + caption.slice(1), empty: "Engine results appear after your first scan." };
}

function EngineDetail({ tile, statusDetail }: { tile: V3EngineTile; statusDetail: string | null }) {
  const last = tile.lastObservedAt ? new Date(tile.lastObservedAt) : null;
  return (
    <dl className="vz-dl">
      <div><dt>Collection method</dt><dd>{tile.methodLabel || "No data"}</dd></div>
      <div><dt>Answers</dt><dd>{formatSampleCount(tile.sampleCount, tile.expectedCount)}</dd></div>
      {tile.modelLabel ? <div><dt>Model</dt><dd>{tile.modelLabel}</dd></div> : null}
      {last && !Number.isNaN(last.getTime()) ? <div><dt>Last answer</dt><dd>{last.toLocaleString()}</dd></div> : null}
      {tile.previewLabel ? <div><dt>Preview</dt><dd>{tile.previewLabel}</dd></div> : null}
      {statusDetail ? <div><dt>Status</dt><dd>{statusDetail}</dd></div> : null}
      {tile.note ? <div><dt>Note</dt><dd>{tile.note}</dd></div> : null}
    </dl>
  );
}

function buildCompetitorRows(viewData: DashboardPayload): { rows: BarRow[]; caption: string; empty: string } {
  const ranked = [...viewData.ranking].sort((a, b) => {
    if (a.visibility === null && b.visibility === null) return a.rank - b.rank;
    if (a.visibility === null) return 1;
    if (b.visibility === null) return -1;
    return b.visibility - a.visibility;
  });
  const rows: BarRow[] = ranked.map((r) => ({
    key: r.name,
    label: r.name,
    value: r.visibility,
    valueText: r.visibility === null ? "No data" : `${r.visibility.toFixed(1)}%`,
    width: r.visibility ?? 0,
    you: Boolean(r.isYou),
  }));
  const you = viewData.ranking.find((r) => r.isYou);
  const caption =
    you && you.visibility !== null
      ? `${you.name} is #${you.rank} of ${viewData.ranking.length} tracked brands by share of analysed answers.`
      : "Share of analysed answers naming each tracked brand.";
  return { rows, caption, empty: "No brands to compare yet." };
}

function buildTopicRows(
  viewData: DashboardPayload,
  onOpenTopic: (topic: string) => void
): { rows: BarRow[]; caption: string; empty: string } {
  const sorted = [...viewData.topics].sort((a, b) => {
    if (a.score === null && b.score === null) return a.name.localeCompare(b.name);
    if (a.score === null) return 1;
    if (b.score === null) return -1;
    return b.score - a.score;
  });
  const rows: BarRow[] = sorted.map((t) => ({
    key: t.id,
    label: t.name,
    value: t.score,
    valueText: t.score === null ? "No data" : `${t.score}%`,
    width: t.score ?? 0,
    secondary: `${t.prompts} prompt${t.prompts === 1 ? "" : "s"}`,
    onClick: () => onOpenTopic(t.name),
  }));
  return {
    rows,
    caption: "Visibility for each prompt topic. Select a topic to see its prompts.",
    empty: "No prompt topics in the latest scan.",
  };
}

function buildSourceRows(viewData: DashboardPayload): { rows: BarRow[]; caption: string; empty: string } {
  const byDomain = new Map<string, { domain: string; count: number; owned: boolean }>();
  for (const c of viewData.citations as DashboardCitationRow[]) {
    const entry = byDomain.get(c.domain) ?? { domain: c.domain, count: 0, owned: false };
    entry.count += c.count || 0;
    entry.owned = entry.owned || c.owned;
    byDomain.set(c.domain, entry);
  }
  const list = [...byDomain.values()].sort((a, b) => b.count - a.count || a.domain.localeCompare(b.domain));
  const max = list.reduce((m, e) => Math.max(m, e.count), 0);
  const rows: BarRow[] = list.map((e) => ({
    key: e.domain,
    label: e.domain,
    value: e.count,
    valueText: String(e.count),
    width: max > 0 ? (e.count / max) * 100 : 0,
    secondary: SOURCE_TYPE_LABELS[classifySourceType(e.domain, e.owned).type],
    you: e.owned,
    tag: "Owned",
  }));
  const summary = viewData.v3?.citationSummary;
  const total = summary?.totalCount ?? list.reduce((s, e) => s + e.count, 0);
  const owned = summary?.ownedCount ?? list.filter((e) => e.owned).reduce((s, e) => s + e.count, 0);
  const sources = summary?.sourceCount ?? list.length;
  const caption =
    total > 0
      ? `${owned} of ${total} citations point to your own site, across ${sources} sources.`
      : "Domains the engines cited in their answers.";
  return {
    rows,
    caption,
    empty: "No URLs were cited in the analysed answers. Citations appear when an engine references sources.",
  };
}

/* Competitor x engine matrix: printed numbers, tint never replaces them. */
export function Matrix({ viewData }: { viewData: DashboardPayload }) {
  const { matrix, matrixReady } = viewData;
  const v3 = viewData.v3 ?? null;
  const columns = useMemo(() => {
    if (!v3) return matrix.platforms.map((p, i) => ({ key: p, label: p, idx: i as number | null }));
    const lower = matrix.platforms.map((p) => p.toLowerCase());
    return entitledTiles(v3.roster).map((tile) => {
      const idx = lower.findIndex((p) => p === tile.label.toLowerCase() || p === tile.engine.toLowerCase());
      return { key: tile.engine, label: tile.label, idx: idx >= 0 ? idx : null };
    });
  }, [matrix.platforms, v3]);

  if (!matrixReady) {
    return <div className="rd-cd rd-empty vz-below">Run a scan to populate the visibility matrix.</div>;
  }
  if (columns.length === 0) {
    return <div className="rd-cd rd-empty vz-below">No entitled engines on the roster yet.</div>;
  }
  return (
    <div className="rd-cd rd-tbl vz-below">
      <table>
        <thead>
          <tr>
            <th>Brand</th>
            {columns.map((c) => (
              <th key={c.key} className="num">{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {matrix.brands.map((brand, r) => (
            <tr key={brand.name} className={brand.isYou ? "you" : undefined}>
              <td className="b">
                {brand.name}
                {brand.isYou ? <span className="rd-you">You</span> : null}
              </td>
              {columns.map((c) => {
                const value = c.idx === null ? null : (matrix.values[r]?.[c.idx] ?? null);
                return (
                  <td key={c.key} className="num">
                    {value === null ? (
                      "No data"
                    ) : (
                      <span
                        className="vz-cell"
                        style={{ background: `color-mix(in srgb, var(--rd-vis) ${Math.round(Math.min(100, Math.max(0, value)) * 0.45)}%, transparent)` }}
                      >
                        {value}%
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 4. Where you sit                                                      */
/* ------------------------------------------------------------------ */

const Q_W = 720;
const Q_H = 440;
const Q_X0 = 56;
const Q_X1 = Q_W - 24;
const Q_Y0 = 16;
const Q_Y1 = Q_H - 52;
const Q_PW = Q_X1 - Q_X0;
const Q_PH = Q_Y1 - Q_Y0;
const Q_TICKS = [0, 25, 50, 75, 100];
/** Competitor colours, tokens only; the brand always draws in the accent. Same slots as the payload's colorIndex. */
const Q_SERIES = ["--dv-rank", "--dv-cit", "--dv-sov", "--dv-blue", "--dv-vis"];
/** Corner captions, kept clear of name pills. */
const Q_CORNER_BOXES = [
  { x: Q_X0 + 8, y: Q_Y0 + 6, w: 100, h: 22 },
  { x: Q_X1 - 76, y: Q_Y0 + 6, w: 68, h: 22 },
  { x: Q_X0 + 8, y: Q_Y1 - 28, w: 70, h: 22 },
  { x: Q_X1 - 96, y: Q_Y1 - 28, w: 88, h: 22 },
];

function quadrantColor(row: DashboardQuadrantRow): string {
  if (row.isBrand) return "var(--rd-acc)";
  return `var(${Q_SERIES[Math.max(0, row.colorIndex - 1) % Q_SERIES.length]})`;
}

const clamp100 = (v: number) => Math.max(0, Math.min(100, v));
const qx = (v: number) => Q_X0 + (clamp100(v) / 100) * Q_PW;
const qy = (v: number) => Q_Y1 - (clamp100(v) / 100) * Q_PH;

function cornerFor(visibility: number, strength: number): string {
  if (strength >= 50) return visibility >= 50 ? "Leaders" : "Niche players";
  return visibility >= 50 ? "Contenders" : "Laggers";
}

export function Quadrant({ quadrant }: { quadrant: DashboardQuadrantRow[] }) {
  const plotted = useMemo(
    () =>
      quadrant
        .filter(
          (r): r is DashboardQuadrantRow & { visibility: number; positionStrength: number } =>
            r.visibility !== null && r.positionStrength !== null
        )
        // Your point draws last so it is never hidden under a competitor.
        .sort((a, b) => Number(a.isBrand) - Number(b.isBrand)),
    [quadrant]
  );
  const omitted = quadrant.length - plotted.length;
  const promptCount = useMemo(() => {
    const counts = new Set(quadrant.map((r) => r.promptCount).filter((c) => c > 0));
    return counts.size === 1 ? [...counts][0] : null;
  }, [quadrant]);
  const you = plotted.find((r) => r.isBrand) ?? null;
  // Every name in its own pill, placed so no two pills, points or corner captions overlap.
  const labels = useMemo(
    () =>
      layoutQuadrantLabels(
        plotted.map((p) => ({
          key: p.name,
          text: p.name,
          px: qx(p.visibility),
          py: qy(p.positionStrength),
          priority: p.isBrand,
        })),
        { bounds: { x: Q_X0 + 4, y: Q_Y0 + 4, w: Q_PW - 8, h: Q_PH - 8 }, obstacles: Q_CORNER_BOXES }
      ),
    [plotted]
  );

  if (quadrant.length === 0) {
    return <div className="rd-cd rd-empty">Run a scan to plot the quadrant.</div>;
  }

  return (
    <div className="rd-cd vz-chartwrap">
      <svg
        className="vz-chart"
        viewBox={`0 0 ${Q_W} ${Q_H}`}
        role="img"
        aria-label="Scatter chart: visibility on the horizontal axis, position strength on the vertical axis, split into Niche players, Leaders, Laggers and Contenders"
      >
        <rect x={qx(50)} y={Q_Y0} width={Q_X1 - qx(50)} height={qy(50) - Q_Y0} className="vz-zone-lead" />
        <rect x={Q_X0} y={qy(50)} width={qx(50) - Q_X0} height={Q_Y1 - qy(50)} className="vz-zone-lag" />
        <rect x={Q_X0} y={Q_Y0} width={Q_PW} height={Q_PH} rx={8} className="vz-frame" />
        {[25, 75].map((t) => (
          <g key={t}>
            <line x1={qx(t)} x2={qx(t)} y1={Q_Y0} y2={Q_Y1} className="vz-grid" />
            <line x1={Q_X0} x2={Q_X1} y1={qy(t)} y2={qy(t)} className="vz-grid" />
          </g>
        ))}
        <line x1={qx(50)} x2={qx(50)} y1={Q_Y0} y2={Q_Y1} className="vz-mid" />
        <line x1={Q_X0} x2={Q_X1} y1={qy(50)} y2={qy(50)} className="vz-mid" />

        <text x={Q_X0 + 14} y={Q_Y0 + 22} className="vz-corner">Niche players</text>
        <text x={Q_X1 - 14} y={Q_Y0 + 22} textAnchor="end" className="vz-corner">Leaders</text>
        <text x={Q_X0 + 14} y={Q_Y1 - 12} className="vz-corner">Laggers</text>
        <text x={Q_X1 - 14} y={Q_Y1 - 12} textAnchor="end" className="vz-corner">Contenders</text>

        {Q_TICKS.map((t) => (
          <text key={`x${t}`} x={qx(t)} y={Q_Y1 + 18} textAnchor="middle" className="vz-tick">{t}%</text>
        ))}
        {Q_TICKS.map((t) => (
          <text key={`y${t}`} x={Q_X0 - 10} y={qy(t) + 4} textAnchor="end" className="vz-tick">{t}</text>
        ))}
        <text x={Q_X0 + Q_PW / 2} y={Q_H - 12} textAnchor="middle" className="vz-axis">Visibility</text>
        <text
          x={14}
          y={Q_Y0 + Q_PH / 2}
          textAnchor="middle"
          className="vz-axis"
          transform={`rotate(-90 14 ${Q_Y0 + Q_PH / 2})`}
        >
          Position strength
        </text>

        {plotted.map((p, i) => {
          const label = labels[i];
          if (!label?.leader) return null;
          return (
            <line
              key={`leader-${p.name}`}
              x1={qx(p.visibility)}
              y1={qy(p.positionStrength)}
              x2={label.lx}
              y2={label.ly}
              className="vz-leader"
              style={{ stroke: quadrantColor(p) }}
            />
          );
        })}
        {plotted.map((p) => {
          const x = qx(p.visibility);
          const y = qy(p.positionStrength);
          return (
            <g key={`pt-${p.name}`}>
              <title>{`${p.name}: ${p.visibility}% visibility, position strength ${p.positionStrength}, ${cornerFor(p.visibility, p.positionStrength)}`}</title>
              {p.isBrand ? <circle cx={x} cy={y} r={15} className="vz-halo" /> : null}
              <circle cx={x} cy={y} r={p.isBrand ? 8 : 6} className={p.isBrand ? "vz-pt you" : "vz-pt"} style={{ fill: quadrantColor(p) }} />
            </g>
          );
        })}
        {plotted.map((p, i) => {
          const label = labels[i];
          if (!label) return null;
          const color = quadrantColor(p);
          return (
            <g key={`label-${p.name}`} aria-hidden="true">
              <rect
                x={label.x}
                y={label.y}
                width={label.w}
                height={label.h}
                rx={label.h / 2}
                className="vz-pill"
                style={{ fill: `color-mix(in srgb, ${color} 22%, var(--rd-card))`, stroke: color }}
              />
              <text
                x={label.x + label.w / 2}
                y={label.y + label.h / 2 + 4}
                textAnchor="middle"
                className={p.isBrand ? "vz-plab you" : "vz-plab"}
              >
                {p.name}
              </text>
            </g>
          );
        })}
      </svg>

      {plotted.length === 0 ? (
        <p className="vz-note vz-chartnote">
          Nothing is plotted yet. No tracked brand has both a visibility and a position reading.
        </p>
      ) : null}

      {you ? (
        <div className="vz-call">
          <span className="vz-callname">{you.name}</span>
          <span>{cornerFor(you.visibility, you.positionStrength)}</span>
          <span>Visibility {you.visibility}%</span>
          <span>Position strength {you.positionStrength}</span>
        </div>
      ) : null}

      {omitted > 0 ? (
        <p className="vz-note vz-chartnote">
          {omitted} of {quadrant.length} tracked brands {omitted === 1 ? "is" : "are"} not plotted, they are missing a visibility or position reading. A missing reading is not a zero, so they stay off the chart.
        </p>
      ) : null}
      {promptCount !== null ? (
        <p className="vz-note vz-chartnote">Results based on {promptCount} prompt{promptCount === 1 ? "" : "s"}</p>
      ) : null}
    </div>
  );
}
