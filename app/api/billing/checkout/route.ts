import { resolveAuthRedirectOrigin } from "@/lib/auth-origin";
import { getRequestUser } from "@/lib/auth-server";
import { requireBillingAdmin } from "@/lib/billing/authz";
import { getWorkspaceAccess } from "@/lib/billing/entitlements";
import {
  createCheckoutSession,
  createPortalSession,
  findOrCreateCustomer,
  stripeConfigured,
} from "@/lib/billing/stripe";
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
      return NextResponse.json(
        { error: "Billing is not configured yet" },
        { status: 503 }
      );
    }

    const body = (await request.json()) as { plan?: string };
    const plan = body.plan === "pro" ? "pro" : body.plan === "standard" ? "standard" : null;
    if (!plan) {
      return NextResponse.json({ error: "Choose a plan" }, { status: 400 });
    }

    const appOrigin = resolveAuthRedirectOrigin(request);
    // Double-checkout prevention: already subscribed → portal instead.
    const access = await getWorkspaceAccess(workspace.workspaceId);
    if (access.source === "stripe" && access.active && access.stripeCustomerId) {
      const portalUrl = await createPortalSession(access.stripeCustomerId, appOrigin);
      return NextResponse.json({ url: portalUrl, portal: true });
    }

    const customerId = await findOrCreateCustomer(
      workspace.workspaceId,
      user.email ?? "",
      access.stripeCustomerId
    );
    const url = await createCheckoutSession({
      workspaceId: workspace.workspaceId,
      customerId,
      plan,
      appOrigin,
    });
    return NextResponse.json({ url });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Checkout could not be created";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
