import { getSupabaseAdmin } from "@/lib/supabase/server";
import { SCORE_VERSION_V2, type SampleSlot } from "./constants";
import type { VisibilitySampleInput } from "./types";

export interface PersistSampleInput {
  workspaceId: string;
  promptId?: string;
  promptText: string;
  topic: string;
  platform: string;
  sampleDate: string;
  sampleSlot: SampleSlot;
  sampleIndex?: number;
  sampledAt: string;
  brandMentioned: boolean;
  position: number | null;
  indeterminate: boolean;
  citedUrls?: string[];
  competitorNames?: string[];
}

export async function persistVisibilitySamples(
  rows: PersistSampleInput[]
): Promise<{ inserted: number; skipped: number }> {
  const supabase = getSupabaseAdmin();
  if (!supabase) throw new Error("Supabase service is not configured");
  if (rows.length === 0) return { inserted: 0, skipped: 0 };

  const payload = rows.map((row) => ({
    workspace_id: row.workspaceId,
    prompt_id: row.promptId ?? null,
    prompt_text: row.promptText,
    topic: row.topic,
    platform: row.platform,
    sample_date: row.sampleDate,
    sample_slot: row.sampleSlot,
    sample_index: row.sampleIndex ?? 1,
    sampled_at: row.sampledAt,
    brand_mentioned: row.brandMentioned,
    position: row.position,
    indeterminate: row.indeterminate,
    cited_urls: row.citedUrls ?? [],
    competitor_names: row.competitorNames ?? [],
    score_version: SCORE_VERSION_V2,
  }));

  const { data, error } = await supabase
    .from("visibility_samples")
    .upsert(payload, {
      onConflict:
        "workspace_id,prompt_text,platform,sample_date,sample_slot,sample_index",
      ignoreDuplicates: false,
    })
    .select("id");

  if (error) {
    throw new Error(`Failed to persist visibility samples: ${error.message}`);
  }

  return { inserted: data?.length ?? 0, skipped: rows.length - (data?.length ?? 0) };
}

export async function logSampleFailure(input: {
  workspaceId: string;
  platform: string;
  promptText: string;
  sampleDate: string;
  sampleSlot: SampleSlot;
  errorCode: string;
  errorMessage: string;
}): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;

  await supabase.from("visibility_sample_failures").insert({
    workspace_id: input.workspaceId,
    platform: input.platform,
    prompt_text: input.promptText,
    sample_date: input.sampleDate,
    sample_slot: input.sampleSlot,
    error_code: input.errorCode,
    error_message: input.errorMessage.slice(0, 500),
  });
}

export async function loadVisibilitySamples(input: {
  workspaceId: string;
  windowDays?: number;
  scoreVersion?: string;
}): Promise<VisibilitySampleInput[]> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return [];

  const windowDays = input.windowDays ?? 7;
  const since = new Date();
  since.setUTCDate(since.getUTCDate() - windowDays);

  let query = supabase
    .from("visibility_samples")
    .select(
      "platform, topic, prompt_text, brand_mentioned, position, indeterminate, sampled_at, cited_urls, competitor_names, score_version"
    )
    .eq("workspace_id", input.workspaceId)
    .gte("sampled_at", since.toISOString())
    .order("sampled_at", { ascending: true });

  if (input.scoreVersion) {
    query = query.eq("score_version", input.scoreVersion);
  }

  const { data, error } = await query;
  if (error || !data) return [];

  return data.map((row) => ({
    platform: String(row.platform),
    topic: String(row.topic ?? "General"),
    prompt: String(row.prompt_text),
    brandMentioned: Boolean(row.brand_mentioned),
    position:
      row.position === null || row.position === undefined
        ? null
        : Number(row.position),
    indeterminate: Boolean(row.indeterminate),
    sampledAt: String(row.sampled_at),
    citedUrls: Array.isArray(row.cited_urls)
      ? row.cited_urls.filter((u): u is string => typeof u === "string")
      : [],
    competitorNames: Array.isArray(row.competitor_names)
      ? row.competitor_names.filter((n): n is string => typeof n === "string")
      : [],
  }));
}

export function sampleInputToPersistRow(
  workspaceId: string,
  sample: VisibilitySampleInput,
  sampleDate: string,
  sampleSlot: SampleSlot,
  sampleIndex = 1,
  promptId?: string
): PersistSampleInput {
  return {
    workspaceId,
    promptId,
    promptText: sample.prompt,
    topic: sample.topic,
    platform: sample.platform,
    sampleDate,
    sampleSlot,
    sampleIndex,
    sampledAt: sample.sampledAt,
    brandMentioned: sample.brandMentioned,
    position: sample.position,
    indeterminate: sample.indeterminate,
    citedUrls: sample.citedUrls,
    competitorNames: sample.competitorNames,
  };
}

export async function loadBrandAliases(workspaceId: string): Promise<string[]> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return [];

  const { data } = await supabase
    .from("brand_profiles")
    .select("brand_name, brand_aliases")
    .eq("workspace_id", workspaceId)
    .maybeSingle();

  if (!data) return [];

  const aliases = Array.isArray(data.brand_aliases)
    ? data.brand_aliases.filter((a): a is string => typeof a === "string")
    : [];

  return aliases;
}

export async function countMonthlySamples(workspaceId: string): Promise<number> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return 0;

  const start = new Date();
  start.setUTCDate(1);
  start.setUTCHours(0, 0, 0, 0);

  const { count } = await supabase
    .from("visibility_samples")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", workspaceId)
    .gte("sampled_at", start.toISOString());

  return count ?? 0;
}
