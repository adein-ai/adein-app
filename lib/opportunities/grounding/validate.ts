// Grounding V1: the last gate before a recommendation is stored as visible.
// Deterministic, stored evidence only, no LLM. A failing rec is held for
// review (admin-only); valid recs continue normally.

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
  validation: { passed: boolean; failures: ValidationFailure[] };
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
  };
}

export type ValidationFailure =
  | "inventory_unavailable"
  | "competitor_domains_unavailable"
  | "create_matches_existing_page"
  | "missing_metric"
  | "missing_baseline"
  | "missing_control_label";

export const FAILURE_TEXT: Record<ValidationFailure, string> = {
  inventory_unavailable: "Site inventory unavailable, so we cannot confirm this page does not already exist.",
  competitor_domains_unavailable: "Competitor websites were unavailable, so we could not safely decide whether outreach is realistic.",
  create_matches_existing_page: "Says create, but a matching page already exists.",
  missing_metric: "No metric to measure the result.",
  missing_baseline: "No baseline value in the scan data.",
  missing_control_label: "No control label.",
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
const FACT_TAG = /\[\s*fact:\s*([a-z0-9_]+(?:\s*,\s*(?:fact:\s*)?[a-z0-9_]+)*)\s*\]/gi;

function keysOf(group: string): string[] {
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

const PRODUCT_CLAIM_SIGNAL =
  /\b(?:includes|offers|supports|integrates|costs|provides|allows)\b|\b(?:is|are)\s+(?:free|unlimited|certified|compliant|priced)\b|\b(?:plan|product|platform|tool|software|service)\b.{0,50}\bhas\b|[$€£₹]\s*\d/i;
const CONTENT_SUBJECT = /\b(?:page|article|brief|table|section|content|heading|outline)\s+(?:includes|offers|supports|provides|allows)\b/i;

/**
 * Deterministic fail-closed check for brand-specific product assertions. General
 * strategy and measured visibility sentences remain allowed; a sentence that
 * names the brand and makes a product/price/capability claim needs a fact tag.
 */
export function untaggedProductClaims(brief: string, brandName: string): string[] {
  const brand = brandName.trim().toLowerCase();
  if (!brand) return [];
  return brief
    .split(/(?<=[.!?])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean)
    .filter((sentence) => {
      const lower = sentence.toLowerCase();
      if (!PRODUCT_CLAIM_SIGNAL.test(sentence)) return false;
      // "The page includes an FAQ" is an implementation instruction/finding,
      // not a claim about a product. If the brand is named, remain conservative.
      if (!lower.includes(brand) && CONTENT_SUBJECT.test(sentence)) return false;
      if (/confirm this with the customer before publishing:/i.test(sentence)) return false;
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
