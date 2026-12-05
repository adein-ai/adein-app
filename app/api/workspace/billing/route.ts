import { getRequestUser } from "@/lib/auth-server";
import { requireBillingAdmin } from "@/lib/billing/authz";
import {
  capabilitiesForPlan,
  getWorkspaceAccess,
  syncStripeSubscription,
} from "@/lib/billing/entitlements";
import { listPayments } from "@/lib/billing/payments";
import { razorpayConfigured, validateRazorpayConfig } from "@/lib/billing/razorpay";
import { syncRazorpaySubscription } from "@/lib/billing/razorpay-entitlements";
import { stripeConfigured, validateStripeConfig } from "@/lib/billing/stripe";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export const maxDuration = 60;

/* Real usage against the plan's limits. Every number is counted from the
   tables that enforce the quota, so the meters can't drift from reality.
   A count that can't be read comes back null and renders as "—", never 0. */
async function usageSnapshot(workspaceId: string) {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return { prompts: null, weeklyOpens: null, audits: null, briefs: null };
  }

  const now = new Date();
  const weekStart = new Date(now);
  const day = weekStart.getUTCDay();
  const daysSinceMonday = (day + 6) % 7;
  weekStart.setUTCDate(weekStart.getUTCDate() - daysSinceMonday);
  weekStart.setUTCHours(0, 0, 0, 0);
  const monthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0)
  );

  const count = async (
    run: () => PromiseLike<{ count: number | null; error: unknown }>
  ): Promise<number | null> => {
    try {
      const { count: value, error } = await run();
      if (error) return null;
      return value ?? 0;
    } catch {
      return null;
    }
  };

  const [prompts, weeklyOpens, audits, briefs] = await Promise.all([
    count(() =>
      supabase
        .from("kb_prompts")
        .select("id", { count: "exact", head: true })
        .eq("workspace_id", workspaceId)
    ),
    count(() =>
      supabase
        .from("opportunities")
        .select("id", { count: "exact", head: true })
        .eq("workspace_id", workspaceId)
        .eq("viewed_counted", true)
        .neq("status", "held") // same rule as the scorecard quota
        .gte("viewed_at", weekStart.toISOString())
    ),
    count(() =>
      supabase
        .from("geo_audits")
        .select("id", { count: "exact", head: true })
        .eq("workspace_id", workspaceId)
        .gte("created_at", monthStart.toISOString())
    ),
    count(() =>
      supabase
        .from("opportunities")
        .select("id", { count: "exact", head: true })
        .eq("workspace_id", workspaceId)
        .gte("brief_generated_at", monthStart.toISOString())
    ),
  ]);

  return {
    prompts,
    weeklyOpens,
    audits,
    briefs,
    weekStart: weekStart.toISOString(),
    monthStart: monthStart.toISOString(),
  };
}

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
      // Account status sync: re-read the subscription from whichever provider holds it.
      const current = await getWorkspaceAccess(workspace.workspaceId);
      if (current.source === "razorpay") await syncRazorpaySubscription(workspace.workspaceId);
      else await syncStripeSubscription(workspace.workspaceId);
    }

    const access = await getWorkspaceAccess(workspace.workspaceId);
    const isAdmin = await requireBillingAdmin(workspace.workspaceId, user.id);

    let config: { ok: boolean; problems: string[] } | null = null;
    let razorpayConfig: { ok: boolean; problems: string[] } | null = null;
    if (isAdmin && searchParams.get("diagnostics") === "1") {
      [config, razorpayConfig] = await Promise.all([validateStripeConfig(), validateRazorpayConfig()]);
    }

    return NextResponse.json({
      configured: stripeConfigured() || razorpayConfigured(),
      providers: { stripe: stripeConfigured(), razorpay: razorpayConfigured() },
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
      usage: await usageSnapshot(workspace.workspaceId),
      // Null when unreadable (billing migration not applied yet): the panel shows "—", not "none".
      payments: await listPayments(workspace.workspaceId),
      config,
      razorpayConfig,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Billing unavailable";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
