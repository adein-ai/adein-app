export type DateRange = "7d" | "30d" | "90d";
export type PlatformFilter =
  | "all"
  | "chatgpt"
  | "perplexity"
  | "gemini"
  | "claude"
  | "copilot";
export type TopicFilter = "all" | string;

export const DATE_RANGE_OPTIONS: { value: DateRange; label: string }[] = [
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
];

const WINDOW_DAYS: Record<DateRange, number> = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
};

export function dateRangeToWindowDays(dateRange: DateRange): number {
  return WINDOW_DAYS[dateRange] ?? 7;
}

export function normalizeWindowDays(value: number): number {
  if (value === 30 || value === 90) return value;
  return 7;
}

export const PLATFORM_OPTIONS: { value: PlatformFilter; label: string }[] = [
  { value: "all", label: "All Platforms" },
  { value: "chatgpt", label: "ChatGPT" },
  { value: "perplexity", label: "Perplexity" },
  { value: "gemini", label: "Gemini" },
  { value: "claude", label: "Claude" },
  { value: "copilot", label: "Copilot" },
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
      { id: "insights", label: "AI Insights" },
      { id: "competitors", label: "Competitors" },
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
  {
    label: "Account",
    items: [{ id: "billing", label: "Billing" }],
  },
] as const;

export function buildTopicFilterOptions(
  topics: { id: string; name: string }[]
): { value: TopicFilter; label: string }[] {
  return [
    { value: "all", label: "All Topics" },
    ...topics.map((topic) => ({ value: topic.id, label: topic.name })),
  ];
}

export function buildTopicsFromPromptRows(
  rows: Array<{ topic: string; mentioned: boolean; score: number }>
): { id: string; name: string; prompts: number; score: number; needsAttention: boolean }[] {
  const map = new Map<
    string,
    { name: string; total: number; mentioned: number; scoreTotal: number }
  >();

  for (const row of rows) {
    const name = row.topic.trim() || "General";
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const existing = map.get(id) ?? {
      name,
      total: 0,
      mentioned: 0,
      scoreTotal: 0,
    };
    existing.total += 1;
    if (row.mentioned) existing.mentioned += 1;
    existing.scoreTotal += row.score;
    map.set(id, existing);
  }

  return [...map.entries()]
    .map(([id, agg]) => {
      const score = agg.total > 0 ? Math.round(agg.scoreTotal / agg.total) : 0;
      return {
        id,
        name: agg.name,
        prompts: agg.total,
        score,
        needsAttention: score < 50,
      };
    })
    .sort((a, b) => b.prompts - a.prompts || b.score - a.score);
}

const PLATFORM_FILTER_KEYS: Record<Exclude<PlatformFilter, "all">, string> = {
  chatgpt: "chatgpt",
  perplexity: "perplexity",
  gemini: "gemini",
  claude: "claude",
  copilot: "copilot",
};

export function isPlatformConnected(
  filter: PlatformFilter,
  activePlatforms: string[]
): boolean {
  if (filter === "all") return true;
  const label =
    PLATFORM_OPTIONS.find((option) => option.value === filter)?.label ?? filter;
  return activePlatforms.includes(label);
}

export function platformFilterKey(filter: PlatformFilter): string | null {
  if (filter === "all") return null;
  return PLATFORM_FILTER_KEYS[filter];
}
