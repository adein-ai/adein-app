"use client";

import { DASH, ordinal } from "@/app/components/ds/ui";
import { layoutQuadrantLabels } from "@/lib/visibility/quadrant-labels";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

/*
 * Charts from the approved Overview (design-system/reference/overview.dc.html):
 * - LineChart: you = teal 2.5px with a 16%→0 area fill; competitors --series-* 1.75px; 4 round y-ticks
 *   with a 0 baseline; 4-5 x dates. Hover picks the nearest date (x) and the nearest line (y): that
 *   line goes full opacity, others .22, and a soft rule + dot + glass pill glide to it by transform.
 * - Donut: r 70, stroke 16, your slice 22 teal from 12 o'clock drawn last, 2px gaps, value in the centre.
 * Plain SVG: the app has no chart library and the design system says so.
 */

export interface LineSeries {
  id: string;
  name: string;
  /** CSS colour, always a token: var(--teal) for you, var(--series-n) for competitors. */
  color: string;
  values: Array<number | null>;
  you?: boolean;
}

const W = 720;
const H = 232;
const X0 = 40;
const X1 = 710;
const Y_TOP = 20;
const Y_BASE = 200;

function niceStep(raw: number): number {
  if (raw <= 0) return 5;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * pow;
}

/** Evenly spread label indices, first and last always included. */
function labelIndices(count: number, want: number): number[] {
  if (count <= want) return Array.from({ length: count }, (_, i) => i);
  const out = new Set<number>([0, count - 1]);
  for (let k = 1; k < want - 1; k++) out.add(Math.round((k * (count - 1)) / (want - 1)));
  return [...out].sort((a, b) => a - b);
}

