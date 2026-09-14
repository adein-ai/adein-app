import { getRequestUser } from "@/lib/auth-server";
import { isOwnedDomain } from "@/lib/citations";
import {
  buildBattles,
  buildCitationShare,
  buildEngineEdge,
  buildGapSignal,
  buildLeaderboard,
  computeMentionTotals,
  detectUntrackedBrands,
  type BattlePromptRow,
  type CitationShare,
} from "@/lib/competitor-analysis";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isV3EnabledForWorkspace } from "@/lib/visibility/v3/config";
import { defaultDeps as v3DefaultDeps } from "@/lib/visibility/v3/deps";
import { coveringWindowDays, loadReportingScope } from "@/lib/visibility/v3/reporting-scope";
import {
  isObservedRow,
  isVerdictRow,
  loadV3Samples,
  type V3ReadRow,
} from "@/lib/visibility/v3/read-model";
import { loadWorkspaceContext } from "@/lib/workspace-data";
import { NextResponse } from "next/server";

function clampWindowDays(raw: string | null): number {
  const value = Number.parseInt(raw ?? "", 10);
  return value === 30 || value === 90 ? value : 7;
}

type CitationCountRow = {
  domain: string;
  citation_count: number;
  is_owned: boolean;
};

/**
 * Why a panel has nothing to draw. "measured" means the pipeline produced rows and the numbers
 * below are real (a zero is a real zero). Anything else means we have NOT measured this, and the
 * UI must say so instead of drawing an empty bar that reads as a measured zero.
 */
type PanelState = "measured" | "no_data_yet";

/** Discovery rows on v3: primary series, unbranded, and carrying an actual verdict. */
function v3BattleRows(
  rows: V3ReadRow[],
  primaryIds: ReadonlySet<string>,
  topicByPromptId: Map<string, string>
): BattlePromptRow[] {
  return rows
    .filter(
      (row) => primaryIds.has(row.raw.id) && !row.raw.is_branded && isVerdictRow(row)
    )
    .map((row) => ({
      platform: row.raw.engine,
      prompt: row.raw.prompt_text,
      topic:
        (row.raw.prompt_id && topicByPromptId.get(row.raw.prompt_id)) || "General",
      mentioned: Boolean(row.analysis?.brand_mentioned),
      position: row.analysis?.brand_mentioned
        ? row.analysis.brand_position
        : null,
      sentiment: row.analysis?.brand_sentiment ?? "neutral",
      competitors: row.analysis?.competitor_names ?? [],
      competitorDetails: (row.analysis?.brands ?? [])
        .filter((brand) => !brand.isTarget)
        .map((brand) => ({
          name: brand.name,
          position: brand.position,
          sentiment: brand.sentiment ?? "neutral",
        })),
    }));
}

/**
 * Citation counts on v3, aggregated per domain from the stored canonical citations. The source set
 * is every OBSERVED unbranded primary row (not only verdict rows): a citation is a fact about the
 * answer, not about the analysis, so a parse_error answer still cited what it cited. Same rule as
 * lib/visibility/v3/read-model.ts buildCitationSummary, so the two surfaces cannot disagree.
 */
function v3CitationRows(
  rows: V3ReadRow[],
  primaryIds: ReadonlySet<string>,
  brandWebsiteUrl: string
): { citations: CitationCountRow[]; observedRows: number } {
  const totals = new Map<string, number>();
  let observedRows = 0;
  for (const row of rows) {
    if (!primaryIds.has(row.raw.id) || row.raw.is_branded || !isObservedRow(row)) {
      continue;
    }
    observedRows += 1;
    for (const citation of row.raw.citations ?? []) {
      const domain = String(citation.domain ?? "")
        .trim()
        .toLowerCase();
      if (!domain) continue;
      totals.set(domain, (totals.get(domain) ?? 0) + 1);
    }
  }
  return {
    citations: [...totals.entries()].map(([domain, count]) => ({
      domain,
      citation_count: count,
      is_owned: isOwnedDomain(domain, brandWebsiteUrl),
    })),
    observedRows,
  };
}

