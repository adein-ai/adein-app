import { matchesTrackedName, normalizeName } from "./strings";
import {
  COMPETITOR_COLD_START_DAYS,
  INDETERMINATE_MIN_LENGTH,
  INDETERMINATE_PHRASES,
} from "./constants";
import type { ParsedMentionResult, VisibilitySampleInput } from "./types";

export function buildAliasList(
  brandName: string,
  extraAliases: string[] = []
): string[] {
  const base = normalizeName(brandName);
  const seen = new Set<string>();
  const output: string[] = [];

  for (const raw of [base, ...extraAliases]) {
    const alias = normalizeName(raw);
    if (!alias) continue;
    const key = alias.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    output.push(alias);
  }
  return output;
}

export function isIndeterminateResponse(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < INDETERMINATE_MIN_LENGTH) return true;
  const lower = trimmed.toLowerCase();
  return INDETERMINATE_PHRASES.some((phrase) => lower.includes(phrase));
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function findFirstMentionIndex(text: string, aliases: string[]): number | null {
  const lower = text.toLowerCase();
  let best: number | null = null;

  for (const alias of aliases) {
    const pattern = new RegExp(`\\b${escapeRegex(alias.toLowerCase())}\\b`, "gi");
    const match = pattern.exec(lower);
    if (match && (best === null || match.index < best)) {
      best = match.index;
    }
  }

  return best;
}

function findMentionPositions(
  text: string,
  aliases: string[]
): number[] {
  const lower = text.toLowerCase();
  const positions: number[] = [];

  for (const alias of aliases) {
    const pattern = new RegExp(`\\b${escapeRegex(alias.toLowerCase())}\\b`, "gi");
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(lower)) !== null) {
      positions.push(match.index);
    }
  }

  return positions.sort((a, b) => a - b);
}

function parseTiedListPosition(
  text: string,
  aliases: string[]
): number | null {
  const tiePattern = /([A-Za-z0-9][\w\s.&'-]{0,40})(?:\s*,\s*([A-Za-z0-9][\w\s.&'-]{0,40})){1,5}\s*\(equal\)/i;
  const match = text.match(tiePattern);
  if (!match) return null;

  const segment = match[0].replace(/\(equal\)/i, "");
  const names = segment.split(",").map((n) => normalizeName(n));
  const aliasSet = new Set(aliases.map((a) => a.toLowerCase()));
  const indices: number[] = [];

  names.forEach((name, index) => {
    if (aliasSet.has(name.toLowerCase())) indices.push(index + 1);
  });

  if (indices.length === 0) return null;
  return indices.reduce((a, b) => a + b, 0) / indices.length;
}

function rankByOrderOfMention(
  text: string,
  brandAliases: string[],
  competitorNames: string[] = []
): number | null {
  type EntityMention = { aliases: string[]; firstIndex: number };
  const entities: EntityMention[] = [];

  const brandIndex = findFirstMentionIndex(text, brandAliases);
  if (brandIndex !== null) {
    entities.push({ aliases: brandAliases, firstIndex: brandIndex });
  }

  const seen = new Set<string>();
  for (const raw of competitorNames) {
    const name = normalizeName(raw);
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const idx = findFirstMentionIndex(text, [name]);
    if (idx !== null) {
      entities.push({ aliases: [name], firstIndex: idx });
    }
  }

  if (entities.length === 0) return null;

  entities.sort((a, b) => a.firstIndex - b.firstIndex);

  const brandKeys = new Set(brandAliases.map((a) => a.toLowerCase()));
  for (let i = 0; i < entities.length; i++) {
    if (entities[i].aliases.some((a) => brandKeys.has(a.toLowerCase()))) {
      return i + 1;
    }
  }

  return null;
}

export function parseBrandMention(
  responseText: string,
  aliases: string[],
  citedUrls: string[] = [],
  llmMentioned?: boolean,
  llmPosition?: number | null,
  competitorNames: string[] = []
): ParsedMentionResult {
  const indeterminate = isIndeterminateResponse(responseText);
  if (indeterminate) {
    return {
      mentioned: false,
      position: null,
      indeterminate: true,
      citedWithoutMention: false,
      mentionWithoutCitation: false,
    };
  }

  const tiePosition = parseTiedListPosition(responseText, aliases);
  const mentionPositions = findMentionPositions(responseText, aliases);
  const mentionedByText = mentionPositions.length > 0;
  const mentioned = mentionedByText || Boolean(llmMentioned);

  let position: number | null = null;
  if (tiePosition !== null) {
    position = tiePosition;
  } else if (typeof llmPosition === "number" && llmPosition > 0) {
    position = llmPosition;
  } else if (mentionPositions.length > 0) {
    position =
      rankByOrderOfMention(responseText, aliases, competitorNames) ?? 1;
  }

  const citedWithoutMention =
    !mentioned && citedUrls.length > 0 && aliases.some((alias) =>
      citedUrls.some((url) => url.toLowerCase().includes(alias.toLowerCase()))
    );
  const mentionWithoutCitation = mentioned && citedUrls.length === 0;

  return {
    mentioned,
    position,
    indeterminate: false,
    citedWithoutMention,
    mentionWithoutCitation,
  };
}

export function resolveBestPosition(positions: number[]): number | null {
  if (positions.length === 0) return null;
  return Math.min(...positions);
}

export function competitorMentionedInSample(
  sample: {
    brandMentioned: boolean;
    competitorNames?: string[];
    indeterminate: boolean;
  },
  competitorName: string
): boolean {
  if (sample.indeterminate) return false;
  // Alias-aware: variants resolve to the canonical tracked entity (SoV PRD).
  return (sample.competitorNames ?? []).some((name) =>
    matchesTrackedName(name, competitorName)
  );
}

/**
 * A competitor's position in one answer. v3 samples carry the text position of every detected
 * brand, on the same 1-based scale as the brand's own position. Legacy samples only have a name
 * list, so they keep the old list-order fallback. Null = named but not locatable in the text.
 */
export function competitorPositionInSample(
  sample: { competitorNames?: string[]; competitorPositions?: Array<{ name: string; position: number }> },
  competitorName: string
): number | null {
  if (sample.competitorPositions) {
    const hits = sample.competitorPositions
      .filter((c) => matchesTrackedName(c.name, competitorName) && c.position > 0)
      .map((c) => c.position);
    return hits.length > 0 ? Math.min(...hits) : null;
  }
  const index = (sample.competitorNames ?? []).findIndex((name) => matchesTrackedName(name, competitorName));
  return index >= 0 ? index + 1 : null;
}

export function competitorDaysOfData(
  samples: VisibilitySampleInput[],
  competitorName: string
): number {
  const days = new Set<string>();
  for (const sample of samples) {
    if (sample.indeterminate) continue;
    if (!competitorMentionedInSample(sample, competitorName)) continue;
    const day = sample.sampledAt.slice(0, 10);
    if (day) days.add(day);
  }
  return days.size;
}

export function isCompetitorColdStart(
  samples: VisibilitySampleInput[],
  competitorName: string
): boolean {
  return competitorDaysOfData(samples, competitorName) < COMPETITOR_COLD_START_DAYS;
}
