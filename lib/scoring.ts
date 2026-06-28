import type { PromptResult, ScoreBreakdown, Sentiment } from "./types";
import { normalizeCompetitorName } from "./brand";

const SENTIMENT_SCORE: Record<Sentiment, number> = {
  positive: 30,
  neutral: 20,
  mixed: 15,
  negative: 5,
};

function positionToPoints(position: number | null): number {
  if (position === null) return 0;
  if (position === 1) return 30;
  if (position === 2) return 24;
  if (position === 3) return 18;
  if (position <= 5) return 12;
  return 8;
}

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

export function computePromptScore(result: PromptResult): number {
  if (!result.mentioned) return 0;
  return Math.min(
    100,
    40 + positionToPoints(result.position) + SENTIMENT_SCORE[result.sentiment]
  );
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
      name: results
        .flatMap((r) => r.competitors)
        .find((c) => normalizeCompetitorName(c).toLowerCase() === key) ??
        key,
      count,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
    .map(({ name, count }) => ({ name: normalizeCompetitorName(name), count }));
}

export function computeScore(results: PromptResult[]): ScoreBreakdown {
  const total = results.length || 1;
  const mentioned = results.filter((r) => r.mentioned);
  const mentionRate = mentioned.length / total;
  const mentionPoints = Math.round(mentionRate * 40);

  const positions = mentioned
    .map((r) => r.position)
    .filter((p): p is number => p !== null);
  const avgPosition =
    positions.length > 0
      ? positions.reduce((a, b) => a + b, 0) / positions.length
      : null;

  const positionPoints =
    mentioned.length > 0
      ? Math.round(
          mentioned.reduce((sum, r) => sum + positionToPoints(r.position), 0) /
            mentioned.length
        )
      : 0;

  const sentimentPoints =
    mentioned.length > 0
      ? Math.round(
          mentioned.reduce((sum, r) => sum + SENTIMENT_SCORE[r.sentiment], 0) /
            mentioned.length
        )
      : 0;

  const uniqueTopics = new Set(results.map((r) => r.topic));
  const coveredTopics = new Set(mentioned.map((r) => r.topic));
  const coveragePoints =
    uniqueTopics.size > 0
      ? Math.round((coveredTopics.size / uniqueTopics.size) * 10)
      : 0;

  const totalScore = Math.min(
    100,
    mentionPoints + positionPoints + sentimentPoints + coveragePoints
  );

  return {
    mentionRate,
    mentionPoints,
    avgPosition,
    positionPoints,
    sentimentLabel: dominantSentiment(results),
    sentimentPoints,
    coveragePoints,
    totalScore,
  };
}

export function buildWhyThisScore(breakdown: ScoreBreakdown): string[] {
  const lines: string[] = [];
  lines.push(
    `Mention rate contributed ${breakdown.mentionPoints}/40 points (${Math.round(breakdown.mentionRate * 100)}% of prompts mentioned your brand).`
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
