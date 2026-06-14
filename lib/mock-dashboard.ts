export type DateRange = "7d" | "30d" | "90d";
export type PlatformFilter = "all" | "chatgpt" | "perplexity" | "gemini" | "claude" | "copilot";
export type TopicFilter = "all" | string;

export interface TrendPoint {
  date: string;
  label: string;
  score: number;
}

export interface RankingRow {
  rank: number;
  name: string;
  initials: string;
  color: string;
  mentions: number;
  position: number;
  change: number;
  visibility: number;
  isYou?: boolean;
}

export interface TopicRow {
  id: string;
  name: string;
  prompts: number;
  score: number;
  needsAttention: boolean;
}

export interface CitationRow {
  id: string;
  domain: string;
  path: string;
  owned: boolean;
  platforms: string[];
  count: number;
}

export interface DashboardData {
  brandName: string;
  score: number;
  delta: number;
  trend: TrendPoint[];
  ranking: RankingRow[];
  matrix: {
    platforms: string[];
    topics: string[];
    values: number[][];
  };
  topics: TopicRow[];
  citations: CitationRow[];
}

const PLATFORMS = ["ChatGPT", "Perplexity", "Gemini", "Claude", "Copilot"];
const MATRIX_TOPICS = [
  "Running shoes",
  "Performance wear",
  "Hydration",
  "Trail running",
  "Sustainability",
];

const BASE_TREND_7D: TrendPoint[] = [
  { date: "2026-06-02", label: "Jun 2", score: 68 },
  { date: "2026-06-03", label: "Jun 3", score: 70 },
  { date: "2026-06-04", label: "Jun 4", score: 69 },
  { date: "2026-06-05", label: "Jun 5", score: 71 },
  { date: "2026-06-06", label: "Jun 6", score: 72 },
  { date: "2026-06-07", label: "Jun 7", score: 71 },
  { date: "2026-06-08", label: "Jun 8", score: 72.5 },
];

const BASE_RANKING: RankingRow[] = [
  { rank: 1, name: "RivalBrand", initials: "RB", color: "#5C616B", mentions: 156, position: 1.8, change: 1, visibility: 74 },
  { rank: 2, name: "Acme Corp", initials: "AC", color: "#138A7E", mentions: 142, position: 2.1, change: 0, visibility: 72.5, isYou: true },
  { rank: 3, name: "Globex Inc", initials: "GI", color: "#46A398", mentions: 128, position: 2.4, change: 0.8, visibility: 62.1 },
  { rank: 4, name: "NorthPeak Co", initials: "NP", color: "#79BBB2", mentions: 115, position: 2.9, change: -0.3, visibility: 55.9 },
  { rank: 5, name: "Tessera Labs", initials: "TL", color: "#ABD3CD", mentions: 98, position: 3.2, change: 1.1, visibility: 48.7 },
];

const BASE_MATRIX: number[][] = [
  [81, 76, 68, 72, 73],
  [78, 65, 52, 71, 48],
  [62, 54, 49, 58, 66],
  [44, 28, 51, 42, 47],
  [22, 41, 19, 38, 25],
];

const BASE_TOPICS: TopicRow[] = [
  { id: "footwear-running", name: "Footwear · Running shoes", prompts: 14, score: 82, needsAttention: false },
  { id: "apparel-performance", name: "Apparel · Performance wear", prompts: 9, score: 71, needsAttention: false },
  { id: "accessories-hydration", name: "Accessories · Hydration", prompts: 6, score: 58, needsAttention: false },
  { id: "footwear-trail", name: "Footwear · Trail running", prompts: 7, score: 44, needsAttention: true },
  { id: "brand-sustainability", name: "Brand · Sustainability", prompts: 5, score: 24, needsAttention: true },
];

const BASE_CITATIONS: CitationRow[] = [
  { id: "c1", domain: "acmecorp.com", path: "/blog/running-shoes-guide", owned: true, platforms: ["GPT", "PRPLX"], count: 14 },
  { id: "c2", domain: "runnersworld.com", path: "/gear/best-running-shoes", owned: false, platforms: ["GEM"], count: 9 },
  { id: "c3", domain: "wirecutter.com", path: "/reviews/best-running-shoes", owned: false, platforms: ["CLD"], count: 7 },
  { id: "c4", domain: "reddit.com", path: "/r/running/comments/...", owned: false, platforms: ["CPLT"], count: 5 },
];

