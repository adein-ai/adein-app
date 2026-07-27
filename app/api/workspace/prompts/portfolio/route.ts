import { getRequestUser } from "@/lib/auth-server";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { buildPromptPortfolio } from "@/lib/prompt-portfolio";
import { NextResponse } from "next/server";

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

    const portfolio = await buildPromptPortfolio(workspace.workspaceId);
    if (!portfolio) {
      return NextResponse.json({ error: "Storage unavailable" }, { status: 503 });
    }

    return NextResponse.json({ portfolio });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load prompt portfolio";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
