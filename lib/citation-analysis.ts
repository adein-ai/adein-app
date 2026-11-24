import { parseUrlParts, isOwnedDomain } from "@/lib/citations";
import {
  eligibleInWindow,
  matchesTrackedName,
  type TrackedCompetitor,
} from "@/lib/competitor-analysis";
import {
  classifySourceType,
  SOURCE_TYPE_ACTIONS,
  SOURCE_TYPE_LABELS,
  SOURCE_TYPE_ORDER,
  type SourceType,
} from "@/lib/source-types";
import { competitorMentionedInSample } from "@/lib/visibility/parser";
import type { VisibilitySampleInput } from "@/lib/visibility/types";

// PRD: Source Mix = citation occurrences / total citation occurrences.
// Gap candidates retain full values (brand/competitor citations, difference,
// unique prompts, platforms, competitors) even when not displayed in V1.

export interface SourceRow {
  id: string;
  domain: string;
  path: string;
  url: string;
  sourceType: SourceType;
  sourceRule: string;
  owned: boolean;
  platforms: string[];
  count: number;
  uniquePromptCount: number;
  examplePrompts: string[];
}

export interface SourceMixEntry {
  type: SourceType;
  label: string;
  count: number;
  pct: number;
  uniqueDomains: number;
  uniqueUrls: number;
  uniquePromptCount: number;
}

export interface SourceHealthEntry {
  type: SourceType;
  label: string;
  health: number | null;
  brandOccurrences: number;
  competitorOccurrences: number;
}

export interface CitationGapRow {
  domain: string;
  sourceType: SourceType;
  action: string;
  brandCitations: number;
  competitorCitations: number;
  difference: number;
  uniquePromptCount: number;
  platformCount: number;
  competitorCount: number;
  competitors: string[];
  examplePrompts: Array<{ prompt: string; platform: string }>;
  displayed: boolean;
}

export interface CitationSummary {
  totalCitations: number;
  uniqueDomains: number;
  brandFoundPct: number | null;
  largestMissingCategory: string | null;
  insight: string | null;
}

const SOURCE_ROWS_CAP = 100;
const GAP_CAP = 20;
const EXAMPLE_PROMPTS_CAP = 3;
// Cold-start guard: insight + health scores hide until enough occurrences.
export const INSIGHT_MIN_OCCURRENCES = 20;

