import { normalizeCompetitorName } from "@/lib/brand";
import {
  WEIGHT_LLM_COVERAGE,
  WEIGHT_MENTION,
  WEIGHT_POSITION,
} from "@/lib/visibility/constants";
import { matchesTrackedName } from "@/lib/competitor-analysis";
import {
  buildCitationUrl,
  collectCitationsFromPromptResults,
  isOwnedDomain,
} from "@/lib/citations";
import { computePromptScore } from "@/lib/scoring";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getActivePlatformLabels, getAllPlatformLabels } from "@/lib/platforms";
import type { ScanPlatformId } from "@/lib/llm/types";
import { mergePlatformSamples, promptResultToSample } from "@/lib/visibility/adapters";
import { buildAliasList } from "@/lib/visibility/parser";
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
import {
  loadBrandAliases,
  loadVisibilitySamples,
  persistVisibilitySamples,
  sampleInputToPersistRow,
} from "@/lib/visibility/sample-store";
import { activeScoreVersion, isVisibilityV2Enabled } from "@/lib/visibility/config";
import { SCORE_VERSION_V2 } from "@/lib/visibility/constants";
import type { VisibilitySampleInput } from "@/lib/visibility/types";
import type {
  DashboardMatrixBrandRow,
  DashboardPayload,
  DashboardPlatformScore,
  DashboardPromptAnalysisRow,
  DashboardRadar,
  DashboardRadarSeries,
  DashboardRankingRow,
  DashboardTopicRow,
  PromptResult,
  ScanResult,
  ScoreBreakdown,
} from "@/lib/types";

const DASHBOARD_PLATFORMS = getAllPlatformLabels();

const PLATFORM_DB_KEYS = [
  "chatgpt",
  "perplexity",
  "gemini",
  "claude",
  "copilot",
] as const;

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

