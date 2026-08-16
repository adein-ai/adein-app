import { getRequestUser } from "@/lib/auth-server";
import { requireEntitlement } from "@/lib/billing/entitlements";
import { isDomainVerified } from "@/lib/domain-verification";
import { runGeoAudit } from "@/lib/geo-audit/runner";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { NextResponse } from "next/server";

// Vercel Hobby caps serverless functions at 60s and fails the build above it.
// Raise this back to 300 on Pro.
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

    const entitlementError = await requireEntitlement(workspace.workspaceId, "run_audit");
    if (entitlementError) {
      return NextResponse.json(entitlementError, { status: 402 });
    }

    // SECURITY: the audit fetches the customer's site, so ownership must be
    // proven first — otherwise anyone could aim our crawler at a third party.
    if (!(await isDomainVerified(workspace.workspaceId))) {
      return NextResponse.json(
        {
          error: "domain_not_verified",
          message:
            "Verify that you own this domain before running a site audit. Open Workspace > Brand, add the DNS TXT record or meta tag shown under Domain ownership, then press Verify domain.",
        },
        { status: 403 }
      );
    }

    const audit = await runGeoAudit(workspace.workspaceId);
    return NextResponse.json({ audit });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Audit failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
