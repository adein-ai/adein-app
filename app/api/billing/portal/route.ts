import { resolveAuthRedirectOrigin } from "@/lib/auth-origin";
import { getRequestUser } from "@/lib/auth-server";
import { requireBillingAdmin } from "@/lib/billing/authz";
import { getWorkspaceAccess } from "@/lib/billing/entitlements";
import { createPortalSession, stripeConfigured } from "@/lib/billing/stripe";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const workspace = await getUserPrimaryWorkspace(user.id);
    if (!workspace) {
      return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
    }
    if (!(await requireBillingAdmin(workspace.workspaceId, user.id))) {
      return NextResponse.json(
        { error: "Only workspace owners or admins can manage billing" },
        { status: 403 }
      );
    }
    if (!stripeConfigured()) {
      return NextResponse.json({ error: "Billing is not configured yet" }, { status: 503 });
    }

    const access = await getWorkspaceAccess(workspace.workspaceId);
    if (!access.stripeCustomerId) {
      return NextResponse.json(
        { error: "No subscription found for this workspace" },
        { status: 404 }
      );
    }
    const url = await createPortalSession(
      access.stripeCustomerId,
      resolveAuthRedirectOrigin(request)
    );
    return NextResponse.json({ url });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Portal unavailable";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
