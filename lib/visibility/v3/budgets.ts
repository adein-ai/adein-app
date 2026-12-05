// Spend guards (UTC month) and the on-demand run quota. Every guard fails closed: an unreadable
// ledger blocks paid fallback work rather than letting it run unmetered.
import { fallbackBudgetGlobalUsd, fallbackBudgetPerWorkspaceUsd, globalMonthlySpendGuardUsd } from "./config";
import { FALLBACK_BUDGET_ALERT_RATIO, ON_DEMAND_RUNS_PER_DAY, TRIAL_RECHECK_RUN_KEY_PREFIX } from "./constants";
import type { PipelineDeps } from "./deps";
import { utcDay, utcMonthStart } from "./hash";
import { v3LimitsForPlan } from "./plans";

export interface FallbackBudgetState {
  allowed: boolean;
  /** Highest of workspace and global fallback spend over its budget (1 = exhausted). */
  ratio: number;
  alert: boolean;
  workspaceUsd: number;
  globalUsd: number;
  reason: "ok" | "workspace" | "global" | "unknown";
}

export async function fallbackBudgetState(workspaceId: string, deps: PipelineDeps): Promise<FallbackBudgetState> {
  const now = deps.now();
  const [workspace, global] = await Promise.all([deps.monthlySpend(workspaceId, now), deps.monthlySpend(undefined, now)]);
  if (!workspace || !global) {
    return { allowed: false, ratio: 1, alert: true, workspaceUsd: 0, globalUsd: 0, reason: "unknown" };
  }
  const workspaceUsd = workspace.byMethod.api_fallback ?? 0;
  const globalUsd = global.byMethod.api_fallback ?? 0;
  const workspaceRatio = safeRatio(workspaceUsd, fallbackBudgetPerWorkspaceUsd());
  const globalRatio = safeRatio(globalUsd, fallbackBudgetGlobalUsd());
  const ratio = Math.max(workspaceRatio, globalRatio);
  const reason = ratio < 1 ? "ok" : globalRatio >= 1 ? "global" : "workspace";
  return { allowed: ratio < 1, ratio, alert: ratio >= FALLBACK_BUDGET_ALERT_RATIO, workspaceUsd, globalUsd, reason };
}

export interface GlobalSpendGuardState {
  allowed: boolean;
  ratio: number;
  totalUsd: number;
}

export async function globalSpendGuard(deps: PipelineDeps): Promise<GlobalSpendGuardState> {
  const summary = await deps.monthlySpend(undefined, deps.now());
  if (!summary) return { allowed: false, ratio: 1, totalUsd: 0 };
  const ratio = safeRatio(summary.totalUsd, globalMonthlySpendGuardUsd());
  return { allowed: ratio < 1, ratio, totalUsd: summary.totalUsd };
}

function safeRatio(used: number, budget: number): number {
  if (!Number.isFinite(budget) || budget <= 0) return 1;
  return Math.max(0, used) / budget;
}

/** Only storage and the clock are needed, so entitlement gates can call this without the full pipeline wiring. */
export type OnDemandQuotaDeps = Pick<PipelineDeps, "supabase" | "now">;

/**
 * Distinct on-demand batches CREATED since `since`, whatever their outcome (L13 / S5): a batch that is
 * still running, failed or expired has already cost money, so it counts. Unreadable = fail closed.
 */
async function onDemandBatchesSince(workspaceId: string, since: string, deps: OnDemandQuotaDeps): Promise<number> {
  // No client = unreadable counter = fail closed (R2-S3), same as a query error.
  if (!deps.supabase) return Number.MAX_SAFE_INTEGER;
  const batches = new Set<string>();
  let lastId = "";
  for (;;) {
    let query = deps.supabase
      .from("visibility_runs")
      .select("id, batch_id, run_key")
      .eq("workspace_id", workspaceId)
      .eq("kind", "on_demand")
      .gte("created_at", since);
    if (lastId) query = query.gt("id", lastId);
    const { data, error } = await query.order("id", { ascending: true }).limit(1000);
    if (error) return Number.MAX_SAFE_INTEGER; // unreadable counter: fail closed
    const rows = (data ?? []) as Array<{ id: string; batch_id: string; run_key?: string | null }>;
    // Operator-requested replacement answers (admin panel) are not the customer's Run Now clicks,
    // and neither is the free day-7 trial re-check, which a later paid plan must not inherit as used.
    for (const row of rows) {
      const key = String(row.run_key ?? "");
      if (key.startsWith("admin-replace:") || key.startsWith(`${TRIAL_RECHECK_RUN_KEY_PREFIX}:`)) continue;
      batches.add(String(row.batch_id));
    }
    if (rows.length < 1000) break;
    lastId = String(rows[rows.length - 1].id);
  }
  return batches.size;
}

/** On-demand batches this UTC month, in-flight and failed ones included. */
export async function onDemandRunsUsed(workspaceId: string, now: Date, deps: OnDemandQuotaDeps): Promise<number> {
  return onDemandBatchesSince(workspaceId, utcMonthStart(now), deps);
}

/** On-demand batches today (UTC). */
export async function onDemandRunsUsedToday(workspaceId: string, now: Date, deps: OnDemandQuotaDeps): Promise<number> {
  return onDemandBatchesSince(workspaceId, `${utcDay(now)}T00:00:00.000Z`, deps);
}

export interface OnDemandQuota {
  allowed: boolean;
  used: number;
  limit: number;
  usedToday: number;
  dailyLimit: number;
  /** Which cap blocked the run; "ok" when allowed. */
  reason: "ok" | "monthly" | "daily";
}

export async function canRunOnDemand(workspaceId: string, plan: string, deps: OnDemandQuotaDeps): Promise<OnDemandQuota> {
  const limit = v3LimitsForPlan(plan).onDemandRunsPerMonth;
  const now = deps.now();
  const used = await onDemandRunsUsed(workspaceId, now, deps);
  const usedToday = await onDemandRunsUsedToday(workspaceId, now, deps);
  const dailyLimit = ON_DEMAND_RUNS_PER_DAY;
  const reason: OnDemandQuota["reason"] = used >= limit ? "monthly" : usedToday >= dailyLimit ? "daily" : "ok";
  return { allowed: reason === "ok", used, limit, usedToday, dailyLimit, reason };
}
