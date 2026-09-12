import { ENGINE_IDS, ENGINE_LABELS, type EngineId } from "@/lib/visibility/v3/constants";

export type DateRange = "7d" | "30d" | "90d";
/** "all" plus every v3 engine id (the legacy five are a subset). */
export type PlatformFilter = "all" | EngineId;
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

/** Legacy order first (existing UI expectations), then the collector-only engines. */
const PLATFORM_ORDER: EngineId[] = [
  "chatgpt",
  "perplexity",
  "gemini",
  "claude",
  "copilot",
  ...ENGINE_IDS.filter((id) => !["chatgpt", "perplexity", "gemini", "claude", "copilot"].includes(id)),
];

export const PLATFORM_OPTIONS: { value: PlatformFilter; label: string }[] = [
  { value: "all", label: "All Platforms" },
  ...PLATFORM_ORDER.map((id) => ({ value: id, label: ENGINE_LABELS[id] })),
];

// ── Navigation (V1, 5 top-level items, see PRD §0.8) ─────────────
// Overview · Insights · Actions · Workspace are real hubs; Cler Agent is a
// reserved "coming soon" slot. HUB_TABS below defines each hub's tabs; the
// sidebar lists them via SIDEBAR_SECTIONS, and only Workspace still renders
// an in-page tab strip.

export interface NavItem {
  id: string;
  label: string;
  icon: string;
  soon?: boolean;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { id: "overview", label: "Overview", icon: "ti-layout-dashboard" },
  { id: "insights", label: "Insights", icon: "ti-chart-histogram" },
  { id: "actions", label: "Actions", icon: "ti-checkbox" },
  { id: "workspace", label: "Workspace", icon: "ti-building" },
  { id: "agent", label: "Cler Agent", icon: "ti-sparkles", soon: true },
] as const;

/** Hubs whose page renders an in-page tab strip. */
export const HUB_TABS: Record<string, readonly NavItem[]> = {
  insights: [
    { id: "visibility", label: "Visibility", icon: "ti-eye" },
    { id: "competitors", label: "Competitors", icon: "ti-users" },
    { id: "mentions", label: "Mentions", icon: "ti-message-2" },
    { id: "sources", label: "Sources", icon: "ti-link" },
    { id: "traffic", label: "Traffic", icon: "ti-route" },
  ],
  actions: [
    { id: "recommendations", label: "Recommendations", icon: "ti-bulb" },
    { id: "tasks", label: "Tasks", icon: "ti-checkbox" },
    { id: "prompts", label: "Prompts", icon: "ti-search" },
    { id: "site-health", label: "Site Health", icon: "ti-stethoscope" },
  ],
  workspace: [
    { id: "brand", label: "Brand", icon: "ti-color-swatch" },
    { id: "team", label: "Team", icon: "ti-users-group" },
    { id: "billing", label: "Billing", icon: "ti-credit-card" },
    { id: "integrations", label: "Integrations", icon: "ti-plug" },
    { id: "alerts", label: "Alerts", icon: "ti-bell" },
    { id: "methodology", label: "Methodology", icon: "ti-book" },
  ],
};

export const HUB_IDS = Object.keys(HUB_TABS);
export const TOP_NAV_IDS = NAV_ITEMS.map((n) => n.id);

export function defaultTabFor(hubId: string): string | null {
  return HUB_TABS[hubId]?.[0]?.id ?? null;
}

export function isValidTab(hubId: string, tabId: string | null | undefined): boolean {
  if (!tabId) return false;
  return (HUB_TABS[hubId] ?? []).some((t) => t.id === tabId);
}

// ── Sidebar (one flat row per page) ──────────────────────────────
// Every Insights and Actions tab is its own sidebar row, so those hubs no
// longer render an in-page tab strip. Routing is unchanged: a row with a tab
// opens hub + tab, a row without one opens the hub on its default tab.

export interface SidebarItem {
  label: string;
  icon: string;
  hub: string;
  /** Omitted for rows that open a hub itself (Overview, Settings). */
  tab?: string;
}

export interface SidebarSection {
  id: string;
  /** Sentence-case group label; null for the unlabeled top group. */
  label: string | null;
  items: readonly SidebarItem[];
}

