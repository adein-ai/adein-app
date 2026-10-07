import { getRequestUser } from "@/lib/auth-server";
import { requireEntitlement } from "@/lib/billing/entitlements";
import { generateBrief } from "@/lib/briefs/generator";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { getOpportunity, weekStartMondayUtc } from "@/lib/opportunities/store";
import { NextResponse } from "next/server";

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

    const body = (await request.json()) as { id?: string; regenerate?: boolean };
    const id = String(body.id ?? "").trim();
    const regenerate = body.regenerate === true;
    if (!id) {
      return NextResponse.json({ error: "Opportunity id required" }, { status: 400 });
    }

    const opportunity = await getOpportunity(workspace.workspaceId, id);
    // Held (failed validation) and archived recs are not shown to customers, so no brief either.
    if (!opportunity || opportunity.status === "held" || opportunity.status === "archived") {
      return NextResponse.json(
        { error: "Opportunity not found — apply the latest migration if this persists" },
        { status: 404 }
      );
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
    if (regenerate) {
      // Locked: 1 regeneration per brief per week (Monday UTC).
      const weekStart = weekStartMondayUtc();
      if (
        opportunity.briefRegeneratedAt &&
        new Date(opportunity.briefRegeneratedAt).getTime() >= weekStart.getTime()
      ) {
        return NextResponse.json(
          { error: "Regeneration already used this week — resets Monday." },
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

    const result = await generateBrief(workspace.workspaceId, opportunity, {
      regenerate,
    });
    if (!result.ok) {
      const status =
        result.failure === "budget" ? 402 : result.failure === "unsupported_claim" || result.failure === "incomplete" ? 422 : 503;
      return NextResponse.json(
        { error: result.message, failure: result.failure, openRefunded: result.openRefunded },
        { status }
      );
    }
    return NextResponse.json({ ok: true, brief: result.brief, meta: result.meta });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to generate brief";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
