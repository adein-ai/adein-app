// Maps one Bright Data record to the common EngineAnswer envelope. Field names per engine come from the
// real vendor records in lib/visibility/v3/__fixtures__/collector/*.json (captured 2026-09-06/07).
// Nothing here knows the brand: this is still stage 1.
import {
  ANSWER_SECTION_HTML_MAX_BYTES,
  ANSWER_TEXT_MAX_CHARS,
  MAX_ADS_ITEMS,
  MAX_SHOPPING_ITEMS,
  type EngineId,
} from "../constants";
import { canonicalizeCitations, domainOf, unwrapRedirect, type RawCitationLike } from "../citations";
import { collectorRecordCostUsd } from "../pricing";
import { capHtml, cleanAnswerText, extractPageBuildId } from "../text-clean";
import type { AdItem, CollectorJobRecord, EngineAnswer, PromptJob, SearchMode, ShoppingItem } from "../types";
import { asArray, asRecord, asString, emptyAnswer, sanitizeSnippet } from "../engines/base";

export interface IngestContext {
  market: string;
  language: string;
  vendorJobId: string | null;
}

/** Minimum fields a record must carry before it counts as delivered (from the fixtures). */
const REQUIRED_FIELDS: Record<string, Array<{ key: string; type: "string" | "array" | "boolean" }>> = {
  chatgpt: [
    { key: "answer_text", type: "string" },
    { key: "citations", type: "array" },
    { key: "web_search_triggered", type: "boolean" },
  ],
  gemini: [{ key: "answer_text", type: "string" }],
  copilot: [
    { key: "answer_text", type: "string" },
    { key: "sources", type: "array" },
  ],
  ai_mode: [{ key: "answer_text", type: "string" }],
  perplexity: [{ key: "answer_text", type: "string" }],
};

export function schemaCheck(engine: EngineId, record: Record<string, unknown>): { ok: boolean; missing: string[] } {
  const required = REQUIRED_FIELDS[engine] ?? [{ key: "answer_text", type: "string" as const }];
  const missing: string[] = [];
  for (const { key, type } of required) {
    const value = record[key];
    const present =
      type === "string" ? typeof value === "string" : type === "array" ? Array.isArray(value) : typeof value === "boolean";
    if (!present) missing.push(key);
  }
  return { ok: missing.length === 0, missing };
}

/** ChatGPT is the only surface where the vendor forces the search toggle; the rest run the interface default. */
function searchModeFor(engine: EngineId, searchUsed: boolean | null): SearchMode {
  if (engine === "chatgpt") return "forced";
  if (searchUsed === false) return "none";
  return "vendor_default";
}

const CURRENCY_SYMBOLS: Record<string, string> = { "₹": "INR", $: "USD", "€": "EUR", "£": "GBP", "¥": "JPY" };

function parsePrice(value: unknown): { price: number | null; currency: string | null } {
  if (typeof value === "number") return { price: Number.isFinite(value) ? value : null, currency: null };
  if (typeof value !== "string") return { price: null, currency: null };
  const symbol = Object.keys(CURRENCY_SYMBOLS).find((s) => value.includes(s));
  const numeric = Number.parseFloat(value.replace(/[^0-9.]/g, ""));
  return { price: Number.isFinite(numeric) ? numeric : null, currency: symbol ? CURRENCY_SYMBOLS[symbol] : null };
}

function normalizeCurrency(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const trimmed = value.trim();
  if (CURRENCY_SYMBOLS[trimmed]) return CURRENCY_SYMBOLS[trimmed];
  return /^[A-Za-z]{3}$/.test(trimmed) ? trimmed.toUpperCase() : null;
}

function collapse(value: unknown): string | null {
  const s = asString(value);
  if (!s) return null;
  const out = s.replace(/\s+/g, " ").trim();
  return out || null;
}

/** chatgpt: shopping[] (title, merchants, price "₹580.50"); copilot: products[] (product_name, final_price, "₹"); ai_mode: shopping[] (seller, final_price, "INR"). */
export function toShoppingItem(raw: unknown): ShoppingItem | null {
  const r = asRecord(raw);
  const title = collapse(r.title) ?? collapse(r.product_name) ?? collapse(r.name);
  if (!title) return null;
  const parsed = parsePrice(r.final_price ?? r.price);
  const rating = typeof r.rating === "number" && Number.isFinite(r.rating) ? r.rating : null;
  const link = asString(r.link) ?? asString(r.product_url) ?? asString(r.url);
  return {
    title: title.slice(0, 300),
    seller: collapse(r.seller) ?? collapse(r.merchants) ?? collapse(r.merchant) ?? collapse(r.brand),
    price: parsed.price,
    currency: normalizeCurrency(r.currency) ?? parsed.currency,
    link: link && /^https?:\/\//i.test(link) ? link : null,
    rating,
  };
}

