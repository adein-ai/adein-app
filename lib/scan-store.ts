import { publishedDeltaDisplay } from "@/lib/visibility/v3/dashboard-publication";
import { normalizeCompetitorName } from "@/lib/brand";
import {
  WEIGHT_LLM_COVERAGE,
  WEIGHT_MENTION,
  WEIGHT_POSITION,
} from "@/lib/visibility/constants";
import { matchesTrackedName } from "@/lib/competitor-analysis";
import { buildCitationUrl } from "@/lib/citations";
import { computePromptScore } from "@/lib/scoring";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getActivePlatformLabels, getTrackedPlatforms } from "@/lib/platforms";
import { aggregateVisibilityForEntity } from "@/lib/visibility/aggregator";
import { promptResultToSample } from "@/lib/visibility/adapters";
import { buildAliasList } from "@/lib/visibility/parser";
import { buildFreshCheck, headlineEligibleRows, toObservations, buildRunSeries } from "@/lib/visibility/v3/headline";
import { computeVisibility } from "@/lib/visibility/v3/metrics";
import {
  loadHeadlineSeries,
  loadOpenVerification,
} from "@/lib/visibility/v3/headline-store";
import { describeChange } from "@/lib/visibility/v3/publication";

/** Published periods the charts keep in view. About a year of weekly publications. */
const PUBLISHED_SERIES_LIMIT = 52;
import {
  buildPlatformScoresFromSamples,
  buildRankingFromSamples,
  buildTopicsFromSamples,
  buildVisibilityHeadline,
  buildMatrixValues,
  formatScoreDelta,
  getMatrixPlatformLabels,
  isMatrixReady,
} from "@/lib/visibility/dashboard-builder";
import { loadBrandAliases, loadVisibilitySamples } from "@/lib/visibility/sample-store";
import { isVisibilityV2Enabled } from "@/lib/visibility/config";
import { SCORE_VERSION_V2 } from "@/lib/visibility/constants";
import type { VisibilitySampleInput } from "@/lib/visibility/types";
import { onDemandRunsUsed } from "@/lib/visibility/v3/budgets";
import { isV3EnabledForWorkspace } from "@/lib/visibility/v3/config";
import { ENGINE_LABELS, SCORE_VERSION_V3 } from "@/lib/visibility/v3/constants";
import { defaultDeps as v3DefaultDeps } from "@/lib/visibility/v3/deps";
import { v3LimitsForPlan } from "@/lib/visibility/v3/plans";
import {
  buildCitationSummary,
  buildTrendPoints,
  buildV3Extras,
  evidenceExcerpt,
  isVerdictRow,
  promptRowTextState,
  loadActiveBatch,
  loadV3Samples,
  windowStartFor,
  type V3ReadRow,
} from "@/lib/visibility/v3/read-model";
import { loadWorkspaceRoster } from "@/lib/visibility/v3/roster";
import type {
  DashboardPayload,
  DashboardPlatformScore,
  DashboardPromptAnalysisRow,
  DashboardQuadrantRow,
  DashboardRadar,
  DashboardRadarSeries,
  DashboardRankingRow,
  DashboardTopicRow,
  PromptResult,
  ScoreBreakdown,
  Sentiment,
} from "@/lib/types";

