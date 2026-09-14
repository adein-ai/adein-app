import { isV3EnabledForWorkspace } from "@/lib/visibility/v3/config";
import { loadV3Samples } from "@/lib/visibility/v3/read-model";
import { extractUrlsFromText } from "@/lib/citations";
import type { TrackedCompetitor } from "@/lib/competitor-analysis";
import { PLAN_PROMPT_QUOTA, promptQuotaForPlan } from "@/lib/plan";
import { SCAN_PLATFORM_ORDER } from "@/lib/platforms";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { promptResultToSample } from "@/lib/visibility/adapters";
import { loadVisibilitySamples } from "@/lib/visibility/sample-store";
import type { VisibilitySampleInput } from "@/lib/visibility/types";

// Shared workspace context loader, consolidates the near-identical loaders
// previously duplicated in the competitors-analysis and sources routes.

// A scan writes at most one row per prompt per engine, so the biggest plan's
// quota across the full engine roster is the ceiling. Reading this workspace's
// own plan would cost a query on every call to bound a path that only runs
// when the sample store is empty, so take the ceiling instead.
const FALLBACK_ROW_LIMIT =
  Math.max(...Object.keys(PLAN_PROMPT_QUOTA).map(promptQuotaForPlan)) *
  SCAN_PLATFORM_ORDER.length;

export interface WorkspaceContext {
  brandName: string;
  aliases: string[];
  brandWebsiteUrl: string;
  trackedCompetitors: TrackedCompetitor[];
  samples: VisibilitySampleInput[];
}

async function loadFallbackSamples(
  workspaceId: string,
  aliases: string[],
  includeAnswerText: boolean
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

  // answer_summary and evidence stay selected even when the caller does not
  // want the answer text back: promptResultToSample parses them to decide
  // mention, position and indeterminate, and an empty response reads as
  // indeterminate, which would blank every fallback sample.
  const { data: rows } = await supabase
    .from("scan_prompt_results")
    .select(
      "platform, prompt, topic, mentioned, position, competitors, answer_summary, evidence, created_at"
    )
    .eq("scan_id", latestScan.id)
    .limit(FALLBACK_ROW_LIMIT);
  if (!rows) return [];

  return rows.map((raw) => {
    const row = raw as Record<string, unknown>;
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
        citedUrls: includeAnswerText
          ? extractUrlsFromText(answerSummary, evidence)
          : [],
      },
      String(row.platform ?? "chatgpt"),
      String(row.created_at ?? latestScan.created_at),
      aliases
    );
  });
}

export async function loadWorkspaceContext(
  workspaceId: string,
  options: {
    windowDays?: number;
    includeAnswerText?: boolean;
    minWindowDays?: number;
    /** Skip the sample read when the caller scopes samples itself (the v3 reporting scope). */
    skipSamples?: boolean;
  } = {}
): Promise<WorkspaceContext | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const windowDays = options.windowDays ?? 7;
  const includeAnswerText = options.includeAnswerText ?? false;
  const minWindowDays = options.minWindowDays ?? 14;

  const useV3 = isV3EnabledForWorkspace(workspaceId);

  // The sample read does not depend on the profile or the competitor list, so
  // it rides the same round trip instead of queueing behind them.
  const [{ data: brandProfile }, { data: competitorRows }, storedSamples] =
    await Promise.all([
      supabase
        .from("brand_profiles")
        .select("brand_name, website_url, brand_aliases")
        .eq("workspace_id", workspaceId)
        .maybeSingle(),
      supabase
        .from("competitors")
        .select("id, company_name, created_at")
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: true }),
      options.skipSamples
        ? Promise.resolve([])
        : useV3
        ? loadV3Samples(workspaceId, Math.max(windowDays, minWindowDays), { supabase, now: () => new Date() }).then((result) => result.samples)
        : loadVisibilitySamples({
            workspaceId,
            windowDays: Math.max(windowDays, minWindowDays),
          }),
    ]);

  const brandName = String(brandProfile?.brand_name ?? "").trim();
  if (!brandName) return null;

  const aliases = Array.isArray(brandProfile?.brand_aliases)
    ? brandProfile.brand_aliases.filter((a): a is string => typeof a === "string")
    : [];
  const trackedCompetitors: TrackedCompetitor[] = (competitorRows ?? []).map(
    (row) => ({
      name: String(row.company_name),
      id: row.id ? String(row.id) : null,
      createdAt: row.created_at ? String(row.created_at) : null,
    })
  );

  let samples = storedSamples;
  if (!useV3 && !options.skipSamples && samples.length === 0) {
    samples = await loadFallbackSamples(
      workspaceId,
      [brandName, ...aliases],
      includeAnswerText
    );
  }

  return {
    brandName,
    aliases,
    brandWebsiteUrl: String(brandProfile?.website_url ?? "").trim(),
    trackedCompetitors,
    samples,
  };
}
