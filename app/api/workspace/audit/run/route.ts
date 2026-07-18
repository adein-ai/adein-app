import { getRequestUser } from "@/lib/auth-server";
import { requireEntitlement } from "@/lib/billing/entitlements";
import { runGeoAudit } from "@/lib/geo-audit/runner";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { NextResponse } from "next/server";

export const maxDuration = 300;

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

    const entitlementError = await requireEntitlement(workspace.workspaceId, "run_audit");
    if (entitlementError) {
      return NextResponse.json(entitlementError, { status: 402 });
    }

    const audit = await runGeoAudit(workspace.workspaceId);
    return NextResponse.json({ audit });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Audit failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