const PLATFORM_CHIP: Record<string, string> = {
  chatgpt: "GPT",
  perplexity: "PRPLX",
  gemini: "GEM",
  claude: "CLD",
  copilot: "CPLT",
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function labelDate(isoOrDate: string): string {
  const date = new Date(isoOrDate);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function topicId(topic: string): string {
  return topic.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

function primaryPlatformPromptRows<T extends { platform?: string | null }>(
  rows: T[]
): T[] {
  const chatgptRows = rows.filter(
    (row) => String(row.platform ?? "chatgpt") === "chatgpt"
  );
  if (chatgptRows.length > 0) return chatgptRows;

  const claudeRows = rows.filter((row) => String(row.platform) === "claude");
  if (claudeRows.length > 0) return claudeRows;

  return rows;
}

function buildRankingRows(params: {
  brandName: string;
  score: number;
  promptMentionCount: number;
  avgPosition: number | null;
  totalPrompts: number;
  competitors: { name: string; count: number }[];
}): DashboardRankingRow[] {
  const totalMentions =
    params.promptMentionCount +
    params.competitors.reduce((sum, item) => sum + item.count, 0);
  const sovOf = (mentions: number): number | null =>
    totalMentions > 0
      ? Math.round((mentions / totalMentions) * 1000) / 10
      : null;

  // Palette slot 0 is always the brand, competitors take 1..n in list order,
  // so the UI can read a CSS custom property instead of the stored hex.
  const brandRow: DashboardRankingRow = {
    rank: 1,
    name: params.brandName,
    initials: initials(params.brandName) || "ME",
    color: "#138A7E",
    colorIndex: 0,
    mentions: params.promptMentionCount,
    position: params.avgPosition ?? 0,
    change: 0,
    visibility: params.score,
    sov: sovOf(params.promptMentionCount),
    isYou: true,
  };

  const competitorRows: DashboardRankingRow[] = params.competitors.map(
    (item, index) => ({
      rank: 0,
      name: item.name,
      initials: initials(item.name) || "CP",
      color: "#79BBB2",
      colorIndex: index + 1,
      mentions: item.count,
      position: 0,
      change: 0,
      visibility:
        params.totalPrompts > 0
          ? Math.round((item.count / params.totalPrompts) * 100)
          : null,
      sov: sovOf(item.count),
    })
  );

  // Unscored rows sort last instead of tying with a genuine zero.
  const byVisibility = (a: DashboardRankingRow, b: DashboardRankingRow) =>
    (b.visibility ?? -1) - (a.visibility ?? -1);

  const topCompetitors = [...competitorRows].sort(byVisibility).slice(0, 4);

  return [...topCompetitors, brandRow].sort(byVisibility).map((item, index) => ({
    ...item,
    rank: index + 1,
  }));
}

function buildTopicRows(
  promptRows: Array<{ topic: string; mentioned: boolean; score: number }>
): DashboardTopicRow[] {
  const map = new Map<
    string,
    { name: string; total: number; mentioned: number; scoreTotal: number }
  >();

  for (const row of promptRows) {
    const name = row.topic.trim() || "General";
    const id = topicId(name);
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
      const score =
        agg.total > 0 ? Math.round(agg.scoreTotal / agg.total) : 0;
      return {
        id,
        name: agg.name,
        prompts: agg.total,
        score,
        needsAttention: score < 50,
      };
    })
    .sort((a, b) => b.prompts - a.prompts || b.score - a.score)
    .slice(0, 5);
}

function buildPromptAnalysisRows(
  rows: Array<{
    id: string;
    platform?: string | null;
    prompt: string;
    topic: string;
    mentioned: boolean;
    position: number | null;
    sentiment: string;
    answer_summary: string;
    evidence: string;
    competitors: unknown;
  }>
): DashboardPromptAnalysisRow[] {
  return rows.map((row) => {
    const promptResult: PromptResult = {
      prompt: String(row.prompt),
      topic: String(row.topic),
      mentioned: Boolean(row.mentioned),
      position:
        row.position === null || row.position === undefined
          ? null
          : Number(row.position),
      sentiment: row.sentiment as PromptResult["sentiment"],
      competitors: Array.isArray(row.competitors)
        ? row.competitors.filter((item): item is string => typeof item === "string")
        : [],
      answerSummary: String(row.answer_summary ?? ""),
      evidence: String(row.evidence ?? ""),
    };

    return {
      id: String(row.id),
      platform: String(row.platform ?? "chatgpt"),
      prompt: promptResult.prompt,
      topic: promptResult.topic,
      score: computePromptScore(promptResult),
      mentioned: promptResult.mentioned,
      position: promptResult.position,
      sentiment: promptResult.sentiment,
      answerSummary: promptResult.answerSummary,
      evidence: promptResult.evidence,
      competitors: promptResult.competitors,
    };
  });
}

const RADAR_AXES = [
  {
    key: "visibility",
    label: "Visibility",
    description: "Overall AI visibility score across prompts",
  },
  {
    key: "topics",
    label: "Topics",
    description: "Share of prompt topics where the brand appears",
  },
  {
    key: "position",
    label: "Position strength",
    description:
      "0-100 rank quality: average of 100 ÷ rank across answers (always #1 = 100, #2 avg = 50). Not the rank itself.",
  },
  {
    key: "sentiment",
    label: "Sentiment",
    description:
      "Average tone of AI mentions (positive=100, neutral=50, negative=0), shown as a verdict word",
  },
  {
    key: "share",
    label: "Voice",
    description: "Share of mentions vs all tracked brands",
  },
] as const;

const COMPETITOR_RADAR_COLORS = [
  "#2563EB",
  "#D97706",
  "#DC2626",
  "#7C3AED",
  "#0891B2",
];

/** Palette slot for a series: 0 is the brand, competitors take 1..n in the
 *  same order they are listed, matching COMPETITOR_RADAR_COLORS. */
const BRAND_COLOR_INDEX = 0;

function competitorColorIndex(index: number): number {
  return index + 1;
}

/** Answer-level competitor rows (B1), shared by the radar and the quadrant. */
type CompetitorDetail = {
  name?: string;
  position?: number | null;
  sentiment?: string;
};

function competitorDetailsFor(
  promptRows: Array<{ competitorDetails?: CompetitorDetail[] }>,
  name: string
): CompetitorDetail[] {
  return promptRows.flatMap((row) =>
    (row.competitorDetails ?? []).filter(
      (d) => typeof d.name === "string" && normalizeCompetitorName(d.name) === name
    )
  );
}

/** 0-100 rank quality from answer-level ranks: average of 100 ÷ rank.
 *  null — never 0 — when no answer placed the competitor. */
function positionStrengthFromDetails(
  details: CompetitorDetail[]
): number | null {
  const positions = details
    .map((d) => d.position)
    .filter((p): p is number => typeof p === "number" && p > 0);
  if (positions.length === 0) return null;
  return Math.round(
    positions.reduce((sum, p) => sum + 100 / p, 0) / positions.length
  );
}

function pct(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 100);
}

function positionStrengthFromAvg(avgPosition: number | null): number {
  if (avgPosition === null) return 0;
  return Math.max(0, Math.min(100, Math.round(100 - (avgPosition - 1) * 20)));
}

function topicCoverageForEntity(
  promptRows: Array<{ topic: string; mentioned: boolean; competitors: string[] }>,
  name: string,
  isBrand: boolean
): number {
  const topics = new Set(
    promptRows.map((row) => row.topic.trim() || "General")
  );
  if (topics.size === 0) return 0;

  const covered = new Set<string>();
  const normalized = name.toLowerCase();

  for (const row of promptRows) {
    const topic = row.topic.trim() || "General";
    const matches = isBrand
      ? row.mentioned
      : row.competitors.some(
          (item) => normalizeCompetitorName(item).toLowerCase() === normalized
        );
    if (matches) covered.add(topic);
  }

  return pct(covered.size, topics.size);
}

function buildCompetitorRadar(params: {
  brandName: string;
  score: number;
  promptMentionCount: number;
  avgPosition: number | null;
  totalPrompts: number;
  competitors: { name: string; count: number }[];
  breakdown: ScoreBreakdown | null;
  promptRows: Array<{
    topic: string;
    mentioned: boolean;
    sentiment?: string;
    competitors: string[];
    competitorDetails?: CompetitorDetail[];
  }>;
}): DashboardRadar {
  // Brand sentiment measured identically to competitors: per-answer tone
  // mapped positive=100 / neutral=50 / negative=0, averaged over mentions.
  const brandSentiments: number[] = params.promptRows
    .filter((row) => row.mentioned)
    .map((row) =>
      row.sentiment === "positive" ? 100 : row.sentiment === "negative" ? 0 : 50
    );
  const brandSentimentScore =
    brandSentiments.length > 0
      ? Math.round(
          brandSentiments.reduce((sum, v) => sum + v, 0) / brandSentiments.length
        )
      : null;
  const allMentions =
    params.promptMentionCount +
    params.competitors.reduce((sum, item) => sum + item.count, 0);

  const brandValues = [
    Math.round(params.score),
    params.breakdown
      ? pct(params.breakdown.coveragePoints, 10)
      : topicCoverageForEntity(params.promptRows, params.brandName, true),
    params.breakdown
      ? pct(params.breakdown.positionPoints, 30)
      : positionStrengthFromAvg(params.avgPosition),
    brandSentimentScore,
    pct(params.promptMentionCount, allMentions),
  ];

  const series: DashboardRadarSeries[] = [
    {
      name: params.brandName,
      initials: initials(params.brandName) || "ME",
      color: "#138A7E",
      isYou: true,
      values: brandValues,
    },
  ];

  params.competitors.slice(0, 3).forEach((competitor, index) => {
    const name = normalizeCompetitorName(competitor.name);
    const mentionPct = pct(competitor.count, params.totalPrompts);

    // B1: per-competitor position + sentiment from answer-level details
    // (populated by scans after the parser upgrade; older scans stay N/A).
    const details = competitorDetailsFor(params.promptRows, name);
    const positionScore = positionStrengthFromDetails(details);
    const sentimentValues: number[] = details.map((d) =>
      d.sentiment === "positive" ? 100 : d.sentiment === "negative" ? 0 : 50
    );
    const sentimentScore =
      sentimentValues.length > 0
        ? Math.round(
            sentimentValues.reduce((sum, v) => sum + v, 0) / sentimentValues.length
          )
        : null;

    series.push({
      name,
      initials: initials(name) || "CP",
      color:
        COMPETITOR_RADAR_COLORS[index] ??
        COMPETITOR_RADAR_COLORS[COMPETITOR_RADAR_COLORS.length - 1],
      values: [
        mentionPct,
        topicCoverageForEntity(params.promptRows, name, false),
        positionScore,
        sentimentScore,
        pct(competitor.count, allMentions),
      ],
    });
  });

  return {
    axes: RADAR_AXES.map((axis) => ({
      key: axis.key,
      label: axis.label,
      description: axis.description,
    })),
    series,
  };
}

/** D2 quadrant scatter: Visibility (x) x position strength (y). Every tracked
 *  competitor plus the brand — uncapped, unlike the radar's top-3 slice. Both
 *  axes stay null when unknown so a point is dropped rather than parked at the
 *  origin. Sentiment is deliberately not an axis.
 *
 *  X-AXIS INVARIANT: every point on this axis — brand and competitor alike — is
 *  the MENTION RATE (mentioned answers / analysed answers x 100) over the same
 *  sample window, per the founder ruling that customer-visible "visibility" IS
 *  the mention rate. The retired 0.5/0.3/0.2 composite must never appear here:
 *  it adds position-quality and llm-coverage points a 0%-mention competitor
 *  still earns, which silently inflated competitors against a brand plotted on
 *  a pure rate. Callers must therefore pass `mentionRate`, not a composite.
 *  Competitor rates are recomputed from the sample window — never from the
 *  scan's truncated top_competitors counts, which parked tracked-but-untruncated
 *  competitors at a fabricated 0%. */
function buildQuadrantRows(params: {
  brandName: string;
  /** Brand mention rate 0-100, or null when the window has no scoreable sample. */
  mentionRate: number | null;
  brandPositionStrength: number | null;
  /** Distinct prompts in the scan — caption copy, not a denominator. */
  promptCount: number;
  competitors: { name: string }[];
  samples: VisibilitySampleInput[];
  promptRows: Array<{ competitorDetails?: CompetitorDetail[] }>;
  windowDays: number;
}): DashboardQuadrantRow[] {
  const brandRow: DashboardQuadrantRow = {
    name: params.brandName,
    visibility:
      params.mentionRate === null ? null : Math.round(params.mentionRate),
    positionStrength: params.brandPositionStrength,
    promptCount: params.promptCount,
    isBrand: true,
    colorIndex: BRAND_COLOR_INDEX,
  };

  const competitorRows: DashboardQuadrantRow[] = params.competitors.map(
    (competitor, index) => {
      const name = normalizeCompetitorName(competitor.name);
      const aggregate = aggregateVisibilityForEntity(
        params.samples,
        name,
        false,
        { windowDays: params.windowDays, trackedPlatforms: getTrackedPlatforms() }
      );
      return {
        name,
        // Mention rate — the same metric and the same units as the brand's x
        // value, over the same window. `aggregate.score` is the RETIRED
        // composite and must not be read here; `components.mentionRate` is the
        // pure mentioned/analysed rate that composite is built from, so this
        // needs no extra query. The `score === null` guard stays: it is the one
        // signal that the window held no scoreable sample for this competitor,
        // and in that branch the aggregator zero-fills `components`, so reading
        // mentionRate unguarded would fabricate a 0% for a competitor we simply
        // could not measure. null here means the point is dropped, not plotted
        // at the origin.
        visibility:
          aggregate.score === null
            ? null
            : Math.round(aggregate.components.mentionRate),
        positionStrength: positionStrengthFromDetails(
          competitorDetailsFor(params.promptRows, name)
        ),
        promptCount: params.promptCount,
        isBrand: false,
        colorIndex: competitorColorIndex(index),
      };
    }
  );

  return [brandRow, ...competitorRows];
}

function buildPlatformScores(
  currentRows: Array<{
    platform: string;
    visibility_score: number | null;
    mention_rate: number | null;
    avg_position: number | null;
    prompt_count: number | null;
  }>,
  previousRows: Array<{
    platform: string;
    visibility_score: number | null;
  }>
): Record<string, DashboardPlatformScore> {
  // A previous row whose visibility_score is NULL is "no prior number", not a prior zero. Mapping
  // it to 0 made hasPrevious true and delta = score - 0, so the first scored window rendered as a
  // full-magnitude jump the brand never made (R4-U4). Drop those rows instead.
  const previousByPlatform = new Map(
    previousRows
      // Number(null) is 0, so the null check has to come before the coercion.
      .filter((row) => row.visibility_score !== null && row.visibility_score !== undefined)
      .map((row) => [String(row.platform), Number(row.visibility_score)] as const)
      .filter(([, previous]) => Number.isFinite(previous))
  );

  const scores: Record<string, DashboardPlatformScore> = {};
  for (const row of currentRows) {
    const platform = String(row.platform);
    const score = Number(row.visibility_score ?? 0);
    const hasPrevious = previousByPlatform.has(platform);
    const previous = previousByPlatform.get(platform) ?? score;
    // No prompts scored means the engine never ran for this scan — report it as
    // absent, not as a zero score.
    const promptCount = Number(row.prompt_count ?? 0);
    const hasData = promptCount > 0;
    scores[platform] = {
      score: hasData ? score : null,
      mentionRate: Number(row.mention_rate ?? 0),
      avgPosition:
        row.avg_position === null || row.avg_position === undefined
          ? null
          : Number(row.avg_position),
      promptCount,
      delta: hasData ? Number((score - previous).toFixed(1)) : 0,
      hasData,
      hasPrevious: hasData && hasPrevious,
    };
  }
  return scores;
}

function bridgeScanPromptRowsToSamples(
  rows: Array<{
    platform?: string | null;
    prompt: string;
    topic: string;
    mentioned: boolean;
    position: number | null;
    answer_summary?: string;
    evidence?: string;
    competitors?: unknown;
    created_at?: string;
  }>,
  sampledAt: string,
  aliases: string[]
): VisibilitySampleInput[] {
  return rows.map((row) => {
    const promptResult = {
      prompt: String(row.prompt),
      topic: String(row.topic),
      mentioned: Boolean(row.mentioned),
      position:
        row.position === null || row.position === undefined
          ? null
          : Number(row.position),
      sentiment: "neutral" as const,
      competitors: Array.isArray(row.competitors)
        ? row.competitors.filter((item): item is string => typeof item === "string")
        : [],
      answerSummary: String(row.answer_summary ?? ""),
      evidence: String(row.evidence ?? ""),
    };

    return promptResultToSample(
      promptResult,
      String(row.platform ?? "chatgpt"),
      row.created_at ? String(row.created_at) : sampledAt,
      aliases
    );
  });
}

export async function loadDashboardPayload(
  workspaceSlug: string,
  userId: string,
  windowDays = 7
): Promise<DashboardPayload | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const slug = workspaceSlug.trim().toLowerCase();
  if (!slug) return null;

  const { data: workspace, error: workspaceError } = await supabase
    .from("workspaces")
    .select("id, slug")
    .eq("slug", slug)
    .single();
  if (workspaceError || !workspace) return null;

  const workspaceId = workspace.id as string;
  const { data: member } = await supabase
    .from("workspace_members")
    .select("workspace_id")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!member) return null;

  // v3 workspaces read the neutral pipeline tables; the legacy path below is untouched.
  if (isV3EnabledForWorkspace(workspaceId)) {
    return loadV3DashboardPayload(supabase, workspaceId, String(workspace.slug), windowDays);
  }

  const activeVersion = isVisibilityV2Enabled() ? SCORE_VERSION_V2 : "v1_legacy";

  let { data: latestScan } = await supabase
    .from("scans")
    .select("*")
    .eq("workspace_id", workspaceId)
    .eq("status", "completed")
    .eq("score_version", activeVersion)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!latestScan) {
    const fallback = await supabase
      .from("scans")
      .select("*")
      .eq("workspace_id", workspaceId)
      .eq("status", "completed")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    latestScan = fallback.data;
  }

  if (!latestScan) return null;

  const scanId = latestScan.id as string;

  const [
    { data: previousScans },
    { data: snapshots },
    { data: promptRows },
    { data: citations },
    { data: platformScoreRows },
    { count: scanCount },
  ] = await Promise.all([
    supabase
      .from("scans")
      .select("id, score, score_version")
      .eq("workspace_id", workspaceId)
      .eq("status", "completed")
      .eq("score_version", activeVersion)
      .order("created_at", { ascending: false })
      .limit(2),
    supabase
      .from("daily_visibility_snapshots")
      .select("snapshot_date, score, score_version")
      .eq("workspace_id", workspaceId)
      .eq("platform", "all")
      .eq("score_version", activeVersion)
      .order("snapshot_date", { ascending: true })
      .limit(windowDays),
    supabase
      .from("scan_prompt_results")
      .select(
        "id, platform, prompt, topic, mentioned, position, sentiment, competitors, competitor_details, answer_summary, evidence"
      )
      .eq("scan_id", scanId)
      .order("created_at", { ascending: true }),
    supabase
      .from("scan_citations")
      .select("id, domain, url_path, platform, citation_count, is_owned")
      .eq("scan_id", scanId)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("scan_platform_scores")
      .select("platform, visibility_score, mention_rate, avg_position, prompt_count")
      .eq("scan_id", scanId),
    supabase
      .from("scans")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspaceId)
      .eq("status", "completed"),
  ]);

  const previousScanId =
    previousScans && previousScans.length > 1
      ? String(previousScans[1].id)
      : null;

  const { data: previousPlatformScoreRows } = previousScanId
    ? await supabase
        .from("scan_platform_scores")
        .select("platform, visibility_score")
        .eq("scan_id", previousScanId)
    : { data: [] };

  const brandName = String(latestScan.brand_name ?? "Brand");
  const detectedCompetitors = Array.isArray(latestScan.top_competitors)
    ? (latestScan.top_competitors as { name: string; count: number }[])
    : [];

  // Share of Voice denominator counts TRACKED entities only, unknown brands
  // detected in answers must never enter it (SoV PRD). Without this filter the
  // Industry Ranking card and the Competitors page report different SoV for
  // the same brand.
  const { data: trackedCompetitorRows } = await supabase
    .from("competitors")
    .select("company_name")
    .eq("workspace_id", workspaceId);
  const trackedNames = (trackedCompetitorRows ?? []).map((row) =>
    String(row.company_name)
  );
  // Use the FULL tracked roster, not the scan's truncated top_competitors —
  // a partial roster shrinks the SoV denominator and made this card report a
  // higher SoV than the Competitors page. Counts are recomputed from samples
  // downstream, so the count here is only a fallback for legacy callers.
  const competitors =
    trackedNames.length > 0
      ? trackedNames.map((name) => ({
          name,
          count:
            detectedCompetitors.find((d) => matchesTrackedName(d.name, name))
              ?.count ?? 0,
        }))
      : detectedCompetitors;

  const aliases = buildAliasList(brandName, await loadBrandAliases(workspaceId));

  let samples: VisibilitySampleInput[] = [];
  if (isVisibilityV2Enabled()) {
    // No scoreVersion filter: a sample is a raw observation (mentioned,
    // position, indeterminate) and stays valid across formula versions.
    // Filtering here orphaned every pre-bump sample and silently narrowed
    // the dashboard to the single-scan fallback while other pages kept the
    // full window.
    samples = await loadVisibilitySamples({
      workspaceId,
      windowDays,
    });
  }

  if (samples.length === 0) {
    samples = bridgeScanPromptRowsToSamples(
      (promptRows ?? []).map((row) => ({
        platform: row.platform,
        prompt: String(row.prompt),
        topic: String(row.topic),
        mentioned: Boolean(row.mentioned),
        position:
          row.position === null || row.position === undefined
            ? null
            : Number(row.position),
        answer_summary: String(row.answer_summary ?? ""),
        evidence: String(row.evidence ?? ""),
        competitors: row.competitors,
        created_at: String(latestScan.completed_at ?? latestScan.created_at ?? ""),
      })),
      String(latestScan.completed_at ?? latestScan.created_at ?? new Date().toISOString()),
      aliases
    );
  }

  const headline = buildVisibilityHeadline(samples, windowDays);
  const score = headline.score ?? Number(latestScan.score ?? 0);
  const scoreDisplay = headline.score;
  const previous = previousScans?.[1]
    ? Number(previousScans[1].score ?? score)
    : score;
  const rawDelta = Number((score - previous).toFixed(1));
  const deltaDisplay = formatScoreDelta(rawDelta);

  const versionSnapshots = (snapshots ?? []).filter(
    (item) => String(item.score_version ?? activeVersion) === activeVersion
  );

  const trend =
    versionSnapshots.length > 0
      ? versionSnapshots.map((item) => ({
          date: String(item.snapshot_date),
          label: labelDate(String(item.snapshot_date)),
          score: Number(item.score ?? 0),
        }))
      : [
          {
            date: String(latestScan.created_at),
            label: labelDate(String(latestScan.created_at)),
            score,
          },
        ];

  const scoredPromptRows = (promptRows ?? []).map((row) => {
    const promptResult: PromptResult = {
      prompt: String(row.prompt),
      topic: String(row.topic),
      mentioned: Boolean(row.mentioned),
      position:
        row.position === null || row.position === undefined
          ? null
          : Number(row.position),
      sentiment: String(row.sentiment) as PromptResult["sentiment"],
      competitors: Array.isArray(row.competitors)
        ? row.competitors.filter((item): item is string => typeof item === "string")
        : [],
      answerSummary: String(row.answer_summary ?? ""),
      evidence: String(row.evidence ?? ""),
    };

    return {
      ...row,
      score: computePromptScore(promptResult),
    };
  });

  const aggregatePromptRows = primaryPlatformPromptRows(scoredPromptRows);
  const avgPosition =
    latestScan.avg_position === null ? null : Number(latestScan.avg_position);
  const breakdown =
    latestScan.breakdown && typeof latestScan.breakdown === "object"
      ? (latestScan.breakdown as ScoreBreakdown)
      : null;

  const ranking = buildRankingFromSamples({
    brandName,
    samples,
    competitors,
    windowDays,
  });

  const topics = buildTopicsFromSamples(samples, windowDays);

  const previousPlatformMap = Object.fromEntries(
    (previousPlatformScoreRows ?? []).map((row) => [
      String(row.platform),
      Number(row.visibility_score ?? 0),
    ])
  );

  const platformScores = isVisibilityV2Enabled()
    ? buildPlatformScoresFromSamples(samples, previousPlatformMap, windowDays)
    : buildPlatformScores(
        (platformScoreRows ?? []).map((row) => ({
          platform: String(row.platform),
          visibility_score: row.visibility_score,
          mention_rate: row.mention_rate,
          avg_position: row.avg_position,
          prompt_count: row.prompt_count,
        })),
        (previousPlatformScoreRows ?? []).map((row) => ({
          platform: String(row.platform),
          visibility_score: row.visibility_score,
        }))
      );

  const matrixBuilt = buildMatrixValues({
    brandName,
    samples,
    competitors,
    windowDays,
  });

  // Label lookups throw when no engine key is configured — degrade to an empty
  // roster instead of 500-ing the whole dashboard.
  const matrixPlatformLabels = (() => {
    try {
      return getMatrixPlatformLabels();
    } catch {
      return [];
    }
  })();

  const matrixReady = isMatrixReady(samples);

  const promptRowsForRadar = aggregatePromptRows.map((row) => ({
    topic: String(row.topic),
    mentioned: Boolean(row.mentioned),
    sentiment: String((row as { sentiment?: string }).sentiment ?? "neutral"),
    competitors: Array.isArray(row.competitors)
      ? row.competitors.filter((item): item is string => typeof item === "string")
      : [],
    competitorDetails: Array.isArray((row as { competitor_details?: unknown }).competitor_details)
      ? ((row as { competitor_details?: unknown }).competitor_details as CompetitorDetail[])
      : [],
  }));

  const radar = buildCompetitorRadar({
    brandName,
    score,
    promptMentionCount: aggregatePromptRows.filter((row) => Boolean(row.mentioned)).length,
    avgPosition,
    totalPrompts: scoredPromptRows.length,
    competitors,
    breakdown,
    promptRows: promptRowsForRadar,
  });

  // Same position strength the radar plots (breakdown when the scan carries
  // one, otherwise derived from average rank), but null instead of 0 when no
  // answer ever placed the brand. Guard on positionQuality, not the derived
  // points: pct(0, 30) is 0, which would plot a never-ranked brand on the
  // bottom edge while a competitor in the same state is honestly omitted.
  const brandPositionStrength = breakdown
    ? (breakdown.positionQuality ?? 0) > 0
      ? pct(breakdown.positionPoints, 30)
      : null
    : avgPosition === null
      ? null
      : positionStrengthFromAvg(avgPosition);

  // All-engine competitor details for the quadrant's y axis — the radar's
  // rows are ChatGPT-only, which erased ranks a competitor earned on Claude.
  const quadrantPromptRows = scoredPromptRows.map((row) => ({
    competitorDetails: Array.isArray(
      (row as { competitor_details?: unknown }).competitor_details
    )
      ? ((row as { competitor_details?: unknown })
          .competitor_details as CompetitorDetail[])
      : [],
  }));

  const quadrant = buildQuadrantRows({
    brandName,
    // NOT `scoreDisplay`: on this legacy path the headline is still the retired
    // composite, and the quadrant's x axis is mention rate for every point. Read
    // the mention-rate component out of the very same aggregate the headline was
    // built from — same window, same eligible set as the competitors below — so
    // brand and competitors share one unit. `headline.score === null` is the
    // aggregator's "no scoreable sample" signal and it zero-fills `components`
    // in that branch, so it has to gate the read or an unmeasured brand would
    // plot at a fabricated 0%.
    mentionRate:
      headline.score === null ? null : headline.components.mentionRate,
    brandPositionStrength,
    // Distinct prompts for the caption — scan_prompt_results is one row per
    // engine × prompt, and the raw length doubled the number on screen.
    promptCount: new Set(scoredPromptRows.map((row) => String(row.prompt))).size,
    competitors,
    samples,
    promptRows: quadrantPromptRows,
    windowDays,
  });

  const citationMap = new Map<
    string,
    {
      id: string;
      domain: string;
      path: string;
      url: string;
      owned: boolean;
      platforms: string[];
      count: number;
    }
  >();
  for (const row of citations ?? []) {
    const domain = String(row.domain ?? "").trim();
    if (!domain) continue;
    const path = String(row.url_path ?? "/");
    const key = `${domain}|${path}`;
    const platformKey = String(row.platform ?? "chatgpt");
    const platform = PLATFORM_CHIP[platformKey] ?? platformKey.toUpperCase();
    const count = Number(row.citation_count ?? 0);
    const existing = citationMap.get(key) ?? {
      id: String(row.id),
      domain,
      path,
      url: buildCitationUrl(domain, path),
      owned: Boolean(row.is_owned),
      platforms: [],
      count: 0,
    };
    if (platform && !existing.platforms.includes(platform)) {
      existing.platforms.push(platform);
    }
    existing.count += count;
    citationMap.set(key, existing);
  }

  const citationRows = [...citationMap.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const promptAnalysis = buildPromptAnalysisRows(scoredPromptRows);

  return {
    workspaceSlug: String(workspace.slug),
    brandName,
    score,
    scoreDisplay,
    confidence: {
      tier: headline.confidence,
      message: headline.message,
    },
    scoreVersion: headline.scoreVersion,
    delta: rawDelta,
    deltaDisplay,
    trend,
    matrixReady,
    ranking,
    matrix: {
      platforms: matrixPlatformLabels,
      brands: matrixBuilt.brands,
      values: matrixBuilt.values,
    },
    topics,
    citations: citationRows,
    promptAnalysis,
    radar,
    quadrant,
    activePlatforms: (() => {
      try {
        return getActivePlatformLabels();
      } catch {
        return [];
      }
    })(),
    platformScores,
    lastScanAt: String(latestScan.completed_at ?? latestScan.created_at ?? ""),
    scanCount: scanCount ?? 1,
    scoreBreakdown:
      headline.score !== null
        ? {
            mentionRate: Math.round(headline.components.mentionRate * 10) / 10,
            positionQuality:
              Math.round(headline.components.positionQuality * 10) / 10,
            llmCoverage: Math.round(headline.components.llmCoverage * 10) / 10,
            weights: {
              mention: WEIGHT_MENTION,
              position: WEIGHT_POSITION,
              coverage: WEIGHT_LLM_COVERAGE,
            },
          }
        : null,
  };
}

