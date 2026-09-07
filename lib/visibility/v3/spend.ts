import { getSupabaseAdmin } from "@/lib/supabase/server";
import { utcMonthStart } from "./hash";
import type { SpendEvent } from "./types";

/** Writes one llm_spend_events row per call. Never throws: spend logging must not fail a scan. */
export async function recordSpend(event: SpendEvent): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;
  try {
    const { error } = await supabase.from("llm_spend_events").insert({
      workspace_id: event.workspaceId,
      feature: event.feature,
      stage: event.stage,
      engine: event.engine,
      model: event.model,
      vendor: event.vendor,
      collection_method: event.collectionMethod,
      run_id: event.runId,
      cost_estimate: event.costUsd,
      input_tokens: event.inputTokens,
      output_tokens: event.outputTokens,
      cache_read_tokens: event.cacheReadTokens,
      search_units: event.searchUnits,
    });
    return !error;
  } catch {
    return false;
  }
}

export interface SpendSummary {
  totalUsd: number;
  byMethod: Record<string, number>;
  byEngine: Record<string, number>;
  events: number;
}

/** Sum of v3 spend since UTC month start; workspaceId omitted = global. Fails closed (returns null) on DB error. */
export async function monthlySpend(workspaceId?: string, now: Date = new Date()): Promise<SpendSummary | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;
  let query = supabase
    .from("llm_spend_events")
    .select("cost_estimate, collection_method, engine")
    .eq("feature", "visibility_v3")
    .gte("created_at", utcMonthStart(now));
  if (workspaceId) query = query.eq("workspace_id", workspaceId);
  const { data, error } = await query;
  if (error || !data) return null;
  const summary: SpendSummary = { totalUsd: 0, byMethod: {}, byEngine: {}, events: data.length };
  for (const row of data as Array<{ cost_estimate: number | string; collection_method: string | null; engine: string | null }>) {
    const cost = Number(row.cost_estimate) || 0;
    summary.totalUsd += cost;
    const m = row.collection_method ?? "unknown";
    const e = row.engine ?? "unknown";
    summary.byMethod[m] = (summary.byMethod[m] ?? 0) + cost;
    summary.byEngine[e] = (summary.byEngine[e] ?? 0) + cost;
  }
  return summary;
}
