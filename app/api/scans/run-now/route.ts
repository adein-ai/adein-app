import { getRequestUser } from "@/lib/auth-server";
import { requireEntitlement } from "@/lib/billing/entitlements";
import { LlmRequestError } from "@/lib/llm/errors";
import { loadDashboardPayload } from "@/lib/scan-store";
import { runWorkspaceScan } from "@/lib/run-workspace-scan";
import { getWorkspaceScanContextBySlug } from "@/lib/workspace-scan-context";
import { NextResponse } from "next/server";

interface RunNowBody {
  workspaceSlug?: unknown;
}

// Vercel Hobby caps serverless functions at 60s and fails the build above it.
// Raise this back to 300 (run-now) / 120 (refresh) on Pro.
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as RunNowBody;
    const workspaceSlug =
      typeof body.workspaceSlug === "string" ? body.workspaceSlug.trim() : "";
    if (!workspaceSlug) {
      return NextResponse.json(
        { error: "workspaceSlug is required" },
        { status: 400 }
      );
    }

    const context = await getWorkspaceScanContextBySlug(workspaceSlug, user.id);
    if (!context) {
      return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
    }

    const entitlementError = await requireEntitlement(context.workspaceId, "run_scan");
    if (entitlementError) {
      return NextResponse.json(entitlementError, { status: 402 });
    }

    await runWorkspaceScan({
      workspaceId: context.workspaceId,
      source: "run_now",
      context,
    });

    const dashboard = await loadDashboardPayload(workspaceSlug, user.id);
    return NextResponse.json({ ok: true, dashboard });
  } catch (err) {
    if (err instanceof LlmRequestError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }

    const message = err instanceof Error ? err.message : "Failed to run scan";
    let status = 500;
    if (message.includes("API key")) {
      status = message.includes("not configured") ? 503 : 401;
    }
    console.error(JSON.stringify({ event: "run_now_error", message }));
    // Log the detail server-side; never echo raw internal errors to the client.
    const clientMessage =
      status === 503
        ? "Scan service is not configured"
        : status === 401
          ? "Scan service authorization failed"
          : "Failed to run scan";
    return NextResponse.json({ error: clientMessage }, { status });
  }
}
