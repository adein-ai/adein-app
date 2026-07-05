import { normalizeName } from "./strings";
import {
  INDETERMINATE_MIN_LENGTH,
  INDETERMINATE_PHRASES,
} from "./constants";
import type { ParsedMentionResult } from "./types";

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

export function parseBrandMention(
  responseText: string,
  aliases: string[],
  citedUrls: string[] = [],
  llmMentioned?: boolean,
  llmPosition?: number | null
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
    // Prefer model-provided rank when available
    position = llmPosition;
  } else if (mentionPositions.length > 0) {
    // Fallback: mentioned in prose but no reliable rank metadata
    position = 1;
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
  const target = normalizeName(competitorName).toLowerCase();
  return (sample.competitorNames ?? []).some(
    (name) => normalizeName(name).toLowerCase() === target
  );
}
