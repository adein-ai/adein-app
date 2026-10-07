import { getRequestUser } from "@/lib/auth-server";
import { requireEntitlement } from "@/lib/billing/entitlements";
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

    // No ownership step: the audit reads public pages only, obeys robots.txt for
    // ClerAEOBot, same host, 4 requests at a time (lib/net/site-access.ts).
    const audit = await runGeoAudit(workspace.workspaceId);
    return NextResponse.json({ audit });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Audit failed";
    if (message === "robots_unreachable") {
      return NextResponse.json(
        { error: "robots_unreachable", message: "Your robots.txt didn't respond (server error or timeout), so we paused reading your site to be safe. Try again shortly." },
        { status: 503 }
      );
    }
    if (message === "robots_blocked") {
      return NextResponse.json(
        {
          error: "robots_blocked",
          message:
            "Your robots.txt blocks ClerAEOBot, so we can't read your site. Allow ClerAEOBot (or remove the block for all bots) and run the audit again.",
        },
        { status: 403 }
      );
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
