import { getRequestUser } from "@/lib/auth-server";
import {
  buildBattles,
  buildCitationShare,
  buildEngineEdge,
  buildGapSignal,
  buildLeaderboard,
  computeMentionTotals,
  detectUntrackedBrands,
  type BattlePromptRow,
} from "@/lib/competitor-analysis";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { loadWorkspaceContext } from "@/lib/workspace-data";
import { NextResponse } from "next/server";

function clampWindowDays(raw: string | null): number {
  const value = Number.parseInt(raw ?? "", 10);
  return value === 30 || value === 90 ? value : 7;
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
    const windowDays = clampWindowDays(searchParams.get("windowDays"));

    const context = await loadWorkspaceContext(workspace.workspaceId, {
      windowDays,
    });
    if (!context) {
      return NextResponse.json({ error: "Brand not configured" }, { status: 404 });
    }
    const { brandName, trackedCompetitors, samples } = context;

    const now = new Date();

    // Latest completed scan → prompt rows (with per-competitor details),
    // citations, and competitor domains for the battles/citation views.
    const { data: latestScan } = await supabase
      .from("scans")
      .select("id")
      .eq("workspace_id", workspace.workspaceId)
      .eq("status", "completed")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    let battleRows: BattlePromptRow[] = [];
    let citationRows: Array<{ domain: string; citation_count: number; is_owned: boolean }> = [];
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
    }

    const { data: competitorSites } = await supabase
      .from("competitors")
      .select("company_name, website_url")
      .eq("workspace_id", workspace.workspaceId);

    const battles = buildBattles(battleRows, brandName, trackedCompetitors);
    const engineEdge = Object.fromEntries(
      battles.map((b) => [b.competitor, buildEngineEdge(samples, b.competitor, windowDays, now)])
    );
    const citationShare = buildCitationShare(
      citationRows,
      (competitorSites ?? []).map((row) => ({
        name: String(row.company_name),
        websiteUrl: row.website_url ? String(row.website_url) : null,
      }))
    );
    return NextResponse.json({
      brandName,
      windowDays,
      leaderboard: buildLeaderboard(
        samples,
        brandName,
        trackedCompetitors,
        windowDays,
        now,
        workspace.workspaceId
      ),
      mentionTotals: computeMentionTotals(samples, brandName, trackedCompetitors, windowDays, now),
      gaps: buildGapSignal(samples, brandName, trackedCompetitors, windowDays, now),
      detected: detectUntrackedBrands(samples, brandName, trackedCompetitors, windowDays, now),
      sampleCount: samples.length,
      battles,
      engineEdge,
      citationShare,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load competitor analysis";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
