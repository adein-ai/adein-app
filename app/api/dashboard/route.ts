import { getRequestUser } from "@/lib/auth-server";
import { loadDashboardPayload } from "@/lib/scan-store";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const workspaceSlug = searchParams.get("workspaceSlug")?.trim() ?? "";

  if (!workspaceSlug) {
    return NextResponse.json(
      { error: "workspaceSlug is required" },
      { status: 400 }
    );
  }

  const payload = await loadDashboardPayload(workspaceSlug, user.id);
  if (!payload) {
    return NextResponse.json({ error: "Dashboard not found" }, { status: 404 });
  }

  return NextResponse.json(payload);
}
