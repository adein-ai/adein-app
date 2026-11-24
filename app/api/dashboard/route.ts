import { getRequestUser } from "@/lib/auth-server";
import { loadDashboardPayload } from "@/lib/scan-store";
import { parsePeriodRange } from "@/lib/period-range";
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
    windowDaysRaw === 30 || windowDaysRaw === 60 || windowDaysRaw === 90 ? windowDaysRaw : 7;
  // v3 Period menu: `period=7|30|60|90` days ending now, or `from`/`to` (YYYY-MM-DD) for a custom
  // range. Absent or invalid means the plan window, exactly as before.
  const range = parsePeriodRange(searchParams, new Date());

  if (!workspaceSlug) {
    return NextResponse.json(
      { error: "workspaceSlug is required" },
      { status: 400 }
    );
  }

  let payload;
  try {
    payload = await loadDashboardPayload(workspaceSlug, user.id, windowDays, range ?? undefined);
  } catch (error) {
    // Keep the client response generic, but retain the actual cause in the deployment logs.
    // This endpoint is the aggregation boundary for the dashboard and otherwise turns every
    // data/configuration error into an indistinguishable 503.
    console.error(
      "[api/dashboard] Failed to load dashboard payload",
      error instanceof Error ? error.message : String(error)
    );
    return NextResponse.json(
      { error: "Dashboard temporarily unavailable" },
      { status: 503 }
    );
  }
  if (!payload) {
    return NextResponse.json({ error: "Dashboard not found" }, { status: 404 });
  }

  return NextResponse.json(payload);
}
