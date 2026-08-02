/**
 * DashboardShowcase — ported from Claude Design project 9c4f30cf, block 8a
 * ("Executive Overview v2").
 *
 * Marketing-site adaptation: the app sidebar, top bar and notification drawer
 * are dropped; what remains is the KPI row, "Presence by engine", the
 * "Where we stand" competitor table and the activity strip.
 *
 * The block is deliberately chrome-less — no outer border, radius, shadow or
 * fake browser frame — so it reads as printed straight onto the site's light
 * content stage (#E9ECEC). Only inner hairline rules survive.
 *
 * Server component: no hooks, no event handlers, no client bundle.
 */

import type { CSSProperties } from "react";

/* --- tokens (literals; the marketing site does not ship the 8a variables) --- */

const INK = "var(--ds-ink)";
const BODY = "var(--ds-body)";
const MUTED = "var(--ds-muted)";
const MUTED_SOFT = "var(--ds-muted-soft)";
const LINE = "var(--ds-line)";
const LINE_STRONG = "var(--ds-line-strong)";
const TRACK = "var(--ds-track)";
const SOFT_FILL = "var(--ds-soft-fill)";

const TEAL = "var(--ds-teal)";
const VIOLET = "var(--ds-violet)";
const AMBER = "var(--ds-amber)";
const CYAN = "var(--ds-cyan)";
const BLUE = "var(--ds-blue)";
const POS = "var(--ds-pos)";
const NEG = "var(--ds-neg)";

const FONT = "var(--font-inter), Inter, system-ui, sans-serif";
const MONO = "var(--font-mono), ui-monospace, SFMono-Regular, monospace";

const EYEBROW: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  fontSize: 11.5,
  fontWeight: 600,
  letterSpacing: "0.07em",
  textTransform: "uppercase",
  color: MUTED,
};

const NUM: CSSProperties = { fontVariantNumeric: "tabular-nums" };

/* --- data ---------------------------------------------------------------- */

type Trend = "up" | "down" | "flat";

interface Kpi {
  label: string;
  accent: string;
  value: string;
  delta: string;
  trend: Trend;
  gradientId: string;
  /** sparkline stroke path, viewBox 0 0 320 98 */
  line: string;
  /** matching closed area path */
  area: string;
  dots: ReadonlyArray<readonly [number, number]>;
}

const KPIS: readonly Kpi[] = [
  {
    label: "Visibility score",
    accent: TEAL,
    value: "86.8%",
    delta: "2.1",
    trend: "up",
    gradientId: "ds8aVisibility",
    line: "M6,74 C46,68 70,76 110,60 C150,44 175,62 215,54 C255,46 285,26 314,18",
    area: "M6,74 C46,68 70,76 110,60 C150,44 175,62 215,54 C255,46 285,26 314,18 L314,98 L6,98 Z",
    dots: [
      [110, 60],
      [215, 54],
      [314, 18],
    ],
  },
  {
    label: "Rank",
    accent: VIOLET,
    value: "#2",
    delta: "1",
    trend: "up",
    gradientId: "ds8aRank",
    line: "M6,54 C46,58 70,50 110,58 C150,66 175,50 215,52 C255,54 285,38 314,30",
    area: "M6,54 C46,58 70,50 110,58 C150,66 175,50 215,52 C255,54 285,38 314,30 L314,98 L6,98 Z",
    dots: [
      [110, 58],
      [215, 52],
      [314, 30],
    ],
  },
  {
    label: "Citations",
    accent: AMBER,
    value: "31",
    delta: "4",
    trend: "up",
    gradientId: "ds8aCitations",
    line: "M6,76 C46,72 70,78 110,64 C150,50 175,58 215,46 C255,36 285,32 314,22",
    area: "M6,76 C46,72 70,78 110,64 C150,50 175,58 215,46 C255,36 285,32 314,22 L314,98 L6,98 Z",
    dots: [
      [110, 64],
      [215, 46],
      [314, 22],
    ],
  },
];

