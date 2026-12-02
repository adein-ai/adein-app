import { getWorkspaceAccess } from "@/lib/billing/entitlements";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { getRequestUser } from "@/lib/auth-server";
import { promptQuotaForPlan } from "@/lib/plan";
import { getActivePlatformLabels } from "@/lib/platforms";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isV3EnabledForWorkspace } from "@/lib/visibility/v3/config";
import { NextResponse } from "next/server";

async function getBrandName(workspaceId: string): Promise<string> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return "";
  const { data } = await supabase
    .from("brand_profiles")
    .select("brand_name")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  return String(data?.brand_name ?? "").trim();
}

async function getWorkspaceAccessSummary(workspaceId: string) {
  const access = await getWorkspaceAccess(workspaceId);
  return {
    active: access.active,
    accessState: access.accessState,
    source: access.source,
    trialEndsAt: access.trialEndsAt,
    graceEndsAt: access.graceEndsAt,
    enforcementAvailable: access.enforcementAvailable,
    isDryRun: access.isDryRun,
  };
}

export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const workspace = await getUserPrimaryWorkspace(user.id);
  if (!workspace) {
    return NextResponse.json({
      workspaceSlug: null,
      onboardingCompleted: false,
    });
  }

  return NextResponse.json({
    workspaceSlug: workspace.workspaceSlug,
    onboardingCompleted: workspace.onboardingCompleted,
    email: user.email,
    plan: workspace.plan,
    // Which scan pipeline the dashboard reads; the legacy kickoff narration must never run on v3.
    pipeline: isV3EnabledForWorkspace(workspace.workspaceId) ? "v3" : "legacy",
    promptQuota: promptQuotaForPlan(workspace.plan),
    activePlatforms: (() => {
      try {
        return getActivePlatformLabels();
      } catch {
        return [];
      }
    })(),
    goal: workspace.goal,
    goals: workspace.goals,
    brandName: await getBrandName(workspace.workspaceId),
    access: await getWorkspaceAccessSummary(workspace.workspaceId),
  });
}