function scaleTrend(points: TrendPoint[], days: number): TrendPoint[] {
  if (days <= 7) return points;
  const extra = days - 7;
  const older: TrendPoint[] = [];
  for (let i = extra; i > 0; i--) {
    const d = 8 - i;
    older.push({
      date: `2026-05-${String(d).padStart(2, "0")}`,
      label: `May ${d}`,
      score: Math.max(55, points[0].score - i * 1.2),
    });
  }
  return [...older, ...points];
}

function platformMultiplier(platform: PlatformFilter): number {
  if (platform === "all") return 1;
  const map: Record<Exclude<PlatformFilter, "all">, number> = {
    chatgpt: 1.04,
    perplexity: 0.96,
    gemini: 0.92,
    claude: 1.01,
    copilot: 0.88,
  };
  return map[platform];
}

export function buildDashboardData(options: {
  dateRange?: DateRange;
  platform?: PlatformFilter;
  topic?: TopicFilter;
  scanBoost?: number;
} = {}): DashboardData {
  const dateRange = options.dateRange ?? "7d";
  const platform = options.platform ?? "all";
  const topic = options.topic ?? "all";
  const boost = options.scanBoost ?? 0;

  const days = dateRange === "7d" ? 7 : dateRange === "30d" ? 14 : 21;
  const mult = platformMultiplier(platform);

  let trend = scaleTrend(BASE_TREND_7D, days).map((p) => ({
    ...p,
    score: Math.min(100, Math.round((p.score * mult + boost) * 10) / 10),
  }));

  const score = Math.min(100, Math.round((72.5 * mult + boost) * 10) / 10);
  const delta = Math.round((2.5 * mult) * 10) / 10;

  let ranking = BASE_RANKING.map((r) => ({
    ...r,
    visibility: Math.min(100, Math.round((r.visibility * mult + (r.isYou ? boost : 0)) * 10) / 10),
    mentions: Math.round(r.mentions * mult),
  }));

  let topics = BASE_TOPICS.map((t) => ({
    ...t,
    score: Math.min(100, Math.round(t.score * mult + (t.needsAttention ? 0 : boost * 0.5))),
  }));

  if (topic !== "all") {
    topics = topics.filter((t) => t.id === topic || t.name.toLowerCase().includes(topic.toLowerCase()));
    const topicIdx = BASE_TOPICS.findIndex((t) => t.id === topic);
    if (topicIdx >= 0) {
      const col = topicIdx;
      const rowValues = BASE_MATRIX.map((r) => r[col]);
      trend = trend.map((p, i) => ({
        ...p,
        score: Math.min(100, Math.round((rowValues[i % rowValues.length] * mult + boost) * 10) / 10),
      }));
    }
  }

  const matrixValues = BASE_MATRIX.map((row) =>
    row.map((v) => Math.min(100, Math.round(v * mult + boost * 0.3)))
  );

  return {
    brandName: "Acme Corp",
    score,
    delta,
    trend,
    ranking,
    matrix: {
      platforms: PLATFORMS,
      topics: MATRIX_TOPICS,
      values: matrixValues,
    },
    topics,
    citations: BASE_CITATIONS,
  };
}

export const DATE_RANGE_OPTIONS: { value: DateRange; label: string }[] = [
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
];

export const PLATFORM_OPTIONS: { value: PlatformFilter; label: string }[] = [
  { value: "all", label: "All Platforms" },
  { value: "chatgpt", label: "ChatGPT" },
  { value: "perplexity", label: "Perplexity" },
  { value: "gemini", label: "Gemini" },
  { value: "claude", label: "Claude" },
  { value: "copilot", label: "Copilot" },
];

export const TOPIC_OPTIONS: { value: TopicFilter; label: string }[] = [
  { value: "all", label: "All Topics" },
  ...BASE_TOPICS.map((t) => ({ value: t.id, label: t.name })),
];

export const NAV_SECTIONS = [
  {
    label: null,
    items: [
      { id: "overview", label: "Overview" },
      { id: "agent", label: "Agent" },
      { id: "tasks", label: "Tasks" },
    ],
  },
  {
    label: "Analytics",
    items: [
      { id: "visibility", label: "Visibility" },
      { id: "mentions", label: "Mentions" },
      { id: "sources", label: "Sources" },
      { id: "traffic", label: "Traffic" },
    ],
  },
  {
    label: "Prompts",
    items: [
      { id: "your-prompts", label: "Your Prompts" },
      { id: "prompt-research", label: "Prompt Research" },
    ],
  },
  {
    label: "Actions",
    items: [
      { id: "opportunities", label: "Opportunities" },
      { id: "articles", label: "Articles" },
    ],
  },
  {
    label: "On-Page",
    items: [
      { id: "site-health", label: "Site Health" },
      { id: "issues", label: "Issues" },
    ],
  },
] as const;