export const SIDEBAR_SECTIONS: readonly SidebarSection[] = [
  {
    id: "main",
    label: null,
    items: [{ label: "Overview", icon: "ti-layout-dashboard", hub: "overview" }],
  },
  {
    id: "monitoring",
    label: "Monitoring",
    items: [
      { label: "Visibility", icon: "ti-eye", hub: "insights", tab: "visibility" },
      { label: "Prompts", icon: "ti-message-2", hub: "actions", tab: "prompts" },
      { label: "Competitors", icon: "ti-users", hub: "insights", tab: "competitors" },
      { label: "Mentions", icon: "ti-at", hub: "insights", tab: "mentions" },
      { label: "Sources", icon: "ti-link", hub: "insights", tab: "sources" },
      { label: "Traffic", icon: "ti-route", hub: "insights", tab: "traffic" },
    ],
  },
  {
    id: "actions",
    label: "Actions",
    items: [
      { label: "Recommendations", icon: "ti-bulb", hub: "actions", tab: "recommendations" },
      { label: "Tasks", icon: "ti-checkbox", hub: "actions", tab: "tasks" },
      { label: "Site Health", icon: "ti-stethoscope", hub: "actions", tab: "site-health" },
    ],
  },
];

/** Pinned to the sidebar foot; the workspace hub keeps its own in-page tabs. */
export const SIDEBAR_SETTINGS_ITEM: SidebarItem = {
  label: "Settings",
  icon: "ti-settings",
  hub: "workspace",
};

export function buildTopicFilterOptions(
  topics: { id: string; name: string; score?: number | null; prompts?: number }[]
): { value: TopicFilter; label: string }[] {
  return [
    { value: "all", label: "All Topics" },
    // Informative picker (ClayHog teardown 2026-08-09): each topic carries its
    // current visibility so choosing a filter already teaches something.
    // Only when the score is real, a topic with no scanned prompts shows
    // its bare name (null ≠ zero).
    ...topics.map((topic) => ({
      value: topic.id,
      label:
        typeof topic.score === "number" && (topic.prompts ?? 0) > 0
          ? `${topic.name} · ${Math.round(topic.score)}%`
          : topic.name,
    })),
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

const PLATFORM_FILTER_KEYS: Record<Exclude<PlatformFilter, "all">, string> = Object.fromEntries(
  ENGINE_IDS.map((id) => [id, id])
) as Record<Exclude<PlatformFilter, "all">, string>;

export function isPlatformConnected(
  filter: PlatformFilter,
  activePlatforms: string[]
): boolean {
  if (filter === "all") return true;
  const label =
    PLATFORM_OPTIONS.find((option) => option.value === filter)?.label ?? filter;
  return activePlatforms.includes(label);
}

/** Topbar rows for the platform filter. Engines we don't query yet stay on
 *  the list, dropping them would read as "ClerAEO only knows two engines",
 *  but they are not selectable and the suffix says why. Same state
 *  IntegrationsPanel writes as "Coming soon". */
export function buildPlatformFilterOptions(
  activePlatforms: string[],
  /** v3 roster: when given, only entitled engines are listed (add-ons and kill-switched engines are tiles, not filters). */
  roster?: { entitledEngines: readonly string[]; observedEngines?: readonly string[] }
): { value: PlatformFilter; label: string; disabled?: boolean }[] {
  const entitled = roster ? new Set(roster.entitledEngines) : null;
  const observed = roster?.observedEngines ? new Set(roster.observedEngines) : null;
  return PLATFORM_OPTIONS.filter(
    (option) => option.value === "all" || !entitled || entitled.has(option.value)
  ).map((option) => {
    if (option.value === "all") return option;
    if (entitled) {
      // v3: an entitled engine is always selectable; one with no stored answer in the window says
      // so instead of claiming it is "not connected", which is a key-configuration fact.
      return observed && !observed.has(option.value) ? { ...option, label: `${option.label} · no answers yet` } : option;
    }
    return isPlatformConnected(option.value, activePlatforms)
      ? option
      : { ...option, label: `${option.label} · not connected`, disabled: true };
  });
}

export function platformFilterKey(filter: PlatformFilter): string | null {
  if (filter === "all") return null;
  return PLATFORM_FILTER_KEYS[filter];
}
