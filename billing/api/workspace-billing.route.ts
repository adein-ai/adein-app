import { getRequestUser } from "@/lib/auth-server";
import { requireBillingAdmin } from "@/lib/billing/authz";
import {
  capabilitiesForPlan,
  getWorkspaceAccess,
  syncStripeSubscription,
} from "@/lib/billing/entitlements";
import { stripeConfigured, validateStripeConfig } from "@/lib/billing/stripe";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { NextResponse } from "next/server";

export const maxDuration = 60;

export async function GET(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const workspace = await getUserPrimaryWorkspace(user.id);
    if (!workspace) {
      return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
    }

    const { searchParams } = new URL(request.url);
    if (searchParams.get("sync") === "1") {
      if (!(await requireBillingAdmin(workspace.workspaceId, user.id))) {
        return NextResponse.json(
          { error: "Only workspace owners or admins can sync billing" },
          { status: 403 }
        );
      }
      await syncStripeSubscription(workspace.workspaceId);
    }

    const access = await getWorkspaceAccess(workspace.workspaceId);
    const isAdmin = await requireBillingAdmin(workspace.workspaceId, user.id);

    let config: { ok: boolean; problems: string[] } | null = null;
    if (isAdmin && searchParams.get("diagnostics") === "1") {
      config = await validateStripeConfig();
    }

    return NextResponse.json({
      configured: stripeConfigured(),
      isBillingAdmin: isAdmin,
      access: {
        active: access.active,
        accessState: access.accessState,
        plan: access.plan,
        source: access.source,
        trialEndsAt: access.trialEndsAt,
        graceEndsAt: access.graceEndsAt,
        currentPeriodEnd: access.currentPeriodEnd,
        cancelAtPeriodEnd: access.cancelAtPeriodEnd,
        enforcementAvailable: access.enforcementAvailable,
      },
      capabilities: capabilitiesForPlan(access.plan),
      config,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Billing unavailable";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