export function buildSourceRows(
  samples: VisibilitySampleInput[],
  brandWebsiteUrl: string | undefined,
  windowDays = 7,
  now: Date = new Date()
): SourceRow[] {
  const eligible = eligibleInWindow(samples, windowDays, now);
  const rows = new Map<
    string,
    SourceRow & { promptSet: Set<string> }
  >();

  for (const sample of eligible) {
    for (const rawUrl of sample.citedUrls ?? []) {
      const parts = parseUrlParts(rawUrl);
      if (!parts) continue;
      const key = `${parts.domain}|${parts.path}`;
      const promptKey = sample.prompt.trim().toLowerCase();
      const existing = rows.get(key);
      if (existing) {
        existing.count += 1;
        if (!existing.platforms.includes(sample.platform)) {
          existing.platforms.push(sample.platform);
        }
        existing.promptSet.add(promptKey);
        if (
          existing.examplePrompts.length < EXAMPLE_PROMPTS_CAP &&
          !existing.examplePrompts.includes(sample.prompt.trim())
        ) {
          existing.examplePrompts.push(sample.prompt.trim());
        }
      } else {
        const owned = isOwnedDomain(parts.domain, brandWebsiteUrl);
        const classification = classifySourceType(parts.domain, owned);
        rows.set(key, {
          id: key,
          domain: parts.domain,
          path: parts.path,
          url: parts.url,
          sourceType: classification.type,
          sourceRule: classification.rule,
          owned,
          platforms: [sample.platform],
          count: 1,
          uniquePromptCount: 0,
          examplePrompts: [sample.prompt.trim()],
          promptSet: new Set([promptKey]),
        });
      }
    }
  }

  return [...rows.values()]
    .map(({ promptSet, ...row }) => ({
      ...row,
      uniquePromptCount: promptSet.size,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, SOURCE_ROWS_CAP);
}

export function buildSourceMix(rows: SourceRow[]): SourceMixEntry[] {
  const totalOccurrences = rows.reduce((sum, row) => sum + row.count, 0);
  return SOURCE_TYPE_ORDER.map((type) => {
    const typeRows = rows.filter((row) => row.sourceType === type);
    const count = typeRows.reduce((sum, row) => sum + row.count, 0);
    const promptSet = new Set(
      typeRows.flatMap((row) => row.examplePrompts.map((p) => p.toLowerCase()))
    );
    return {
      type,
      label: SOURCE_TYPE_LABELS[type],
      count,
      pct:
        totalOccurrences > 0
          ? Math.round((count / totalOccurrences) * 1000) / 10
          : 0,
      uniqueDomains: new Set(typeRows.map((row) => row.domain)).size,
      uniqueUrls: typeRows.length,
      uniquePromptCount: promptSet.size,
    };
  }).filter((entry) => entry.count > 0);
}

interface DomainAttribution {
  domain: string;
  brandCitations: number;
  competitorCitations: number;
  promptSet: Set<string>;
  platformSet: Set<string>;
  competitorSet: Set<string>;
  examplePrompts: Array<{ prompt: string; platform: string }>;
}

function attributeDomains(
  eligible: VisibilitySampleInput[],
  trackedCompetitors: TrackedCompetitor[],
  brandName: string
): Map<string, DomainAttribution> {
  const byDomain = new Map<string, DomainAttribution>();
  const competitors = trackedCompetitors.filter(
    (c) => !matchesTrackedName(c.name, brandName)
  );

  for (const sample of eligible) {
    const mentionedCompetitors = competitors.filter((c) =>
      competitorMentionedInSample(sample, c.name)
    );
    const brandMentioned = sample.brandMentioned;
    if (!brandMentioned && mentionedCompetitors.length === 0) continue;

    const domains = new Set<string>();
    for (const rawUrl of sample.citedUrls ?? []) {
      const parts = parseUrlParts(rawUrl);
      if (parts?.domain) domains.add(parts.domain);
    }

    for (const domain of domains) {
      const entry =
        byDomain.get(domain) ??
        ({
          domain,
          brandCitations: 0,
          competitorCitations: 0,
          promptSet: new Set(),
          platformSet: new Set(),
          competitorSet: new Set(),
          examplePrompts: [],
        } satisfies DomainAttribution);

      if (brandMentioned) entry.brandCitations += 1;
      if (mentionedCompetitors.length > 0 && !brandMentioned) {
        entry.competitorCitations += 1;
        entry.promptSet.add(sample.prompt.trim().toLowerCase());
        entry.platformSet.add(sample.platform);
        for (const c of mentionedCompetitors) entry.competitorSet.add(c.name);
        if (
          entry.examplePrompts.length < EXAMPLE_PROMPTS_CAP &&
          !entry.examplePrompts.some((p) => p.prompt === sample.prompt.trim())
        ) {
          entry.examplePrompts.push({
            prompt: sample.prompt.trim(),
            platform: sample.platform,
          });
        }
      }
      byDomain.set(domain, entry);
    }
  }

  return byDomain;
}

export function buildCitationGap(
  samples: VisibilitySampleInput[],
  brandName: string,
  trackedCompetitors: TrackedCompetitor[],
  brandWebsiteUrl: string | undefined,
  windowDays = 7,
  now: Date = new Date()
): CitationGapRow[] {
  const eligible = eligibleInWindow(samples, windowDays, now);
  const byDomain = attributeDomains(eligible, trackedCompetitors, brandName);

  const candidates: CitationGapRow[] = [];
  for (const entry of byDomain.values()) {
    if (entry.competitorCitations === 0) continue;
    if (isOwnedDomain(entry.domain, brandWebsiteUrl)) continue;

    const classification = classifySourceType(entry.domain, false);
    candidates.push({
      domain: entry.domain,
      sourceType: classification.type,
      action: SOURCE_TYPE_ACTIONS[classification.type],
      brandCitations: entry.brandCitations,
      competitorCitations: entry.competitorCitations,
      difference: entry.competitorCitations - entry.brandCitations,
      uniquePromptCount: entry.promptSet.size,
      platformCount: entry.platformSet.size,
      competitorCount: entry.competitorSet.size,
      competitors: [...entry.competitorSet],
      examplePrompts: entry.examplePrompts,
      // V1 displays true Missing Sources (brand absent); underrepresented
      // domains are retained in the payload for V1.5 (PRD 4.1).
      displayed: entry.brandCitations === 0,
    });
  }

  // PRD 4.2 ranking: unique prompts → competitor citations → competitor count
  // → platform count.
  return candidates
    .sort(
      (a, b) =>
        b.uniquePromptCount - a.uniquePromptCount ||
        b.competitorCitations - a.competitorCitations ||
        b.competitorCount - a.competitorCount ||
        b.platformCount - a.platformCount
    )
    .slice(0, GAP_CAP);
}

export function buildSourceHealth(
  rows: SourceRow[],
  gap: CitationGapRow[]
): SourceHealthEntry[] {
  // Health(type) = brand occurrences ÷ (brand + competitor occurrences) × 100.
  // Brand occurrences = citations on rows overall minus competitor-only wins;
  // approximated from gap attributions: competitor occurrences per type come
  // from gap candidates, brand occurrences from all rows of that type.
  return SOURCE_TYPE_ORDER.map((type) => {
    const brandOccurrences = rows
      .filter((row) => row.sourceType === type)
      .reduce((sum, row) => sum + row.count, 0);
    const competitorOccurrences = gap
      .filter((row) => row.sourceType === type)
      .reduce((sum, row) => sum + row.competitorCitations, 0);
    const total = brandOccurrences + competitorOccurrences;
    return {
      type,
      label: SOURCE_TYPE_LABELS[type],
      health: total > 0 ? Math.round((brandOccurrences / total) * 100) : null,
      brandOccurrences,
      competitorOccurrences,
    };
  }).filter((entry) => entry.health !== null);
}

export function buildCitationSummary(
  rows: SourceRow[],
  mix: SourceMixEntry[],
  gap: CitationGapRow[],
  health: SourceHealthEntry[],
  brandFoundPct: number | null
): CitationSummary {
  const totalCitations = rows.reduce((sum, row) => sum + row.count, 0);
  const uniqueDomains = new Set(rows.map((row) => row.domain)).size;

  // Largest missing category = source type with the most displayed gap
  // citations where the brand is absent.
  const missingByType = new Map<SourceType, number>();
  for (const row of gap) {
    if (!row.displayed) continue;
    missingByType.set(
      row.sourceType,
      (missingByType.get(row.sourceType) ?? 0) + row.competitorCitations
    );
  }
  const largestMissing = [...missingByType.entries()].sort(
    (a, b) => b[1] - a[1]
  )[0];
  const largestMissingCategory = largestMissing
    ? SOURCE_TYPE_LABELS[largestMissing[0]]
    : null;

  // Deterministic executive insight (no LLM), suppressed on cold start.
  let insight: string | null = null;
  if (totalCitations >= INSIGHT_MIN_OCCURRENCES) {
    const dominant = [...mix].sort((a, b) => b.count - a.count)[0];
    const parts: string[] = [];
    if (dominant && dominant.pct >= 40) {
      parts.push(
        `Your citations are heavily concentrated in ${dominant.label.toLowerCase()} sources (${dominant.pct}%).`
      );
    }
    const weakest = [...health]
      .filter((h) => h.competitorOccurrences > 0)
      .sort((a, b) => (a.health ?? 100) - (b.health ?? 100))[0];
    if (weakest && (weakest.health ?? 100) < 50) {
      parts.push(
        `Competitors out-cite you in ${weakest.label.toLowerCase()} sources.`
      );
    }
    if (largestMissingCategory) {
      parts.push(`Largest missed opportunity: ${largestMissingCategory}.`);
    }
    insight = parts.length > 0 ? parts.join(" ") : null;
  }

  return {
    totalCitations,
    uniqueDomains,
    brandFoundPct,
    largestMissingCategory,
    insight,
  };
}

/** Per-site split of the answers that cite it (Sources page, 2026-11 redesign). */
export interface DomainSplitRow {
  domain: string;
  /** Answers citing this site in the window. */
  answers: number;
  /** Of those, answers that name the brand. */
  mentionYou: number;
  /** Answers that name a tracked rival but not the brand. */
  rivalsOnly: number;
  /** Answers that name neither. */
  noBrand: number;
  /** Rivals named in the rivals-only answers, most first. */
  rivals: Array<{ name: string; count: number }>;
}

export function buildDomainSplit(
  samples: VisibilitySampleInput[],
  brandName: string,
  trackedCompetitors: TrackedCompetitor[],
  brandWebsiteUrl: string | undefined,
  windowDays = 7,
  now: Date = new Date()
): DomainSplitRow[] {
  const eligible = eligibleInWindow(samples, windowDays, now);
  const competitors = trackedCompetitors.filter((c) => !matchesTrackedName(c.name, brandName));
  const byDomain = new Map<string, DomainSplitRow & { rivalMap: Map<string, number> }>();

  for (const sample of eligible) {
    const domains = new Set<string>();
    for (const rawUrl of sample.citedUrls ?? []) {
      const parts = parseUrlParts(rawUrl);
      if (parts?.domain && !isOwnedDomain(parts.domain, brandWebsiteUrl)) domains.add(parts.domain);
    }
    if (domains.size === 0) continue;
    const rivals = sample.brandMentioned
      ? []
      : competitors.filter((c) => competitorMentionedInSample(sample, c.name));

    for (const domain of domains) {
      const entry =
        byDomain.get(domain) ??
        { domain, answers: 0, mentionYou: 0, rivalsOnly: 0, noBrand: 0, rivals: [], rivalMap: new Map<string, number>() };
      entry.answers += 1;
      if (sample.brandMentioned) entry.mentionYou += 1;
      else if (rivals.length > 0) {
        entry.rivalsOnly += 1;
        for (const r of rivals) entry.rivalMap.set(r.name, (entry.rivalMap.get(r.name) ?? 0) + 1);
      } else entry.noBrand += 1;
      byDomain.set(domain, entry);
    }
  }

  return [...byDomain.values()]
    .map(({ rivalMap, ...row }) => ({
      ...row,
      rivals: [...rivalMap.entries()]
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count),
    }))
    .sort((a, b) => b.answers - a.answers);
}