export async function persistScanResult(input: {
  workspaceId: string;
  source: "run_now" | "scheduled" | "onboarding";
  model: string;
  brandWebsiteUrl?: string;
  result: ScanResult;
}): Promise<{ scanId: string }> {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    throw new Error("Supabase service is not configured");
  }

  const now = new Date().toISOString();
  const scoreVersion = activeScoreVersion();
  const { data: scanRow, error: scanError } = await supabase
    .from("scans")
    .insert({
      workspace_id: input.workspaceId,
      source: input.source,
      status: "completed",
      model: input.model,
      brand_name: input.result.brandName,
      category: input.result.category,
      score: input.result.score,
      mention_rate: input.result.mentionRate,
      avg_position: input.result.avgPosition,
      sentiment: input.result.sentiment,
      prompt_count: input.result.promptCount,
      breakdown: input.result.breakdown,
      top_competitors: input.result.topCompetitors,
      missing_topics: input.result.missingTopics,
      why_this_score: input.result.whyThisScore,
      score_version: scoreVersion,
      started_at: now,
      completed_at: now,
      metadata: {},
    })
    .select("id")
    .single();

  if (scanError || !scanRow) {
    throw new Error("Failed to persist scan");
  }

  const scanId = scanRow.id as string;

  const promptInsertRows = input.result.platformResults.flatMap((platformResult) =>
    platformResult.promptResults.map((item) => ({
      scan_id: scanId,
      workspace_id: input.workspaceId,
      platform: platformResult.platform,
      prompt: item.prompt,
      topic: item.topic,
      mentioned: item.mentioned,
      position: item.position,
      sentiment: item.sentiment,
      competitors: item.competitors,
      competitor_details: item.competitorDetails ?? null,
      answer_summary: item.answerSummary,
      evidence: item.evidence,
    }))
  );

  const { error: promptError } = await supabase
    .from("scan_prompt_results")
    .insert(promptInsertRows);
  if (promptError) {
    throw new Error("Failed to persist scan prompt results");
  }

  const scoreByPlatform = new Map(
    input.result.platformResults.map((row) => [row.platform, row])
  );

  await supabase.from("scan_platform_scores").insert(
    PLATFORM_DB_KEYS.map((platform) => {
      const platformResult = scoreByPlatform.get(platform as ScanPlatformId);
      return {
        scan_id: scanId,
        workspace_id: input.workspaceId,
        platform,
        visibility_score: platformResult?.score ?? 0,
        mention_rate: platformResult?.mentionRate ?? 0,
        avg_position: platformResult?.avgPosition ?? null,
        prompt_count: platformResult?.promptCount ?? 0,
      };
    })
  );

  const citationInsertRows = input.result.platformResults.flatMap((platformResult) => {
    const citationSources = collectCitationsFromPromptResults(
      platformResult.promptResults,
      input.brandWebsiteUrl
    );
    return citationSources.map((citation) => ({
      scan_id: scanId,
      workspace_id: input.workspaceId,
      domain: citation.domain,
      url_path: citation.path,
      platform: platformResult.platform,
      citation_count: citation.count,
      is_owned: isOwnedDomain(citation.domain, input.brandWebsiteUrl),
    }));
  });

  if (citationInsertRows.length > 0) {
    const { error: citationError } = await supabase
      .from("scan_citations")
      .insert(citationInsertRows);
    if (citationError) {
      throw new Error("Failed to persist scan citations");
    }
  }

  await supabase.from("daily_visibility_snapshots").upsert(
    {
      workspace_id: input.workspaceId,
      snapshot_date: now.slice(0, 10),
      platform: "all",
      score: input.result.score,
      mention_rate: input.result.mentionRate,
      avg_position: input.result.avgPosition,
      score_version: scoreVersion,
    },
    { onConflict: "workspace_id,snapshot_date,platform" }
  );

  // B4: daily KPI history (rank / SoV / citations) — powers the KPI sparklines.
  {
    const brandMentions = input.result.platformResults.reduce(
      (sum, platformResult) =>
        sum + platformResult.promptResults.filter((r) => r.mentioned).length,
      0
    );
    const competitorMentions = input.result.topCompetitors.reduce(
      (sum, c) => sum + c.count,
      0
    );
    const totalMentions = brandMentions + competitorMentions;
    const sov =
      totalMentions > 0
        ? Number(((brandMentions / totalMentions) * 100).toFixed(2))
        : null;
    // Rank among tracked entities by mention count (1 + competitors ahead of us).
    const rank =
      1 + input.result.topCompetitors.filter((c) => c.count > brandMentions).length;
    const citations = input.result.platformResults.reduce(
      (sum, platformResult) =>
        sum +
        platformResult.promptResults.reduce(
          (inner, r) => inner + (Array.isArray(r.citedUrls) ? r.citedUrls.length : 0),
          0
        ),
      0
    );
    const { error: kpiError } = await supabase.from("daily_kpi_snapshots").upsert(
      {
        workspace_id: input.workspaceId,
        snapshot_date: now.slice(0, 10),
        rank,
        sov,
        citations,
        brand_mentions: brandMentions,
        score_version: scoreVersion,
      },
      { onConflict: "workspace_id,snapshot_date" }
    );
    if (kpiError) {
      // best-effort: table may predate the migration; never fail the scan
      console.warn("daily_kpi_snapshots upsert skipped:", kpiError.message);
    }
  }

  if (isVisibilityV2Enabled()) {
    const aliases = buildAliasList(
      input.result.brandName,
      await loadBrandAliases(input.workspaceId)
    );
    const samples = mergePlatformSamples(
      input.result.platformResults.map((row) => ({
        platform: row.platform,
        promptResults: row.promptResults,
      })),
      now,
      aliases
    );
    const sampleDate = now.slice(0, 10);
    const sampleSlot = new Date(now).getUTCHours() < 12 ? "morning" : "evening";
    await persistVisibilitySamples(
      samples.map((sample) =>
        sampleInputToPersistRow(
          input.workspaceId,
          sample,
          sampleDate,
          sampleSlot as "morning" | "evening"
        )
      )
    );
  }

  return { scanId };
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

  const brandRow: DashboardRankingRow = {
    rank: 1,
    name: params.brandName,
    initials: initials(params.brandName) || "ME",
    color: "#138A7E",
    mentions: params.promptMentionCount,
    position: params.avgPosition ?? 0,
    change: 0,
    visibility: params.score,
    sov: sovOf(params.promptMentionCount),
    isYou: true,
  };

  const competitorRows: DashboardRankingRow[] = params.competitors.map(
    (item) => ({
      rank: 0,
      name: item.name,
      initials: initials(item.name) || "CP",
      color: "#79BBB2",
      mentions: item.count,
      position: 0,
      change: 0,
      visibility:
        params.totalPrompts > 0
          ? Math.round((item.count / params.totalPrompts) * 100)
          : 0,
      sov: sovOf(item.count),
    })
  );

  const topCompetitors = [...competitorRows]
    .sort((a, b) => b.visibility - a.visibility)
    .slice(0, 4);

  return [...topCompetitors, brandRow]
    .sort((a, b) => b.visibility - a.visibility)
    .map((item, index) => ({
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
    competitorDetails?: Array<{ name?: string; position?: number | null; sentiment?: string }>;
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
    const details = params.promptRows.flatMap((row) =>
      (row.competitorDetails ?? []).filter(
        (d) => typeof d.name === "string" && normalizeCompetitorName(d.name) === name
      )
    );
    const detailPositions = details
      .map((d) => d.position)
      .filter((p): p is number => typeof p === "number" && p > 0);
    const positionScore =
      detailPositions.length > 0
        ? Math.round(
            detailPositions.reduce((sum, p) => sum + 100 / p, 0) / detailPositions.length
          )
        : null;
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

function buildBrandMatrix(
  ranking: DashboardRankingRow[],
  platformScores: Record<string, DashboardPlatformScore>
): {
  brands: DashboardMatrixBrandRow[];
  values: Array<Array<number | null>>;
} {
  const brands = ranking.map((row) => ({
    name: row.name,
    initials: row.initials,
    color: row.color,
    isYou: row.isYou,
  }));

  const values = ranking.map((row) =>
    getMatrixPlatformLabels().map((label) => {
      const platformKey = label.toLowerCase();
      if (row.isYou) {
        const entry = platformScores[platformKey];
        if (!entry || entry.hasData === false || entry.score == null) return null;
        return Math.round(entry.score);
      }
      return label === "ChatGPT" ? Math.round(row.visibility) : null;
    })
  );

  return { brands, values };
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
  const previousByPlatform = new Map(
    previousRows.map((row) => [String(row.platform), Number(row.visibility_score ?? 0)])
  );

  const scores: Record<string, DashboardPlatformScore> = {};
  for (const row of currentRows) {
    const platform = String(row.platform);
    const score = Number(row.visibility_score ?? 0);
    const previous = previousByPlatform.get(platform) ?? score;
    scores[platform] = {
      score,
      mentionRate: Number(row.mention_rate ?? 0),
      avgPosition:
        row.avg_position === null || row.avg_position === undefined
          ? null
          : Number(row.avg_position),
      promptCount: Number(row.prompt_count ?? 0),
      delta: Number((score - previous).toFixed(1)),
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

  // Share of Voice denominator counts TRACKED entities only — unknown brands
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
    samples = await loadVisibilitySamples({
      workspaceId,
      windowDays,
      scoreVersion: SCORE_VERSION_V2,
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

  const matrixPlatformLabels = getMatrixPlatformLabels();

  const matrixReady = isMatrixReady(samples);

  const promptRowsForRadar = aggregatePromptRows.map((row) => ({
    topic: String(row.topic),
    mentioned: Boolean(row.mentioned),
    sentiment: String((row as { sentiment?: string }).sentiment ?? "neutral"),
    competitors: Array.isArray(row.competitors)
      ? row.competitors.filter((item): item is string => typeof item === "string")
      : [],
    competitorDetails: Array.isArray((row as { competitor_details?: unknown }).competitor_details)
      ? ((row as { competitor_details?: unknown }).competitor_details as Array<{
          name?: string;
          position?: number | null;
          sentiment?: string;
        }>)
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
      margin: headline.confidenceMargin,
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
    activePlatforms: getActivePlatformLabels(),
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
