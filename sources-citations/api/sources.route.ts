import { getRequestUser } from "@/lib/auth-server";
import {
  buildCitationGap,
  buildCitationSummary,
  buildSourceHealth,
  buildSourceMix,
  buildSourceRows,
  INSIGHT_MIN_OCCURRENCES,
} from "@/lib/citation-analysis";
import { extractUrlsFromText } from "@/lib/citations";
import type { TrackedCompetitor } from "@/lib/competitor-analysis";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { runPageChecks } from "@/lib/page-check";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { promptResultToSample } from "@/lib/visibility/adapters";
import { loadVisibilitySamples } from "@/lib/visibility/sample-store";
import type { VisibilitySampleInput } from "@/lib/visibility/types";
import { NextResponse } from "next/server";

export const maxDuration = 60;

function clampWindowDays(raw: string | null): number {
  const value = Number.parseInt(raw ?? "", 10);
  return value === 30 || value === 90 ? value : 7;
}

async function loadFallbackSamples(
  workspaceId: string,
  aliases: string[]
): Promise<VisibilitySampleInput[]> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return [];

  const { data: latestScan } = await supabase
    .from("scans")
    .select("id, created_at")
    .eq("workspace_id", workspaceId)
    .eq("status", "completed")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!latestScan?.id) return [];

  const { data: rows } = await supabase
    .from("scan_prompt_results")
    .select(
      "platform, prompt, topic, mentioned, position, competitors, answer_summary, evidence, created_at"
    )
    .eq("scan_id", latestScan.id);
  if (!rows) return [];

  return rows.map((row) => {
    const answerSummary = String(row.answer_summary ?? "");
    const evidence = String(row.evidence ?? "");
    return promptResultToSample(
      {
        prompt: String(row.prompt),
        topic: String(row.topic ?? "General"),
        mentioned: Boolean(row.mentioned),
        position:
          row.position === null || row.position === undefined
            ? null
            : Number(row.position),
        sentiment: "neutral",
        competitors: Array.isArray(row.competitors)
          ? row.competitors.filter((c): c is string => typeof c === "string")
          : [],
        answerSummary,
        evidence,
        citedUrls: extractUrlsFromText(answerSummary, evidence),
      },
      String(row.platform ?? "chatgpt"),
      String(row.created_at ?? latestScan.created_at),
      aliases
    );
  });
}

const PAGE_CHECK_TOP_ROWS = 20;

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

    const [{ data: brandProfile }, { data: competitorRows }] =
      await Promise.all([
        supabase
          .from("brand_profiles")
          .select("brand_name, website_url, brand_aliases")
          .eq("workspace_id", workspace.workspaceId)
          .maybeSingle(),
        supabase
          .from("competitors")
          .select("company_name, created_at")
          .eq("workspace_id", workspace.workspaceId),
      ]);

    const brandName = String(brandProfile?.brand_name ?? "").trim();
    if (!brandName) {
      return NextResponse.json({ error: "Brand not configured" }, { status: 404 });
    }
    const brandWebsiteUrl = String(brandProfile?.website_url ?? "").trim();
    const aliases = Array.isArray(brandProfile?.brand_aliases)
      ? brandProfile.brand_aliases.filter(
          (a): a is string => typeof a === "string"
        )
      : [];
    const trackedCompetitors: TrackedCompetitor[] = (competitorRows ?? []).map(
      (row) => ({
        name: String(row.company_name),
        createdAt: row.created_at ? String(row.created_at) : null,
      })
    );

    let samples = await loadVisibilitySamples({
      workspaceId: workspace.workspaceId,
      windowDays,
    });
    if (samples.length === 0) {
      samples = await loadFallbackSamples(workspace.workspaceId, [
        brandName,
        ...aliases,
      ]);
    }

    const now = new Date();
    const rows = buildSourceRows(samples, brandWebsiteUrl, windowDays, now);
    const mix = buildSourceMix(rows);
    const gap = buildCitationGap(
      samples,
      brandName,
      trackedCompetitors,
      brandWebsiteUrl,
      windowDays,
      now
    );

    const pageChecks = await runPageChecks({
      workspaceId: workspace.workspaceId,
      urls: rows
        .slice(0, PAGE_CHECK_TOP_ROWS)
        .map((row) => ({ url: row.url, domain: row.domain, owned: row.owned })),
      brandName,
      aliases,
    });

    const sources = rows.map((row) => {
      const check = pageChecks.checks.get(row.url);
      const brandOnPage =
        check?.brandMentioned === true
          ? "yes"
          : check?.brandMentioned === false
            ? "no"
            : "na";
      return {
        ...row,
        brandOnPage,
        checkedAt: check && check.reason !== "not_checked" ? true : false,
      };
    });

    const checkedResults = [...pageChecks.checks.values()].filter(
      (c) => c.brandMentioned !== null
    );
    const brandFoundPct =
      checkedResults.length > 0
        ? Math.round(
            (checkedResults.filter((c) => c.brandMentioned).length /
              checkedResults.length) *
              100
          )
        : null;

    const totalOccurrences = rows.reduce((sum, row) => sum + row.count, 0);
    const health =
      totalOccurrences >= INSIGHT_MIN_OCCURRENCES
        ? buildSourceHealth(rows, gap)
        : [];
    const summary = buildCitationSummary(rows, mix, gap, health, brandFoundPct);

    return NextResponse.json({
      brandName,
      windowDays,
      sampleCount: samples.length,
      pageChecksAvailable: pageChecks.available,
      generatedAt: now.toISOString(),
      summary,
      mix,
      health,
      sources,
      gap,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load sources";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