export function toAdItem(raw: unknown): AdItem | null {
  const r = asRecord(raw);
  const title = collapse(r.title) ?? collapse(r.name) ?? collapse(r.headline);
  const url = asString(r.url) ?? asString(r.link) ?? asString(r.product_url);
  const advertiser = collapse(r.advertiser) ?? collapse(r.seller) ?? collapse(r.merchant) ?? collapse(r.domain);
  if (!title && !url && !advertiser) return null;
  return { title: title ? title.slice(0, 300) : null, url: url && /^https?:\/\//i.test(url) ? url : null, advertiser };
}

/** chatgpt nests cards under ads.carousel_cards; ai_mode uses a bare array or null. */
function adsOf(record: Record<string, unknown>): AdItem[] {
  const value = record.ads;
  const list = Array.isArray(value) ? value : asArray(asRecord(value).carousel_cards);
  return list.map(toAdItem).filter((a): a is AdItem => a !== null).slice(0, MAX_ADS_ITEMS);
}

function shoppingOf(record: Record<string, unknown>): ShoppingItem[] {
  const list = Array.isArray(record.shopping) ? record.shopping : asArray(record.products);
  return list.map(toShoppingItem).filter((s): s is ShoppingItem => s !== null).slice(0, MAX_SHOPPING_ITEMS);
}

function isOpaqueGoogleRedirect(url: string): boolean {
  try {
    const u = new URL(url);
    return /(^|\.)google\.[a-z.]+$/.test(u.hostname.toLowerCase()) && (u.pathname === "/goto" || u.pathname === "/url");
  } catch {
    return false;
  }
}

function isGoogleHost(url: string): boolean {
  const domain = domainOf(url);
  return !!domain && /(^|\.)google\.[a-z.]+$/.test(domain);
}

/**
 * AI Mode citations are google.com/goto?url=<opaque token> wrappers. unwrapRedirect only resolves a wrapper
 * whose target is a plain URL; an opaque token cannot be resolved without following it, so it is dropped
 * (a google.com "citation" would poison citation share) and links_attached supplies any real URLs instead.
 * Google Shopping and knowledge-graph links inside links_attached are google-hosted and skipped too.
 */
function aiModeCitations(record: Record<string, unknown>): RawCitationLike[] {
  const out: RawCitationLike[] = [];
  let dropped = 0;
  for (const item of asArray(record.citations)) {
    const c = asRecord(item);
    const url = asString(c.url);
    if (!url) continue;
    const unwrapped = unwrapRedirect(url);
    if (isOpaqueGoogleRedirect(unwrapped)) {
      dropped += 1;
      continue;
    }
    out.push({ url: unwrapped, title: asString(c.title) });
  }
  if (dropped > 0) {
    for (const item of asArray(record.links_attached)) {
      const l = asRecord(item);
      const url = asString(l.url);
      if (!url) continue;
      const unwrapped = unwrapRedirect(url);
      if (isOpaqueGoogleRedirect(unwrapped) || isGoogleHost(unwrapped)) continue;
      out.push({ url: unwrapped, title: collapse(l.text) });
    }
  }
  return out;
}

function citationsOf(engine: EngineId, record: Record<string, unknown>): RawCitationLike[] {
  if (engine === "ai_mode") return aiModeCitations(record);
  const list = Array.isArray(record.citations) ? record.citations : asArray(record.sources);
  return list.map((item) => {
    const c = asRecord(item);
    let position: number | null = null;
    if (typeof c.position === "number") {
      // gemini positions are 0-based; copilot "position" is a character offset, so order of appearance is used.
      if (engine === "gemini") position = c.position + 1;
      else if (engine !== "copilot") position = c.position;
    }
    return { url: asString(c.url) ?? asString(c.href), title: asString(c.title), position };
  });
}

function sourcesConsultedOf(record: Record<string, unknown>): RawCitationLike[] {
  return asArray(record.search_sources).map((item) => {
    const s = asRecord(item);
    return { url: asString(s.url), title: asString(s.title), rank: typeof s.rank === "number" ? s.rank : null };
  });
}

function isoOrNull(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const t = Date.parse(value);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

function latencyOf(record: Record<string, unknown>): number | null {
  const sent = isoOrNull(record.prompt_sent_at);
  const done = isoOrNull(record.timestamp);
  if (!sent || !done) return null;
  return Math.max(0, Date.parse(done) - Date.parse(sent));
}

/** Only a vendor `error` is an error; a `warning` (L14) is informational and the record is still read. */
function vendorErrorOf(record: Record<string, unknown>): string | null {
  const value = record.error;
  if (value === null || value === undefined || value === "" || value === false) return null;
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return `vendor_error: ${sanitizeSnippet(text).slice(0, 160)}`;
}

const COUNTRY_RE = /^[A-Z]{2}$/;

/**
 * Country the vendor says it ran with; falls back to the echoed input so a missing top-level field is not a
 * mismatch. Anything that is not an ISO alpha-2 code is treated as unreported (S8): the raw vendor string
 * never reaches a stored error.
 */
function reportedCountry(record: Record<string, unknown>): string | null {
  const candidates = [asString(record.country), asString(asRecord(record.input).country)];
  for (const candidate of candidates) {
    const value = candidate?.trim().toUpperCase() ?? "";
    if (!value) continue;
    return COUNTRY_RE.test(value) ? value : null;
  }
  return null;
}

/**
 * Surfaces that can legitimately show no AI answer for a query. An empty answer there is an observation
 * (`no_surface`), never a failure. ChatGPT, Gemini and Perplexity always answer, so an empty record from
 * those is a collection error and still counts against delivery (a fallback trigger, by design).
 */
const SURFACE_OPTIONAL_ENGINES: readonly EngineId[] = ["ai_mode", "copilot", "ai_overview"];

/**
 * One vendor record -> EngineAnswer. Full page HTML (answer_html) is read only for the build id and never
 * stored; the answer-section fragment is capped. Every record costs one collector unit, errors included.
 */
export function recordToAnswer(
  engine: EngineId,
  record: Record<string, unknown>,
  context: IngestContext
): EngineAnswer {
  const generatedAt = isoOrNull(record.timestamp) ?? new Date().toISOString();
  const answer = emptyAnswer("ok", null, new Date(generatedAt));
  answer.vendorJobId = context.vendorJobId;
  answer.costUsd = collectorRecordCostUsd();
  answer.model = asString(record.model) ?? null;
  answer.latencyMs = latencyOf(record);
  answer.pageBuildId = asString(record.page_build_id) ?? extractPageBuildId(asString(record.answer_html)) ?? extractPageBuildId(asString(record.answer_section_html));

  const vendorError = vendorErrorOf(record);
  if (vendorError) {
    answer.status = "error";
    answer.error = vendorError;
    return answer;
  }
  const country = reportedCountry(record);
  if (country && country !== context.market) {
    answer.status = "error";
    answer.error = `country_mismatch: expected ${context.market}, vendor ran ${country}`;
    return answer;
  }
  const text = cleanAnswerText(asString(record.answer_text) ?? asString(record.answer_text_raw));
  if (text && /^unable to connect(?:\s+retry)?[.!]?$/i.test(text.trim())) {
    answer.status = "error";
    answer.error = "vendor_interface_error: unable_to_connect";
    return answer;
  }
  if (!text) {
    if (SURFACE_OPTIONAL_ENGINES.includes(engine)) {
      answer.status = "no_surface";
      answer.searchUsed = null;
      answer.searchMode = "none";
      return answer;
    }
    answer.status = "error";
    answer.error = "empty_answer";
    return answer;
  }

  const searchUsed = typeof record.web_search_triggered === "boolean" ? record.web_search_triggered : null;
  const query = asString(record.web_search_query);
  answer.answerText = text;
  const markdown = asString(record.answer_text_markdown);
  answer.answerMarkdown = markdown ? markdown.slice(0, ANSWER_TEXT_MAX_CHARS) : null;
  answer.answerSectionHtml = capHtml(asString(record.answer_section_html), ANSWER_SECTION_HTML_MAX_BYTES);
  answer.searchUsed = searchUsed;
  answer.searchMode = searchModeFor(engine, searchUsed);
  answer.searchQueries = query && query.trim() ? [query.trim()] : [];
  answer.citations = canonicalizeCitations(citationsOf(engine, record), true);
  answer.sourcesConsulted = canonicalizeCitations(sourcesConsultedOf(record), true);
  answer.shopping = shoppingOf(record);
  answer.ads = adsOf(record);
  return answer;
}

export interface MapContext extends IngestContext {
  engine: EngineId;
}

/** Records map to jobs by 1-based index (the position we submitted). A job with no record gets null. */
export function mapSnapshotToJobs(
  records: CollectorJobRecord[],
  jobs: PromptJob[],
  context: MapContext
): Array<{ job: PromptJob; answer: EngineAnswer | null }> {
  const byIndex = new Map<number, Record<string, unknown>>();
  for (const record of records) {
    // First record per index wins; a vendor retry can duplicate an index.
    if (record.index > 0 && !byIndex.has(record.index)) byIndex.set(record.index, record.raw);
  }
  return jobs.map((job, i) => {
    const raw = byIndex.get(i + 1);
    return { job, answer: raw ? recordToAnswer(context.engine, raw, context) : null };
  });
}
