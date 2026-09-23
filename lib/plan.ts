import { getSupabaseAdmin } from "@/lib/supabase/server";
import { V3_PLAN_LIMITS } from "@/lib/visibility/v3/plans";

export type WorkspacePlan = "standard" | "pro";

// One source of truth for plan numbers: lib/visibility/v3/plans.ts. These maps
// are derived views kept for the many legacy consumers of the old names.
export const PLAN_PROMPT_QUOTA: Record<WorkspacePlan, number> = {
  standard: V3_PLAN_LIMITS.standard.prompts,
  pro: V3_PLAN_LIMITS.pro.prompts,
};

/** Branded prompts ("is X good", "X vs Y") never enter Discovery Visibility; capped separately. */
export const PLAN_BRANDED_QUOTA: Record<WorkspacePlan, number> = {
  standard: V3_PLAN_LIMITS.standard.brandedPrompts,
  pro: V3_PLAN_LIMITS.pro.brandedPrompts,
};

/** Run Now batches per UTC month. */
export const PLAN_ON_DEMAND_RUNS: Record<WorkspacePlan, number> = {
  standard: V3_PLAN_LIMITS.standard.onDemandRunsPerMonth,
  pro: V3_PLAN_LIMITS.pro.onDemandRunsPerMonth,
};

/** Countries a workspace may monitor (primary market included). */
export const PLAN_MARKETS: Record<WorkspacePlan, number> = {
  standard: V3_PLAN_LIMITS.standard.markets,
  pro: V3_PLAN_LIMITS.pro.markets,
};

export const DEFAULT_PLAN: WorkspacePlan = "standard";

// Canonical value lives in lib/visibility/v3/plans.ts; re-exported here for
// the many existing importers of this module.
export { SCORECARD_WEEKLY_OPENS } from "@/lib/visibility/v3/plans";

export function promptQuotaForPlan(plan: string): number {
  const key = plan in PLAN_PROMPT_QUOTA ? (plan as WorkspacePlan) : DEFAULT_PLAN;
  return PLAN_PROMPT_QUOTA[key];
}

export async function getWorkspacePlan(
  workspaceId: string
): Promise<WorkspacePlan> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return DEFAULT_PLAN;

  // Entitlements (billing) are authoritative when present; workspaces.plan is
  // the synchronized cache/fallback.
  try {
    const { data: entitlement } = await supabase
      .from("entitlements")
      .select("plan")
      .eq("workspace_id", workspaceId)
      .maybeSingle();
    const entitledPlan = String(entitlement?.plan ?? "");
    if (entitledPlan in PLAN_PROMPT_QUOTA) return entitledPlan as WorkspacePlan;
  } catch {
    // table missing pre-migration
  }

  const { data } = await supabase
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId)
    .maybeSingle();

  const plan = String(data?.plan ?? "");
  return plan in PLAN_PROMPT_QUOTA ? (plan as WorkspacePlan) : DEFAULT_PLAN;
}

export async function getWorkspacePromptQuota(
  workspaceId: string
): Promise<number> {
  return PLAN_PROMPT_QUOTA[await getWorkspacePlan(workspaceId)];
}
