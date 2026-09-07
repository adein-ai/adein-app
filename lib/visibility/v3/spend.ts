import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { utcMonthStart } from "./hash";
import type { SpendEvent } from "./types";

/** PostgREST caps a request at 1000 rows; the month is read in id-keyset pages so no spend is ever undercounted (L4). */
export const SPEND_PAGE_SIZE = 1000;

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

interface SpendRow {
  id: string;
  cost_estimate: number | string;
  collection_method: string | null;
  engine: string | null;
}

/** Server-side monthly aggregate (R2-L10); declared in the v3 migration, security definer, service role only. */
export const MONTHLY_SPEND_RPC = "visibility_v3_monthly_spend";

interface SpendAggregateRow {
  collection_method: string | null;
  engine: string | null;
  total_usd: number | string | null;
  events: number | string | null;
}

/** Postgres "function does not exist" (42883) or PostgREST's schema-cache miss (PGRST202): the RPC is not deployed. */
function isMissingRpc(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code === "42883" || error.code === "PGRST202") return true;
  return /could not find the function|does not exist/i.test(error.message ?? "");
}

type RpcClient = { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }> };

/**
 * Sum of v3 spend since UTC month start; workspaceId omitted = global. One aggregate RPC when it is
 * deployed (R2-L10); otherwise every page of the month (keyset on id, ascending) so the total is exact
 * past 1000 rows. Fails closed (returns null) on any DB error, including a failed later page or an RPC
 * error that is not "function missing". `client` is injectable for tests; production uses the admin client.
 */
export async function monthlySpend(
  workspaceId?: string,
  now: Date = new Date(),
  client: SupabaseClient | null = getSupabaseAdmin()
): Promise<SpendSummary | null> {
  const supabase = client;
  if (!supabase) return null;
  const monthStart = utcMonthStart(now);
  const summary: SpendSummary = { totalUsd: 0, byMethod: {}, byEngine: {}, events: 0 };

  const rpc = (supabase as unknown as Partial<RpcClient>).rpc;
  if (typeof rpc === "function") {
    let result: { data: unknown; error: { code?: string; message?: string } | null };
    try {
      result = await rpc.call(supabase, MONTHLY_SPEND_RPC, { p_month_start: monthStart, p_workspace_id: workspaceId ?? null });
    } catch {
      return null;
    }
    if (!result.error) {
      if (!Array.isArray(result.data)) return null;
      for (const row of result.data as SpendAggregateRow[]) {
        const cost = Number(row.total_usd) || 0;
        const events = Number(row.events) || 0;
        summary.totalUsd += cost;
        summary.events += events;
        const m = row.collection_method ?? "unknown";
        const e = row.engine ?? "unknown";
        summary.byMethod[m] = (summary.byMethod[m] ?? 0) + cost;
        summary.byEngine[e] = (summary.byEngine[e] ?? 0) + cost;
      }
      return summary;
    }
    if (!isMissingRpc(result.error)) return null;
    // RPC not deployed yet: the paged read below is the fallback.
  }

  let lastId = "";
  for (;;) {
    let query = supabase
      .from("llm_spend_events")
      .select("id, cost_estimate, collection_method, engine")
      .eq("feature", "visibility_v3")
      .gte("created_at", monthStart);
    if (workspaceId) query = query.eq("workspace_id", workspaceId);
    if (lastId) query = query.gt("id", lastId);
    const { data, error } = await query.order("id", { ascending: true }).limit(SPEND_PAGE_SIZE);
    if (error || !data) return null;
    const rows = data as SpendRow[];
    for (const row of rows) {
      const cost = Number(row.cost_estimate) || 0;
      summary.totalUsd += cost;
      summary.events += 1;
      const m = row.collection_method ?? "unknown";
      const e = row.engine ?? "unknown";
      summary.byMethod[m] = (summary.byMethod[m] ?? 0) + cost;
      summary.byEngine[e] = (summary.byEngine[e] ?? 0) + cost;
    }
    if (rows.length < SPEND_PAGE_SIZE) break;
    lastId = String(rows[rows.length - 1].id);
  }
  return summary;
}
