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
import { isV3EnabledForWorkspace } from "@/lib/visibility/v3/config";
import { defaultDeps as v3DefaultDeps } from "@/lib/visibility/v3/deps";
import { coveringWindowDays, loadReportingScope } from "@/lib/visibility/v3/reporting-scope";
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

    const useV3 = isV3EnabledForWorkspace(workspace.workspaceId);
    const context = await loadWorkspaceContext(workspace.workspaceId, {
      windowDays: 60, // legacy trends need two 30-day windows
      skipSamples: useV3,
    });
    if (!context) {
      return NextResponse.json({ error: "Brand not configured" }, { status: 404 });
    }

    const now = new Date();
    const { brandName, trackedCompetitors } = context;

    // v3: the reporting scope, the same answers the Overview figure is computed from (newest
    // completed scan on dry-run workspaces, the published period for real customers), compared
    // with the cohort before it. Legacy workspaces keep the last 30 days against the 30 before.
    let current = context.samples;
    let previous: typeof current = [];
    let warmup = context.samples;
    let scope: { mode: string; label: string; start: string | null; end: string | null } | null = null;
    if (useV3) {
      const reporting = await loadReportingScope(workspace.workspaceId, {
        deps: v3DefaultDeps({ now: () => now }),
        now,
      });
      current = reporting.scope.current.samples;
      previous = reporting.scope.previous?.samples ?? [];
      warmup = reporting.loaded.samples;
      scope = {
        mode: reporting.scope.mode,
        label: reporting.scope.label,
        start: reporting.scope.current.start,
        end: reporting.scope.current.end,
      };
    } else {
      ({ current, previous } = rollingCohorts(context.samples, 30, now));
    }
    const cohortWindow = coveringWindowDays(current, now);
    const samples = current;

    const leaderboard = buildLeaderboard(current, brandName, trackedCompetitors, cohortWindow, now);
    const sov = leaderboard.find((row) => row.isYou)?.sov ?? null;

    const llmRanking = buildLlmRanking(current, cohortWindow, now);
    const weakness = buildCompetitorWeakness(current, trackedCompetitors, cohortWindow, now);
    const promptRanking = useV3
      ? buildPromptRanking(warmup, 7, now, { current, previous })
      : buildPromptRanking(warmup, 7, now);
    const presence = buildPresenceScore(current, previous, sov, now);

    const biggestOpportunity =
      weakness.rows[0] ??
      (llmRanking.weakest
        ? { competitor: null, weakestLlm: llmRanking.weakest }
        : null);

    return NextResponse.json({
      insightVersion: INSIGHT_VERSION,
      generatedAt: now.toISOString(),
      sampleCount: samples.length,
      scope,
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
