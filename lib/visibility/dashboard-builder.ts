import { normalizeCompetitorName } from "@/lib/brand";
import { sovPct } from "@/lib/competitor-analysis";
import {
  aggregateByPlatform,
  aggregateByTopic,
  aggregateVisibility,
  aggregateVisibilityForEntity,
  hasMatrixData,
} from "./aggregator";
import {
  COMPETITOR_COLD_START_DAYS,
  MATRIX_MIN_DAYS,
  SCORE_VERSION_V2,
} from "./constants";
import { formatDeltaDisplay } from "./confidence";
import {
  competitorDaysOfData,
  competitorMentionedInSample,
  competitorPositionInSample,
  isCompetitorColdStart,
} from "./parser";
import { meanOf as meanPosition, rateOf, weightedByClass } from "./prompt-class";
import type {
  VisibilityAggregateResult,
  VisibilitySampleInput,
} from "./types";
import { getTrackedPlatforms } from "@/lib/platforms";
import { getEnabledScanPlatforms, getActivePlatformLabels } from "@/lib/platforms";

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function topicId(topic: string): string {
  return topic.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

export interface BuiltRankingRow {
  rank: number;
  name: string;
  initials: string;
  color: string;
  /** Index into the dashboard's series palette, so the UI can read a CSS
   *  custom property instead of trusting the stored hex. */
  colorIndex: number;
  mentions: number;
  position: number;
  change: number | null;
  /** null when the row has no scoreable data — never render it as a zero. */
  visibility: number | null;
  /** Share of analysed answers naming this brand first, 0..100, blended by prompt class. */
  firstMentionShare: number | null;
  sov?: number | null;
  isYou?: boolean;
  /** True until requiredDays of data exist, value shown, flagged as early. */
  insufficientData?: boolean;
  dataDays?: number;
  requiredDays?: number;
}

export interface BuiltTopicRow {
  id: string;
  name: string;
  prompts: number;
  /** null when the topic's answers are all indeterminate: not measured yet, never a zero. */
  score: number | null;
  needsAttention: boolean;
}

type PlatformList = Array<string>;

function sliceOptions(windowDays: number, platforms: PlatformList, now?: Date) {
  return {
    windowDays,
    trackedPlatforms: platforms,
    allowSliceScore: true as const,
    now,
  };
}

/**
 * Optional roster + clock on every builder: the v3 read model scores against
 * the workspace's ENTITLED engines (expected observations, never "engines that
 * ran") and rebuilds previous-window figures with a shifted `now`. Defaults
 * keep the legacy wired-engine roster and the wall clock.
 */
export function buildVisibilityHeadline(
  samples: VisibilitySampleInput[],
  windowDays = 7,
  trackedPlatforms?: PlatformList,
  now?: Date
): VisibilityAggregateResult {
  return aggregateVisibility(samples, {
    windowDays,
    trackedPlatforms: trackedPlatforms ?? getTrackedPlatforms(),
    now,
  });
}

export function buildRankingFromSamples(input: {
  brandName: string;
  samples: VisibilitySampleInput[];
  competitors: { name: string; count: number }[];
  windowDays?: number;
  trackedPlatforms?: PlatformList;
  now?: Date;
}): BuiltRankingRow[] {
  // Visibility here is the same quantity as the headline: each prompt class's share of analysed
  // answers that name the entity, blended 80 / 10 / 10 (2026-09-29). Average position is blended
  // the same way.
  const eligible = input.samples.filter((s) => !s.indeterminate);
  const visibilityOf = (named: (s: VisibilitySampleInput) => boolean): number | null => {
    const value = weightedByClass(eligible, (s) => s.promptClass, (group) => rateOf(group, named)).value;
    return value === null ? null : Math.round(value * 100) / 100;
  };
  const positionOf = (positionIn: (s: VisibilitySampleInput) => number | null): number => {
    const value = weightedByClass(eligible, (s) => s.promptClass, (group) => meanPosition(group.map(positionIn))).value;
    return value === null ? 0 : Math.round(value * 10) / 10;
  };
  // First mention: named first in the answer, over every analysed answer (absences count), blended
  // by prompt class like Visibility. Replaces average position in the ranking table (2026-09-29).
  const firstMentionOf = (positionIn: (s: VisibilitySampleInput) => number | null): number | null => {
    const value = weightedByClass(eligible, (s) => s.promptClass, (group) => rateOf(group, (s) => positionIn(s) === 1)).value;
    return value === null ? null : Math.round(value * 100) / 100;
  };

  const brandMentions = input.samples.filter(
    (s) => s.brandMentioned && !s.indeterminate
  ).length;

  // Count competitor mentions from the SAME sample window the brand is scored
  // on. Using the latest scan's stored counts instead made this card disagree
  // with the Competitors page as soon as a second scan landed in the window.
  const competitorMentionCounts = input.competitors.map(
    (item) =>
      input.samples.filter(
        (s) => !s.indeterminate && competitorMentionedInSample(s, item.name)
      ).length
  );

  const totalMentions =
    brandMentions + competitorMentionCounts.reduce((sum, n) => sum + n, 0);
  // Single source of truth for the SoV formula (shared with the leaderboard).
  const sovOf = (mentions: number): number | null =>
    sovPct(mentions, totalMentions);


  // Palette slot 0 is always the brand, competitors take 1..n in list order,
  // so this surface and the stored ranking rows agree on colour.
  const brandRow: BuiltRankingRow = {
    rank: 1,
    name: input.brandName,
    initials: initials(input.brandName) || "ME",
    color: "#138A7E",
    colorIndex: 0,
    mentions: brandMentions,
    position: positionOf((s) => (s.brandMentioned ? s.position : null)),
    change: null,
    visibility: visibilityOf((s) => s.brandMentioned),
    firstMentionShare: firstMentionOf((s) => (s.brandMentioned ? s.position : null)),
    sov: sovOf(brandMentions),
    isYou: true,
  };

  const competitorRows: BuiltRankingRow[] = input.competitors.map((item, index) => {
    // Show the figure with a "day N of M" marker instead of blanking the row —
    // see the same reasoning in lib/competitor-analysis.ts.
    const dataDays = competitorDaysOfData(input.samples, item.name);
    const insufficient = dataDays < COMPETITOR_COLD_START_DAYS;


    return {
      rank: 0,
      name: normalizeCompetitorName(item.name),
      initials: initials(item.name) || "CP",
      color: "#79BBB2",
      colorIndex: index + 1,
      mentions: competitorMentionCounts[index],
      position: positionOf((s) =>
        competitorMentionedInSample(s, item.name) ? competitorPositionInSample(s, item.name) : null
      ),
      change: null,
      // A competitor we could not score is unknown, not a zero — a fabricated
      // 0.0% drags it into the quadrant's Laggers corner it never earned.
      visibility: visibilityOf((s) => competitorMentionedInSample(s, item.name)),
      firstMentionShare: firstMentionOf((s) =>
        competitorMentionedInSample(s, item.name) ? competitorPositionInSample(s, item.name) : null
      ),
      sov: sovOf(competitorMentionCounts[index]),
      insufficientData: insufficient,
      dataDays,
      requiredDays: COMPETITOR_COLD_START_DAYS,
    };
  });

  // Unscored rows sort last instead of tying with a genuine zero.
  const byVisibility = (a: BuiltRankingRow, b: BuiltRankingRow) =>
    (b.visibility ?? -1) - (a.visibility ?? -1);

  const topCompetitors = [...competitorRows].sort(byVisibility).slice(0, 4);

  return [...topCompetitors, brandRow]
    .sort(byVisibility)
    .map((item, index) => ({ ...item, rank: index + 1 }));
}

export function buildTopicsFromSamples(
  samples: VisibilitySampleInput[],
  windowDays = 7,
  trackedPlatforms?: PlatformList,
  now?: Date
): BuiltTopicRow[] {
  const topics = new Set(samples.map((s) => s.topic.trim() || "General"));
  const tracked = trackedPlatforms ?? getTrackedPlatforms();

  return [...topics]
    .map((name) => {
      const aggregate = aggregateByTopic(samples, name, sliceOptions(windowDays, tracked, now));
      const promptCount = new Set(
        samples.filter((s) => (s.topic.trim() || "General") === name).map((s) => s.prompt)
      ).size;
      // A topic whose answers are all indeterminate has no score. Coercing that null to 0 printed
      // a fabricated zero, flagged the topic as "needs attention" and fed the recommendation
      // detectors a gap that does not exist (R4-U3). Null stays null all the way to the card.
      const score = aggregate.score;
      return {
        id: topicId(name),
        name,
        prompts: promptCount,
        score: score === null ? null : Math.round(score),
        needsAttention: score !== null && score < 50,
      };
    })
    // Unscored topics sort last instead of tying with a genuine zero.
    .sort((a, b) => b.prompts - a.prompts || (b.score ?? -1) - (a.score ?? -1))
    .slice(0, 5);
}

export function buildMatrixValues(input: {
  brandName: string;
  samples: VisibilitySampleInput[];
  competitors: { name: string; count: number }[];
  windowDays?: number;
  /** Column order; defaults to the wired legacy engines. */
  platforms?: PlatformList;
  now?: Date;
}): {
  brands: Array<{ name: string; initials: string; color: string; isYou?: boolean }>;
  values: Array<Array<number | null>>;
} {
  const windowDays = input.windowDays ?? 7;
  const platforms: PlatformList = input.platforms ?? getEnabledScanPlatforms();
  const slice = sliceOptions(windowDays, platforms, input.now);

  const entities = [
    { name: input.brandName, isYou: true, color: "#138A7E" },
    ...input.competitors.slice(0, 4).map((c) => ({
      name: normalizeCompetitorName(c.name),
      isYou: false,
      color: "#79BBB2",
    })),
  ];

  const values = entities.map((entity) =>
    platforms.map((platform) => {
      const platformSamples = input.samples.filter((s) => s.platform === platform);
      const eligibleCount = platformSamples.filter((s) => !s.indeterminate).length;
      if (eligibleCount === 0) return null;

      // Both branches must score against a single-engine roster: the brand's
      // platform filter forces trackedLlmCount = 1, and without the explicit
      // override the competitor branch kept the full wired roster (2), which
      // deflated every competitor cell by the coverage weight on equal data.
      const aggregate = entity.isYou
        ? aggregateByPlatform(input.samples, platform, slice)
        : aggregateVisibilityForEntity(platformSamples, entity.name, false, {
            ...slice,
            trackedPlatforms: [platform],
          });
      if (aggregate.score === null) return null;
      return Math.round(aggregate.score);
    })
  );

  return {
    brands: entities.map((e) => ({
      name: e.name,
      initials: initials(e.name) || (e.isYou ? "ME" : "CP"),
      color: e.color,
      isYou: e.isYou,
    })),
    values,
  };
}

export function buildPlatformScoresFromSamples(
  samples: VisibilitySampleInput[],
  previousScores: Record<string, number>,
  windowDays = 7,
  platformList?: PlatformList,
  now?: Date
): Record<
  string,
  {
    score: number | null;
    mentionRate: number;
    avgPosition: number | null;
    promptCount: number;
    delta: number;
    hasData: boolean;
    /** false when there is no previous-window score: a 0 delta then means "no prior window", not "steady". */
    hasPrevious: boolean;
  }
> {
  const platforms: PlatformList = platformList ?? getEnabledScanPlatforms();
  const slice = sliceOptions(windowDays, platforms, now);
  // hasData is stated on every entry, so an absent flag can never be read as
  // "the engine ran" and rendered as a zero.
  const output: Record<
    string,
    {
      score: number | null;
      mentionRate: number;
      avgPosition: number | null;
      promptCount: number;
      delta: number;
      hasData: boolean;
      hasPrevious: boolean;
    }
  > = {};

  for (const platform of platforms) {
    const platformSamples = samples.filter(
      (s) => s.platform === platform && !s.indeterminate
    );
    if (platformSamples.length === 0) {
      output[platform] = {
        score: null,
        mentionRate: 0,
        avgPosition: null,
        promptCount: 0,
        delta: 0,
        hasData: false,
        hasPrevious: false,
      };
      continue;
    }

    const aggregate = aggregateByPlatform(samples, platform, slice);
    // Blended 80 / 10 / 10 by prompt class, like the headline.
    const avgPosition = weightedByClass(platformSamples, (s) => s.promptClass, (group) =>
      meanPosition(group.map((s) => (s.brandMentioned ? s.position : null)))
    ).value;
    // The engine ran, but its slice can still be unscoreable — keep that null
    // rather than reporting a zero it never earned.
    //
    // The engine tile prints a mention rate, the same definition as the headline. It used to
    // print the 0.5/0.3/0.2 composite, so a tile reading 61 sat beside a headline reading 42
    // with both labelled visibility.
    const score = aggregate.score === null ? null : aggregate.components.mentionRate;
    const previous = previousScores[platform];

    output[platform] = {
      score,
      mentionRate: aggregate.components.mentionRate / 100,
      avgPosition,
      promptCount: new Set(platformSamples.map((s) => s.prompt)).size,
      delta:
        score === null || previous === undefined
          ? 0
          : Number((score - previous).toFixed(2)),
      hasData: true,
      hasPrevious: score !== null && previous !== undefined,
    };
  }

  return output;
}

export function getMatrixPlatformLabels(): string[] {
  return getActivePlatformLabels();
}

export function isMatrixReady(samples: VisibilitySampleInput[]): boolean {
  return hasMatrixData(samples, MATRIX_MIN_DAYS);
}

export function formatScoreDelta(delta: number) {
  return formatDeltaDisplay(delta);
}

export { SCORE_VERSION_V2 };