export function LineChart({
  series,
  dates,
  ariaLabel,
  unit = "%",
  maxHint = 0,
  legendNames,
  swapped,
}: {
  series: LineSeries[];
  /** Display dates ("25 Oct"), one per value index. */
  dates: string[];
  ariaLabel: string;
  unit?: string;
  /** Minimum top of the y scale (e.g. 10 so a flat 2% line is not drawn at the top). */
  maxHint?: number;
  /** Legend label override ("Communal (you)"). */
  legendNames?: Record<string, string>;
  /** Plays the swap-in animation; only after a user switch, never on first paint. */
  swapped?: boolean;
}) {
  const [hover, setHover] = useState<{ i: number | null; id: string | null }>({ i: null, id: null });
  const n = dates.length;

  const scale = useMemo(() => {
    let max = maxHint;
    for (const s of series) for (const v of s.values) if (v !== null && v > max) max = v;
    const step = niceStep(Math.max(max, 1) / 3);
    const top = step * 3 >= max ? step * 3 : niceStep(max / 3) * 3;
    return { top, ticks: [0, top / 3, (top * 2) / 3, top] };
  }, [series, maxHint]);

  const xAt = (i: number) => (n <= 1 ? (X0 + X1) / 2 : X0 + ((X1 - X0) * i) / (n - 1));
  const yAt = (v: number) => Y_BASE - ((Y_BASE - Y_TOP) * v) / scale.top;

  const paths = useMemo(() => {
    return series.map((s) => {
      const segs: string[] = [];
      const areas: string[] = [];
      let cur: Array<[number, number]> = [];
      const flush = () => {
        if (cur.length > 1) {
          segs.push(cur.map(([x, y], k) => `${k === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" "));
          areas.push(`${segs[segs.length - 1]} L${cur[cur.length - 1][0].toFixed(1)} ${Y_BASE} L${cur[0][0].toFixed(1)} ${Y_BASE} Z`);
        }
        cur = [];
      };
      s.values.forEach((v, i) => {
        if (v === null) flush();
        else cur.push([xAt(i), yAt(v)]);
      });
      flush();
      return { segs, areas };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [series, scale, n]);

  const focus = hover.id;
  const lineStyle = (s: LineSeries) => {
    const o = focus ? (s.id === focus ? 1 : 0.22) : s.you ? 1 : 0.85;
    const w = focus === s.id ? (s.you ? 3 : 2.5) : s.you ? 2.5 : 1.75;
    return { o, w };
  };

  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (n === 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    const fx = ((e.clientX - r.left) / r.width) * W;
    const fy = ((e.clientY - r.top) / r.height) * H;
    let i = 0;
    for (let k = 0; k < n; k++) if (Math.abs(xAt(k) - fx) < Math.abs(xAt(i) - fx)) i = k;
    let best: LineSeries | null = null;
    for (const s of series) {
      const v = s.values[i];
      if (v === null || v === undefined) continue;
      if (!best || Math.abs(yAt(v) - fy) < Math.abs(yAt(best.values[i] as number) - fy)) best = s;
    }
    if (!best) return;
    if (i !== hover.i || best.id !== hover.id) setHover({ i, id: best.id });
  };

  const hoverSeries = hover.i !== null ? series.find((s) => s.id === hover.id) ?? null : null;
  const hv = hoverSeries && hover.i !== null ? hoverSeries.values[hover.i] : null;
  const pill =
    hoverSeries && hover.i !== null && hv !== null && hv !== undefined
      ? (() => {
          const i = hover.i;
          const ranked = series
            .map((s) => s.values[i])
            .filter((v): v is number => v !== null && v !== undefined)
            .sort((a, b) => b - a);
          const rank = ranked.indexOf(hv) + 1;
          const left = `${(xAt(i) / W) * 100}%`;
          const top = `${(yAt(hv) / H) * 100}%`;
          const shift = n <= 1 ? "-50%" : i === 0 ? "-12px" : i >= n - 2 ? "calc(-100% + 12px)" : "-50%";
          return { left, top, shift, rank, value: hv, date: dates[i], s: hoverSeries };
        })()
      : null;

  const xLabels = labelIndices(n, n > 20 ? 5 : 4);
  const you = series.find((s) => s.you);
  const lastYou = you ? [...you.values].map((v, i) => [v, i] as const).filter(([v]) => v !== null).pop() : undefined;

  return (
    <>
      <div className={`ds-chart${swapped ? " ds-swap-in" : ""}`} onMouseLeave={() => setHover({ i: null, id: null })}>
        <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={ariaLabel}>
          <defs>
            <linearGradient id="ds-you-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--teal)" stopOpacity="0.16" />
              <stop offset="1" stopColor="var(--teal)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <g className="ds-chart__grid" strokeWidth="1">
            {scale.ticks.map((t) => (
              <line key={t} x1={X0} y1={yAt(t)} x2={712} y2={yAt(t)} vectorEffect="non-scaling-stroke" />
            ))}
          </g>
          {series.map((s, k) =>
            s.you
              ? paths[k].areas.map((d, j) => <path key={`a${j}`} d={d} fill="url(#ds-you-fill)" fillOpacity={lineStyle(s).o} />)
              : null
          )}
          <g fill="none" strokeLinejoin="round" strokeLinecap="round">
            {/* Competitors first, you last so your line sits on top. */}
            {[...series.map((s, k) => [s, k] as const)]
              .sort(([a], [b]) => Number(Boolean(a.you)) - Number(Boolean(b.you)))
              .map(([s, k]) => {
                const st = lineStyle(s);
                return paths[k].segs.map((d, j) => (
                  <path
                    key={`${s.id}-${j}`}
                    className="ds-chart__line"
                    d={d}
                    stroke={s.color}
                    strokeOpacity={st.o}
                    strokeWidth={st.w}
                    vectorEffect="non-scaling-stroke"
                  />
                ));
              })}
          </g>
        </svg>
        {/* Lone points and your latest reading, as HTML so they stay round at any width. */}
        {series.map((s) =>
          s.values.map((v, i) => {
            if (v === null) return null;
            const prev = i > 0 ? s.values[i - 1] : null;
            const next = i < n - 1 ? s.values[i + 1] : null;
            if ((prev !== null && prev !== undefined) || (next !== null && next !== undefined)) return null;
            return (
              <span
                key={`${s.id}-p${i}`}
                className="ds-chart__pt"
                aria-hidden="true"
                style={{ left: `${(xAt(i) / W) * 100}%`, top: `${(yAt(v) / H) * 100}%`, background: s.color, opacity: lineStyle(s).o }}
              />
            );
          })
        )}
        {lastYou && lastYou[0] !== null ? (
          <span
            className="ds-chart__pt ds-chart__pt--end"
            aria-hidden="true"
            style={{ left: `${(xAt(lastYou[1]) / W) * 100}%`, top: `${(yAt(lastYou[0]) / H) * 100}%`, opacity: you ? lineStyle(you).o : 1 }}
          />
        ) : null}
        {/* Axis labels are HTML so they never stretch with the plot on wide screens. */}
        {scale.ticks.map((t) => (
          <span key={`y${t}`} className="ds-chart__ylabel" style={{ top: `${(yAt(t) / H) * 100}%` }} aria-hidden="true">
            {Number.isInteger(t) ? t : t.toFixed(1)}
            {unit}
          </span>
        ))}
        {xLabels.map((i, k) => (
          <span
            key={`x${i}`}
            className="ds-chart__xlabel"
            style={{
              left: `${(xAt(i) / W) * 100}%`,
              transform: n <= 1 ? "translateX(-50%)" : k === 0 ? "none" : k === xLabels.length - 1 ? "translateX(-100%)" : "translateX(-50%)",
            }}
            aria-hidden="true"
          >
            {dates[i]}
          </span>
        ))}
        {pill ? (
          <>
            <div className="ds-chart__cursor" aria-hidden="true" style={{ transform: `translateX(${pill.left})` }}>
              <div className="ds-chart__rule" />
            </div>
            <div className="ds-chart__cursor" aria-hidden="true" style={{ transform: `translate(${pill.left}, ${pill.top})` }}>
              <div
                className="ds-chart__dot"
                style={{ background: pill.s.color, boxShadow: `0 0 0 5px ${pill.s.you ? "var(--teal-halo)" : "var(--pill-halo)"}` }}
              />
              <div className={`ds-chart__pill ds-chart__pill--${pill.s.you ? "you" : "other"}`} style={{ transform: `translate(${pill.shift}, -170%)` }}>
                <span className="ds-chart__pill-dot" style={{ background: pill.s.color }} />
                <span className="ds-chart__pill-name">{pill.s.name}</span>
                <span className="ds-chart__pill-value">
                  {Number.isInteger(pill.value) ? pill.value : pill.value.toFixed(1)}
                  {unit}
                </span>
                {series.length > 1 ? <span className="ds-chart__pill-rank">{ordinal(pill.rank)}</span> : null}
                <span className="ds-chart__pill-date">{pill.date}</span>
              </div>
            </div>
          </>
        ) : null}
        <div className="ds-chart__hit" onMouseMove={onMove} />
      </div>
      <div className={`ds-legend${swapped ? " ds-swap-in-2" : ""}`} onMouseLeave={() => setHover({ i: null, id: null })}>
        {series.map((s) => (
          <span
            key={s.id}
            className={`ds-legend__item${focus === s.id || (!focus && s.you) ? " is-on" : ""}`}
            onMouseEnter={() => setHover({ i: null, id: s.id })}
          >
            <span className="ds-legend__swatch" style={{ background: s.color }} />
            {legendNames?.[s.id] ?? s.name}
          </span>
        ))}
      </div>
    </>
  );
}

export interface ShareSlice {
  id: string;
  name: string;
  /** Percent of all mentions, 0..100. */
  share: number;
  color: string;
  you?: boolean;
  /** Change in points; null renders the dash. */
  change?: number | null;
}

const R = 70;
const C = 2 * Math.PI * R;

export function Donut({ slices, ariaLabel, centerValue, centerLabel = "is yours" }: { slices: ShareSlice[]; ariaLabel: string; centerValue: string; centerLabel?: string }) {
  const you = slices.find((s) => s.you);
  const others = slices.filter((s) => !s.you);
  const gap = 2;
  let start = you ? (you.share / 100) * C : 0;
  const arcs = others.map((s) => {
    const len = (s.share / 100) * C;
    const arc = { s, len: Math.max(0, len - gap), offset: -start };
    start += len;
    return arc;
  });
  return (
    <div className="ds-donut">
      <svg width="200" height="200" viewBox="0 0 180 180" role="img" aria-label={ariaLabel}>
        <g fill="none" transform="rotate(-90 90 90)">
          <circle cx="90" cy="90" r={R} stroke="var(--donut-track)" strokeWidth="18" />
          {arcs.map((a) =>
            a.len > 0 ? (
              <circle key={a.s.id} cx="90" cy="90" r={R} stroke={a.s.color} strokeWidth="16" strokeDasharray={`${a.len.toFixed(2)} ${C.toFixed(2)}`} strokeDashoffset={a.offset.toFixed(2)} />
            ) : null
          )}
          {you && you.share > 0 ? (
            <circle cx="90" cy="90" r={R} stroke="var(--teal)" strokeWidth="22" strokeDasharray={`${Math.max(0, (you.share / 100) * C - gap).toFixed(2)} ${C.toFixed(2)}`} strokeDashoffset="0" />
          ) : null}
        </g>
      </svg>
      <div className="ds-donut__center">
        <span className="ds-donut__value">{centerValue}</span>
        <span className="ds-donut__label">{centerLabel}</span>
      </div>
    </div>
  );
}

/** Donut + ranked share list, your row tinted. */
export function ShareOfVoice({ slices, ariaLabel, swapped, changeHeader = "Change" }: { slices: ShareSlice[]; ariaLabel: string; swapped?: boolean; changeHeader?: string }) {
  const you = slices.find((s) => s.you);
  const rows = [...slices].sort((a, b) => {
    if (a.id === "__other") return 1;
    if (b.id === "__other") return -1;
    return b.share - a.share;
  });
  const fmt = (v: number) => `${v.toFixed(1)}%`;
  return (
    <div className={`ds-sov${swapped ? " ds-swap-in" : ""}`}>
      <Donut slices={slices} ariaLabel={ariaLabel} centerValue={you ? fmt(you.share) : DASH} />
      <div className="ds-share-list">
        <div className="ds-share-list__head">
          <span style={{ flex: 1 }}>Brand</span>
          <span className="ds-share-row__num">Share</span>
          <span className="ds-share-row__num">{changeHeader}</span>
        </div>
        {rows.map((s) => (
          <div key={s.id} className={`ds-share-row${s.you ? " is-you" : ""}${s.id === "__other" ? " is-other" : ""}`}>
            <span className="ds-share-row__dot" style={{ background: s.color }} />
            <span className="ds-share-row__name">
              {s.name}
              {s.you ? <span className="ds-share-row__you">You</span> : null}
            </span>
            <span className="ds-share-row__num">{fmt(s.share)}</span>
            <span className="ds-share-row__num">{changeCell(s.change)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function changeCell(change: number | null | undefined): ReactNode {
  if (change === null || change === undefined || !Number.isFinite(change)) return DASH;
  if (Math.abs(change) < 0.05) return <span className="ds-dtext--flat">±0</span>;
  return <span className={change > 0 ? "ds-dtext--up" : "ds-dtext--down"}>{`${change > 0 ? "▲" : "▼"} ${Math.abs(change).toFixed(1)}`}</span>;
}

export const SERIES_COLORS = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)", "var(--series-5)"];

/** Competitor colour by roster order; overflow beyond five falls back to the neutral "other" grey. */
export function seriesColor(index: number): string {
  return SERIES_COLORS[index] ?? "var(--series-other)";
}

/* Quadrant scatter: visibility (x) × position strength (y), split at 50 into four corners. */

export interface ScatterPoint {
  name: string;
  x: number;
  y: number;
  you?: boolean;
  color: string;
}

const clampPct = (v: number) => Math.max(0, Math.min(100, v));

export function cornerName(x: number, y: number): string {
  if (y >= 50) return x >= 50 ? "Leaders" : "Niche players";
  return x >= 50 ? "Contenders" : "Laggers";
}

/** Measured width of an element, so SVG text renders at its real size (no scaling). */
export function useWidth<T extends HTMLElement>(fallback: number) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setWidth(Math.max(240, Math.round(el.getBoundingClientRect().width)));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, width };
}

export function QuadrantChart({ points, ariaLabel }: { points: ScatterPoint[]; ariaLabel: string }) {
  // Matches the Claude Design "Where you sit": plain dots with names beside them, uppercase corner
  // captions, a teal glow on Leaders and an orange one on Laggers, dashed 50 lines.
  const { ref, width: W } = useWidth<HTMLDivElement>(720);
  const H = 400;
  const X0 = 40;
  const X1 = W - 4;
  const Y0 = 26;
  const Y1 = H - 30;
  const PW = X1 - X0;
  const PH = Y1 - Y0;
  const sx = (v: number) => X0 + (clampPct(v) / 100) * PW;
  const sy = (v: number) => Y1 - (clampPct(v) / 100) * PH;
  const corners = [
    { x: X0 + 6, y: Y0 + 6, w: 130, h: 26 },
    { x: X1 - 100, y: Y0 + 6, w: 94, h: 26 },
    { x: X0 + 6, y: Y1 - 32, w: 90, h: 26 },
    { x: X1 - 120, y: Y1 - 32, w: 114, h: 26 },
  ];
  const ordered = [...points].sort((a, b) => Number(Boolean(a.you)) - Number(Boolean(b.you)));
  const labels = layoutQuadrantLabels(
    ordered.map((p) => ({ key: p.name, text: p.you ? `${p.name}  You  ` : p.name, px: sx(p.x), py: sy(p.y), priority: p.you })),
    { bounds: { x: X0 + 4, y: Y0 + 4, w: PW - 8, h: PH - 8 }, obstacles: corners, charWidth: 6.6, padX: 4 }
  );
  const caption = { fontSize: 10.5, fontWeight: 500, letterSpacing: "0.08em", fontFamily: "var(--font-sans)" } as const;
  const tick = { fontSize: 10, fontFamily: "var(--font-sans)" } as const;
  return (
    <div ref={ref} style={{ position: "relative", width: "100%" }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} style={{ display: "block", overflow: "visible", maxWidth: "100%", height: "auto" }}>
        <defs>
          <radialGradient id="q-lead" cx="100%" cy="0%" r="75%">
            <stop offset="0%" stopColor="var(--teal)" stopOpacity="0.16" />
            <stop offset="100%" stopColor="var(--teal)" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="q-lag" cx="0%" cy="100%" r="60%">
            <stop offset="0%" stopColor="var(--alert)" stopOpacity="0.12" />
            <stop offset="100%" stopColor="var(--alert)" stopOpacity="0" />
          </radialGradient>
          <clipPath id="q-plot">
            <rect x={X0} y={Y0} width={PW} height={PH} rx={10} />
          </clipPath>
        </defs>
        <g clipPath="url(#q-plot)">
          <rect x={X0} y={Y0} width={PW} height={PH} fill="var(--surface-sunken)" />
          <rect x={X0} y={Y0} width={PW} height={PH} fill="url(#q-lead)" />
          <rect x={X0} y={Y0} width={PW} height={PH} fill="url(#q-lag)" />
        </g>
        <rect x={X0} y={Y0} width={PW} height={PH} rx={10} fill="none" stroke="var(--line)" />
        {[25, 75].map((t) => (
          <g key={t} stroke="var(--line-subtle)">
            <line x1={sx(t)} x2={sx(t)} y1={Y0} y2={Y1} />
            <line x1={X0} x2={X1} y1={sy(t)} y2={sy(t)} />
          </g>
        ))}
        <line x1={sx(50)} x2={sx(50)} y1={Y0} y2={Y1} stroke="var(--border-strong)" strokeDasharray="3 4" />
        <line x1={X0} x2={X1} y1={sy(50)} y2={sy(50)} stroke="var(--border-strong)" strokeDasharray="3 4" />
        <g style={caption}>
          <text x={X0 + 16} y={Y0 + 24} fill="var(--text-3)">NICHE PLAYERS</text>
          <text x={X1 - 16} y={Y0 + 24} textAnchor="end" fill="var(--teal)">LEADERS</text>
          <text x={X0 + 16} y={Y1 - 16} fill="var(--alert)">LAGGERS</text>
          <text x={X1 - 16} y={Y1 - 16} textAnchor="end" fill="var(--text-3)">CONTENDERS</text>
        </g>
        <g style={tick} fill="var(--text-3)">
          <text x={0} y={Y0 - 12}>Strength ↑</text>
          {[0, 50, 100].map((t) => (
            <text key={`y${t}`} x={X0 - 8} y={sy(t) + 4} textAnchor="end">
              {t}
            </text>
          ))}
          {[0, 50, 100].map((t) => (
            <text key={`x${t}`} x={sx(t)} y={Y1 + 18} textAnchor={t === 0 ? "start" : t === 100 ? "end" : "middle"}>
              {t}%
            </text>
          ))}
        </g>
        {ordered.map((p, i) => {
          const l = labels[i];
          return l?.leader ? <line key={`l${p.name}`} x1={sx(p.x)} y1={sy(p.y)} x2={l.lx} y2={l.ly} stroke={p.color} strokeOpacity={0.5} /> : null;
        })}
        {ordered.map((p) => (
          <g key={`p${p.name}`}>
            <title>{`${p.name}: ${p.x}% visibility, position strength ${p.y}, ${cornerName(p.x, p.y)}`}</title>
            {p.you ? <circle cx={sx(p.x)} cy={sy(p.y)} r={15} fill="var(--teal-glow)" stroke="var(--teal)" strokeOpacity={0.25} /> : null}
            <circle cx={sx(p.x)} cy={sy(p.y)} r={p.you ? 8 : 5} fill={p.color} />
          </g>
        ))}
        {ordered.map((p, i) => {
          const l = labels[i];
          if (!l) return null;
          const tx = l.x + 4;
          const ty = l.y + l.h / 2 + 4;
          const nameW = p.name.length * 6.6;
          return (
            <g key={`t${p.name}`} aria-hidden="true" style={{ fontFamily: "var(--font-sans)", fontSize: 12 }}>
              <text x={tx} y={ty} fill={p.you ? "var(--text-1)" : "var(--text-2)"} fontWeight={p.you ? 600 : 400}>
                {p.name}
              </text>
              {p.you ? (
                <g>
                  <rect x={tx + nameW + 8} y={ty - 13} width={32} height={18} rx={5} fill="var(--teal-soft)" />
                  <text x={tx + nameW + 24} y={ty} textAnchor="middle" fill="var(--teal)" style={{ fontSize: 11, fontWeight: 500 }}>
                    You
                  </text>
                </g>
              ) : null}
            </g>
          );
        })}
      </svg>
      <div className="ds-quad-foot">
        <span className="ds-quad-key">
          <i className="is-you" /> You
        </span>
        <span className="ds-quad-key">
          <i /> Competitors
        </span>
        <span className="ds-quad-axis">Visibility →</span>
      </div>
    </div>
  );
}
