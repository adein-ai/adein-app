import { extractUrlsFromText } from "@/lib/citations";
import type { TrackedCompetitor } from "@/lib/competitor-analysis";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { promptResultToSample } from "@/lib/visibility/adapters";
import { loadVisibilitySamples } from "@/lib/visibility/sample-store";
import type { VisibilitySampleInput } from "@/lib/visibility/types";

// Shared workspace context loader — consolidates the near-identical loaders
// previously duplicated in the competitors-analysis and sources routes.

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

  const { data: rows } = await supabase
    .from("scan_prompt_results")
    .select(
      "platform, prompt, topic, mentioned, position, competitors, answer_summary, evidence, created_at"
    )
    .eq("scan_id", latestScan.id);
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
  options: { windowDays?: number; includeAnswerText?: boolean } = {}
): Promise<WorkspaceContext | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const windowDays = options.windowDays ?? 7;
  const includeAnswerText = options.includeAnswerText ?? false;

  const [{ data: brandProfile }, { data: competitorRows }] = await Promise.all([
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

  let samples = await loadVisibilitySamples({
    workspaceId,
    windowDays: Math.max(windowDays, 14),
  });
  if (samples.length === 0) {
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
