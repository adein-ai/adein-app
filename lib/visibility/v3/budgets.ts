// Spend guards (UTC month) and the on-demand run quota. Every guard fails closed: an unreadable
// ledger blocks paid fallback work rather than letting it run unmetered.
import { fallbackBudgetGlobalUsd, fallbackBudgetPerWorkspaceUsd, globalMonthlySpendGuardUsd } from "./config";
import { FALLBACK_BUDGET_ALERT_RATIO } from "./constants";
import type { PipelineDeps } from "./deps";
import { utcMonthStart } from "./hash";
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

/** Distinct on-demand batches this UTC month that delivered at least one ok answer. */
/** Only storage and the clock are needed, so entitlement gates can call this without the full pipeline wiring. */
export type OnDemandQuotaDeps = Pick<PipelineDeps, "supabase" | "now">;

export async function onDemandRunsUsed(workspaceId: string, now: Date, deps: OnDemandQuotaDeps): Promise<number> {
  if (!deps.supabase) return 0;
  const { data, error } = await deps.supabase
    .from("visibility_runs")
    .select("batch_id, ok_count")
    .eq("workspace_id", workspaceId)
    .eq("kind", "on_demand")
    .gte("created_at", utcMonthStart(now));
  if (error) return Number.MAX_SAFE_INTEGER; // unreadable counter: fail closed
  const batches = new Set<string>();
  for (const row of (data ?? []) as Array<{ batch_id: string; ok_count: number | null }>) {
    if ((row.ok_count ?? 0) > 0) batches.add(String(row.batch_id));
  }
  return batches.size;
}

export interface OnDemandQuota {
  allowed: boolean;
  used: number;
  limit: number;
}

export async function canRunOnDemand(workspaceId: string, plan: string, deps: OnDemandQuotaDeps): Promise<OnDemandQuota> {
  const limit = v3LimitsForPlan(plan).onDemandRunsPerMonth;
  const used = await onDemandRunsUsed(workspaceId, deps.now(), deps);
  return { allowed: used < limit, used, limit };
}
