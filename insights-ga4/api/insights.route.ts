import { getRequestUser } from "@/lib/auth-server";
import { buildLeaderboard } from "@/lib/competitor-analysis";
import {
  buildCompetitorWeakness,
  buildLlmRanking,
  buildPresenceScore,
  buildPromptRanking,
  buildWhatChanged,
  INSIGHT_VERSION,
  rollingCohorts,
} from "@/lib/insights";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { loadWorkspaceContext } from "@/lib/workspace-data";
import { NextResponse } from "next/server";

export const maxDuration = 60;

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

    const context = await loadWorkspaceContext(workspace.workspaceId, {
      windowDays: 60, // trends need two 30-day windows
    });
    if (!context) {
      return NextResponse.json({ error: "Brand not configured" }, { status: 404 });
    }

    const now = new Date();
    const { samples, brandName, trackedCompetitors } = context;

    const leaderboard = buildLeaderboard(samples, brandName, trackedCompetitors, 30, now);
    const sov = leaderboard.find((row) => row.isYou)?.sov ?? null;

    const llmRanking = buildLlmRanking(samples, 30, now);
    const weakness = buildCompetitorWeakness(samples, trackedCompetitors, 30, now);
    const promptRanking = buildPromptRanking(samples, 7, now);
    const presenceCohorts = rollingCohorts(samples, 30, now);
    const presence = buildPresenceScore(presenceCohorts.current, presenceCohorts.previous, sov, now);

    const biggestOpportunity =
      weakness.rows[0] ??
      (llmRanking.weakest
        ? { competitor: null, weakestLlm: llmRanking.weakest }
        : null);

    return NextResponse.json({
      insightVersion: INSIGHT_VERSION,
      generatedAt: now.toISOString(),
      sampleCount: samples.length,
      presence,
      summary: {
        visibilityState:
          presence.trend.direction === "up"
            ? "Improving"
            : presence.trend.direction === "down"
              ? "Declining"
              : "Stable",
        biggestOpportunity: biggestOpportunity
          ? `Improve visibility on ${biggestOpportunity.weakestLlm}${
              "competitor" in biggestOpportunity && biggestOpportunity.competitor
                ? ` — ${biggestOpportunity.competitor} is weakest there.`
                : "."
            }`
          : null,
        strongestArea: llmRanking.best,
        fastestGrowingPrompt: promptRanking.fastestImproving?.prompt ?? null,
      },
      whatChanged: buildWhatChanged(presence, llmRanking, promptRanking, null),
      llmRanking,
      weakness,
      promptRanking,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load insights";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