export async function GET(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const workspace = await getUserPrimaryWorkspace(user.id);
    if (!workspace) {
      return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json(
        { error: "Supabase service is not configured" },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    const requestedWindow = searchParams.get("windowDays");
    const useV3 = isV3EnabledForWorkspace(workspace.workspaceId);
    // v3 always reads the reporting scope, the same answers the Overview figure is computed from;
    // there is no window picker on v3. Legacy workspaces keep their 7 / 30 / 90 day windows.
    const reportScope = useV3;
    let windowDays = clampWindowDays(requestedWindow);

    const context = await loadWorkspaceContext(workspace.workspaceId, {
      windowDays,
      skipSamples: reportScope,
    });
    if (!context) {
      return NextResponse.json({ error: "Brand not configured" }, { status: 404 });
    }
    const { brandName, brandWebsiteUrl, trackedCompetitors } = context;
    let samples = context.samples;
    // Week-over-week needs live answers: a single scan or a closed period has no "last 7 days".
    let trendSamples: typeof samples | undefined;

    const now = new Date();
    let scope: { mode: string; label: string; start: string | null; end: string | null } | null = null;

    let battleRows: BattlePromptRow[] = [];
    let citationRows: CitationCountRow[] = [];
    // "Did the pipeline actually observe anything for this panel?" — kept separate from the row
    // counts so an observed window with zero citations still renders as a measured zero, while an
    // unobserved window renders as "not measured yet".
    let citationsObserved = false;

    if (reportScope) {
      const reporting = await loadReportingScope(workspace.workspaceId, {
        deps: v3DefaultDeps({ now: () => now }),
        now,
      });
      const cohort = reporting.scope.current;
      samples = cohort.samples;
      trendSamples = reporting.loaded.samples;
      // The cohort is already scoped; the builders' window only has to reach its oldest answer.
      windowDays = coveringWindowDays(samples, now);
      scope = { mode: reporting.scope.mode, label: reporting.scope.label, start: cohort.start, end: cohort.end };
      const primaryIds = new Set(cohort.series.primary.map((row) => row.raw.id));
      battleRows = v3BattleRows(cohort.rows, primaryIds, reporting.loaded.topicByPromptId);
      const citationResult = v3CitationRows(cohort.rows, primaryIds, brandWebsiteUrl);
      citationRows = citationResult.citations;
      citationsObserved = citationResult.observedRows > 0;
    } else if (useV3) {
      // v3 has no "scans" row: the battles and the citation split are computed over the same
      // window the rest of this route reports on. Legacy scan tables have had no writer since the
      // v3 swap, so reading them here left every panel permanently empty.
      const loaded = await loadV3Samples(workspace.workspaceId, windowDays, {
        supabase,
        now: () => now,
      });
      const primaryIds = new Set(loaded.series.primary.map((row) => row.raw.id));
      battleRows = v3BattleRows(loaded.rows, primaryIds, loaded.topicByPromptId);
      const citationResult = v3CitationRows(
        loaded.rows,
        primaryIds,
        brandWebsiteUrl
      );
      citationRows = citationResult.citations;
      citationsObserved = citationResult.observedRows > 0;
    } else {
      // Legacy (v2) workspaces: latest completed scan → prompt rows (with per-competitor details),
      // citations, and competitor domains for the battles/citation views.
      const { data: latestScan } = await supabase
        .from("scans")
        .select("id")
        .eq("workspace_id", workspace.workspaceId)
        .eq("status", "completed")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (latestScan?.id) {
        const [{ data: promptRows }, { data: citations }] = await Promise.all([
          supabase
            .from("scan_prompt_results")
            .select("platform, prompt, topic, mentioned, position, sentiment, competitors, competitor_details")
            .eq("scan_id", latestScan.id),
          supabase
            .from("scan_citations")
            .select("domain, citation_count, is_owned")
            .eq("scan_id", latestScan.id),
        ]);
        battleRows = (promptRows ?? []).map((row) => ({
          platform: String(row.platform ?? "chatgpt"),
          prompt: String(row.prompt),
          topic: String(row.topic ?? "General"),
          mentioned: Boolean(row.mentioned),
          position: row.position === null ? null : Number(row.position),
          sentiment: String(row.sentiment ?? "neutral"),
          competitors: Array.isArray(row.competitors)
            ? row.competitors.filter((c): c is string => typeof c === "string")
            : [],
          competitorDetails: Array.isArray(row.competitor_details)
            ? (row.competitor_details as BattlePromptRow["competitorDetails"])
            : [],
        }));
        citationRows = (citations ?? []).map((row) => ({
          domain: String(row.domain),
          citation_count: Number(row.citation_count) || 0,
          is_owned: Boolean(row.is_owned),
        }));
        // A completed scan is the observation for the legacy pipeline; zero citation rows inside
        // one is a real zero.
        citationsObserved = (promptRows ?? []).length > 0;
      }
    }

    const { data: competitorSites } = await supabase
      .from("competitors")
      .select("company_name, website_url")
      .eq("workspace_id", workspace.workspaceId);

    // Honesty gate: buildBattles emits a 0/0/0 card for every tracked competitor even when there
    // is not a single answer behind it, and buildCitationShare emits a 0/0/0 split. Both read as
    // "we measured this and you scored nothing". With no rows we return the empty/null state and
    // label it, so the UI can say "not measured yet" instead.
    const battlesState: PanelState =
      battleRows.length > 0 ? "measured" : "no_data_yet";
    const citationShareState: PanelState = citationsObserved
      ? "measured"
      : "no_data_yet";

    const battles =
      battlesState === "measured"
        ? buildBattles(battleRows, brandName, trackedCompetitors)
        : [];
    const engineEdge = Object.fromEntries(
      battles.map((b) => [b.competitor, buildEngineEdge(battleRows, b.competitor)])
    );
    const citationShare: CitationShare | null =
      citationShareState === "measured"
        ? buildCitationShare(
            citationRows,
            (competitorSites ?? []).map((row) => ({
              name: String(row.company_name),
              websiteUrl: row.website_url ? String(row.website_url) : null,
            }))
          )
        : null;

    return NextResponse.json({
      brandName,
      windowDays: reportScope ? null : windowDays,
      scope,
      pipeline: useV3 ? "v3" : "legacy",
      leaderboard: buildLeaderboard(
        samples,
        brandName,
        trackedCompetitors,
        windowDays,
        now,
        workspace.workspaceId,
        trendSamples
      ),
      mentionTotals: computeMentionTotals(samples, brandName, trackedCompetitors, windowDays, now),
      gaps: buildGapSignal(samples, brandName, trackedCompetitors, windowDays, now),
      detected: detectUntrackedBrands(samples, brandName, trackedCompetitors, windowDays, now),
      sampleCount: samples.length,
      battles,
      battlesState,
      engineEdge,
      citationShare,
      citationShareState,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load competitor analysis";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
