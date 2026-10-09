// Grounding V1: deterministic, stored evidence only, no LLM. Failed checks
// become a customer-visible Early signal with the reason; they never hide a card.

import type { ActionMode, ControlLabel, RecType } from "../rec-types";
import { CONTENT_REC_TYPES } from "../rec-types";
import type { Metric } from "./measure";
import type { FindingId } from "./page-checks";

export interface Grounding {
  version: 1;
  /** null = not a content rec (no "create" advice to ground). */
  mode: ActionMode | null;
  subject: string | null;
  matchedUrls: string[];
  relatedUrls: string[];
  weakMatches: string[];
  inventory: { ok: boolean; source: string; urlCount: number; reason: string | null };
  findings: FindingId[];
  control: ControlLabel;
  metric: Metric;
  checkpointDays: number;
  evaluateDays: number;
  /** Citation gap whose domain is a tracked competitor's saved website. */
  competitorSite?: boolean;
  /**
   * Competitor card only: the competitor's own pages AI engines cite for these
   * prompts. Evidence for "the page yours has to beat", never a card of its own.
   */
  competitorSources?: CompetitorSource[];
  /** Other existing pages on the same subject and what to fix on each (improve mode). */
  pageFixes?: PageFix[];
  /** Placement card: the competitor that publishes this roundup. */
  hostedBy?: string;
  /** Placement card: page type of the cited page (Peec URL types). */
  pageType?: string;
  /** Placement card: the exact pages on that site to be added to. */
  placementUrls?: string[];
  /** "Beat the page AI cites" card: the roundups the brand's page is measured against. */
  benchmarks?: Benchmark[];
  /** Work card: the specific, verified changes to make (V2). Empty = no card, an observation. */
  changes?: string[];
  /** Legacy field name: why this card needs an early-signal label. */
  holdDetail?: string;
  /** May this card be labelled Critical: concrete action and enough evidence (V2). */
  criticalEligible?: boolean;
  /**
   * Shown, but not fully verified (founder decision 2026-10-09): the honest reason, in one
   * sentence the customer sees. Such cards are labelled "Early signal" and rank lower.
   */
  earlySignal?: string;
  validation: { passed: boolean; failures: ValidationFailure[] };
}

export interface Benchmark {
  url: string;
  domain: string;
  citations: number;
  pageType: string;
}

export interface PageFix {
  url: string;
  findings: FindingId[];
}

export interface CompetitorSource {
  domain: string;
  prompts: string[];
  engines: string[];
}

/** The part of grounding a customer may see. No validation, inventory or weak-match detail. */
export interface PublicGrounding {
  version: 1;
  mode: ActionMode | null;
  matchedUrls: string[];
  findings: FindingId[];
  control: ControlLabel;
  metric: { name: string; baseline: number | null; unit: "percent" | "count"; sampleCount: number };
  checkpointDays: number;
  evaluateDays: number;
  competitorSite: boolean;
  competitorSources: CompetitorSource[];
  pageFixes: PageFix[];
  hostedBy: string | null;
  pageType: string | null;
  placementUrls: string[];
  benchmarks: Benchmark[];
  changes: string[];
  /** Why this card is an early signal; null for a verified card. */
  earlySignal: string | null;
}

const MODES = new Set(["create", "improve", "consolidate", "unknown"]);
const CONTROLS = new Set(["in_house", "needs_customers", "needs_third_party"]);

