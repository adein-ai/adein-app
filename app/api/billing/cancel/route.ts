import { getRequestUser } from "@/lib/auth-server";
import { requireBillingAdmin } from "@/lib/billing/authz";
import { getWorkspaceAccess, writeEntitlement } from "@/lib/billing/entitlements";
import { cancelRazorpaySubscriptionAtCycleEnd, razorpayConfigured } from "@/lib/billing/razorpay";
import { razorpaySubscriptionToRow } from "@/lib/billing/razorpay-entitlements";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

// Razorpay has no hosted customer portal, so cancellation is ours: cancel at the end of the paid
// cycle, then record Razorpay's confirmation. Stripe customers cancel in the Stripe portal (/api/billing/portal).
export async function POST(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const workspace = await getUserPrimaryWorkspace(user.id);
    if (!workspace) return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
    if (!(await requireBillingAdmin(workspace.workspaceId, user.id))) {
      return NextResponse.json({ error: "Only workspace owners or admins can manage billing" }, { status: 403 });
    }
    const access = await getWorkspaceAccess(workspace.workspaceId);
    if (access.source !== "razorpay") {
      return NextResponse.json({ error: "Manage this subscription in the Stripe portal." }, { status: 400 });
    }
    if (!razorpayConfigured()) {
      return NextResponse.json({ error: "Razorpay payments are not configured" }, { status: 503 });
    }
    const supabase = getSupabaseAdmin();
    const { data } = supabase
      ? await supabase.from("entitlements").select("razorpay_subscription_id").eq("workspace_id", workspace.workspaceId).maybeSingle()
      : { data: null };
    const subscriptionId = data?.razorpay_subscription_id ? String(data.razorpay_subscription_id) : null;
    if (!subscriptionId) {
      return NextResponse.json({ error: "No Razorpay subscription found for this workspace" }, { status: 404 });
    }
    // Razorpay's answer to the cancel call is its confirmation; record the scheduled cancel from it
    // (the subscription stays "active" until the cycle ends, so a plain sync would not show it).
    const sub = await cancelRazorpaySubscriptionAtCycleEnd(subscriptionId);
    await writeEntitlement(
      workspace.workspaceId,
      razorpaySubscriptionToRow(sub, { cancelScheduled: sub.status === "active" })
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Cancellation failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
