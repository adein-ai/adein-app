import { getRequestUser } from "@/lib/auth-server";
import {
  buildGapSignal,
  buildLeaderboard,
  computeMentionTotals,
  detectUntrackedBrands,
} from "@/lib/competitor-analysis";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { loadWorkspaceContext } from "@/lib/workspace-data";
import { NextResponse } from "next/server";

function clampWindowDays(raw: string | null): number {
  const value = Number.parseInt(raw ?? "", 10);
  return value === 30 || value === 90 ? value : 7;
}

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

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json(
        { error: "Supabase service is not configured" },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    const windowDays = clampWindowDays(searchParams.get("windowDays"));

    const context = await loadWorkspaceContext(workspace.workspaceId, {
      windowDays,
    });
    if (!context) {
      return NextResponse.json({ error: "Brand not configured" }, { status: 404 });
    }
    const { brandName, trackedCompetitors, samples } = context;

    const now = new Date();
    return NextResponse.json({
      brandName,
      windowDays,
      leaderboard: buildLeaderboard(
        samples,
        brandName,
        trackedCompetitors,
        windowDays,
        now,
        workspace.workspaceId
      ),
      mentionTotals: computeMentionTotals(samples, brandName, trackedCompetitors, windowDays, now),
      gaps: buildGapSignal(samples, brandName, trackedCompetitors, windowDays, now),
      detected: detectUntrackedBrands(samples, brandName, trackedCompetitors, windowDays, now),
      sampleCount: samples.length,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load competitor analysis";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
