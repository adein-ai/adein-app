// Stage 2, deterministic half. Alias, domain and shopping-card matching against a stored raw answer.
// This module knows the brand; it must never be imported by request-builder or an engine adapter.
import { buildAliasList } from "../../parser";
import { domainOf } from "../citations";
import type { BrandContext, CanonicalCitation, MentionSpan, ShoppingItem } from "../types";
import { gateSpans, type GateResult } from "./evidence";

export interface DeterministicInput {
  answerText: string | null;
  citations: CanonicalCitation[];
  shopping: ShoppingItem[];
}

export interface DeterministicResult {
  /** Raw alias matches before the evidence gate. Diagnostic only; never a mention count. */
  targetHits: number;
  targetSpans: MentionSpan[];
  /** Evidence verdicts for the target. Pending spans are resolved in analyseAnswer. */
  targetGate: GateResult;
  /** keyed by competitor id, raw matches before the gate */
  competitorHits: Record<string, number>;
  /** keyed by competitor id */
  competitorGates: Record<string, GateResult>;
  domainHits: { target: boolean; competitors: string[] };
  cardHits: { target: boolean; competitors: string[] };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Builds one regex for an alias that tolerates punctuation variants on both sides:
 * "Dot & Key", "Dot and Key", "Dot-and-Key" and "Dot  and Key" all match each other.
 * Word boundaries are letter/digit lookarounds so "Key" never matches inside "Keyboard"
 * and aliases starting with a digit or symbol ("1mg") still anchor correctly.
 */
export function aliasPattern(alias: string): RegExp | null {
  const tokens = alias
    .trim()
    .toLowerCase()
    .split(/[\s\-_]+/)
    .filter(Boolean)
    .map((token) => (token === "&" || token === "and" ? "(?:&|and)" : escapeRegex(token)));
  if (tokens.length === 0) return null;
  const body = tokens.join("[\\s\\-_]*");
  return new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, "giu");
}

/** Every match of any alias in the text, sorted by start offset, overlapping spans collapsed. */
export function findAliasSpans(text: string, aliases: string[]): MentionSpan[] {
  const spans: MentionSpan[] = [];
  for (const alias of aliases) {
    const pattern = aliasPattern(alias);
    if (!pattern) continue;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text)) !== null) {
      if (match[0].length === 0) {
        pattern.lastIndex += 1;
        continue;
      }
      spans.push({ start: match.index, end: match.index + match[0].length, alias });
    }
  }
  spans.sort((a, b) => a.start - b.start || b.end - a.end);
  const merged: MentionSpan[] = [];
  for (const span of spans) {
    const last = merged[merged.length - 1];
    if (last && span.start < last.end) continue;
    merged.push(span);
  }
  return merged;
}

/** Offset of the earliest alias mention, or null when no alias occurs in the text. */
export function firstMentionIndex(text: string, aliases: string[]): number | null {
  const spans = findAliasSpans(text, aliases);
  return spans.length > 0 ? spans[0].start : null;
}

/** Accepts "www.dotandkey.com", "https://dotandkey.com/x" or "dotandkey.com"; returns the bare registrable host. */
export function normaliseDomain(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;
  if (trimmed.includes("://")) return domainOf(trimmed);
  const host = trimmed.split("/")[0].replace(/^www\./, "");
  return host || null;
}

/** True when the cited domain is the brand domain or a subdomain of it. */
export function domainMatchesAny(citationDomain: string | null | undefined, brandDomains: string[]): boolean {
  const cited = normaliseDomain(citationDomain);
  if (!cited) return false;
  for (const raw of brandDomains) {
    const own = normaliseDomain(raw);
    if (!own) continue;
    if (cited === own || cited.endsWith(`.${own}`)) return true;
  }
  return false;
}

export function shoppingMatchesAny(shopping: ShoppingItem[], aliases: string[]): boolean {
  return shopping.some((item) => {
    const haystack = [item.title, item.seller].filter((s): s is string => typeof s === "string" && s.length > 0);
    return haystack.some((field) => findAliasSpans(field, aliases).length > 0);
  });
}

export function deterministicMatch(answer: DeterministicInput, brand: BrandContext): DeterministicResult {
  const text = answer.answerText ?? "";
  const targetAliases = buildAliasList(brand.brandName, brand.aliases);
  const targetSpans = findAliasSpans(text, targetAliases);

  const competitorHits: Record<string, number> = {};
  const competitorGates: Record<string, GateResult> = {};
  const domainCompetitors: string[] = [];
  const cardCompetitors: string[] = [];
  for (const competitor of brand.competitors) {
    // Competitors run through the same alias builder and the same evidence gate as the target:
    // a competitor named with an ordinary word would otherwise inflate the SoV denominator.
    const aliases = buildAliasList(competitor.name, competitor.aliases ?? []);
    const spans = findAliasSpans(text, aliases);
    competitorHits[competitor.id] = spans.length;
    competitorGates[competitor.id] = gateSpans(text, spans);
    if (competitor.domain && answer.citations.some((c) => domainMatchesAny(c.domain, [competitor.domain as string]))) {
      domainCompetitors.push(competitor.id);
    }
    if (shoppingMatchesAny(answer.shopping, aliases)) cardCompetitors.push(competitor.id);
  }

  return {
    targetHits: targetSpans.length,
    targetSpans,
    targetGate: gateSpans(text, targetSpans),
    competitorHits,
    competitorGates,
    domainHits: {
      target: answer.citations.some((c) => domainMatchesAny(c.domain, brand.domains)),
      competitors: domainCompetitors,
    },
    cardHits: {
      target: shoppingMatchesAny(answer.shopping, targetAliases),
      competitors: cardCompetitors,
    },
  };
}
