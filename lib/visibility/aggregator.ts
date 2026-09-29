import { SCORE_VERSION_V2 } from "./constants";
import { countDistinctDays, computeConfidence } from "./confidence";
import { activeScoreVersion, resolveTrackedPlatforms } from "./config";
import { competitorMentionedInSample, competitorPositionInSample } from "./parser";
import { emptyBreakdown, rateOf, weightedByClass } from "./prompt-class";
import type {
  VisibilityAggregateFilters,
  VisibilityAggregateOptions,
  VisibilityAggregateResult,
  VisibilitySampleInput,
} from "./types";

function inWindow(sampledAt: string, windowDays: number, now: Date): boolean {
  const ts = new Date(sampledAt).getTime();
  if (Number.isNaN(ts)) return false;
  const start = new Date(now);
  start.setUTCDate(start.getUTCDate() - windowDays);
  return ts >= start.getTime() && ts <= now.getTime();
}

function applyFilters(
  samples: VisibilitySampleInput[],
  filters: VisibilityAggregateFilters | undefined
): VisibilitySampleInput[] {
  if (!filters) return samples;

  return samples.filter((sample) => {
    if (filters.platform && sample.platform !== filters.platform) return false;
    if (filters.topic && sample.topic !== filters.topic) return false;
    if (filters.prompt && sample.prompt !== filters.prompt) return false;

    if (filters.entityName) {
      const isBrand = filters.entityIsBrand ?? true;
      if (isBrand) {
        if (!sample.brandMentioned || sample.indeterminate) return false;
      } else if (
        !competitorMentionedInSample(sample, filters.entityName)
      ) {
        return false;
      }
    }

    return true;
  });
}

export function aggregateVisibility(
  samples: VisibilitySampleInput[],
  options: VisibilityAggregateOptions = {}
): VisibilityAggregateResult {
  const now = options.now ?? new Date();
  const windowDays = options.windowDays ?? 7;
  const trackedPlatforms = resolveTrackedPlatforms(options.trackedPlatforms);
  const trackedSet = new Set(trackedPlatforms);

  const windowed = samples.filter((s) => inWindow(s.sampledAt, windowDays, now));
  const filtered = applyFilters(windowed, options.filters);
  const eligible = filtered.filter((s) => !s.indeterminate);

  const daysOfData = countDistinctDays(
    eligible.map((s) => s.sampledAt),
    now
  );
  const confidenceResult = computeConfidence(daysOfData, eligible.length);

  const emptyComponents = { mentionRate: 0 };

  if (confidenceResult.tier === "low" && !(options.allowSliceScore && eligible.length > 0)) {
    return {
      score: null,
      scoreVersion: activeScoreVersion(),
      components: emptyComponents,
      confidence: confidenceResult.tier,
      sampleCount: filtered.length,
      eligibleCount: eligible.length,
      daysOfData,
      message: confidenceResult.message,
      trackedLlmCount: trackedPlatforms.length,
      llmsWithMention: 0,
      byClass: emptyBreakdown(),
    };
  }

  const mentioned = eligible.filter((s) => s.brandMentioned);

  const llmsWithMention = new Set(
    mentioned
      .map((s) => s.platform)
      .filter((platform) => trackedSet.has(platform as never))
  ).size;

  let trackedLlmCount = trackedPlatforms.length;
  if (options.filters?.platform) {
    trackedLlmCount = 1;
  } else if (options.filters?.topic) {
    const platformsInTopic = new Set(eligible.map((s) => s.platform));
    if (platformsInTopic.size > 0) {
      trackedLlmCount = platformsInTopic.size;
    }
  }

  // Market Visibility (2026-09-29): the mention rate of each prompt class, blended 80 / 10 / 10.
  const weighted = weightedByClass(eligible, (s) => s.promptClass, (group) => rateOf(group, (s) => s.brandMentioned));
  const components = {
    mentionRate: weighted.value ?? 0,
  };

  return {
    // Visibility = the 80 / 10 / 10 blend of each prompt class's mention rate (2026-09-29). Every
    // surface that reads `score` (topics, matrix, competitors, insights, opportunities, task
    // attribution) therefore shows the same quantity as the headline.
    score: Number(components.mentionRate.toFixed(2)),
    scoreVersion: activeScoreVersion(),
    components,
    confidence: confidenceResult.tier,
    sampleCount: filtered.length,
    eligibleCount: eligible.length,
    daysOfData,
    message: confidenceResult.message,
    trackedLlmCount,
    llmsWithMention,
    byClass: weighted.byClass,
  };
}

export function aggregateVisibilityForEntity(
  samples: VisibilitySampleInput[],
  entityName: string,
  isBrand: boolean,
  options: VisibilityAggregateOptions = {}
): VisibilityAggregateResult {
  if (isBrand) {
    return aggregateVisibility(samples, options);
  }

  const adapted = samples.map((sample) => {
    const mentioned = competitorMentionedInSample(sample, entityName);
    // Text position on the brand's scale (review 2026-09-29), not list order.
    return {
      ...sample,
      brandMentioned: mentioned,
      position: mentioned ? competitorPositionInSample(sample, entityName) : null,
    };
  });

  return aggregateVisibility(adapted, {
    ...options,
    filters: undefined,
  });
}

export function aggregateByTopic(
  samples: VisibilitySampleInput[],
  topic: string,
  options: VisibilityAggregateOptions = {}
): VisibilityAggregateResult {
  return aggregateVisibility(samples, {
    ...options,
    filters: { ...options.filters, topic },
  });
}

export function aggregateByPlatform(
  samples: VisibilitySampleInput[],
  platform: string,
  options: VisibilityAggregateOptions = {}
): VisibilityAggregateResult {
  return aggregateVisibility(samples, {
    ...options,
    filters: { ...options.filters, platform },
  });
}

export function hasMatrixData(
  samples: VisibilitySampleInput[],
  _minDays: number,
  _now: Date = new Date()
): boolean {
  return samples.some((s) => !s.indeterminate);
}

export { SCORE_VERSION_V2 };
