import { eligibleInWindow, type TrackedCompetitor } from "@/lib/competitor-analysis";
import { getTrackedPlatforms } from "@/lib/platforms";
import {
  aggregateByPlatform,
  aggregateVisibility,
  aggregateVisibilityForEntity,
} from "@/lib/visibility/aggregator";
import type { VisibilitySampleInput } from "@/lib/visibility/types";
import { coveringWindowDays } from "@/lib/visibility/v3/reporting-scope";

// AI Insights tab, pure rollups of existing sample data. $0, no LLM.
// Locked deep-dive rules: weakness gap ≥15 · prompt ranking needs ≥5 prompts
// with ≥14 days each · visibility always computed via the aggregator (13.1).

export const INSIGHT_VERSION = "insights_v1";
const WEAKNESS_GAP_THRESHOLD = 15;
const RANKING_MIN_PROMPTS = 5;
const RANKING_MIN_DAYS = 14;

export interface Trend {
  previousValue: number | null;
  currentValue: number | null;
  changePercentage: number | null;
  direction: "up" | "down" | "flat" | null;
}

function trendOf(current: number | null, previous: number | null): Trend {
  if (current === null || previous === null || previous === 0) {
    return { previousValue: previous, currentValue: current, changePercentage: null, direction: null };
  }
  const change = Math.round(((current - previous) / previous) * 1000) / 10;
  return {
    previousValue: previous,
    currentValue: current,
    changePercentage: change,
    direction: Math.abs(change) < 2 ? "flat" : change > 0 ? "up" : "down",
  };
}

function shiftDays(now: Date, days: number): Date {
  const d = new Date(now);
  d.setUTCDate(d.getUTCDate() - days);
  return d;
}

/** Legacy workspaces: the last `days` and the `days` before them, as explicit cohorts. */
export function rollingCohorts(
  samples: VisibilitySampleInput[],
  days: number,
  now: Date
): { current: VisibilitySampleInput[]; previous: VisibilitySampleInput[] } {
  const start = shiftDays(now, days).getTime();
  const previousStart = shiftDays(now, days * 2).getTime();
  const current: VisibilitySampleInput[] = [];
  const previous: VisibilitySampleInput[] = [];
  for (const sample of samples) {
    const ts = new Date(sample.sampledAt).getTime();
    if (Number.isNaN(ts) || ts > now.getTime()) continue;
    if (ts >= start) current.push(sample);
    else if (ts >= previousStart) previous.push(sample);
  }
  return { current, previous };
}

export interface LlmRankingEntry {
  platform: string;
  score: number;
  sampleCount: number;
}

export interface LlmRanking {
  unlocked: boolean;
  requirement: string | null;
  entries: LlmRankingEntry[];
  best: string | null;
  weakest: string | null;
  largestGap: number | null;
  insightCopy: string;
  confidence: string;
}

export function buildLlmRanking(
  samples: VisibilitySampleInput[],
  windowDays = 30,
  now: Date = new Date()
): LlmRanking {
  const eligible = eligibleInWindow(samples, windowDays, now);
  const platforms = [...new Set(eligible.map((s) => s.platform))];
  const entries: LlmRankingEntry[] = platforms
    .map((platform) => ({
      platform,
      score:
        aggregateByPlatform(samples, platform, {
          windowDays,
          now,
          allowSliceScore: true,
          trackedPlatforms: getTrackedPlatforms(),
        }).score ?? -1,
      sampleCount: eligible.filter((s) => s.platform === platform).length,
    }))
    .filter((e) => e.score >= 0 && e.sampleCount >= 4)
    .sort((a, b) => b.score - a.score)
    .map((e) => ({ ...e, score: Math.round(e.score) }));

  if (entries.length < 2) {
    return {
      unlocked: false,
      requirement: "Collect data on at least 2 AI platforms to unlock the LLM ranking.",
      entries: [],
      best: null,
      weakest: null,
      largestGap: null,
      insightCopy: "",
      confidence: "",
    };
  }

  const best = entries[0];
  const weakest = entries[entries.length - 1];
  return {
    unlocked: true,
    requirement: null,
    entries,
    best: best.platform,
    weakest: weakest.platform,
    largestGap: best.score - weakest.score,
    insightCopy:
      "Your weakest LLM shows highest lift potential, IF this LLM matters to your audience.",
    confidence: `${eligible.length} samples, ${entries.length} platforms`,
  };
}

