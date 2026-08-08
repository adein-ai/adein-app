import { getRequestUser } from "@/lib/auth-server";
import { requireEntitlement } from "@/lib/billing/entitlements";
import { refreshOpportunities } from "@/lib/opportunities/refresh";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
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

    const result = await refreshOpportunities(workspace.workspaceId);
    return NextResponse.json({
      ok: true,
      storageAvailable: result.storageAvailable,
      detected: result.candidates.length,
      inserted: result.inserted,
      refreshed: result.refreshed,
      notes: result.notes,
      // In-memory fallback so the panel can render pre-migration.
      candidates: result.storageAvailable ? [] : result.candidates,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to refresh opportunities";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
