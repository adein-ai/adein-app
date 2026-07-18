import { getSupabaseAdmin } from "@/lib/supabase/server";

export type WorkspacePlan = "standard" | "pro";

export const PLAN_PROMPT_QUOTA: Record<WorkspacePlan, number> = {
  standard: 20,
  pro: 40,
};

export const DEFAULT_PLAN: WorkspacePlan = "standard";

// Weekly scorecard-open limits (Recommendation Engine), reset Monday UTC.
export const SCORECARD_WEEKLY_OPENS: Record<WorkspacePlan, number> = {
  standard: 3,
  pro: 10,
};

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
