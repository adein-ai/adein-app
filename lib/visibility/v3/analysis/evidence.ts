// Brand-mention evidence gate. Stage 2 only.
//
// Problem this solves: alias matching is case-insensitive, so the adjective in
// "a minimalist formula" was counted as a mention of the brand Minimalist. Three such
// false positives were confirmed in the 2026-09-08 volatility audit and they moved the
// published rate by 4.2 points on a 24-answer round.
//
// Rule: an alias that is also an ordinary word may only be counted when the text itself
// supports a brand reading. Every counted mention carries the evidence that justified it,
// so a customer can inspect why an answer was scored as a mention.
//
// Capitalisation alone is deliberately NOT sufficient (audit finding D7): sentence-initial
// "Minimalist moisturisers are popular" is capitalised and still descriptive.
import type { MentionSpan } from "../types";

export type EvidenceKind =
  | "unambiguous" // the alias is not an ordinary word, no extra evidence needed
  | "proper_noun" // capitalised mid-sentence
  | "possessive" // "Minimalist's ..."
  | "brand_marker" // "by Minimalist", "Minimalist offers"
  | "list_item" // heads a bullet or numbered recommendation
  | "corroborated"; // another signal in the same answer confirms the brand

export type RejectionReason =
  | "descriptive_use" // "a minimalist formula"
  | "uncorroborated"; // ordinary word, no supporting signal anywhere in the answer

/** A span that cleared the gate, with the evidence that cleared it. */
export interface AcceptedSpan extends MentionSpan {
  evidence: EvidenceKind;
  /** Text around the mention, for customer-facing inspection. */
  snippet: string;
}

export interface RejectedSpan extends MentionSpan {
  reason: RejectionReason;
  snippet: string;
}

/** Spans whose verdict depends on signals only known after LLM extraction. */
export interface PendingSpan extends MentionSpan {
  snippet: string;
}

export interface GateResult {
  accepted: AcceptedSpan[];
  pending: PendingSpan[];
  rejected: RejectedSpan[];
}

/**
 * Ordinary words that are also live brand names in our markets. A single-token alias on this
 * list needs supporting evidence; anything else is accepted on the match alone.
 *
 * Kept explicit rather than derived from a dictionary: a dictionary would flag far more names
 * and silently undercount real mentions, which is the more expensive error. Extend this list
 * when a customer brand collides with ordinary usage.
 */
export const AMBIGUOUS_SINGLE_WORDS = new Set([
  "minimalist",
  "simple",
  "ordinary",
  "honest",
  "pure",
  "natural",
  "basic",
  "essential",
  "clean",
  "fresh",
  "glow",
  "bloom",
  "dew",
  "plum",
  "dot",
  "key",
  "first",
  "prime",
  "native",
  "method",
  "function",
  "body",
  "beauty",
  "skin",
  "face",
  "true",
  "real",
  "good",
  "better",
  "best",
  "well",
  "calm",
  "bare",
  "raw",
  "wild",
  "olive",
  "rose",
  "sage",
  "sugar",
  "sun",
  "stone",
  "vital",
  "luxe",
  "forest",
  "earth",
  "mama",
  "aesthetic",
  "derma",
]);

/**
 * Phrases that, immediately before a lowercase name, mark it as an entity.
 *
 * Only consulted after the descriptive tests have run. An earlier version checked these first
 * and, because they contain ordinary English, accepted "come from minimalist formulations" and
 * "like minimalist packaging" as brand mentions.
 */
const MARKER_BEFORE =
  /(?:\bby|\bfrom|\btry|\bsuch as|\bbrands like|\bincluding|\bcheck out|\brecommend(?:s|ed)?|\boffered by)\s*[:,-]?\s*$/i;

/**
 * Phrases that, immediately after a lowercase name, mark it as an entity.
 *
 * Deliberately excludes "products", "line", "range" and "has": those follow an adjective at
 * least as often as they follow a brand, and a brand called Clean or Pure would otherwise be
 * credited with every "clean products" in the corpus.
 */
const MARKER_AFTER =
  /^\s*(?:offers?\b|sells?\b|launched\b|'s\b|’s\b|,\s*(?:a|an|the)\s+(?:brand|company|label))/i;

/** Determiners and intensifiers that mark the following word as a description. */
const DESCRIPTIVE_BEFORE = /(?:\ba|\ban|\bthe|\bvery|\bmore|\bmost|\bless|\bquite|\bso|\btruly|\bfairly|\bits|\btheir|\bmy|\byour|\bour)\s+$/i;

/**
 * Nouns an ordinary-word brand name commonly modifies. "minimalist formula", "clean products",
 * "natural ingredients": in each the word is doing an adjective's job, not naming a company.
 * A specific list, because the earlier rule (any lowercase word) was both too broad in one
 * direction and never reached in the other.
 */
const DESCRIPTIVE_AFTER =
  /^\s+(?:formul\w*|product\w*|ingredient\w*|packaging|routine\w*|skincare|approach\w*|design\w*|brand\w*|option\w*|pick\w*|line\w*|range\w*|label\w*|aesthetic\w*|look\w*|style\w*|blend\w*|serum\w*|cream\w*|moisturi[sz]er\w*|cleanser\w*|alternative\w*|choice\w*|version\w*|way\w*|option|feel|vibe\w*)\b/i;

const LIST_HEAD = /(?:^|\n)\s*(?:[-*•–]|\d+[.)])\s*(?:\*\*)?\s*$/;

