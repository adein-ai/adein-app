import {
  aggregateVisibility,
  aggregateVisibilityForEntity,
} from "@/lib/visibility/aggregator";
import { COMPETITOR_COLD_START_DAYS } from "@/lib/visibility/constants";
import {
  competitorDaysOfData,
  competitorMentionedInSample,
} from "@/lib/visibility/parser";
import {
  canonicalBrandKey,
  matchesTrackedName,
  normalizeName,
} from "@/lib/visibility/strings";

// Canonical name matching now lives in lib/visibility/strings (shared with the
// sample parser so counting and analysis resolve aliases identically).
export { canonicalBrandKey, matchesTrackedName };
import type { VisibilitySampleInput } from "@/lib/visibility/types";

// Locked metric rules (Metrics_DeepDive): 1 mention per response, position =
// mentions-only mean of order-of-first-mention, W/W needs 14 distinct data
// days + previous > 0 + |change| >= 5%, cold-start rows sit unranked.

export interface TrackedCompetitor {
  name: string;
  id?: string | null;
  createdAt?: string | null;
}

export interface LeaderboardRow {
  rank: number;
  name: string;
  entityId: string | null;
  entityName: string;
  entityType: "brand" | "competitor";
  isYou: boolean;
  mentions: number;
  avgPosition: number | null;
  sov: number | null;
  visibility: number | null;
  wwChange: number | null;
  /** True until requiredDays of data exist — values shown, flagged as early. */
  coldStart: boolean;
  dataDays: number;
  requiredDays: number;
}

export interface GapPrompt {
  promptText: string;
  topic: string;
  platforms: string[];
  lastSeen: string;
}

export interface GapGroup {
  competitor: string;
  gapCount: number;
  prompts: GapPrompt[];
  morePrompts: number;
}

export interface DetectedBrand {
  name: string;
  mentions: number;
}

const GAP_PROMPTS_CAP = 10;
const DETECTED_MIN_MENTIONS = 2;
const WW_MIN_DATA_DAYS = 14;
const WW_MIN_ABS_CHANGE = 5;

export function eligibleInWindow(
  samples: VisibilitySampleInput[],
  windowDays: number,
  now: Date
): VisibilitySampleInput[] {
  const start = new Date(now);
  start.setUTCDate(start.getUTCDate() - windowDays);
  return samples.filter((s) => {
    if (s.indeterminate) return false;
    const ts = new Date(s.sampledAt).getTime();
    return !Number.isNaN(ts) && ts >= start.getTime() && ts <= now.getTime();
  });
}

function distinctDays(samples: VisibilitySampleInput[]): number {
  return new Set(samples.map((s) => s.sampledAt.slice(0, 10))).size;
}

function entityMentions(
  eligible: VisibilitySampleInput[],
  name: string,
  isBrand: boolean
): number {
  if (isBrand) {
    return eligible.filter((s) => s.brandMentioned).length;
  }
  // 1 mention per response: presence in the sample counts once.
  return eligible.filter((s) => competitorMentionedInSample(s, name)).length;
}

function entityAvgPosition(
  eligible: VisibilitySampleInput[],
  name: string,
  isBrand: boolean
): number | null {
  const positions: number[] = [];
  for (const s of eligible) {
    if (isBrand) {
      if (s.brandMentioned && s.position !== null && s.position > 0) {
        positions.push(s.position);
      }
    } else if (competitorMentionedInSample(s, name)) {
      const index = (s.competitorNames ?? []).findIndex(
        (n) => normalizeName(n).toLowerCase() === normalizeName(name).toLowerCase()
      );
      positions.push(index >= 0 ? index + 1 : 1);
    }
  }
  if (positions.length === 0) return null;
  const mean = positions.reduce((sum, p) => sum + p, 0) / positions.length;
  return Math.round(mean * 10) / 10;
}

function shiftDays(now: Date, days: number): Date {
  const shifted = new Date(now);
  shifted.setUTCDate(shifted.getUTCDate() - days);
  return shifted;
}

export function sovPct(mentions: number, totalMentions: number): number | null {
  if (totalMentions <= 0) return null;
  return Math.round((mentions / totalMentions) * 1000) / 10;
}

export interface MentionTotals {
  totalMentions: number;
  eligibleResponses: number;
}