/**
 * v3 dashboard. The window is the plan's rolling window (Standard 28 d, Pro 14 d) unless the
 * caller asked for a LARGER explicit range from the date selector; the route's 7-day default is
 * shorter than one cadence and would read as "missing" for prompts not yet due, so it is never
 * honoured here. Zero rows still return a payload (`score` 0 for the legacy numeric field, which
 * the UI never prints on v3; `scoreDisplay` null is the truth and renders "not measured yet";
 * low confidence, queued tiles) so the dashboard can render the queued state; null only when the
 * workspace or membership is missing, which the caller already checked.
 */
async function loadV3DashboardPayload(
  supabase: NonNullable<ReturnType<typeof getSupabaseAdmin>>,
  workspaceId: string,
  workspaceSlug: string,
  requestedWindowDays: number
): Promise<DashboardPayload> {
  const now = new Date();
  const deps = v3DefaultDeps({ now: () => now });
  const roster = await loadWorkspaceRoster(workspaceId, deps);
  const plan = roster.plan;
  const planWindow = v3LimitsForPlan(plan).windowDays;
  const windowDays = requestedWindowDays > planWindow ? requestedWindowDays : planWindow;
  const windowStart = windowStartFor(now, windowDays);
  const tracked: string[] = [...roster.entitledEngines];

  const [{ data: brand }, { data: trackedCompetitorRows }] = await Promise.all([
    supabase
      .from("brand_profiles")
      .select("brand_name, website_url, brand_aliases")
      .eq("workspace_id", workspaceId)
      .maybeSingle(),
    supabase.from("competitors").select("company_name").eq("workspace_id", workspaceId),
  ]);
  const brandName = String(brand?.brand_name ?? "Brand");
  const brandWebsiteUrl = String(brand?.website_url ?? "");
  const competitors = (trackedCompetitorRows ?? []).map((row) => ({
    name: String(row.company_name),
    count: 0,
  }));

  // Twice the window so the previous period's headline gives an honest delta.
  const loaded = await loadV3Samples(workspaceId, windowDays * 2, { supabase, now: () => now });
  const inWindow = (sampledAt: string) => new Date(sampledAt).getTime() >= windowStart.getTime();
  // Test and dry-run accounts (founder call 2026-09-14): every number on the page comes from the
  // newest scan, so visibility, the competitors table, share of voice, citations, the engine tiles
  // and Brand Battle all describe the same answers. The trend keeps one point per scan. Real
  // customers keep the rolling window.
  const inWindowRows = loaded.rows.filter((row) => inWindow(row.raw.generated_at));
  const scanSeries = (await isDryRunWorkspace(supabase, workspaceId)) ? buildRunSeries(inWindowRows) : [];
  const latestScanKey = scanSeries.at(-1)?.batchKey ?? null;
  const latestScanIds = latestScanKey
    ? new Set(loaded.rows.filter((row) => row.run.batch_id === latestScanKey).map((row) => String(row.raw.id)))
    : null;
  const inScope = (s: VisibilitySampleInput) =>
    inWindow(s.sampledAt) && (latestScanIds === null || (s.sourceId !== undefined && latestScanIds.has(s.sourceId)));
  const samples = loaded.samples.filter(inScope);
  const previousSamples = loaded.samples.filter((s) => !inWindow(s.sampledAt));
  const brandBattle = loaded.brandBattle.filter(inScope);
  const rows = latestScanKey ? inWindowRows.filter((row) => row.run.batch_id === latestScanKey) : inWindowRows;
  // The window immediately before this one, for the change indicator on an unpublished figure.
  const priorWindowRows = loaded.rows.filter((row) => !inWindow(row.raw.generated_at));
  const series = {
    ...loaded.series,
    primary: loaded.series.primary.filter((row) => inWindow(row.raw.generated_at)),
    secondary: loaded.series.secondary.filter((row) => inWindow(row.raw.generated_at)),
  };

  const headline = buildVisibilityHeadline(samples, windowDays, tracked, now);

  // v3 headline = mention rate over the window, not the 0.5/0.3/0.2 composite. The composite
  // is still computed above because the coverage, confidence and per-engine surfaces read it,
  // but it no longer defines the number a customer is shown.
  const windowVisibility = computeVisibility(toObservations(headlineEligibleRows(rows)));
  const previousWindowVisibility = computeVisibility(
    toObservations(headlineEligibleRows(priorWindowRows))
  );
  // Placeholder: replaced below by the published figure once it has been read. The window
  // recompute is only ever the fallback for a workspace that has published nothing yet.
  let score = windowVisibility.visibility ?? 0;
  let scoreDisplay = windowVisibility.visibility;
  const rawDelta =
    windowVisibility.visibility !== null && previousWindowVisibility.visibility !== null
      ? Number((windowVisibility.visibility - previousWindowVisibility.visibility).toFixed(2))
      : 0;

  const trend = buildTrendPoints(samples, windowDays, tracked, now);
  const ranking = buildRankingFromSamples({ brandName, samples, competitors, windowDays, trackedPlatforms: tracked, now });
  const topics = buildTopicsFromSamples(samples, windowDays, tracked, now);
  const previousPlatformScores = buildPlatformScoresFromSamples(previousSamples, {}, windowDays, tracked, windowStart);
  const previousPlatformMap = Object.fromEntries(
    Object.entries(previousPlatformScores)
      .filter(([, value]) => typeof value.score === "number")
      .map(([platform, value]) => [platform, value.score as number])
  );
  const platformScores = buildPlatformScoresFromSamples(samples, previousPlatformMap, windowDays, tracked, now);
  const matrixBuilt = buildMatrixValues({ brandName, samples, competitors, windowDays, platforms: tracked, now });

  // Discovery rows only (unbranded, primary series, with a verdict) drive the legacy prompt tables.
  // An indeterminate analysis is observed for coverage but carries no verdict, so it stays out here
  // exactly as the hero leaves it out of the sample (R3-U2).
  const primaryIds = new Set(series.primary.map((row) => row.raw.id));
  const discoveryRows: V3ReadRow[] = rows.filter(
    (row) => primaryIds.has(row.raw.id) && !row.raw.is_branded && isVerdictRow(row)
  );
  const promptResultOf = (row: V3ReadRow): PromptResult => ({
    prompt: row.raw.prompt_text,
    topic: (row.raw.prompt_id && loaded.topicByPromptId.get(row.raw.prompt_id)) || "General",
    mentioned: Boolean(row.analysis?.brand_mentioned),
    position: row.analysis?.brand_mentioned ? row.analysis.brand_position : null,
    sentiment: (row.analysis?.brand_sentiment ?? "neutral") as PromptResult["sentiment"],
    competitors: row.analysis?.competitor_names ?? [],
    competitorDetails: (row.analysis?.brands ?? [])
      .filter((b) => !b.isTarget)
      .map((b) => ({ name: b.name, position: b.position, sentiment: (b.sentiment ?? "neutral") as Sentiment })),
    answerSummary: "",
    evidence: evidenceExcerpt(row),
    citedUrls: (row.raw.citations ?? []).map((c) => c.url),
  });
  const promptResults = discoveryRows.map((row) => ({ row, result: promptResultOf(row) }));

  const promptAnalysis: DashboardPromptAnalysisRow[] = promptResults.map(({ row, result }) => ({
    id: row.raw.id,
    platform: row.raw.engine,
    prompt: result.prompt,
    topic: result.topic,
    score: computePromptScore(result),
    mentioned: result.mentioned,
    position: result.position,
    sentiment: result.sentiment,
    answerSummary: result.answerSummary,
    evidence: result.evidence,
    ...promptRowTextState(row),
    competitors: result.competitors,
  }));

  const mentionedPositions = samples
    .filter((s) => s.brandMentioned && !s.indeterminate)
    .map((s) => s.position)
    .filter((p): p is number => p !== null && p > 0);
  const avgPosition =
    mentionedPositions.length > 0
      ? mentionedPositions.reduce((a, b) => a + b, 0) / mentionedPositions.length
      : null;

  const radarPromptRows = promptResults.map(({ result }) => ({
    topic: result.topic,
    mentioned: result.mentioned,
    sentiment: result.sentiment,
    competitors: result.competitors,
    competitorDetails: result.competitorDetails ?? [],
  }));
  const radar = buildCompetitorRadar({
    brandName,
    score,
    promptMentionCount: promptResults.filter(({ result }) => result.mentioned).length,
    avgPosition,
    totalPrompts: promptResults.length,
    competitors,
    breakdown: null,
    promptRows: radarPromptRows,
  });
  const quadrant = buildQuadrantRows({
    brandName,
    // v3: `scoreDisplay` already IS the mention rate — computeVisibility's
    // mentionedAnswers/analysedAnswers, or the published headline, which carries
    // the same definition — so it feeds the mention-rate x axis unchanged.
    mentionRate: scoreDisplay,
    brandPositionStrength: avgPosition === null ? null : positionStrengthFromAvg(avgPosition),
    promptCount: new Set(discoveryRows.map((row) => row.raw.prompt_hash)).size,
    competitors,
    samples,
    promptRows: radarPromptRows.map((row) => ({ competitorDetails: row.competitorDetails })),
    windowDays,
  });

  // Citations come from the OBSERVED set, not from discoveryRows: a citation is a fact about the
  // answer, not about the analysis, so an answer whose analysis came back parse_error still cited
  // the domains it cited. Narrowing this to verdict rows undercounted the Citations KPI (R4-U1).
  const citationSummary = buildCitationSummary({
    rows,
    primaryIds,
    brandWebsiteUrl,
    chipFor: (engine) => PLATFORM_CHIP[engine] ?? ENGINE_LABELS[engine] ?? engine,
  });

  const citationRows = citationSummary.rows;

  // The engines this workspace runs, from the roster (entitlement minus kill switch minus
  // unconfigured), not from what happened to answer in the window: an entitled engine with no
  // stored answer yet is "no answers yet", never "not connected" (U11). The roster tiles carry
  // sampleCount, which is where the UI reads "observed" from.
  const activePlatforms = roster.entitledEngines.map((e) => ENGINE_LABELS[e]);
  const lastScanAt = rows.reduce<string | null>(
    (latest, row) => (latest === null || row.raw.generated_at > latest ? row.raw.generated_at : latest),
    null
  );
  const scanCount = new Set(rows.map((row) => row.run.batch_id)).size;

  const [activeBatch, onDemandUsed] = await Promise.all([
    loadActiveBatch(workspaceId, { supabase, now: () => now }),
    onDemandRunsUsed(workspaceId, now, { supabase, now: () => now }),
  ]);
  const onDemandLimit = v3LimitsForPlan(plan).onDemandRunsPerMonth;

  const v3 = buildV3Extras({
    workspaceId,
    roster,
    plan,
    windowDays,
    rows,
    runs: loaded.runs,
    samples,
    brandBattle,
    series,
    prompts: loaded.prompts,
    activeBatch,
    // An unreadable counter reads as exhausted upstream (fail closed); show the cap, not MAX_SAFE_INTEGER.
    onDemand: { used: Math.min(onDemandUsed, onDemandLimit), limit: onDemandLimit },
    now,
  });
  v3.citationSummary = { totalCount: citationSummary.totalCount, sourceCount: citationSummary.sourceCount, ownedSourceCount: citationSummary.ownedSourceCount };

  // The published rolling headline and its own history. Read separately from the window
  // aggregate above: what a customer sees as "their number" is a published fact with an
  // identity, not something recomputed on every page load.
  const headlineDeps = { supabase, now: () => now };
  const [publishedSeries, openVerification] = await Promise.all([
    loadHeadlineSeries(workspaceId, PUBLISHED_SERIES_LIMIT, headlineDeps),
    loadOpenVerification(workspaceId, headlineDeps),
  ]);
  // Read the headline and its denominator/history from one database snapshot.
  const currentPublished = publishedSeries.at(-1) ?? null;
  v3.publishedSeries = publishedSeries.map((point) => ({
    periodStart: point.periodStart,
    periodEnd: point.periodEnd,
    visibility: point.visibility,
    mentionedAnswers: point.mentionedAnswers,
    analysedAnswers: point.analysedAnswers,
    prominence: point.prominence,
    smoothedProminence: point.smoothedProminence,
    positionUnavailable: point.positionUnavailable,
    methodologyVersion: point.methodologyVersion,
    batchKey: point.batchKey,
    verifiedAt: point.verifiedAt,
  }));
  v3.headlineVerifying = openVerification !== null;
  // The headline a customer sees is the PUBLISHED figure when one exists. Recomputing the window
  // on every page load would let a half-landed batch move the number, which is exactly what the
  // publication rules exist to prevent, and would contradict the counts printed beside it.
  v3.headlineIsPublished = currentPublished !== null;
  if (currentPublished) {
    const previousPublished = publishedSeries.length > 1 ? publishedSeries[publishedSeries.length - 2] : null;
    v3.publishedChange = describeChange({
      current: currentPublished,
      previous: previousPublished,
      verifying: openVerification !== null,
    });
  }
  // The newest manual run, reported on its own. Never merged into anything above.
  if (currentPublished) {
    scoreDisplay = currentPublished.visibility;
    score = currentPublished.visibility;
  }

  const freshCheck = buildFreshCheck(rows);
  v3.latestFreshCheck = freshCheck && freshCheck.analysedAnswers > 0 ? freshCheck : null;

  // Test and dry-run accounts: the headline is the newest scan (the page's samples were narrowed to
  // it above), the trend is one point per scan.
  let headlineFromScans = false;
  const latestScan = scanSeries.at(-1);
  if (latestScan) {
    const previousScan = scanSeries.length > 1 ? scanSeries[scanSeries.length - 2] : null;
    headlineFromScans = true;
    v3.publishedSeries = scanSeries.slice(-PUBLISHED_SERIES_LIMIT);
    v3.headlineIsPublished = true;
    v3.headlineVerifying = false;
    v3.publishedChange = describeChange({
      current: { ...latestScan, workspaceId, state: "published" },
      previous: previousScan ? { ...previousScan, workspaceId, state: "published" } : null,
    });
    scoreDisplay = latestScan.visibility;
    score = latestScan.visibility;
  }

  return {
    workspaceSlug,
    brandName,
    score,
    scoreDisplay,
    confidence: {
      tier: headline.confidence,
      message: headline.message,
    },
    scoreVersion: SCORE_VERSION_V3,
    delta: currentPublished || headlineFromScans ? (v3.publishedChange?.deltaPoints ?? 0) : rawDelta,
    deltaDisplay: currentPublished || headlineFromScans ? publishedDeltaDisplay(v3.publishedChange) : formatScoreDelta(rawDelta),
    trend,
    matrixReady: isMatrixReady(samples),
    ranking,
    matrix: {
      platforms: roster.entitledEngines.map((e) => ENGINE_LABELS[e]),
      brands: matrixBuilt.brands,
      values: matrixBuilt.values,
    },
    topics,
    citations: citationRows,
    promptAnalysis,
    radar,
    quadrant,
    activePlatforms,
    platformScores,
    lastScanAt,
    scanCount,
    // No composite breakdown on v3: the headline is a mention rate, and a strip explaining
    // 0.5/0.3/0.2 weights would describe a formula this number is not computed from.
    scoreBreakdown: null,
    v3,
  };
}

/** Dry-run brands are the operator's manual grants whose reason starts with "dry-run". */
async function isDryRunWorkspace(
  supabase: NonNullable<ReturnType<typeof getSupabaseAdmin>>,
  workspaceId: string
): Promise<boolean> {
  const { data } = await supabase.from("entitlements").select("grant_reason").eq("workspace_id", workspaceId).maybeSingle();
  return /^dry-run\b/i.test(String((data as { grant_reason?: unknown } | null)?.grant_reason ?? ""));
}
