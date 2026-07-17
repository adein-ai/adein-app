import { getRequestUser } from "@/lib/auth-server";
import { transitionStatus } from "@/lib/opportunities/store";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { NextResponse } from "next/server";

const ACTIONS = new Set(["viewed", "in_progress", "fixed", "dismissed"]);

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

    const body = (await request.json()) as { id?: string; action?: string };
    const id = String(body.id ?? "").trim();
    const action = String(body.action ?? "").trim();
    if (!id || !ACTIONS.has(action)) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const result = await transitionStatus(
      workspace.workspaceId,
      id,
      action as "viewed" | "in_progress" | "fixed" | "dismissed"
    );
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to update status";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