export interface CompetitorWeaknessRow {
  competitor: string;
  weakestLlm: string;
  score: number;
  gapVsBest: number;
  gapPct: number;
  yourScoreSameLlm: number | null;
  potentialGain: "High" | "Medium" | "Low";
}

export interface CompetitorWeakness {
  unlocked: boolean;
  requirement: string | null;
  rows: CompetitorWeaknessRow[];
  emptyMessage: string | null;
  trustCopy: string;
  confidence: string;
}

export function buildCompetitorWeakness(
  samples: VisibilitySampleInput[],
  trackedCompetitors: TrackedCompetitor[],
  windowDays = 30,
  now: Date = new Date()
): CompetitorWeakness {
  const trustCopy = "Data based on public LLM answers to your tracked prompts.";
  const eligible = eligibleInWindow(samples, windowDays, now);
  const platforms = [...new Set(eligible.map((s) => s.platform))];

  if (trackedCompetitors.length === 0 || platforms.length < 2) {
    return {
      unlocked: false,
      requirement:
        trackedCompetitors.length === 0
          ? "Track at least one competitor to unlock the weakness radar."
          : "Collect data on at least 2 AI platforms to unlock the weakness radar.",
      rows: [],
      emptyMessage: null,
      trustCopy,
      confidence: "",
    };
  }

  const rows: CompetitorWeaknessRow[] = [];
  for (const competitor of trackedCompetitors) {
    const cells = platforms
      .map((platform) => {
        const platformSamples = samples.filter((s) => s.platform === platform);
        const score = aggregateVisibilityForEntity(platformSamples, competitor.name, false, {
          windowDays,
          now,
          allowSliceScore: true,
          trackedPlatforms: getTrackedPlatforms(),
        }).score;
        return { platform, score: score ?? null };
      })
      .filter((c): c is { platform: string; score: number } => c.score !== null);
    if (cells.length < 2) continue;

    const best = Math.max(...cells.map((c) => c.score));
    const worst = cells.reduce((min, c) => (c.score < min.score ? c : min), cells[0]);
    const gap = Math.round(best - worst.score);
    if (gap < WEAKNESS_GAP_THRESHOLD) continue;

    const yourScore = aggregateByPlatform(samples, worst.platform, {
      windowDays,
      now,
      allowSliceScore: true,
      trackedPlatforms: getTrackedPlatforms(),
    }).score;

    rows.push({
      competitor: competitor.name,
      weakestLlm: worst.platform,
      score: Math.round(worst.score),
      gapVsBest: gap,
      gapPct: Math.round((gap / Math.max(1, best)) * 100),
      yourScoreSameLlm: yourScore === null ? null : Math.round(yourScore),
      potentialGain:
        yourScore !== null && yourScore > worst.score + 20
          ? "High"
          : yourScore !== null && yourScore > worst.score
            ? "Medium"
            : "Low",
    });
  }

  return {
    unlocked: true,
    requirement: null,
    rows: rows.sort((a, b) => b.gapVsBest - a.gapVsBest),
    emptyMessage:
      rows.length === 0
        ? "No clear weaknesses found among tracked competitors this period."
        : null,
    trustCopy,
    confidence: `${eligible.length} samples, ${trackedCompetitors.length} competitors, ${platforms.length} platforms`,
  };
}

export interface PromptRankEntry {
  prompt: string;
  score: number;
  trend: Trend;
}

