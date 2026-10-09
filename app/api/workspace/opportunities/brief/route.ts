import { getRequestUser } from "@/lib/auth-server";
import { requireEntitlement } from "@/lib/billing/entitlements";
import { generateBrief } from "@/lib/briefs/generator";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { listOpportunities, transitionStatus, weekStartMondayUtc } from "@/lib/opportunities/store";
import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isDryRunWorkspace } from "@/lib/visibility/v3/dry-run";

export const maxDuration = 60;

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

    let body: { id?: string; regenerate?: boolean; operation?: string; expectedLastSeenAt?: string };
    try {
      body = (await request.json()) as { id?: string; regenerate?: boolean; operation?: string; expectedLastSeenAt?: string };
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }
    const id = String(body.id ?? "").trim();
    const operation = body.operation ?? (body.regenerate === true ? "regenerate" : "generate");
    if (!new Set(["generate", "regenerate", "refresh_stale"]).has(operation)) {
      return NextResponse.json({ error: "Invalid brief operation" }, { status: 400 });
    }
    const regenerate = operation !== "generate";
    if (!id) {
      return NextResponse.json({ error: "Opportunity id required" }, { status: 400 });
    }

    // Use the same server-side ranked/redacted view as the dashboard. Reading
    // the raw row here would let a direct API call bypass weekly card locks.
    const listed = await listOpportunities(workspace.workspaceId);
    const opportunity = [...listed.active, ...listed.resolved].find((row) => row.id === id) ?? null;
    // Archived recs are not shown to customers, so no brief either. Legacy held rows
    // remain inaccessible until a refresh turns them into a visible early signal.
    if (!opportunity || opportunity.status === "held" || opportunity.status === "archived") {
      return NextResponse.json(
        { error: "Opportunity not found. Apply the latest migration if this persists." },
        { status: 404 }
      );
    }
    if (opportunity.locked) {
      return NextResponse.json(
        { error: "This recommendation is not unlocked yet." },
        { status: 403 }
      );
    }

    if (body.expectedLastSeenAt && body.expectedLastSeenAt !== opportunity.lastSeenAt) {
      return NextResponse.json({ error: "The recommendation changed. Reload it and try again." }, { status: 409 });
    }

    // A stale-refresh intent must never turn into a customer regeneration if a
    // cron or another tab repaired the brief first.
    if (operation === "refresh_stale" && !opportunity.briefStale) {
      if (opportunity.brief) {
        return NextResponse.json({ ok: true, brief: opportunity.brief, cached: true });
      }
      return NextResponse.json({ error: "Generate a brief first" }, { status: 400 });
    }

    if (!regenerate && opportunity.brief) {
      // Lazy: never regenerate implicitly. Serving a cached brief writes
      // nothing and costs nothing, so it is checked BEFORE the quota gate.
      return NextResponse.json({ ok: true, brief: opportunity.brief, cached: true });
    }

    // Only real generation work is gated (subscription + monthly cap).
    const entitlementError = await requireEntitlement(workspace.workspaceId, "generate_brief");
    if (entitlementError) {
      return NextResponse.json(entitlementError, { status: 402 });
    }
    // An outdated brief (its card changed after grounding) is refreshed for free.
    if (operation === "regenerate") {
      // Locked: 1 regeneration per brief per week (Monday UTC).
      const weekStart = weekStartMondayUtc();
      // Dry-run brands have no limits (founder rule).
      const dryRun = await isDryRunWorkspace(getSupabaseAdmin()!, workspace.workspaceId).catch(() => false);
      if (
        !dryRun &&
        opportunity.briefRegeneratedAt &&
        new Date(opportunity.briefRegeneratedAt).getTime() >= weekStart.getTime()
      ) {
        return NextResponse.json(
          { error: "Regeneration already used this week. Resets Monday." },
          { status: 429 }
        );
      }
      if (!opportunity.brief) {
        return NextResponse.json(
          { error: "Generate a brief first" },
          { status: 400 }
        );
      }
    }

    // A first brief on a card that was never opened counts as opening it, so the
    // weekly open count and the failure refund stay accurate.
    if (operation === "generate" && !opportunity.viewedAt) {
      const opened = await transitionStatus(workspace.workspaceId, opportunity.id, "viewed");
      if (!opened.ok) {
        return NextResponse.json({ error: opened.error ?? "This recommendation is not unlocked yet." }, { status: 403 });
      }
    }

    const result = await generateBrief(workspace.workspaceId, opportunity, {
      regenerate,
      system: operation === "refresh_stale",
      requireStale: operation === "refresh_stale",
    });
    if (!result.ok) {
      if (result.failure === "stale_already_refreshed") {
        const fresh = await listOpportunities(workspace.workspaceId);
        const current = [...fresh.active, ...fresh.resolved].find((row) => row.id === id);
        if (current?.brief) return NextResponse.json({ ok: true, brief: current.brief, cached: true });
        return NextResponse.json({ error: "The recommendation changed. Reload it and try again." }, { status: 409 });
      }
      const status =
        result.failure === "budget"
          ? 402
          : result.failure === "regeneration_used"
            ? 429
            : result.failure === "busy"
              ? 409
              : result.failure === "unsupported_claim" || result.failure === "card_mismatch" || result.failure === "incomplete"
                ? 422
                : 503;
      return NextResponse.json(
        { error: result.message, failure: result.failure, openRefunded: result.openRefunded },
        { status }
      );
    }
    return NextResponse.json({ ok: true, brief: result.brief, meta: result.meta });
  } catch (err) {
    console.error("Brief generation request failed", err);
    return NextResponse.json({ error: "Failed to generate brief" }, { status: 500 });
  }
}
