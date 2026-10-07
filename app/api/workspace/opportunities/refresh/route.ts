import { getRequestUser } from "@/lib/auth-server";
import { requireEntitlement } from "@/lib/billing/entitlements";
import { refreshOpportunities } from "@/lib/opportunities/refresh";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { toPublicGrounding } from "@/lib/opportunities/grounding/validate";
import { NextResponse } from "next/server";

// Vercel Hobby caps serverless functions at 60s and fails the build above it.
// Raise this back to 300 (run-now) / 120 (refresh) on Pro.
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

    const entitlementError = await requireEntitlement(workspace.workspaceId, "refresh_opportunities");
    if (entitlementError) {
      return NextResponse.json(entitlementError, { status: 402 });
    }

    // This route has 60 s: grounding starts no new network work after 25 s
    // (a started 15-page crawl at 5 in parallel, 8 s timeout, is at most ~24 s more).
    const result = await refreshOpportunities(workspace.workspaceId, { networkDeadline: Date.now() + 25_000 });
    return NextResponse.json({
      ok: true,
      storageAvailable: result.storageAvailable,
      detected: result.candidates.length,
      inserted: result.inserted,
      refreshed: result.refreshed,
      notes: result.notes,
      // In-memory fallback so the panel can render pre-migration.
      // Held recs (failed grounding validation) never reach the customer.
      candidates: result.storageAvailable
        ? []
        : result.candidates
            .filter((c) => c.grounding.validation.passed)
            .map((c) => ({ ...c, grounding: toPublicGrounding(c.grounding) })),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to refresh opportunities";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
