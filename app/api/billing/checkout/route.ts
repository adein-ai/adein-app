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
import { createRazorpaySubscription, razorpayConfigured } from "@/lib/billing/razorpay";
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
    const body = (await request.json().catch(() => ({}))) as { plan?: string; provider?: string };
    const plan = body.plan === "pro" ? "pro" : body.plan === "standard" ? "standard" : null;
    if (!plan) {
      return NextResponse.json({ error: "Choose a plan" }, { status: 400 });
    }
    // Stripe stays the default so existing callers keep working; Razorpay is opt-in per request.
    const provider = body.provider === "razorpay" ? "razorpay" : "stripe";

    const access = await getWorkspaceAccess(workspace.workspaceId);
    if (!access.enforcementAvailable) {
      return NextResponse.json({ error: "We couldn't check your plan just now. Please try again." }, { status: 503 });
    }
    // Double-checkout prevention across providers: one active subscription per workspace.
    if (access.active && access.source !== provider && access.source !== "manual" && !access.isDryRun) {
      return NextResponse.json(
        { error: `This workspace already has an active ${access.source === "razorpay" ? "Razorpay" : "Stripe"} subscription.` },
        { status: 409 }
      );
    }

    if (provider === "razorpay") {
      if (!razorpayConfigured()) {
        return NextResponse.json({ error: "Razorpay payments are not configured yet" }, { status: 503 });
      }
      if (access.source === "razorpay" && access.active) {
        return NextResponse.json({ error: "Your Razorpay subscription is already active." }, { status: 409 });
      }
      const sub = await createRazorpaySubscription({
        workspaceId: workspace.workspaceId,
        plan,
        email: user.email ?? "",
      });
      return NextResponse.json({ url: sub.url, provider: "razorpay" });
    }

    if (!stripeConfigured()) {
      return NextResponse.json(
        { error: "Billing is not configured yet" },
        { status: 503 }
      );
    }

    const appOrigin = resolveAuthRedirectOrigin(request);
    // Double-checkout prevention: already subscribed → portal instead.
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