export interface PromptRanking {
  unlocked: boolean;
  requirement: string | null;
  progress: { current: number; needed: number };
  top: PromptRankEntry[];
  bottom: PromptRankEntry[];
  fastestImproving: PromptRankEntry | null;
  fastestDeclining: PromptRankEntry | null;
  confidence: string;
}

export function buildPromptRanking(
  samples: VisibilitySampleInput[],
  windowDays = 7,
  now: Date = new Date(),
  /** Reporting-scope cohorts. When given, each prompt is scored on these instead of rolling windows;
   *  `samples` then only decides the 14-day warm-up. */
  cohort?: { current: VisibilitySampleInput[]; previous: VisibilitySampleInput[] }
): PromptRanking {
  // Eligibility: prompt first seen ≥14 days ago (warm-up exclusion).
  const firstSeen = new Map<string, number>();
  const labels = new Map<string, string>();
  for (const sample of samples) {
    const key = sample.prompt.trim().toLowerCase();
    const ts = new Date(sample.sampledAt).getTime();
    if (!firstSeen.has(key) || ts < (firstSeen.get(key) ?? 0)) firstSeen.set(key, ts);
    if (!labels.has(key)) labels.set(key, sample.prompt.trim());
  }
  const cutoff = shiftDays(now, RANKING_MIN_DAYS).getTime();
  const eligiblePrompts = [...firstSeen.entries()]
    .filter(([, ts]) => ts <= cutoff)
    .map(([key]) => key);

  if (eligiblePrompts.length < RANKING_MIN_PROMPTS) {
    return {
      unlocked: false,
      requirement: `Track ${RANKING_MIN_PROMPTS}+ prompts for at least ${RANKING_MIN_DAYS} days to unlock ranking.`,
      progress: { current: eligiblePrompts.length, needed: RANKING_MIN_PROMPTS },
      top: [],
      bottom: [],
      fastestImproving: null,
      fastestDeclining: null,
      confidence: "",
    };
  }

  const scored: PromptRankEntry[] = eligiblePrompts
    .map((key) => {
      const label = labels.get(key) ?? key;
      const current = cohort
        ? scoreCohortPrompt(cohort.current, label, now)
        : aggregateVisibility(samples, {
            windowDays,
            now,
            allowSliceScore: true,
            filters: { prompt: label },
            trackedPlatforms: getTrackedPlatforms(),
          }).score;
      const previous = cohort
        ? scoreCohortPrompt(cohort.previous, label, now)
        : aggregateVisibility(samples, {
            windowDays,
            now: shiftDays(now, windowDays),
            allowSliceScore: true,
            filters: { prompt: label },
            trackedPlatforms: getTrackedPlatforms(),
          }).score;
      return {
        prompt: label,
        score: current === null ? -1 : Math.round(current),
        trend: trendOf(current, previous),
      };
    })
    .filter((e) => e.score >= 0)
    .sort((a, b) => b.score - a.score);

  const withTrend = scored.filter((e) => e.trend.changePercentage !== null);
  const fastestImproving =
    withTrend.length > 0
      ? [...withTrend].sort(
          (a, b) => (b.trend.changePercentage ?? 0) - (a.trend.changePercentage ?? 0)
        )[0]
      : null;
  const fastestDeclining =
    withTrend.length > 0
      ? [...withTrend].sort(
          (a, b) => (a.trend.changePercentage ?? 0) - (b.trend.changePercentage ?? 0)
        )[0]
      : null;

  return {
    unlocked: true,
    requirement: null,
    progress: { current: eligiblePrompts.length, needed: RANKING_MIN_PROMPTS },
    top: scored.slice(0, 3),
    bottom: scored.slice(-3).reverse(),
    fastestImproving:
      fastestImproving && (fastestImproving.trend.changePercentage ?? 0) > 0
        ? fastestImproving
        : null,
    fastestDeclining:
      fastestDeclining && (fastestDeclining.trend.changePercentage ?? 0) < 0
        ? fastestDeclining
        : null,
    confidence: cohort
      ? `${scored.length} prompts ranked in this reporting period`
      : `${scored.length} prompts ranked over ${windowDays} days`,
  };
}

