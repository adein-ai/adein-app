import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { getRequestUser } from "@/lib/auth-server";
import { promptQuotaForPlan } from "@/lib/plan";
import { NextResponse } from "next/server";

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
    promptQuota: promptQuotaForPlan(workspace.plan),
    goal: workspace.goal,
  });
}