/** Shape-checks stored jsonb and strips admin-only fields. Anything malformed -> null. */
export function toPublicGrounding(raw: unknown): PublicGrounding | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const g = raw as Record<string, unknown>;
  const m = g.metric as Record<string, unknown> | undefined;
  if (g.version !== 1 || !m || typeof m.name !== "string" || !CONTROLS.has(String(g.control))) return null;
  const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  const days = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : null);
  const checkpointDays = days(g.checkpointDays);
  const evaluateDays = days(g.evaluateDays);
  if (checkpointDays === null || evaluateDays === null) return null;
  const mode = g.mode === null ? null : MODES.has(String(g.mode)) ? (g.mode as ActionMode) : null;
  const matchedUrls = strings(g.matchedUrls);
  return {
    version: 1,
    mode: (mode === "improve" || mode === "consolidate") && matchedUrls.length === 0 ? null : mode,
    matchedUrls,
    findings: strings(g.findings) as FindingId[],
    control: g.control as ControlLabel,
    metric: {
      name: m.name,
      baseline: typeof m.baseline === "number" && Number.isFinite(m.baseline) ? m.baseline : null,
      unit: m.unit === "count" ? "count" : "percent",
      sampleCount: typeof m.sampleCount === "number" && Number.isFinite(m.sampleCount) ? m.sampleCount : 0,
    },
    checkpointDays,
    evaluateDays,
    competitorSite: g.competitorSite === true,
    competitorSources: Array.isArray(g.competitorSources)
      ? (g.competitorSources as Array<Record<string, unknown>>)
          .filter((s) => s && typeof s.domain === "string")
          .slice(0, 5)
          .map((s) => ({ domain: String(s.domain), prompts: strings(s.prompts).slice(0, 5), engines: strings(s.engines) }))
      : [],
    hostedBy: typeof g.hostedBy === "string" && g.hostedBy ? g.hostedBy : null,
    pageType: typeof g.pageType === "string" && g.pageType ? g.pageType : null,
    placementUrls: strings(g.placementUrls).filter((u) => /^https?:\/\//.test(u)).slice(0, 5),
    benchmarks: Array.isArray(g.benchmarks)
      ? (g.benchmarks as Array<Record<string, unknown>>)
          .filter((b) => b && typeof b.url === "string" && typeof b.domain === "string")
          .slice(0, 8)
          .map((b) => ({
            url: String(b.url),
            domain: String(b.domain),
            citations: typeof b.citations === "number" && Number.isFinite(b.citations) ? b.citations : 0,
            pageType: String(b.pageType ?? "article"),
          }))
      : [],
    changes: strings(g.changes).slice(0, 8),
    earlySignal: typeof g.earlySignal === "string" && g.earlySignal ? g.earlySignal : null,
    pageFixes: Array.isArray(g.pageFixes)
      ? (g.pageFixes as Array<Record<string, unknown>>)
          .filter((f) => f && typeof f.url === "string")
          .slice(0, 4)
          .map((f) => ({ url: String(f.url), findings: strings(f.findings) as FindingId[] }))
      : [],
  };
}

export type ValidationFailure =
  | "inventory_unavailable"
  | "competitor_domains_unavailable"
  | "create_matches_existing_page"
  | "missing_metric"
  | "missing_baseline"
  | "missing_control_label"
  // V2 (2026-10-09): uncertainty is shown as an early signal, never as a confident card.
  | "page_type_uncertain"
  | "fetch_blocked"
  | "ownership_unverified"
  | "listing_unverified"
  | "not_relevant_to_offering"
  | "page_match_uncertain"
  | "no_concrete_action"
  | "inventory_incomplete"
  | "sparse_data";

export const FAILURE_TEXT: Record<ValidationFailure, string> = {
  inventory_unavailable: "Site inventory unavailable, so we cannot confirm this page does not already exist.",
  competitor_domains_unavailable: "Competitor websites were unavailable, so we could not safely decide whether outreach is realistic.",
  create_matches_existing_page: "Says create, but a matching page already exists.",
  missing_metric: "No metric to measure the result.",
  missing_baseline: "No baseline value in the scan data.",
  missing_control_label: "No control label.",
  page_type_uncertain: "We could not tell what kind of page the cited page is.",
  fetch_blocked: "The cited page could not be read (blocked or unreachable).",
  ownership_unverified: "We could not confirm who publishes the cited page.",
  listing_unverified: "We could not confirm the brand sells on this retailer, has a matching product, and is missing from the page.",
  not_relevant_to_offering: "The topic does not match anything the brand sells.",
  page_match_uncertain: "We could not confidently match the brand's own page for these prompts.",
  no_concrete_action: "No specific, verifiable change was found.",
  inventory_incomplete: "The brand's site could not be fully read, so we cannot say a page is missing.",
  sparse_data: "Not enough scan data yet.",
};

export function validateGrounding(
  recType: RecType,
  g: Omit<Grounding, "validation">
): Grounding["validation"] {
  const failures: ValidationFailure[] = [];
  if (CONTENT_REC_TYPES.has(recType) && g.mode !== null) {
    if (g.mode === "unknown") failures.push("inventory_unavailable");
    if (g.mode === "create" && g.matchedUrls.length > 0) failures.push("create_matches_existing_page");
  }
  if (!g.metric || !g.metric.name) failures.push("missing_metric");
  else if (g.metric.baseline === null || !Number.isFinite(g.metric.baseline)) failures.push("missing_baseline");
  if (!g.control) failures.push("missing_control_label");
  return { passed: failures.length === 0, failures };
}

// ── Brief claims (check 2) ───────────────────────────────────────────────────

// One tag may carry several keys: [fact:a] or [fact:a, fact:b] or [fact:a, b].
export const FACT_TAG = /\[\s*fact:\s*([a-z0-9_]+(?:\s*,\s*(?:fact:\s*)?[a-z0-9_]+)*)\s*\]/gi;