function isSentenceInitial(text: string, start: number): boolean {
  const before = text.slice(Math.max(0, start - 200), start);
  const trimmed = before.replace(/[\s"'“‘(\[*_#>]+$/u, "");
  if (trimmed.length === 0) return true;
  return /[.!?:;\n]$/.test(trimmed);
}

function snippetAround(text: string, start: number, end: number, radius = 90): string {
  const from = Math.max(0, start - radius);
  const to = Math.min(text.length, end + radius);
  const prefix = from > 0 ? "…" : "";
  const suffix = to < text.length ? "…" : "";
  return `${prefix}${text.slice(from, to).replace(/\s+/g, " ").trim()}${suffix}`;
}

/**
 * True when the alias needs supporting evidence before it can be counted.
 * Multi-token aliases ("Dot & Key") are never ambiguous: ordinary prose does not
 * reproduce a two-word brand name by accident.
 */
export function isAmbiguousAlias(alias: string): boolean {
  const tokens = alias.trim().toLowerCase().split(/[\s\-_&]+/).filter(Boolean);
  if (tokens.length !== 1) return false;
  return AMBIGUOUS_SINGLE_WORDS.has(tokens[0]);
}

export type SpanVerdict =
  | { status: "accepted"; span: AcceptedSpan }
  | { status: "pending"; span: PendingSpan }
  | { status: "rejected"; span: RejectedSpan };

/**
 * Classifies one alias match. Text-only: signals that need the LLM extraction or the
 * citation set produce "pending", resolved later by resolvePending.
 */
export function classifySpan(text: string, span: MentionSpan): SpanVerdict {
  const snippet = snippetAround(text, span.start, span.end);
  if (!isAmbiguousAlias(span.alias)) {
    return { status: "accepted", span: { ...span, evidence: "unambiguous", snippet } };
  }

  const matched = text.slice(span.start, span.end);
  const before = text.slice(Math.max(0, span.start - 60), span.start);
  const after = text.slice(span.end, Math.min(text.length, span.end + 60));
  const capitalised = /^\p{Lu}/u.test(matched);
  const sentenceInitial = isSentenceInitial(text, span.start);

  // Capitalised mid-sentence is the ordinary way a model names a brand, and prose does not
  // capitalise an adjective mid-sentence, so these are decided on their own.
  if (capitalised) {
    if (/^\s*(?:'s|’s)\b/.test(after)) {
      return { status: "accepted", span: { ...span, evidence: "possessive", snippet } };
    }
    if (LIST_HEAD.test(before)) {
      return { status: "accepted", span: { ...span, evidence: "list_item", snippet } };
    }
    if (!sentenceInitial) {
      return { status: "accepted", span: { ...span, evidence: "proper_noun", snippet } };
    }
    // Sentence-initial: "Minimalist routines suit beginners" is capitalised and descriptive,
    // so this cannot be decided from the text alone.
    return { status: "pending", span: { ...span, snippet } };
  }

  // Lowercase from here. Descriptive usage is tested BEFORE the entity markers, because the
  // markers contain ordinary English and would otherwise swallow the cases this gate exists for.
  if (DESCRIPTIVE_BEFORE.test(before) || DESCRIPTIVE_AFTER.test(after)) {
    return { status: "rejected", span: { ...span, reason: "descriptive_use", snippet } };
  }
  if (MARKER_BEFORE.test(before) || MARKER_AFTER.test(after)) {
    return { status: "accepted", span: { ...span, evidence: "brand_marker", snippet } };
  }

  // Bare lowercase with nothing either way: undecidable from the text alone.
  return { status: "pending", span: { ...span, snippet } };
}

/** Runs the text-only gate over every span of one entity. */
export function gateSpans(text: string, spans: MentionSpan[]): GateResult {
  const accepted: AcceptedSpan[] = [];
  const pending: PendingSpan[] = [];
  const rejected: RejectedSpan[] = [];
  for (const span of spans) {
    const verdict = classifySpan(text, span);
    if (verdict.status === "accepted") accepted.push(verdict.span);
    else if (verdict.status === "rejected") rejected.push(verdict.span);
    else pending.push(verdict.span);
  }
  return { accepted, pending, rejected };
}

export interface Corroboration {
  /** The brand-agnostic extractor independently named this brand in this answer. */
  llmNamed: boolean;
  /** A citation resolved to this brand's own domain. */
  domainHit: boolean;
  /** A shopping or product card named this brand. */
  cardHit: boolean;
}

/**
 * Resolves pending spans once answer-level signals are known.
 *
 * A pending span is promoted when anything else in the same answer confirms the brand is
 * genuinely present: an independent extraction, its own cited domain, a product card, or
 * another occurrence of the same alias that already cleared the gate on its own.
 */
export function resolvePending(result: GateResult, corroboration: Corroboration): GateResult {
  const corroborated =
    corroboration.llmNamed ||
    corroboration.domainHit ||
    corroboration.cardHit ||
    result.accepted.length > 0;
  if (!corroborated) {
    return {
      accepted: result.accepted,
      pending: [],
      rejected: [...result.rejected, ...result.pending.map((s) => ({ ...s, reason: "uncorroborated" as const }))],
    };
  }
  const promoted: AcceptedSpan[] = result.pending.map((s) => ({ ...s, evidence: "corroborated" as const }));
  return {
    accepted: [...result.accepted, ...promoted].sort((a, b) => a.start - b.start),
    pending: [],
    rejected: result.rejected,
  };
}