const KPI_FOOTNOTES: readonly string[] = [
  "Top engines: ChatGPT 78 · Claude 71",
  "Top-3 position in 65% of tracked prompts",
  "Links to your domains across 20 prompts",
];

interface EngineRow {
  name: string;
  initial: string;
  score: number;
  pct: number;
  delta: string;
  trend: Trend;
  color: string;
  gradientFrom: string;
}

const ENGINES: readonly EngineRow[] = [
  {
    name: "ChatGPT",
    initial: "CG",
    score: 78,
    pct: 78,
    delta: "4",
    trend: "up",
    color: TEAL,
    gradientFrom: "#0e9c90",
  },
  {
    name: "Claude",
    initial: "CL",
    score: 71,
    pct: 71,
    delta: "2",
    trend: "up",
    color: AMBER,
    gradientFrom: "#d99417",
  },
  {
    name: "Perplexity",
    initial: "PX",
    score: 65,
    pct: 65,
    delta: "",
    trend: "flat",
    color: VIOLET,
    gradientFrom: "#9a6ad8",
  },
  {
    name: "Gemini",
    initial: "GM",
    score: 58,
    pct: 58,
    delta: "1",
    trend: "up",
    color: CYAN,
    gradientFrom: "#2ba4c8",
  },
  {
    name: "Copilot",
    initial: "CP",
    score: 52,
    pct: 52,
    delta: "3",
    trend: "down",
    color: BLUE,
    gradientFrom: "#4d7ede",
  },
];

interface StandingRow {
  rank: number;
  brand: string;
  initial: string;
  avatar: string;
  avatarInk: string;
  you: boolean;
  status: string;
  statusColor: string;
  statusFill: string;
  mentions: string;
  avgPosition: string;
  change: string;
  changeTrend: Trend;
  score: string;
  /** stroke-dasharray head; circumference of r=11 is 69.1 */
  dash: string;
  ringColor: string;
}

const STANDINGS: readonly StandingRow[] = [
  {
    rank: 1,
    brand: "RivalBrand",
    initial: "R",
    avatar: "#5e7ca3",
    avatarInk: "#ffffff",
    you: false,
    status: "Leading",
    statusColor: TEAL,
    statusFill: "rgba(19, 138, 126, 0.13)",
    mentions: "156",
    avgPosition: "1.8",
    change: "2.5",
    changeTrend: "up",
    score: "74.0",
    dash: "51.0 69.1",
    ringColor: TEAL,
  },
  {
    rank: 2,
    brand: "Acme Corp",
    initial: "A",
    avatar: TEAL,
    avatarInk: "#04120f",
    you: true,
    status: "Strong",
    statusColor: TEAL,
    statusFill: "rgba(19, 138, 126, 0.13)",
    mentions: "142",
    avgPosition: "2.1",
    change: "2.1",
    changeTrend: "up",
    score: "72.5",
    dash: "50.1 69.1",
    ringColor: TEAL,
  },
  {
    rank: 3,
    brand: "Globex Inc",
    initial: "G",
    avatar: "#b0846a",
    avatarInk: "#ffffff",
    you: false,
    status: "Competitive",
    statusColor: AMBER,
    statusFill: "rgba(184, 121, 10, 0.14)",
    mentions: "128",
    avgPosition: "2.4",
    change: "",
    changeTrend: "flat",
    score: "62.1",
    dash: "42.9 69.1",
    ringColor: AMBER,
  },
  {
    rank: 4,
    brand: "NorthPeak Co",
    initial: "N",
    avatar: "#7e8b6a",
    avatarInk: "#ffffff",
    you: false,
    status: "Competitive",
    statusColor: AMBER,
    statusFill: "rgba(184, 121, 10, 0.14)",
    mentions: "115",
    avgPosition: "2.9",
    change: "2.3",
    changeTrend: "down",
    score: "55.9",
    dash: "38.6 69.1",
    ringColor: AMBER,
  },
  {
    rank: 5,
    brand: "Tessera Labs",
    initial: "T",
    avatar: "#8a6e85",
    avatarInk: "#ffffff",
    you: false,
    status: "Behind",
    statusColor: NEG,
    statusFill: "rgba(176, 52, 29, 0.13)",
    mentions: "98",
    avgPosition: "3.2",
    change: "1.1",
    changeTrend: "up",
    score: "48.7",
    dash: "33.7 69.1",
    ringColor: NEG,
  },
];