export function keysOf(group: string): string[] {
  return group
    .split(",")
    .map((k) => k.trim().replace(/^fact:\s*/i, "").toLowerCase())
    .filter(Boolean);
}

/** Every key in every [fact:...] tag must name an active fact. Returns unknown keys. */
export function unknownFactKeys(brief: string, activeKeys: ReadonlySet<string>): string[] {
  const unknown = new Set<string>();
  for (const m of brief.matchAll(FACT_TAG)) {
    for (const key of keysOf(m[1])) if (!activeKeys.has(key)) unknown.add(key);
  }
  // A malformed tag ("[fact: ]", "[fact:Free Plan]") is never silently accepted.
  // Also an unclosed tag at a line or text end ("[fact:free_pl" from a cut-off draft).
  for (const m of brief.matchAll(/\[\s*fact:[^\]\n]*(\]|$)/gim)) {
    if (!m[0].match(new RegExp(FACT_TAG.source, "i"))) unknown.add(m[0]);
  }
  return [...unknown];
}

/** Check numbers against the adjacent tagged quote, not any fact in the workspace. */
export function taggedNumberMismatches(brief: string, quotes: ReadonlyMap<string, string>): string[] {
  const issues: string[] = [];
  const numbers = (text: string) => [...text.matchAll(/\b\d+(?:[,.]\d+)*\b/g)].map((m) => m[0].replace(/,/g, ""));
  for (const line of brief.split(/\r?\n/)) {
    let from = 0;
    for (const match of line.matchAll(FACT_TAG)) {
      // A tag applies to the claim immediately before it. Sentence/semicolon
      // boundaries exclude card metrics and numbered implementation steps.
      const preceding = line.slice(from, match.index).trimEnd().split(/;|(?<=[.!?])\s+/).at(-1) ?? "";
      const claim = preceding.replace(/^\s*\d+[.)]\s+/, "");
      const supported = new Set(keysOf(match[1]).flatMap((key) => numbers(quotes.get(key) ?? "")));
      // Check explicit counts/units only; model names such as "Pro 5" are not
      // quantities. Other numeric semantics remain the entailment review's job.
      const quantities = [...claim.matchAll(/\b(\d+(?:[,.]\d+)*)\s*(?=(?:free\s+)?(?:logic tools?|question types?|responses?|exports?|integrations?|users?|seats?|mm|cm|ml|mg|gb|tb|percent)\b|\s*%)/gi), ...claim.matchAll(/[$€£₹]\s*(\d+(?:[,.]\d+)*)/g)].map((m) => m[1].replace(/,/g, ""));
      for (const number of quantities) {
        if (!supported.has(number)) issues.push(`The number ${number} is not supported by its adjacent fact tag ${match[0]}. Use the fact that states that number and subject.`);
      }
      from = match.index! + match[0].length;
    }
  }
  return issues;
}

const PRODUCT_CLAIM_SIGNAL =
  /\b(?:includes|offers|supports|integrates|costs|provides|allows)\b|\b(?:is|are)\s+(?:free|unlimited|certified|compliant|priced|rigorous|professional|advanced|research[- ]grade)\b|\b(?:built|designed|made|ideal|suited|suitable)\s+for\b|\b(?:plan|product|platform|tool|software|service)\b.{0,50}\bhas\b(?!\s+(?:not\s+)?\w+ed\b)|[$€£₹]\s*\d/i;
// Weaker claim verbs: a claim only when the sentence names the brand ("That sentence gives
// AI assistants an answer" explains a change; "Onlinesurvey.ai gives teams X" is a claim).
const BRAND_CLAIM_SIGNAL = /\bhas\b(?!\s+(?:not\s+)?\w+ed\b)|\b(?:lets|gives|comes with|works with)\b|\b(?!paste-ready\b)[\w-]+-ready\b/i;
// "state what it offers" describes a page; it claims nothing about the product.
const WHAT_IT_DOES = /\bwhat\s+(?:\S+\s+){0,3}?(?:includes|offers|supports|provides|costs|allows)\b/gi;
const CONTENT_SUBJECT = /\b(?:page|article|brief|table|section|content|heading|outline|title|h1|opening|listing|attributes|reply)\s+(?:includes|offers|supports|provides|allows|has|gives)\b/i;

/** Both labels the writer has been told to use for a withheld claim. */
const CONFIRM_LINE = /^(?:customer confirmation required:|confirm this with the customer before publishing:)/i;

