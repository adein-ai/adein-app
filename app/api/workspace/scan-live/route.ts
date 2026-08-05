import { getRequestUser } from "@/lib/auth-server";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { listScanLiveEvents } from "@/lib/scan-live";
import { NextResponse } from "next/server";

/* Poll target for the live first-scan feed. Auth-scoped to the caller's own
   workspace; returns the answers that have landed so far. */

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
    const events = await listScanLiveEvents(workspace.workspaceId);
    return NextResponse.json({
      events,
      mentionedCount: events.filter((e) => e.mentioned).length,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load scan feed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