export function computeMentionTotals(
  samples: VisibilitySampleInput[],
  brandName: string,
  trackedCompetitors: TrackedCompetitor[],
  windowDays = 7,
  now: Date = new Date()
): MentionTotals {
  const eligible = eligibleInWindow(samples, windowDays, now);
  const seen = new Set<string>([canonicalBrandKey(brandName)]);
  let totalMentions = entityMentions(eligible, brandName, true);
  for (const competitor of trackedCompetitors) {
    const key = canonicalBrandKey(competitor.name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    totalMentions += entityMentions(eligible, competitor.name, false);
  }
  return { totalMentions, eligibleResponses: eligible.length };
}

export function buildLeaderboard(
  samples: VisibilitySampleInput[],
  brandName: string,
  trackedCompetitors: TrackedCompetitor[],
  windowDays = 7,
  now: Date = new Date(),
  brandEntityId: string | null = null
): LeaderboardRow[] {
  const eligible = eligibleInWindow(samples, windowDays, now);

  // Ranked universe = brand + tracked competitors (deduped by canonical key).
  const seen = new Set<string>([canonicalBrandKey(brandName)]);
  const competitors: TrackedCompetitor[] = [];
  for (const competitor of trackedCompetitors) {
    const key = canonicalBrandKey(competitor.name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    competitors.push(competitor);
  }

  const brandMentionCount = entityMentions(eligible, brandName, true);
  const competitorMentionCounts = competitors.map((c) =>
    entityMentions(eligible, c.name, false)
  );
  const totalMentions =
    brandMentionCount + competitorMentionCounts.reduce((a, b) => a + b, 0);

  const totalDataDays = distinctDays(eligible);

  function wwChangeFor(name: string, isBrand: boolean): number | null {
    if (totalDataDays < WW_MIN_DATA_DAYS) return null;
    const currentEligible = eligibleInWindow(samples, 7, now);
    const previousEligible = eligibleInWindow(samples, 7, shiftDays(now, 7));
    const currentTotal = currentEligible.length;
    const previousTotal = previousEligible.length;
    if (currentTotal === 0 || previousTotal === 0) return null;
    const currentSov =
      entityMentions(currentEligible, name, isBrand) / currentTotal;
    const previousSov =
      entityMentions(previousEligible, name, isBrand) / previousTotal;
    if (previousSov <= 0) return null;
    const change = ((currentSov - previousSov) / previousSov) * 100;
    if (Math.abs(change) < WW_MIN_ABS_CHANGE) return null;
    return Math.round(change * 10) / 10;
  }

  const brandRow: LeaderboardRow = {
    rank: 0,
    name: brandName,
    entityId: brandEntityId,
    entityName: brandName,
    entityType: "brand",
    isYou: true,
    mentions: brandMentionCount,
    avgPosition: entityAvgPosition(eligible, brandName, true),
    sov: sovPct(brandMentionCount, totalMentions),
    visibility:
      aggregateVisibility(samples, { windowDays, now }).score ?? null,
    wwChange: wwChangeFor(brandName, true),
    coldStart: false,
    dataDays: distinctDays(eligible),
    requiredDays: COMPETITOR_COLD_START_DAYS,
  };

  const competitorRows: LeaderboardRow[] = competitors.map(
    (competitor, index) => {
      // Below COMPETITOR_COLD_START_DAYS the numbers are real but noisy, so we
      // show them with an "early" marker rather than hiding the row. Blanking
      // everything made day-one dashboards look broken; the honest fix is to
      // publish the figure alongside how much data stands behind it.
      const dataDays = competitorDaysOfData(eligible, competitor.name);
      const coldStart = dataDays < COMPETITOR_COLD_START_DAYS;
      return {
        rank: 0,
        name: normalizeName(competitor.name),
        entityId: competitor.id ?? null,
        entityName: normalizeName(competitor.name),
        entityType: "competitor" as const,
        isYou: false,
        mentions: competitorMentionCounts[index],
        avgPosition: entityAvgPosition(eligible, competitor.name, false),
        sov: sovPct(competitorMentionCounts[index], totalMentions),
        visibility:
          aggregateVisibilityForEntity(samples, competitor.name, false, {
            windowDays,
            now,
          }).score ?? null,
        // W/W still needs its own 14-day gate — one day can't imply a trend.
        wwChange: coldStart ? null : wwChangeFor(competitor.name, false),
        coldStart,
        dataDays,
        requiredDays: COMPETITOR_COLD_START_DAYS,
      };
    }
  );

  // Everything ranks together now; the early marker carries the caveat.
  const ranked = [brandRow, ...competitorRows].sort(
    (a, b) =>
      (b.sov ?? -1) - (a.sov ?? -1) ||
      b.mentions - a.mentions ||
      a.name.localeCompare(b.name)
  );

  return ranked.map((row, index) => ({ ...row, rank: index + 1 }));
}

export function buildGapSignal(
  samples: VisibilitySampleInput[],
  brandName: string,
  trackedCompetitors: TrackedCompetitor[],
  windowDays = 7,
  now: Date = new Date()
): GapGroup[] {
  const eligible = eligibleInWindow(samples, windowDays, now);
  const groups: GapGroup[] = [];

  // Prompts where the brand appears at least once are not gaps — a gap is a
  // prompt the competitor wins and the brand never shows up in this window.
  const brandWinsPrompts = new Set(
    eligible
      .filter((s) => s.brandMentioned)
      .map((s) => s.prompt.trim().toLowerCase())
  );

  for (const competitor of trackedCompetitors) {
    if (matchesTrackedName(competitor.name, brandName)) continue;

    const byPrompt = new Map<string, GapPrompt>();
    for (const sample of eligible) {
      if (sample.brandMentioned) continue;
      if (brandWinsPrompts.has(sample.prompt.trim().toLowerCase())) continue;
      if (!competitorMentionedInSample(sample, competitor.name)) continue;
      const key = sample.prompt.trim().toLowerCase();
      const existing = byPrompt.get(key);
      if (existing) {
        if (!existing.platforms.includes(sample.platform)) {
          existing.platforms.push(sample.platform);
        }
        if (sample.sampledAt > existing.lastSeen) {
          existing.lastSeen = sample.sampledAt;
        }
      } else {
        byPrompt.set(key, {
          promptText: sample.prompt.trim(),
          topic: sample.topic.trim() || "General",
          platforms: [sample.platform],
          lastSeen: sample.sampledAt,
        });
      }
    }

    if (byPrompt.size === 0) continue;
    const prompts = [...byPrompt.values()].sort((a, b) =>
      b.lastSeen.localeCompare(a.lastSeen)
    );
    groups.push({
      competitor: normalizeName(competitor.name),
      gapCount: prompts.length,
      prompts: prompts.slice(0, GAP_PROMPTS_CAP),
      morePrompts: Math.max(0, prompts.length - GAP_PROMPTS_CAP),
    });
  }

  return groups.sort((a, b) => b.gapCount - a.gapCount);
}

export function detectUntrackedBrands(
  samples: VisibilitySampleInput[],
  brandName: string,
  trackedCompetitors: TrackedCompetitor[],
  windowDays = 7,
  now: Date = new Date()
): DetectedBrand[] {
  const eligible = eligibleInWindow(samples, windowDays, now);
  const trackedNames = [brandName, ...trackedCompetitors.map((c) => c.name)];
  const isTracked = (raw: string): boolean =>
    trackedNames.some((tracked) => matchesTrackedName(raw, tracked));

  // Count 1 mention per response; keep the most frequent raw casing.
  const counts = new Map<string, { count: number; casings: Map<string, number> }>();
  for (const sample of eligible) {
    const uniqueInSample = new Set<string>();
    for (const raw of sample.competitorNames ?? []) {
      const key = canonicalBrandKey(raw);
      if (!key || isTracked(raw) || uniqueInSample.has(key)) continue;
      uniqueInSample.add(key);
      const entry = counts.get(key) ?? { count: 0, casings: new Map() };
      entry.count += 1;
      const casing = normalizeName(raw);
      entry.casings.set(casing, (entry.casings.get(casing) ?? 0) + 1);
      counts.set(key, entry);
    }
  }

  const detected: DetectedBrand[] = [];
  for (const entry of counts.values()) {
    if (entry.count < DETECTED_MIN_MENTIONS) continue;
    const display = [...entry.casings.entries()].sort(
      (a, b) => b[1] - a[1]
    )[0][0];
    detected.push({ name: display, mentions: entry.count });
  }

  return detected.sort((a, b) => b.mentions - a.mentions);
}
