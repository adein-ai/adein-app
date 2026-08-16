import type { PromptResult, ScoreBreakdown, Sentiment } from "./types";
import { normalizeCompetitorName } from "./brand";
import { getTrackedPlatforms } from "./platforms";
import { mergePlatformSamples, promptResultsToSamples } from "./visibility/adapters";
import { aggregateVisibility } from "./visibility/aggregator";
import { SCORE_VERSION_V2, type TrackedPlatformId } from "./visibility/constants";
import { activeScoreVersion } from "./visibility/config";

function dominantSentiment(results: PromptResult[]): string {
  const counts: Record<string, number> = {};
  for (const r of results) {
    if (!r.mentioned) continue;
    counts[r.sentiment] = (counts[r.sentiment] ?? 0) + 1;
  }
  const entries = Object.entries(counts);
  if (entries.length === 0) return "not mentioned";
  entries.sort((a, b) => b[1] - a[1]);
  return entries[0][0];
}

/**
 * Per-prompt score, 0-100 (UI_Fixes B2, smoother than the old 0/50/100·harmonic).
 * Blend: being mentioned earns a 45-point base; rank adds up to 35
 * (35/position, #1=35, #2=17.5, unknown rank a conservative 10);
 * sentiment adds 20 (positive) / 10 (neutral) / 0 (negative).
 * Examples: #1 positive=100 · #1 neutral=90 · #2 neutral=73 · unranked
 * neutral=65 · #1 negative=80 · not mentioned=0.
 */
export function computePromptScore(result: PromptResult): number {
  if (!result.mentioned) return 0;
  const positionTerm =
    result.position !== null && result.position > 0
      ? 35 / result.position
      : 10;
  const sentimentTerm =
    result.sentiment === "positive" ? 20 : result.sentiment === "negative" ? 0 : 10;
  return Math.min(100, Math.round(45 + positionTerm + sentimentTerm));
}

export function aggregateCompetitors(
  results: PromptResult[],
  brandName: string
): { name: string; count: number }[] {
  const brandLower = brandName.toLowerCase();
  const map = new Map<string, number>();

  for (const r of results) {
    for (const raw of r.competitors) {
      const name = normalizeCompetitorName(raw);
      if (!name || name.toLowerCase() === brandLower) continue;
      const key = name.toLowerCase();
      map.set(key, (map.get(key) ?? 0) + 1);
    }
  }

  return [...map.entries()]
    .map(([key, count]) => ({
      name:
        results
          .flatMap((r) => r.competitors)
          .find((c) => normalizeCompetitorName(c).toLowerCase() === key) ?? key,
      count,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
    .map(({ name, count }) => ({ name: normalizeCompetitorName(name), count }));
}

export function computeScoreFromSamples(
  platformResults: Array<{ platform: string; promptResults: PromptResult[] }>,
  sampledAt: string,
  aliases: string[] = [],
  trackedPlatforms?: TrackedPlatformId[]
): ScoreBreakdown {
  const samples = mergePlatformSamples(platformResults, sampledAt, aliases);
  const aggregate = aggregateVisibility(samples, {
    windowDays: 7,
    trackedPlatforms: trackedPlatforms ?? getTrackedPlatforms(),
  });

  const mentioned = samples.filter((s) => s.brandMentioned && !s.indeterminate);
  const positions = mentioned
    .map((s) => s.position)
    .filter((p): p is number => p !== null);
  const avgPosition =
    positions.length > 0
      ? positions.reduce((a, b) => a + b, 0) / positions.length
      : null;

  const score = aggregate.score ?? 0;
  const mentionRateFraction = aggregate.components.mentionRate / 100;

  return {
    mentionRate: mentionRateFraction,
    mentionPoints: Math.round(aggregate.components.mentionRate * 0.5),
    avgPosition,
    positionPoints: Math.round(aggregate.components.positionQuality * 0.3),
    positionQuality: aggregate.components.positionQuality,
    sentimentLabel: dominantSentiment(
      platformResults.flatMap((row) => row.promptResults)
    ),
    sentimentPoints: 0,
    coveragePoints: Math.round(aggregate.components.llmCoverage * 0.2),
    llmCoverage: aggregate.components.llmCoverage,
    totalScore: score,
    scoreVersion: aggregate.scoreVersion,
  };
}

export function computeScore(
  results: PromptResult[],
  platform = "chatgpt",
  sampledAt?: string
): ScoreBreakdown {
  const now = sampledAt ?? new Date().toISOString();
  // A single-platform score must use a single-platform coverage denominator —
  // scoring one engine against the full wired roster stored a value 10 points
  // below what the dashboard recomputes live, so every delta read +10 forever.
  return computeScoreFromSamples(
    [{ platform, promptResults: results }],
    now,
    [],
    [platform as TrackedPlatformId]
  );
}

export function computeScoreAcrossPlatforms(
  platformResults: Array<{ platform: string; promptResults: PromptResult[] }>,
  aliases: string[] = [],
  sampledAt?: string
): ScoreBreakdown {
  return computeScoreFromSamples(
    platformResults,
    sampledAt ?? new Date().toISOString(),
    aliases
  );
}

export function buildWhyThisScore(breakdown: ScoreBreakdown): string[] {
  const mentionPct = Math.round(breakdown.mentionRate * 100);
  const lines: string[] = [];

  if (breakdown.scoreVersion === SCORE_VERSION_V2) {
    lines.push(
      `Mention rate contributed ${breakdown.mentionPoints}/50 points (${mentionPct}% of eligible responses mentioned your brand).`
    );
    lines.push(
      breakdown.avgPosition !== null
        ? `Position quality contributed ${breakdown.positionPoints}/30 points (harmonic mean, avg position #${breakdown.avgPosition.toFixed(1)} when mentioned).`
        : `Position quality contributed 0/30 points (brand was not ranked in lists).`
    );
    lines.push(
      `LLM coverage contributed ${breakdown.coveragePoints}/20 points (${Math.round(breakdown.llmCoverage ?? 0)}% of tracked LLMs).`
    );
    return lines;
  }

  lines.push(
    `Mention rate contributed ${breakdown.mentionPoints}/40 points (${mentionPct}% of prompts mentioned your brand).`
  );
  lines.push(
    breakdown.avgPosition !== null
      ? `Average rank position contributed ${breakdown.positionPoints}/30 points (avg position #${breakdown.avgPosition.toFixed(1)} when mentioned).`
      : `Rank position contributed 0/30 points (brand was not ranked in lists).`
  );
  lines.push(
    `Sentiment contributed ${breakdown.sentimentPoints}/30 points (mostly ${breakdown.sentimentLabel} when mentioned).`
  );
  lines.push(
    `Topic coverage contributed ${breakdown.coveragePoints}/10 points across discovery-style questions.`
  );
  return lines;
}

export function promptResultsToVisibilitySamples(
  results: PromptResult[],
  platform: string,
  sampledAt: string,
  aliases: string[] = []
) {
  return promptResultsToSamples(results, platform, sampledAt, aliases);
}

export { activeScoreVersion };