interface ActivityItem {
  dot: string;
  text: string;
  time: string;
}

const ACTIVITY: readonly ActivityItem[] = [
  { dot: NEG, text: "Visibility dipped 4% in Claude", time: "10m" },
  { dot: AMBER, text: "5 new citations gained", time: "25m" },
  { dot: TEAL, text: "Audit completed", time: "1h" },
  { dot: POS, text: "Claude visibility up 3%", time: "2h" },
];

const SOV_LEGEND: ReadonlyArray<{ name: string; value: string; color: string }> = [
  { name: "Acme", value: "34%", color: CYAN },
  { name: "RivalBrand", value: "28%", color: VIOLET },
  { name: "Globex", value: "18%", color: AMBER },
  { name: "Others", value: "20%", color: BLUE },
];

const SPARK_DATES: readonly string[] = ["Jul 18", "Jul 20", "Jul 22", "Jul 24"];
const SPARK_TICKS: readonly string[] = ["100%", "75%", "50%", "25%", "0%"];
const AXIS_TICKS: readonly string[] = ["0%", "25%", "50%", "75%", "100%"];

/* --- helpers ------------------------------------------------------------- */

function trendColor(trend: Trend): string {
  if (trend === "up") return POS;
  if (trend === "down") return NEG;
  return MUTED;
}

function trendMark(trend: Trend): string {
  if (trend === "up") return "▲";
  if (trend === "down") return "▼";
  return "–";
}

function DeltaPill({ trend, value }: { trend: Trend; value: string }) {
  const color = trendColor(trend);
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "3px 9px",
        borderRadius: 999,
        background: trend === "down" ? "rgba(176, 52, 29, 0.12)" : "rgba(19, 122, 59, 0.12)",
        color,
        fontSize: 12,
        fontWeight: 600,
        ...NUM,
      }}
    >
      <span style={{ fontSize: 9 }}>{trendMark(trend)}</span>
      {value}
    </span>
  );
}