function scoreCohortPrompt(cohort: VisibilitySampleInput[], label: string, now: Date): number | null {
  if (cohort.length === 0) return null;
  return aggregateVisibility(cohort, {
    windowDays: coveringWindowDays(cohort, now),
    now,
    allowSliceScore: true,
    filters: { prompt: label },
    trackedPlatforms: getTrackedPlatforms(),
  }).score;
}

export interface PresenceScore {
  score: number | null;
  trend: Trend;
  components: { visibility: number | null; sov: number | null; coverage: number | null };
}

/** Visibility over the current cohort, with its change against the previous cohort. */
export function buildPresenceScore(
  current: VisibilitySampleInput[],
  previous: VisibilitySampleInput[],
  sov: number | null,
  now: Date = new Date()
): PresenceScore {
  function compute(cohort: VisibilitySampleInput[]): {
    score: number | null;
    visibility: number | null;
    coverage: number | null;
  } {
    if (cohort.length === 0) return { score: null, visibility: null, coverage: null };
    // The cohort is already scoped; the window only has to reach its oldest answer.
    const aggregate = aggregateVisibility(cohort, {
      windowDays: coveringWindowDays(cohort, now),
      now,
      allowSliceScore: true,
      trackedPlatforms: getTrackedPlatforms(),
    });
    if (aggregate.score === null) return { score: null, visibility: null, coverage: null };
    const coverage =
      aggregate.trackedLlmCount > 0
        ? (aggregate.llmsWithMention / aggregate.trackedLlmCount) * 100
        : 0;
    // One measurement, no blends (founder ruling 2026-09-08): this card's headline is the
    // visibility mention rate itself. The old 0.5×visibility + 0.3×SoV + 0.2×coverage presence
    // blend was removed on 2026-09-14; share of voice and coverage stay separate components.
    const score = aggregate.score;
    return { score, visibility: score, coverage: Math.round(coverage) };
  }

  const figure = compute(current);
  const before = compute(previous);
  return {
    score: figure.score,
    trend: trendOf(figure.score, before.score),
    components: { visibility: figure.visibility, sov, coverage: figure.coverage },
  };
}

export interface WhatChangedEntry {
  label: string;
  direction: "up" | "down";
  detail: string;
}

export function buildWhatChanged(
  presence: PresenceScore,
  llm: LlmRanking,
  prompts: PromptRanking,
  aiVisitsTrendPct: number | null
): WhatChangedEntry[] {
  const entries: WhatChangedEntry[] = [];
  if (presence.trend.direction === "up" || presence.trend.direction === "down") {
    entries.push({
      label: "Visibility",
      direction: presence.trend.direction,
      detail: `${presence.trend.changePercentage}%`,
    });
  }
  if (aiVisitsTrendPct !== null && Math.abs(aiVisitsTrendPct) >= 2) {
    entries.push({
      label: "AI Traffic",
      direction: aiVisitsTrendPct > 0 ? "up" : "down",
      detail: `${Math.round(aiVisitsTrendPct)}%`,
    });
  }
  if (prompts.fastestImproving) {
    entries.push({
      label: `"${prompts.fastestImproving.prompt.slice(0, 40)}"`,
      direction: "up",
      detail: `${prompts.fastestImproving.trend.changePercentage}%`,
    });
  }
  if (prompts.fastestDeclining) {
    entries.push({
      label: `"${prompts.fastestDeclining.prompt.slice(0, 40)}"`,
      direction: "down",
      detail: `${prompts.fastestDeclining.trend.changePercentage}%`,
    });
  }
  return entries.slice(0, 4);
}
