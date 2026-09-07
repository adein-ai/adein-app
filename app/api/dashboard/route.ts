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
  const windowDaysRaw = Number(searchParams.get("windowDays") ?? "7");
  const windowDays =
    windowDaysRaw === 30 || windowDaysRaw === 90 ? windowDaysRaw : 7;

  if (!workspaceSlug) {
    return NextResponse.json(
      { error: "workspaceSlug is required" },
      { status: 400 }
    );
  }

  let payload;
  try { payload = await loadDashboardPayload(workspaceSlug, user.id, windowDays); }
  catch { return NextResponse.json({ error: "Dashboard temporarily unavailable" }, { status: 503 }); }
  if (!payload) {
    return NextResponse.json({ error: "Dashboard not found" }, { status: 404 });
  }

  return NextResponse.json(payload);
}