function Sparkline({ kpi }: { kpi: Kpi }) {
  return (
    <div style={{ marginTop: 14 }}>
      <div style={{ fontSize: 11.5, color: MUTED }}>vs last 7 days</div>
      <div style={{ display: "flex", gap: 9, marginTop: 14 }}>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            fontSize: 9,
            color: MUTED_SOFT,
            height: 98,
            ...NUM,
          }}
        >
          {SPARK_TICKS.map((tick) => (
            <span key={tick}>{tick}</span>
          ))}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ position: "relative", height: 98 }}>
            <div
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
              }}
            >
              {SPARK_TICKS.map((tick) => (
                <div key={tick} style={{ height: 1, background: LINE }} />
              ))}
            </div>
            <svg
              viewBox="0 0 320 98"
              preserveAspectRatio="none"
              style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
              aria-hidden="true"
            >
              <defs>
                <linearGradient id={kpi.gradientId} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" style={{ stopColor: kpi.accent }} stopOpacity="0.28" />
                  <stop offset="100%" style={{ stopColor: kpi.accent }} stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d={kpi.area} fill={`url(#${kpi.gradientId})`} />
              <path
                d={kpi.line}
                fill="none"
                style={{ stroke: kpi.accent }}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {kpi.dots.map(([cx, cy], i) => (
                <circle
                  key={`${cx}-${cy}`}
                  cx={cx}
                  cy={cy}
                  r={i === kpi.dots.length - 1 ? 3.6 : 2.6}
                  style={{ fill: kpi.accent }}
                />
              ))}
            </svg>
          </div>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontSize: 9,
              color: MUTED_SOFT,
              marginTop: 8,
              ...NUM,
            }}
          >
            {SPARK_DATES.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

const TH: CSSProperties = {
  fontSize: 10,
  fontWeight: 600,
  letterSpacing: "0.07em",
  textTransform: "uppercase",
  color: MUTED_SOFT,
  textAlign: "left",
  padding: "9px 10px",
};

const TD: CSSProperties = {
  padding: "0 10px",
  borderTop: `1px solid ${LINE}`,
};

const TD_NUM: CSSProperties = {
  ...TD,
  textAlign: "right",
  fontSize: 13,
  color: BODY,
  ...NUM,
};

/* --- component ----------------------------------------------------------- */

export function DashboardShowcase() {
  return (
    <div
      style={{
        background: "transparent",
        color: INK,
        fontFamily: FONT,
        fontWeight: 400,
        lineHeight: 1.4,
        width: "100%",
      }}
    >
      {/* caption */}
      <div style={{ paddingBottom: 20 }}>
        <div style={EYEBROW}>
          <span style={{ width: 7, height: 7, borderRadius: 999, background: TEAL }} />
          Overview
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 9,
            fontSize: 14,
            color: MUTED,
            marginTop: 9,
          }}
        >
          <span style={{ color: BODY, fontWeight: 500 }}>Acme Corp</span>
          <span style={{ width: 3, height: 3, borderRadius: 999, background: MUTED_SOFT }} />
          <span style={{ color: TEAL }}>Visibility is up this week</span>
        </div>
      </div>

      {/* KPI ROW */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr 1.15fr",
          alignItems: "stretch",
          borderTop: `1px solid ${LINE_STRONG}`,
        }}
      >
        {KPIS.map((kpi, i) => (
          <div
            key={kpi.label}
            style={{
              display: "flex",
              flexDirection: "column",
              padding: "22px 22px 20px",
              paddingLeft: i === 0 ? 0 : 22,
              borderLeft: i === 0 ? "none" : `1px solid ${LINE}`,
            }}
          >
            <div style={EYEBROW}>
              <span style={{ width: 7, height: 7, borderRadius: 999, background: kpi.accent }} />
              {kpi.label}
            </div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 11, marginTop: 16 }}>
              <span
                style={{
                  fontSize: 46,
                  lineHeight: 1,
                  fontWeight: 700,
                  letterSpacing: "-2px",
                  color: INK,
                  ...NUM,
                }}
              >
                {kpi.value}
              </span>
              <DeltaPill trend={kpi.trend} value={kpi.delta} />
            </div>
            <Sparkline kpi={kpi} />
            <div
              style={{
                marginTop: "auto",
                paddingTop: 15,
                fontSize: 11.5,
                lineHeight: 1.5,
                color: MUTED,
              }}
            >
              {i === 0 ? (
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 9,
                    flexWrap: "wrap",
                  }}
                >
                  <span
                    style={{
                      padding: "3px 10px",
                      borderRadius: 999,
                      background: "rgba(19, 138, 126, 0.13)",
                      color: TEAL,
                      fontSize: 11,
                      fontWeight: 600,
                    }}
                  >
                    Strong presence
                  </span>
                  <span>{KPI_FOOTNOTES[i]}</span>
                </span>
              ) : (
                KPI_FOOTNOTES[i]
              )}
            </div>
          </div>
        ))}

        {/* Share of voice */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            padding: "22px 0 20px 22px",
            borderLeft: `1px solid ${LINE}`,
          }}
        >
          <div style={EYEBROW}>
            <span style={{ width: 7, height: 7, borderRadius: 999, background: CYAN }} />
            Share of voice
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 11, marginTop: 16 }}>
            <span
              style={{
                fontSize: 46,
                lineHeight: 1,
                fontWeight: 700,
                letterSpacing: "-2px",
                color: INK,
                ...NUM,
              }}
            >
              34%
            </span>
            <DeltaPill trend="up" value="1.2" />
          </div>

          <div style={{ position: "relative", height: 156, marginTop: 8 }}>
            <div
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                transform: "perspective(560px) rotateX(58deg)",
              }}
            >
              <svg
                viewBox="0 0 200 200"
                style={{ width: 196, height: 196, overflow: "visible" }}
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="ds8aSov" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#4fc6e2" />
                    <stop offset="100%" stopColor="#12869e" />
                  </linearGradient>
                </defs>
                <ellipse cx="100" cy="150" rx="66" ry="11" fill="#000" opacity="0.08" />
                <g transform="translate(0,17)">
                  <circle
                    cx="100"
                    cy="100"
                    r="70"
                    fill="none"
                    stroke="#0b5e6e"
                    strokeWidth="30"
                    strokeDasharray="149.5 439.8"
                    transform="rotate(-90 100 100)"
                  />
                  <circle
                    cx="100"
                    cy="100"
                    r="70"
                    fill="none"
                    stroke="#4a2a70"
                    strokeWidth="30"
                    strokeDasharray="123.1 439.8"
                    transform="rotate(32.4 100 100)"
                  />
                  <circle
                    cx="100"
                    cy="100"
                    r="70"
                    fill="none"
                    stroke="#7a4f06"
                    strokeWidth="30"
                    strokeDasharray="79.2 439.8"
                    transform="rotate(133.2 100 100)"
                  />
                  <circle
                    cx="100"
                    cy="100"
                    r="70"
                    fill="none"
                    stroke="#1d3f86"
                    strokeWidth="30"
                    strokeDasharray="88 439.8"
                    transform="rotate(198 100 100)"
                  />
                </g>
                <g transform="translate(0,8)" opacity="0.55">
                  <circle
                    cx="100"
                    cy="100"
                    r="70"
                    fill="none"
                    stroke="#12869e"
                    strokeWidth="30"
                    strokeDasharray="149.5 439.8"
                    transform="rotate(-90 100 100)"
                  />
                  <circle
                    cx="100"
                    cy="100"
                    r="70"
                    fill="none"
                    stroke="#653da0"
                    strokeWidth="30"
                    strokeDasharray="123.1 439.8"
                    transform="rotate(32.4 100 100)"
                  />
                  <circle
                    cx="100"
                    cy="100"
                    r="70"
                    fill="none"
                    stroke="#a26a08"
                    strokeWidth="30"
                    strokeDasharray="79.2 439.8"
                    transform="rotate(133.2 100 100)"
                  />
                  <circle
                    cx="100"
                    cy="100"
                    r="70"
                    fill="none"
                    stroke="#2a55ae"
                    strokeWidth="30"
                    strokeDasharray="88 439.8"
                    transform="rotate(198 100 100)"
                  />
                </g>
                <circle
                  cx="100"
                  cy="100"
                  r="70"
                  fill="none"
                  stroke="url(#ds8aSov)"
                  strokeWidth="30"
                  strokeDasharray="149.5 439.8"
                  transform="rotate(-90 100 100)"
                />
                <circle
                  cx="100"
                  cy="100"
                  r="70"
                  fill="none"
                  style={{ stroke: VIOLET }}
                  strokeWidth="30"
                  strokeDasharray="123.1 439.8"
                  transform="rotate(32.4 100 100)"
                />
                <circle
                  cx="100"
                  cy="100"
                  r="70"
                  fill="none"
                  style={{ stroke: AMBER }}
                  strokeWidth="30"
                  strokeDasharray="79.2 439.8"
                  transform="rotate(133.2 100 100)"
                />
                <circle
                  cx="100"
                  cy="100"
                  r="70"
                  fill="none"
                  style={{ stroke: BLUE }}
                  strokeWidth="30"
                  strokeDasharray="88 439.8"
                  transform="rotate(198 100 100)"
                />
                <circle
                  cx="100"
                  cy="100"
                  r="70"
                  fill="none"
                  stroke="#d7f2f9"
                  strokeWidth="4"
                  strokeDasharray="149.5 439.8"
                  strokeLinecap="round"
                  transform="rotate(-90 100 100)"
                  opacity="0.6"
                />
              </svg>
            </div>
            <div
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 1,
                pointerEvents: "none",
                transform: "translateY(4px)",
              }}
            >
              <span
                style={{
                  fontSize: 26,
                  lineHeight: 1,
                  fontWeight: 700,
                  letterSpacing: "-1px",
                  color: INK,
                  ...NUM,
                }}
              >
                34%
              </span>
              <span style={{ fontSize: 10, color: MUTED }}>Your share</span>
            </div>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "7px 12px",
              marginTop: "auto",
              paddingTop: 15,
            }}
          >
            {SOV_LEGEND.map((item) => (
              <span
                key={item.name}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 7,
                  fontSize: 11,
                  color: BODY,
                }}
              >
                <span
                  style={{ width: 7, height: 7, borderRadius: 2, background: item.color }}
                />
                {item.name}
                <strong
                  style={{
                    fontWeight: 600,
                    color: INK,
                    marginLeft: "auto",
                    ...NUM,
                  }}
                >
                  {item.value}
                </strong>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* PRESENCE BY ENGINE */}
      <div style={{ borderTop: `1px solid ${LINE_STRONG}`, padding: "24px 0" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          <div style={EYEBROW}>
            <span style={{ width: 7, height: 7, borderRadius: 999, background: TEAL }} />
            Presence by engine
          </div>
          <span style={{ fontSize: 11.5, color: MUTED_SOFT }}>
            Share of answers naming Acme · Last 7 days
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20, marginTop: 22 }}>
          {ENGINES.map((engine) => (
            <div key={engine.name} style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <span style={{ display: "flex", alignItems: "center", gap: 10, width: 150 }}>
                <span
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: 8,
                    background: SOFT_FILL,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: engine.color,
                    fontSize: 11,
                    fontWeight: 700,
                    fontFamily: MONO,
                  }}
                >
                  {engine.initial}
                </span>
                <span style={{ fontSize: 13.5, color: BODY }}>{engine.name}</span>
              </span>
              <div
                style={{
                  flex: 1,
                  height: 14,
                  borderRadius: 999,
                  background: TRACK,
                  minWidth: 0,
                }}
              >
                <div
                  style={{
                    width: `${engine.pct}%`,
                    height: "100%",
                    borderRadius: 999,
                    background: `linear-gradient(90deg, ${engine.gradientFrom}, ${engine.color})`,
                    boxShadow: "inset 0 1px 0 rgba(255,255,255,.25)",
                  }}
                />
              </div>
              <span
                style={{
                  width: 30,
                  textAlign: "right",
                  fontSize: 15,
                  fontWeight: 600,
                  color: INK,
                  ...NUM,
                }}
              >
                {engine.score}
              </span>
              <span
                style={{
                  width: 42,
                  textAlign: "right",
                  fontSize: 11.5,
                  fontWeight: 500,
                  color: trendColor(engine.trend),
                  ...NUM,
                }}
              >
                {engine.trend === "flat"
                  ? "–"
                  : `${trendMark(engine.trend)} ${engine.delta}`}
              </span>
            </div>
          ))}
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: 9.5,
            color: MUTED_SOFT,
            margin: "16px 0 0",
            paddingLeft: 164,
            ...NUM,
          }}
        >
          {AXIS_TICKS.map((tick) => (
            <span key={tick}>{tick}</span>
          ))}
        </div>
      </div>

      {/* WHERE WE STAND */}
      <div style={{ borderTop: `1px solid ${LINE_STRONG}`, padding: "24px 0" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          <div>
            <div style={EYEBROW}>
              <span style={{ width: 7, height: 7, borderRadius: 999, background: TEAL }} />
              Where we stand
            </div>
            <div
              style={{ display: "flex", alignItems: "baseline", gap: 11, marginTop: 11, flexWrap: "wrap" }}
            >
              <span
                style={{
                  fontSize: 24,
                  lineHeight: 1,
                  fontWeight: 700,
                  letterSpacing: "-0.8px",
                  color: INK,
                  ...NUM,
                }}
              >
                #2
              </span>
              <DeltaPill trend="up" value="1" />
              <span style={{ fontSize: 12.5, color: MUTED }}>
                Top 5 brands by AI visibility, running footwear
              </span>
            </div>
          </div>
          <span style={{ fontSize: 12.5, fontWeight: 500, color: TEAL }}>
            Open Competitors →
          </span>
        </div>

        <div style={{ width: "100%", overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              minWidth: 620,
              borderCollapse: "collapse",
              marginTop: 16,
            }}
          >
            <thead>
              <tr>
                <th style={{ ...TH, width: 34 }}>#</th>
                <th style={TH}>Brand</th>
                <th style={TH}>Status</th>
                <th style={{ ...TH, textAlign: "right" }}>Mentions</th>
                <th style={{ ...TH, textAlign: "right" }}>Avg position</th>
                <th style={{ ...TH, textAlign: "right" }}>Change</th>
                <th style={{ ...TH, textAlign: "right" }}>Score</th>
              </tr>
            </thead>
            <tbody>
              {STANDINGS.map((row) => (
                <tr
                  key={row.brand}
                  style={row.you ? { background: "rgba(19, 138, 126, 0.08)" } : undefined}
                >
                  <td
                    style={{
                      ...TD,
                      height: 52,
                      fontSize: 12,
                      fontWeight: 500,
                      color: MUTED_SOFT,
                      ...NUM,
                    }}
                  >
                    {row.rank}
                  </td>
                  <td style={TD}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <span
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: 999,
                          background: row.avatar,
                          color: row.avatarInk,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 10,
                          fontWeight: 600,
                          flex: "none",
                        }}
                      >
                        {row.initial}
                      </span>
                      <span style={{ fontSize: 13, fontWeight: 500, color: INK }}>
                        {row.brand}
                      </span>
                      {row.you ? (
                        <span
                          style={{
                            padding: "2px 8px",
                            borderRadius: 6,
                            border: "1px solid rgba(19, 138, 126, 0.4)",
                            color: TEAL,
                            fontSize: 9.5,
                            fontWeight: 600,
                            letterSpacing: "0.04em",
                          }}
                        >
                          YOU
                        </span>
                      ) : null}
                    </div>
                  </td>
                  <td style={TD}>
                    <span
                      style={{
                        padding: "3px 10px",
                        borderRadius: 6,
                        background: row.statusFill,
                        color: row.statusColor,
                        fontSize: 10.5,
                        fontWeight: 600,
                        whiteSpace: "nowrap",
                      }}
                    >
                      {row.status}
                    </span>
                  </td>
                  <td style={TD_NUM}>{row.mentions}</td>
                  <td style={TD_NUM}>{row.avgPosition}</td>
                  <td
                    style={{
                      ...TD_NUM,
                      fontSize: 12,
                      fontWeight: 600,
                      color: trendColor(row.changeTrend),
                    }}
                  >
                    {row.changeTrend === "flat"
                      ? "–"
                      : `${trendMark(row.changeTrend)} ${row.change}`}
                  </td>
                  <td style={{ ...TD, textAlign: "right" }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                      <svg viewBox="0 0 28 28" style={{ width: 26, height: 26 }} aria-hidden="true">
                        <circle
                          cx="14"
                          cy="14"
                          r="11"
                          fill="none"
                          style={{ stroke: TRACK }}
                          strokeWidth="3.2"
                        />
                        <circle
                          cx="14"
                          cy="14"
                          r="11"
                          fill="none"
                          style={{ stroke: row.ringColor }}
                          strokeWidth="3.2"
                          strokeDasharray={row.dash}
                          strokeLinecap="round"
                          transform="rotate(-90 14 14)"
                        />
                      </svg>
                      <span style={{ fontSize: 13, fontWeight: 600, color: INK, ...NUM }}>
                        {row.score}
                      </span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ACTIVITY STRIP */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
          padding: "14px 0 0",
          borderTop: `1px solid ${LINE_STRONG}`,
        }}
      >
        {ACTIVITY.map((item) => (
          <span
            key={item.text}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "6px 12px",
              borderRadius: 999,
              background: SOFT_FILL,
              fontSize: 11.5,
              color: BODY,
            }}
          >
            <span
              style={{ width: 6, height: 6, borderRadius: 999, background: item.dot, flex: "none" }}
            />
            {item.text}
            <span style={{ color: MUTED_SOFT }}>{item.time}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export default DashboardShowcase;