// Positioning and category language that no feature fact establishes on its own.
const POSITIONING = [
  /\bai[- ]native\b/i,
  /\ball[- ]in[- ]one\b/i,
  /\b(?:full|whole|entire|one|single)\s+workflow\b/i,
  /\bend[- ]to[- ]end\b/i,
  /\bin one place\b/i,
  /\b(?:built|designed|made|ideal|perfect|suited|suitable)\s+for\b/i,
  /\bresearch[- ]grade\b/i,
  /\b(?:professional|rigorous|advanced|enterprise[- ]grade|powerful|comprehensive)\b/i,
  /\b(?:is|as)\s+an?\s+(?:[\w-]+\s+){0,3}(?:platform|tool|software|solution|app|service|suite)\b/i,
];

/**
 * Deterministic checks on every "Paste-ready copy:" line: no URL, and no positioning or
 * category claim unless a fact's exact quote contains that wording.
 */
export function pasteReadyCopyIssues(brief: string, quotes: Iterable<string>): string[] {
  const quoteText = [...quotes].join("\n").toLowerCase();
  const issues: string[] = [];
  for (const m of brief.matchAll(/^\s*Paste-ready copy:[ \t]*(.*)$/gim)) {
    const copy = m[1].replace(FACT_TAG, "");
    if (/\bhttps?:\/\/|\bwww\.|\b[a-z0-9-]+\.(?:com|ai|io|co|net|org)\/\S/i.test(copy)) {
      issues.push(`Remove the URL from this Paste-ready copy line: "${m[1].trim().slice(0, 160)}".`);
    }
    for (const pattern of POSITIONING) {
      const hit = copy.match(pattern)?.[0];
      if (hit && !quoteText.includes(hit.toLowerCase())) {
        issues.push(`Paste-ready copy says "${hit}", which no fact quote states. Remove it; state only fact quotes, each with its tag.`);
      }
    }
  }
  return issues;
}

/**
 * Deterministic fail-closed check for brand-specific product assertions. General
 * strategy and measured visibility sentences remain allowed; a sentence that
 * names the brand and makes a product/price/capability claim needs a fact tag.
 */
export function untaggedProductClaims(brief: string, brandName: string, buyerPrompts: readonly string[] = []): string[] {
  const brand = brandName.trim().toLowerCase();
  if (!brand) return [];
  // Exempt only the exact contents of a quoted known question. Keep the rest
  // of the sentence, so a real assertion alongside the question is still checked.
  let assertions = brief;
  // Match quoted spans after normalising case, punctuation and spacing (as recipes.ts does).
  const normQ = (t: string) => t.toLowerCase().replace(/[“”"'‘’?.!,]/g, "").replace(/\s+/g, " ").trim();
  const known = new Set(buyerPrompts.filter(Boolean).map(normQ));
  if (known.size > 0) {
    assertions = assertions.replace(/"([^"\n]+)"|“([^”\n]+)”|‘([^’\n]+)’/g, (span, a, b, c) =>
      known.has(normQ(a ?? b ?? c ?? "")) ? '"[buyer question]"' : span
    );
  }
  // A customer-confirmation line withholds a claim; it never makes one.
  assertions = assertions
    .split("\n")
    .filter((line) => !CONFIRM_LINE.test(line.trim()))
    .join("\n");
  // Keep a trailing sentence tag attached to its claim across punctuation.
  assertions = assertions.replace(/([.!?])[ \t]+(?=\[\s*fact:)/gi, "$1");
  return assertions
    .split(/(?<=[.!?])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean)
    .filter((sentence) => {
      const lower = sentence.toLowerCase();
      const body = sentence.replace(WHAT_IT_DOES, "").replace(/^paste-ready copy:\s*/i, "");
      if (!PRODUCT_CLAIM_SIGNAL.test(body) && !(lower.includes(brand) && BRAND_CLAIM_SIGNAL.test(body))) return false;
      // "The page includes an FAQ" is an implementation instruction/finding,
      // not a claim about a product. If the brand is named, remain conservative.
      if (!lower.includes(brand) && CONTENT_SUBJECT.test(sentence)) return false;
      if (CONFIRM_LINE.test(sentence)) return false;
      return !new RegExp(FACT_TAG.source, "i").test(sentence);
    })
    .slice(0, 10);
}

/** Replace fact tags with one readable source reference; repeated sources in a row collapse. */
export function renderFactTags(brief: string, sources: ReadonlyMap<string, string>): string {
  const rendered = brief.replace(FACT_TAG, (_, group: string) => {
    const urls = [...new Set(keysOf(group).map((k) => sources.get(k)).filter((u): u is string => Boolean(u)))];
    return urls.length ? ` (source: ${urls.join(", ")})` : "";
  });
  return rendered
    .replace(/(\(source: ([^)]+)\))(\s*\(source: \2\))+/g, "$1")
    .replace(/ +\(source:/g, " (source:");
}
