// Work cards (Recommendation Quality V2, 2026-10-09). One card per piece of work:
//   improve <a specific page of the brand> with <verified changes>, or
//   create <a page answering a buyer question> when the site has no suitable page,
// plus placement cards for pages the brand can realistically be added to.
// Competitor wins, cited pages and prompts are the EVIDENCE for a card, never the card.
// Anything ClerAEO cannot verify is shown as an Early signal with the exact reason.
//
// Team rules implemented here (numbers are the team's 15 points): 2-4 ownership and
// retailers, 4 listings, 5 content and intent matching, 6 missing vs unverifiable,
// 7 product relevance, 8 concrete competitor work, 9 specific improvements, 10 dedupe by
// work, 11 evidence threshold, 12 competitor roundups as benchmarks, 14 early-signal reasons.

import { eligibleInWindow } from "@/lib/competitor-analysis";
import { parseUrlParts } from "@/lib/citations";
import { classifySourceType } from "@/lib/source-types";
import type { VisibilitySampleInput } from "@/lib/visibility/types";
import type { OpportunityCandidate } from "./detectors";
import { canonicalCitedUrl, readableSlug, type PageType } from "./cited-pages";
import { factsForBrand, type CachedPage, type StoredPageFacts } from "./cited-page-cache";
import { classifyContent, namesIn, type Classification, type ContentFacts } from "./page-content";
import { competingNames, normName, publisherOf, sellerPublisher, type CompetitorSite, type Publisher } from "./ownership";
import {
  bodyArea,
  contentWords,
  groupLabel,
  ownPageRole,
  promptIntent,
  sharedWords,
  specificTerms,
  TARGET_ROLES,
  topicKey,
  type Intent,
  type PageRole,
  type TermHit,
} from "./intent";
import { metricFor } from "./grounding/measure";
import type { PageFacts } from "./grounding/page-checks";
import { FAILURE_TEXT, validateGrounding, type Benchmark, type CompetitorSource, type Grounding, type ValidationFailure } from "./grounding/validate";
import { DETECTOR_VERSION, TIME_TO_EFFECT, controlFor, type RecType } from "./rec-types";

/** Below this the analysis is incomplete: no work or placement cards (team point 14). */
export const MIN_ANSWERS = 20;
export const MIN_ENGINES = 2;
/** Team point 11: two distinct prompts or three citations (a page counted once per answer). */
const MIN_PROMPTS = 2;
const MIN_CITATIONS = 3;
const MAX_OWN_FETCHES = 20;
const MAX_CITED_PAGES = 25;
const CREATE_MIN_INVENTORY = 15;

export interface WorkInput {
  brandName: string;
  aliases: string[];
  websiteUrl: string;
  samples: VisibilitySampleInput[];
  windowDays: number;
  now: Date;
  inventory: { ok: boolean; source: string; reason: string | null; urls: string[]; pages: Record<string, PageFacts & { fetchedAt?: string }> };
  competitorSites: CompetitorSite[];
  /** Retailer domains the brand sells on (brand profile "Where do you sell?"). null = never answered. */
  salesChannels: string[] | null;
  /** Extra text describing what the brand sells (stored product facts). */
  offeringText: string[];
  trackedCompetitorCount: number;
}

export interface WorkDeps {
  /** Cited pages with cached content facts (fetches what is missing, within the time budget). */
  resolveCited: (urls: string[], needsModel: (facts: StoredPageFacts, url: string) => boolean) => Promise<Map<string, CachedPage>>;
  /** Fetch and analyse the brand's own pages (same polite crawler as Grounding V1). */
  fetchOwn: (urls: string[]) => Promise<PageFacts[]>;
}

export interface Observation {
  text: string;
  prompts: string[];
}

export interface WorkResult {
  candidates: Array<OpportunityCandidate & { grounding: Grounding }>;
  observations: Observation[];
  /** Own pages fetched this run, to merge into the stored inventory. */
  ownFacts: PageFacts[];
  incomplete: { reason: "sparse_data"; answers: number; engines: number } | null;
}

interface LostPrompt {
  prompt: string;
  intent: Intent;
  key: string;
  terms: TermHit[];
  engines: Set<string>;
  competitors: Map<string, number>;
  lostAnswers: number;
  /** Cited page URL -> answers citing it (once per answer). */
  cited: Map<string, number>;
  /** Cited page URL -> engines whose answers cited it. */
  citedOn: Map<string, Set<string>>;
}

const key = (s: string) => s.trim().toLowerCase();

function pathOf(url: string): string {
  const p = parseUrlParts(url);
  return p ? (p.path === "/" ? p.domain : p.path.replace(/\/+$/, "")) : url;
}

/** Card identity for a page: host plus path, so shop.brand.com/about and brand.com/about stay separate. */
function cardPageKey(url: string): string {
  const p = parseUrlParts(url);
  return p ? `${p.domain}${p.path.replace(/\/+$/, "") || "/"}` : url;
}

function pageUrlKey(raw: string): string | null {
  const canonical = canonicalCitedUrl(raw);
  const parts = canonical ? parseUrlParts(canonical) : null;
  if (!parts) return null;
  // Gemini grounding redirects hide the real source; they are not a page we can read.
  if (/(^|\.)vertexaisearch\.cloud\.google\.com$/.test(parts.domain)) return null;
  return canonical;
}

/** Prompts where the brand is missing and a competing brand (not a retailer) is named. */
export function lostPrompts(samples: VisibilitySampleInput[], windowDays: number, now: Date, knownNames: string[]): LostPrompt[] {
  const eligible = eligibleInWindow(samples, windowDays, now);
  const byPrompt = new Map<string, LostPrompt>();
  for (const s of eligible) {
    const rivals = competingNames(s.competitorNames ?? []);
    if (s.brandMentioned || rivals.length === 0) continue;
    const k = key(s.prompt);
    let entry = byPrompt.get(k);
    if (!entry) {
      const intent = promptIntent(s.prompt, knownNames);
      entry = {
        prompt: s.prompt.trim(),
        intent,
        key: topicKey(s.prompt, intent),
        terms: specificTerms(s.prompt),
        engines: new Set(),
        competitors: new Map(),
        lostAnswers: 0,
        cited: new Map(),
        citedOn: new Map(),
      };
      byPrompt.set(k, entry);
    }
    entry.lostAnswers += 1;
    entry.engines.add(s.platform);
    for (const r of rivals) entry.competitors.set(r, (entry.competitors.get(r) ?? 0) + 1);
    for (const u of new Set((s.citedUrls ?? []).map(pageUrlKey).filter((u): u is string => Boolean(u)))) {
      entry.cited.set(u, (entry.cited.get(u) ?? 0) + 1);
      entry.citedOn.set(u, (entry.citedOn.get(u) ?? new Set<string>()).add(s.platform));
    }
  }
  return [...byPrompt.values()];
}

// ── The brand's own pages ────────────────────────────────────────────────────

interface OwnPage {
  url: string;
  role: PageRole;
  /** What the page is: terms in its URL, title and H1 (a product's format and ingredient). */
  identity: Set<string>;
  /** Everything the page says: identity plus headings and, for products, the opening text. */
  terms: Set<string>;
  facts: PageFacts | null;
}

const WEIGHT: Record<TermHit["kind"], number> = { ingredient: 3, format: 2, concern: 1.5 };

function ownText(url: string, facts: PageFacts | null): string {
  const slug = (parseUrlParts(url)?.path ?? url).replace(/[-_/]+/g, " ");
  return [slug, facts?.title ?? "", facts?.h1 ?? "", ...(facts?.content?.headings ?? [])].join(" | ");
}

/** Terms on a page: its URL, title and headings, plus the opening text of product and collection pages. */
function ownTerms(url: string, facts: PageFacts | null, role: PageRole): Set<string> {
  const text = ownText(url, facts) + (role === "product" || role === "collection" ? ` | ${facts?.content?.textSample ?? ""}` : "");
  return new Set(specificTerms(text).map((t) => t.term));
}

function identityTerms(url: string, facts: PageFacts | null): Set<string> {
  const slug = (parseUrlParts(url)?.path ?? url).replace(/[-_/]+/g, " ");
  return new Set(specificTerms([slug, facts?.title ?? "", facts?.h1 ?? ""].join(" | ")).map((t) => t.term));
}

function indexOwn(urls: string[], pages: WorkInput["inventory"]["pages"]): OwnPage[] {
  // A confirmed 404 or 410 is not an existing page, even if the sitemap lists it.
  const gone = (url: string) => pages[url]?.httpStatus === 404 || pages[url]?.httpStatus === 410;
  return urls.filter((url) => !gone(url)).map((url) => {
    const facts = pages[url] && !pages[url].fetchError ? pages[url] : null;
    const role = ownPageRole(url, facts?.content ? { jsonLdTypes: facts.content.jsonLdTypes, hasAddToCart: facts.content.hasAddToCart } : undefined);
    return { url, role, identity: identityTerms(url, facts), terms: ownTerms(url, facts, role), facts };
  });
}

/** What the brand sells: specific terms on its product and collection pages and product facts. */
export function offeringTerms(own: OwnPage[], offeringText: string[]): { terms: Set<string>; known: boolean; commerce: boolean } {
  const commerce = own.some((p) => p.role === "product" || p.role === "collection");
  const terms = new Set<string>();
  // What a product IS (name, title), not what its description mentions in passing.
  for (const p of own) if (p.role === "product" || p.role === "collection") for (const t of p.identity) terms.add(t);
  for (const text of offeringText) for (const t of specificTerms(text)) terms.add(t.term);
  return { terms, known: terms.size > 0, commerce };
}

/** Team point 7: a product or ingredient topic must match what the brand sells. */
function relevance(terms: TermHit[], offering: ReturnType<typeof offeringTerms>): "relevant" | "not_relevant" | "unknown" {
  if (!offering.commerce) return "relevant"; // not a store (B2B, services): no product catalogue to check
  const formats = terms.filter((t) => t.kind === "format" && t.term !== "routine" && t.term !== "kit");
  const ingredients = terms.filter((t) => t.kind === "ingredient");
  if (formats.length === 0 && ingredients.length === 0) return "relevant"; // brand-level or concern-only question
  if (!offering.known) return "unknown";
  if (formats.length > 0 && !formats.some((t) => offering.terms.has(t.term))) return "not_relevant";
  if (ingredients.length > 0 && !ingredients.some((t) => offering.terms.has(t.term))) return "not_relevant";
  return "relevant";
}

function matchScore(page: OwnPage, terms: TermHit[], intent: Intent): number {
  // Before a page is read we only know its URL: concerns can be checked once it is read.
  const read = Boolean(page.facts?.content);
  const roles = TARGET_ROLES[intent];
  const roleRank = roles.indexOf(page.role);
  if (roleRank < 0) return 0;
  let score = 0;
  for (const t of terms) if (page.terms.has(t.term)) score += WEIGHT[t.kind];
  const formats = terms.filter((t) => t.kind === "format");
  const ingredients = terms.filter((t) => t.kind === "ingredient");
  const concerns = terms.filter((t) => t.kind === "concern");
  // A product or collection page must BE the asked product: its format, and its ingredient
  // when one is asked, in its name or title (a copper peptide serum that mentions vitamin C
  // is not a vitamin C serum). When the question names a concern, the page must already
  // say it addresses it: we never ask a brand to claim something its product does not say.
  // An article must share the ingredient or concern; the format alone never ties it.
  // A hair product never answers a face-care question, and the other way round.
  const askedArea = bodyArea(terms.map((t) => t.term));
  const pageArea = bodyArea(page.identity);
  if (askedArea && pageArea && askedArea !== pageArea) return 0;
  // "Which brands make niacinamide products?" is answered by a list, not a niacinamide explainer.
  if ((intent === "brand_list" || intent === "comparison") && !answersListQuestion(page, intent)) return 0;
  if (page.role !== "article") {
    if (formats.length > 0 && !formats.some((t) => page.identity.has(t.term))) return 0;
    if (ingredients.length > 0 && page.role === "product" && !ingredients.some((t) => page.identity.has(t.term))) return 0;
    if (read && concerns.length > 0 && !concerns.some((t) => page.terms.has(t.term))) return 0;
  } else {
    const specific = terms.filter((t) => t.kind !== "format");
    if (specific.length > 0 && !specific.some((t) => page.terms.has(t.term))) return 0;
  }
  if (score === 0) return 0;
  return score + (roleRank === 0 ? 0.5 : roleRank === 1 ? 0.25 : 0);
}

/** Words that describe a page's format, not its topic; never "distinctive". */
const GENERIC_PAGE_WORDS = new Set(["compared", "comparison", "guide", "review", "reviews", "alternative", "alternatives", "ranked", "list", "blog", "news", "page", "pages", "complete", "ultimate", "tips"]);

/** A list or comparison page: "brands", "vs", "alternatives", or "best/top" next to a plural ("best serums"). */
const ROUNDUP_SHAPE =
  /\b(brands|alternatives?|compared|comparison|vs|versus)\b|\b(best|top)\b(?:\s+\S+){0,3}?\s+(products|serums|moisturi[sz]ers|sunscreens|cleansers|toners|creams|shampoos|oils|tools|platforms|apps|options|software)\b/i;

/** Lowercase words separated by single spaces ("Dot & Key" -> "dot and key"). */
function spaced(text: string): string {
  return text.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
}

/** What a page is called: its path, title and H1 (never the domain). */
function pageName(page: OwnPage): string {
  return [(parseUrlParts(page.url)?.path ?? page.url).replace(/[-_/]+/g, " "), page.facts?.title ?? "", page.facts?.h1 ?? ""].join(" ");
}

/**
 * Whether a page can answer a list or comparison question. "X vs Y" answers a comparison;
 * a brand list needs a page that lists options ("hyaluronic acid vs niacinamide" lists none).
 */
function answersListQuestion(page: OwnPage, intent: Intent): boolean {
  const name = pageName(page);
  if (!ROUNDUP_SHAPE.test(name)) return false;
  return intent === "comparison" || ROUNDUP_SHAPE.test(name.replace(/\b(vs|versus)\b/gi, " "));
}

/**
 * For questions without ingredient, concern or format terms: the own page whose words
 * (URL, title, headings) cover what the prompts keep asking, weighted by how rare each word
 * is on the brand's own site. Needs two shared words; roundup-shaped pages are preferred for
 * brand-list and comparison questions.
 */
export function matchByWords(prompts: readonly string[], intent: Intent, own: readonly OwnPage[], exclude: readonly string[]): OwnPage[] {
  const wanted = sharedWords(prompts, exclude);
  if (wanted.length === 0) return [];
  const wordsOf = (p: OwnPage) => new Set(contentWords(ownText(p.url, p.facts)));
  const df = new Map<string, number>();
  const ownWords = own.map((p) => wordsOf(p));
  for (const set of ownWords) for (const w of set) df.set(w, (df.get(w) ?? 0) + 1);
  const idf = (w: string) => Math.log((own.length + 1) / ((df.get(w) ?? 0) + 1)) + 1;
  const rareCut = Math.max(2, Math.round(own.length * 0.03));
  const commonCut = Math.max(3, Math.round(own.length * 0.2));
  const askedWords = new Set(prompts.flatMap((p) => contentWords(p)));
  const rivalWords = new Set([...exclude.map(normName), ...exclude.flatMap((n) => contentWords(n))]);
  const scored: Array<{ page: OwnPage; score: number }> = [];
  own.forEach((page, i) => {
    if (!TARGET_ROLES[intent].includes(page.role)) return;
    const shared = wanted.filter((w) => ownWords[i].has(w.word));
    if (shared.length < 2) return;
    // A page named after one competitor ("typeform alternative") answers questions about that
    // competitor, not general questions where only a few prompts mention it. Only the page's
    // name counts (URL, title, H1): a roundup names several rivals in its headings.
    const nameWords = new Set(contentWords(pageName(page)));
    const nameText = ` ${spaced(pageName(page))} `;
    // "zoho-survey-alternative" names Zoho Survey; "dotandkey" in a slug names Dot & Key.
    // "survey-monkey-alternative" names SurveyMonkey: adjacent words joined also count.
    const nameTokens = nameText.trim().split(" ");
    const joined = new Set(nameTokens.flatMap((_, i) => [2, 3].map((k) => nameTokens.slice(i, i + k).join(""))));
    const rivalsNamed = exclude.filter((n) => normName(n).length >= 4 && (nameWords.has(normName(n)) || joined.has(normName(n)) || nameText.includes(` ${spaced(n)} `)));
    if (rivalsNamed.length === 1 && prompts.filter((p) => normName(p).includes(normName(rivalsNamed[0]))).length / prompts.length < 0.3) return;
    // A page about something specific the buyers never ask about ("hipaa compliant health")
    // is a different topic, however many generic words it shares. Only the page's name
    // counts: a roundup's headings are the options it lists, and rivals are never a topic.
    const rare = [...nameWords].filter((w) => (df.get(w) ?? 0) <= rareCut && !GENERIC_PAGE_WORDS.has(w) && !rivalWords.has(w));
    if (rare.length >= 2 && !rare.some((w) => askedWords.has(w))) return;
    // "Which brands" and "X vs Y" questions are answered by a list or comparison page only.
    const listQuestion = intent === "brand_list" || intent === "comparison";
    const roundup = listQuestion && answersListQuestion(page, intent);
    if (listQuestion && !roundup) return;
    // At least one shared word must be specific on this site, not one most pages use ("skin").
    // A roundup answering a list question is specific by its shape: on a survey tool's site
    // "survey tools compared" uses only words most pages use.
    if (!roundup && !shared.some((w) => (df.get(w.word) ?? 0) <= commonCut)) return;
    const score = shared.reduce((a, w) => a + w.share * idf(w.word), 0);
    // Pages about something else entirely (many words the prompts never use) rank lower.
    scored.push({ page, score: score / Math.sqrt(Math.max(1, ownWords[i].size)) });
  });
  return scored.sort((a, b) => b.score - a.score || a.page.url.localeCompare(b.page.url)).map((s) => s.page);
}

/** Two pages are about the same thing when, beyond the asked terms, neither names something the other does not. */
function sameTopic(a: OwnPage, b: OwnPage, asked: Set<string>): boolean {
  const extraA = [...a.identity].filter((x) => !asked.has(x));
  const extraB = [...b.identity].filter((x) => !asked.has(x));
  const area = (p: OwnPage) => bodyArea(p.identity);
  if (area(a) && area(b) && area(a) !== area(b)) return false;
  return extraA.every((x) => b.identity.has(x)) || extraB.every((x) => a.identity.has(x));
}

// ── Cited pages ──────────────────────────────────────────────────────────────

interface ClassifiedPage {
  url: string;
  domain: string;
  page: CachedPage;
  facts: (ContentFacts & { textSample: string }) | null;
  cls: Classification;
  publisher: Publisher;
  sourceType: ReturnType<typeof classifySourceType>["type"];
}

function classifyCited(url: string, page: CachedPage, names: string[], sites: CompetitorSite[], untracked: string[]): ClassifiedPage {
  const domain = parseUrlParts(url)?.domain ?? "";
  const sourceType = classifySourceType(domain, false).type;
  const facts = page.facts ? factsForBrand(page.facts, names) : null;
  let cls: Classification = { type: null, confidence: "low", evidence: [page.status === "pending" ? "not read yet" : `page ${page.status}`] };
  if (facts) {
    cls = classifyContent(url, facts, sourceType);
    if ((cls.type === null || cls.confidence === "low") && page.modelType) {
      cls = { type: page.modelType, confidence: "high", evidence: [...cls.evidence, "small model on title and headings"] };
    }
  }
  const selfName = facts ? [facts.siteName, facts.title, ...(facts.selfNames ?? [])].join(" ") : "";
  const publisher = publisherOf(url, sites, untracked, selfName);
  return { url, domain, page, facts, cls, publisher: facts ? sellerPublisher(url, publisher, facts) : publisher, sourceType };
}

const BENCHMARK_FOR: Record<Intent, PageType[]> = {
  product: ["listicle", "product_page", "category_page", "comparison"],
  category: ["listicle", "category_page", "comparison"],
  brand_list: ["listicle", "comparison", "alternative"],
  comparison: ["comparison", "alternative", "listicle"],
  educational: ["article", "how_to", "listicle"],
};

// ── Changes on a target page (team point 9) ──────────────────────────────────

function hasTerm(text: string, term: string): boolean {
  return ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, " ")} `.includes(` ${term} `);
}

/**
 * Specific, verified changes for the brand's page against the pages AI cites for the same
 * buyer intent. Empty when nothing concrete is supported (the caller keeps an observation).
 */
export function changesFor(
  own: OwnPage,
  intent: Intent,
  terms: TermHit[],
  benchmarks: ClassifiedPage[],
  brandName: string
): string[] {
  const facts = own.facts;
  if (!facts || !facts.content) return [];
  const c = facts.content;
  const ownCopy = [facts.title, facts.h1, ...c.headings].join(" | ");
  const bench = benchmarks.filter((b) => b.facts);
  const benchText = (b: ClassifiedPage) => [b.facts!.title, b.facts!.h1, ...b.facts!.headings, b.facts!.textSample.slice(0, 6000)].join(" ");
  const out: string[] = [];

  if (own.role === "article") {
    // Questions the cited pages answer that this article's headings never take up.
    const missing = terms
      .filter((t) => !hasTerm(ownCopy, t.term) && bench.some((b) => hasTerm(benchText(b), t.term)))
      .map((t) => t.term);
    if (missing.length > 0) {
      const top = missing.slice(0, 3);
      out.push(`Add a section that answers the question for ${top.map((m) => `"${m}"`).join(" and ")}; the cited pages cover it and this page's headings do not`);
    }
  } else {
    // Product and collection pages: only make claims the page already makes more visible.
    const body = c.textSample ?? "";
    const buried = terms
      .filter((t) => t.kind === "concern")
      .filter((t) => hasTerm(body, t.term) && !hasTerm(ownCopy, t.term))
      .map((t) => t.term);
    if (buried.length > 0) {
      out.push(`Name ${buried.map((m) => `"${m}"`).join(" and ")} in the title, a heading or the first lines; the page already says it lower down, and buyers ask for it directly`);
    }
  }
  if (own.role === "article" && (intent === "brand_list" || intent === "comparison" || intent === "category") && c.tables === 0 && bench.some((b) => (b.facts?.tables ?? 0) > 0)) {
    out.push("Add a comparison table (options, who each suits, price); the cited pages have one and this page does not");
  }
  if (intent === "brand_list" && own.role === "article" && c.headings.length < 5 && c.listItems < 5 && bench.some((b) => b.cls.type === "listicle")) {
    out.push("Structure the page as a list of options with who each one is for; the cited pages are lists and this page is not");
  }
  if (!c.hasFaq && bench.some((b) => b.facts?.hasFaq)) {
    out.push("Add an FAQ that answers these exact questions, with FAQPage markup; the cited pages have one");
  }
  if (own.role === "article") {
    if (facts.findings.includes("opening_no_brand")) out.push(`Answer the question in the first two sentences and name ${brandName} there`);
    if (facts.findings.includes("no_visible_date")) out.push("Add a visible 'Last updated' date near the top");
    if (facts.findings.includes("stale_modified")) out.push("Refresh the content and update dateModified (last change was over 90 days ago)");
    if (facts.findings.includes("thin_content") && bench.some((b) => (b.facts?.wordCount ?? 0) > facts.wordCount * 2)) {
      out.push(`Expand the page: it has ${facts.wordCount} words and the cited pages are much longer`);
    }
  }
  return out;
}

// ── Building cards ───────────────────────────────────────────────────────────

function groundingFor(
  candidate: OpportunityCandidate,
  input: WorkInput,
  extra: Partial<Grounding> & { mode: Grounding["mode"]; matchedUrls: string[] },
  failures: ValidationFailure[],
  holdDetail?: string
): Grounding {
  const recType = candidate.recType;
  const base = {
    version: 1 as const,
    subject: extra.subject ?? null,
    relatedUrls: [],
    weakMatches: [],
    inventory: { ok: input.inventory.ok, source: input.inventory.source, urlCount: input.inventory.urls.length, reason: input.inventory.reason },
    findings: extra.matchedUrls[0] ? (input.inventory.pages[extra.matchedUrls[0]]?.findings ?? []) : [],
    control: controlFor(recType, candidate.gapType),
    metric: metricFor(candidate, {
      samples: input.samples,
      windowDays: input.windowDays,
      now: input.now,
      trackedCompetitorCount: input.trackedCompetitorCount,
      matchedUrls: extra.matchedUrls,
    }),
    ...TIME_TO_EFFECT[recType],
    competitorSite: false,
    ...extra,
    ...(holdDetail ? { holdDetail } : {}),
  };
  const validation = validateGrounding(recType, base);
  validation.failures.push(...failures);
  // A failed check never hides a card: it is shown as an early signal with the reason.
  if (validation.failures.length > 0) {
    const reason = validation.failures.map((f) => FAILURE_TEXT[f]).join(" ");
    return { ...base, criticalEligible: false, earlySignal: [base.earlySignal, reason].filter(Boolean).join(" "), validation: { passed: true, failures: [] } };
  }
  return { ...base, validation };
}

function topRivals(groups: LostPrompt[]): string[] {
  // "Dot & Key" and "Dot and Key" are one rival: merge by normalised name, keep the first spelling.
  const counts = new Map<string, { name: string; n: number }>();
  for (const g of groups) {
    for (const [name, c] of g.competitors) {
      const k = normName(name);
      const entry = counts.get(k) ?? { name, n: 0 };
      entry.n += c;
      counts.set(k, entry);
    }
  }
  return [...counts.values()].sort((a, b) => b.n - a.n).map((e) => `${e.name} (${e.n})`);
}

function evidenceRows(prompts: LostPrompt[]) {
  return prompts.slice(0, 6).map((p) => ({
    prompt: p.prompt,
    platform: [...p.engines].join(", "),
    competitor: [...p.competitors.entries()].sort((a, b) => b[1] - a[1])[0]?.[0],
  }));
}

export async function buildWork(input: WorkInput, deps: WorkDeps): Promise<WorkResult> {
  const eligible = eligibleInWindow(input.samples, input.windowDays, input.now);
  const engines = new Set(eligible.map((s) => s.platform)).size;
  // Founder decision 2026-10-09: little data never hides cards; every card is an early signal.
  const sparse = eligible.length < MIN_ANSWERS || engines < MIN_ENGINES
    ? { reason: "sparse_data" as const, answers: eligible.length, engines }
    : null;

  const untracked = competingNames(eligible.flatMap((s) => s.competitorNames ?? []));
  const knownNames = [...new Set([...input.competitorSites.map((c) => c.name), ...untracked])];
  const lost = lostPrompts(input.samples, input.windowDays, input.now, knownNames);
  const allNames = [...knownNames, input.brandName, ...input.aliases];

  // 1. Read and classify the pages AI cites when the brand is missing.
  const citedCounts = new Map<string, number>();
  for (const p of lost) for (const [u, n] of p.cited) citedCounts.set(u, (citedCounts.get(u) ?? 0) + n);
  const citedUrls = [...citedCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, MAX_CITED_PAGES).map(([u]) => u);
  const resolved = await deps.resolveCited(citedUrls, (facts, url) => {
    const cls = classifyContent(url, factsForBrand(facts, allNames), classifySourceType(parseUrlParts(url)?.domain ?? "", false).type);
    return cls.type === null || cls.confidence === "low";
  });
  const classified = new Map<string, ClassifiedPage>();
  for (const url of citedUrls) {
    const page = resolved.get(url);
    if (page) classified.set(url, classifyCited(url, page, allNames, input.competitorSites, untracked));
  }

  // 2. The brand's own pages, and what it sells.
  let own = indexOwn(input.inventory.urls, input.inventory.pages);
  const offering = offeringTerms(own, input.offeringText);

  // 3. Group lost prompts by the work they need: intent + specific topic.
  const groups = new Map<string, LostPrompt[]>();
  for (const p of lost) groups.set(p.key, [...(groups.get(p.key) ?? []), p]);

  type Plan = {
    groupKey: string;
    prompts: LostPrompt[];
    intent: Intent;
    terms: TermHit[];
    target: OwnPage | null;
    /** Why the plan cannot be fully verified; it is still shown, as an early signal. */
    failure: ValidationFailure | null;
    detail?: string;
    /** Too few prompts or answers to be sure: shown as an early signal. */
    thin?: string;
    /** Ties between pages about different things: the brand picks one. */
    tied?: OwnPage[];
  };
  const plans: Plan[] = [];
  const toFetch = new Set<string>();
  for (const [groupKey, prompts] of groups) {
    const lostAnswers = prompts.reduce((a, p) => a + p.lostAnswers, 0);
    const thin = prompts.length < MIN_PROMPTS && lostAnswers < MIN_CITATIONS
      ? `Seen on 1 prompt in ${lostAnswers} AI answer${lostAnswers === 1 ? "" : "s"} so far.`
      : undefined;
    const intent = prompts[0].intent;
    const terms = [...new Map(prompts.flatMap((p) => p.terms).map((t) => [`${t.kind}:${t.term}`, t])).values()];
    const rel = relevance(terms, offering);
    if (rel !== "relevant") {
      plans.push({
        groupKey, prompts, intent, terms, target: null, thin,
        failure: rel === "not_relevant" ? "not_relevant_to_offering" : "inventory_incomplete",
        detail: rel === "not_relevant"
          ? `Questions about ${groupLabel(groupKey, prompts.map((p) => p.prompt), knownNames)}; the brand's product pages do not include ${terms.filter((t) => t.kind !== "concern").map((t) => t.term).join(" or ")}.`
          : "Product page names do not say what the products are, so relevance cannot be checked.",
      });
      continue;
    }
    if (!input.inventory.ok) {
      plans.push({ groupKey, prompts, intent, terms, target: null, thin, failure: "inventory_incomplete", detail: `We could not read your site's page list (${input.inventory.reason}), so we could not check whether a page already answers these questions.` });
      continue;
    }
    const ranked = own
      .map((p) => ({ p, s: terms.length > 0 ? matchScore(p, terms, intent) : 0 }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s || TARGET_ROLES[intent].indexOf(a.p.role) - TARGET_ROLES[intent].indexOf(b.p.role) || a.p.url.localeCompare(b.p.url));
    let target: OwnPage | null = ranked.length > 0 ? ranked[0].p : null;
    let wordRanked: OwnPage[] = [];
    if (!target && terms.length === 0) {
      // No specific terms (brand lists, general questions): match on the words the prompts share.
      wordRanked = matchByWords(prompts.map((p) => p.prompt), intent, own, knownNames);
      target = wordRanked[0] ?? null;
    }
    // Read the top candidates, so re-ranking with their titles and headings has real content.
    for (const x of ranked.slice(0, 3)) if (!x.p.facts?.content) toFetch.add(x.p.url);
    for (const p of wordRanked.slice(0, 3)) if (!p.facts?.content) toFetch.add(p.url);
    if (target && !target.facts?.content) toFetch.add(target.url);
    plans.push({ groupKey, prompts, intent, terms, target, failure: null, thin });
  }

  // 4. Read candidate own pages we have not read yet (capped), then re-rank with their content.
  // The re-rank always runs: ties between pages read on an earlier run must be resolved too.
  const ownFacts = toFetch.size > 0 ? await deps.fetchOwn([...toFetch].slice(0, MAX_OWN_FETCHES)).catch(() => []) : [];
  if (ownFacts.length > 0) {
    const pages = { ...input.inventory.pages };
    for (const f of ownFacts) pages[f.url] = f;
    own = indexOwn(input.inventory.urls, pages);
  }
  for (const plan of plans) {
    if (plan.failure) continue;
    if (plan.terms.length === 0) {
      // Re-rank among pages we could read, so the chosen page has content to check.
      // When the best match could not be read, keep it as an early signal, never "create".
      const byWords = matchByWords(plan.prompts.map((p) => p.prompt), plan.intent, own, knownNames);
      plan.target = byWords.find((p) => p.facts?.content) ?? byWords[0] ?? null;
      continue;
    }
    const read = own
      .map((p) => ({ p, s: matchScore(p, plan.terms, plan.intent) }))
      .filter((x) => x.s > 0)
      .filter((x) => x.p.facts?.content)
      .sort((a, b) => b.s - a.s || TARGET_ROLES[plan.intent].indexOf(a.p.role) - TARGET_ROLES[plan.intent].indexOf(b.p.role) || a.p.url.localeCompare(b.p.url));
    // Equally good pages: near-duplicates about the same thing resolve to the closest,
    // richest one; pages about different things mean we cannot tell which one is meant.
    const tied = read.filter((x) => x.s === read[0]?.s && x.p.role === read[0].p.role);
    if (tied.length >= 2) {
      const asked = new Set(plan.terms.map((x) => x.term));
      const extra = (p: OwnPage) => [...p.identity].filter((x) => !asked.has(x)).length;
      const sameThing = tied.every((x) => sameTopic(x.p, tied[0].p, asked));
      if (!sameThing) {
        plan.failure = "page_match_uncertain";
        plan.detail = `${pathOf(tied[0].p.url)} and ${pathOf(tied[1].p.url)} match these questions equally well, so you pick the one meant for these buyers.`;
        plan.tied = tied.slice(0, 3).map((x) => x.p);
        plan.target = null;
        continue;
      }
      // Then the page whose name and headings share most words with the questions
      // ("3-product routine" for "a routine that feels overcomplicated").
      const askedWords = new Set(plan.prompts.flatMap((p) => contentWords(p.prompt)));
      const overlap = (p: OwnPage) => new Set(contentWords(ownText(p.url, p.facts)).filter((w) => askedWords.has(w))).size;
      tied.sort((a, b) => extra(a.p) - extra(b.p) || overlap(b.p) - overlap(a.p) || (b.p.facts?.wordCount ?? 0) - (a.p.facts?.wordCount ?? 0) || a.p.url.length - b.p.url.length);
      plan.target = tied[0].p;
      continue;
    }
    plan.target = read[0]?.p ?? (read.length === 0 && own.some((p) => p.url === plan.target?.url && !p.facts?.content) ? plan.target : null);
  }
  for (const plan of plans) if (plan.target) plan.target = own.find((p) => p.url === plan.target!.url) ?? plan.target;

  // 5. Turn plans into cards: improve, create, or a clearly labelled early signal.
  const candidates: WorkResult["candidates"] = [];
  const observations: Observation[] = [];
  const byTarget = new Map<string, Plan[]>();
  const inventoryCovers =
    input.inventory.ok &&
    input.inventory.source !== "none" &&
    input.inventory.urls.length >= CREATE_MIN_INVENTORY &&
    (!offering.commerce || own.some((p) => p.role === "product"));

  const benchmarksFor = (prompts: LostPrompt[], intent: Intent): ClassifiedPage[] => {
    const counts = new Map<string, number>();
    for (const p of prompts) for (const [u, n] of p.cited) counts.set(u, (counts.get(u) ?? 0) + n);
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([u]) => classified.get(u))
      .filter((c): c is ClassifiedPage => Boolean(c && c.cls.type && c.cls.confidence === "high" && BENCHMARK_FOR[intent].includes(c.cls.type as PageType)))
      .slice(0, 4);
  };
  const sourcesFor = (prompts: LostPrompt[]): CompetitorSource[] => {
    const out: CompetitorSource[] = [];
    for (const [u] of [...new Map(prompts.flatMap((p) => [...p.cited.entries()])).entries()]) {
      const c = classified.get(u);
      if (!c || c.publisher.kind !== "competitor" || !c.cls.type) continue;
      if (!["homepage", "product_page", "category_page"].includes(c.cls.type)) continue;
      // Prompts and engines where this page was cited, not the whole card's.
      const citing = prompts.filter((p) => p.cited.has(u));
      if (out.length < 5) out.push({ domain: `${c.domain}${pathOf(u) === c.domain ? "" : pathOf(u)}`, prompts: citing.map((p) => p.prompt).slice(0, 5), engines: [...new Set(citing.flatMap((p) => [...(p.citedOn.get(u) ?? [])]))] });
    }
    return out;
  };
  const toBenchmarks = (pages: ClassifiedPage[], prompts: LostPrompt[]): Benchmark[] =>
    pages.map((b) => ({ url: b.url, domain: b.domain, citations: prompts.reduce((a, p) => a + (p.cited.get(b.url) ?? 0), 0), pageType: b.cls.type ?? "article" }));

  for (const plan of plans) {
    const label = groupLabel(plan.groupKey, plan.prompts.map((p) => p.prompt), knownNames);
    const benches = benchmarksFor(plan.prompts, plan.intent);
    const formats = plan.terms.filter((t) => t.kind === "format" && t.term !== "routine").map((t) => t.term);
    const concerns = plan.terms.filter((t) => t.kind === "concern").map((t) => t.term);
    const early = (reason?: string) => [reason, plan.thin].filter(Boolean).join(" ") || undefined;
    if (plan.failure === "not_relevant_to_offering") {
      // Buyers ask for something the site does not sell: a product-gap signal, never hidden.
      const missing = plan.terms.filter((t) => t.kind !== "concern" && !offering.terms.has(t.term)).map((t) => t.term);
      candidates.push(productGapCard(plan, label, missing.length > 0 ? missing : formats, early(plan.detail)));
      continue;
    }
    if (plan.failure === "page_match_uncertain" && plan.tied) {
      candidates.push(chooseCard(plan, label, plan.tied, early(plan.detail)));
      continue;
    }
    if (plan.failure) {
      candidates.push(createCard(plan.prompts, plan.groupKey, plan.intent, benches, input, early(plan.detail)));
      continue;
    }
    if (plan.target) {
      byTarget.set(plan.target.url, [...(byTarget.get(plan.target.url) ?? []), plan]);
      continue;
    }
    if (!inventoryCovers) {
      candidates.push(createCard(plan.prompts, plan.groupKey, plan.intent, benches, input, early(`We could read only ${input.inventory.urls.length} pages of your site, so check that no existing page already answers these questions.`)));
      continue;
    }
    // A product or category question no product page clearly answers.
    if ((plan.intent === "product" || plan.intent === "category") && offering.commerce) {
      // An asked ingredient must be in the page's identity too: a copper peptide serum is not a vitamin C serum.
      const ingredients = plan.terms.filter((t) => t.kind === "ingredient").map((t) => t.term);
      const anyFormat = own.filter((p) => (p.role === "product" || p.role === "collection") && formats.some((f) => p.identity.has(f)));
      const formatPages = anyFormat.filter((p) => ingredients.every((i) => p.identity.has(i)));
      if (formats.length > 0 && anyFormat.length > 0 && formatPages.length === 0 && ingredients.length > 0) {
        const asked = formats.map((f) => `${ingredients.join(" ")} ${f}`);
        candidates.push(productGapCard(plan, label, asked, early(`You have ${formats.join(" or ")} pages, but none is a ${asked.join(" or ")}.`)));
        continue;
      }
      if (formats.length > 0 && formatPages.length === 0) {
        candidates.push(productGapCard(plan, label, formats, early(`None of your product or collection pages is a ${formats.join(" or ")}.`)));
        continue;
      }
      if (concerns.length > 0 && formatPages.length > 0) {
        // The page never says it addresses the concern: the change is conditional, never an invented claim.
        const page = formatPages.find((p) => p.role === TARGET_ROLES[plan.intent][0]) ?? formatPages[0];
        candidates.push(claimCard(plan, label, page, concerns, early(`${pathOf(page.url)} does not say it addresses ${concerns.join(" or ")} yet. Make this change only if it is true.`)));
        continue;
      }
      candidates.push(createCard(plan.prompts, plan.groupKey, plan.intent, benches, input, early("No product or collection page clearly answers these questions yet.")));
      continue;
    }
    // A self-published roundup is best supported when AI cites roundups for these prompts.
    const listQuestion = plan.intent === "brand_list" || plan.intent === "comparison";
    const roundupCited = benches.some((b) => b.cls.type === "listicle" || b.cls.type === "comparison" || b.cls.type === "alternative");
    candidates.push(
      createCard(plan.prompts, plan.groupKey, plan.intent, benches, input, early(listQuestion && !roundupCited ? "The pages AI cites for these questions are not roundups yet, so the format is less proven." : undefined))
    );
  }

  for (const [url, list] of byTarget) {
    const target = own.find((p) => p.url === url)!;
    const prompts = list.flatMap((p) => p.prompts);
    const intent = list[0].intent;
    const terms = [...new Map(list.flatMap((p) => p.terms).map((t) => [`${t.kind}:${t.term}`, t])).values()];
    const benches = benchmarksFor(prompts, intent);
    const thin = list.every((p) => p.thin) ? list[0].thin : undefined;
    if (!target.facts?.content) {
      // Unreadable page: still the right page, with the steps that apply to any answer page.
      const generic = [
        `Answer these questions in the first two sentences and name ${input.brandName} there`,
        "Add a visible 'Last updated' date near the top",
      ];
      candidates.push(improveCard(target, prompts, list.map((p) => p.groupKey), intent, generic, benches, sourcesFor(prompts), toBenchmarks(benches, prompts), input, [`We could not read ${pathOf(url)}, so these steps are general.`, thin].filter(Boolean).join(" ")));
      continue;
    }
    const changes = changesFor(target, intent, terms, benches, input.brandName);
    if (changes.length === 0) {
      observations.push({
        text: `For ${groupLabel(list[0].groupKey, prompts.map((p) => p.prompt), knownNames)} questions we found no specific gap between ${pathOf(url)} and the pages AI cites${benches.length ? ` (${benches.map((b) => b.domain).join(", ")})` : ""}. AI names ${topRivals(list.flatMap((p) => p.prompts)).slice(0, 3).join(", ")} instead of you.`,
        prompts: prompts.map((p) => p.prompt).slice(0, 5),
      });
      continue;
    }
    candidates.push(improveCard(target, prompts, list.map((p) => p.groupKey), intent, changes, benches, sourcesFor(prompts), toBenchmarks(benches, prompts), input, thin));
  }

  // 6. Placement cards: pages the brand can realistically be added to.
  candidates.push(...placementCards(lost, classified, input));

  if (sparse) {
    const note = `Based on only ${sparse.answers} AI answer${sparse.answers === 1 ? "" : "s"} from ${sparse.engines} engine${sparse.engines === 1 ? "" : "s"}; more scans will confirm it.`;
    for (const c of candidates) {
      c.grounding.earlySignal = [note, c.grounding.earlySignal].filter(Boolean).join(" ");
      c.grounding.criticalEligible = false;
    }
  }
  return { candidates, observations, ownFacts, incomplete: sparse };

  // ── card makers (closures over input) ──
  function improveCard(
    target: OwnPage,
    prompts: LostPrompt[],
    keys: string[],
    intent: Intent,
    changes: string[],
    benches: ClassifiedPage[],
    sources: CompetitorSource[],
    benchmarks: Benchmark[],
    inp: WorkInput,
    early?: string
  ) {
    const label = groupLabel(keys[0], prompts.map((p) => p.prompt), knownNames);
    const rivals = topRivals(prompts);
    const lostAnswers = prompts.reduce((a, p) => a + p.lostAnswers, 0);
    const engineCount = new Set(prompts.flatMap((p) => [...p.engines])).size;
    const candidate: OpportunityCandidate = {
      recType: "content_gap",
      gapType: "work",
      dedupKey: `work:improve:${cardPageKey(target.url)}`,
      title: `Improve ${pathOf(target.url)} for ${label} questions`,
      recommendation: `${changes.length} change${changes.length === 1 ? "" : "s"} to ${pathOf(target.url)} so it answers what buyers ask about ${label}.`,
      whyThisExists: `On ${prompts.length} prompt${prompts.length === 1 ? "" : "s"} AI names ${rivals.slice(0, 3).join(", ")} instead of you${benches.length ? `, and cites ${benches.map((b) => b.domain).join(", ")}` : ""}.`,
      expectedOutcome: `${pathOf(target.url)} becomes a page AI can quote for ${label}.`,
      evidence: evidenceRows(prompts),
      impact: 0,
      impactBreakdown: { affectedQueries: prompts.length, competitorDominance: 1, visibilityGap: 1, finalImpact: 0 },
      confidence: early ? "low" : prompts.length >= 3 && engineCount >= 3 ? "high" : "medium",
      confidenceSources: `${prompts.length} prompts, ${lostAnswers} answers, ${engineCount} AI engines`,
      affectedUrl: target.url,
      affectedCompetitor: rivals[0]?.replace(/ \(\d+\)$/, ""),
      affectedTopic: label,
      affectedPrompts: prompts.map((p) => p.prompt),
      detectorVersion: DETECTOR_VERSION,
    };
    return {
      ...candidate,
      grounding: groundingFor(candidate, inp, {
        mode: "improve",
        subject: label,
        matchedUrls: [target.url],
        changes,
        benchmarks,
        competitorSources: sources,
        // Critical needs two distinct buyer questions on two engines, not one loud prompt.
        criticalEligible: !early && prompts.length >= MIN_PROMPTS && engineCount >= 2 && changes.length > 0,
        ...(early ? { earlySignal: early } : {}),
      }, []),
    };
  }

  function createCard(prompts: LostPrompt[], groupKey: string, intent: Intent, benches: ClassifiedPage[], inp: WorkInput, early?: string) {
    const label = groupLabel(groupKey, prompts.map((p) => p.prompt), knownNames);
    const lead = prompts.slice().sort((a, b) => b.lostAnswers - a.lostAnswers)[0];
    const rivals = topRivals(prompts);
    const engineCount = new Set(prompts.flatMap((p) => [...p.engines])).size;
    const lostAnswers = prompts.reduce((a, p) => a + p.lostAnswers, 0);
    // A list or comparison the brand publishes itself: it must disclose that it makes one of the products.
    const roundup = intent === "brand_list" || intent === "comparison";
    const concernOnlyCategory =
      intent === "category" &&
      prompts.some((p) => specificTerms(p.prompt).some((t) => t.kind === "concern")) &&
      !prompts.some((p) => specificTerms(p.prompt).some((t) => t.kind === "format" && t.term !== "routine"));
    const concernLabel = label
      .split(" ")
      .map((word) => (["oily", "dry", "sensitive", "combination"].includes(word) ? `${word}-skin` : word))
      .join(" ");
    const concernArticle = /^[aeiou]/i.test(concernLabel) ? "an" : "a";
    const candidate: OpportunityCandidate = {
      recType: "content_gap",
      gapType: "work",
      dedupKey: `work:create:${groupKey}`,
      title: roundup
        ? `Publish a transparent comparison page that answers "${lead.prompt.slice(0, 80)}"`
        : concernOnlyCategory
          ? `Create ${concernArticle} ${concernLabel} collection page`
        : `Create a page that answers "${lead.prompt.slice(0, 80)}"`,
      recommendation: roundup
        ? `AI answers these questions with roundups${benches.length ? ` like ${benches.map((b) => b.domain).slice(0, 2).join(" and ")}` : ""}. Publish a useful comparison that includes your product, says clearly that it is yours, and is fair to the others.`
        : concernOnlyCategory
          ? `We checked ${inp.inventory.urls.length} pages on your site and found no collection that helps buyers choose among your products for ${label}. Group the relevant products on one collection page and explain who each one suits.`
        : `We checked ${inp.inventory.urls.length} pages on your site and none answers ${label} questions. Publish a page that answers them directly.`,
      whyThisExists: `On ${prompts.length} prompt${prompts.length === 1 ? "" : "s"} AI names ${rivals.slice(0, 3).join(", ")} instead of you.`,
      expectedOutcome: "A page of yours that AI can quote for these questions.",
      evidence: evidenceRows(prompts),
      impact: 0,
      impactBreakdown: { affectedQueries: prompts.length, competitorDominance: 1, visibilityGap: 1, finalImpact: 0 },
      confidence: early ? "low" : prompts.length >= 3 && engineCount >= 3 ? "high" : "medium",
      confidenceSources: `${prompts.length} prompts, ${lostAnswers} answers, ${engineCount} AI engines`,
      affectedCompetitor: rivals[0]?.replace(/ \(\d+\)$/, ""),
      affectedTopic: label,
      affectedPrompts: prompts.map((p) => p.prompt),
      detectorVersion: DETECTOR_VERSION,
    };
    const changes = roundup
      ? [
          "State at the top that you make one of the products listed",
          "Compare options on the points buyers ask about, with who each one suits, and include competitors fairly",
          ...(benches.some((b) => (b.facts?.tables ?? 0) > 0) ? ["Add a comparison table; the pages AI cites have one"] : []),
          "Add a visible 'Last updated' date",
        ]
      : concernOnlyCategory
        ? [
          `Group the products that genuinely suit ${label}; do not include products without supporting product-page claims`,
          `Answer "${lead.prompt}" at the top and explain how to choose between the products`,
          "Link each option to its product page and link the product pages back to this collection",
          "Add a visible 'Last updated' date",
        ]
      : [
          `Answer "${lead.prompt}" in the first two sentences`,
          ...(prompts.length > 1 ? [`Cover the related questions: ${prompts.filter((p) => p !== lead).slice(0, 3).map((p) => `"${p.prompt}"`).join(", ")}`] : []),
          "Link it from the product pages it recommends",
          "Add a visible 'Last updated' date",
        ];
    return {
      ...candidate,
      grounding: groundingFor(candidate, inp, {
        mode: "create",
        subject: label,
        matchedUrls: [],
        changes,
        benchmarks: toBenchmarks(benches, prompts),
        criticalEligible: !early && prompts.length >= MIN_PROMPTS && engineCount >= 2,
        ...(early ? { earlySignal: early } : {}),
      }, []),
    };
  }

  /** Shared shape of the early-signal cards below. */
  function signalCard(
    plan: Plan,
    parts: { dedupKey: string; title: string; recommendation: string; changes: string[]; mode: Grounding["mode"]; matchedUrls: string[]; affectedUrl?: string },
    early: string | undefined
  ) {
    const rivals = topRivals(plan.prompts);
    const engineCount = new Set(plan.prompts.flatMap((p) => [...p.engines])).size;
    const lostAnswers = plan.prompts.reduce((a, p) => a + p.lostAnswers, 0);
    const candidate: OpportunityCandidate = {
      recType: "content_gap",
      gapType: "work",
      dedupKey: parts.dedupKey,
      title: parts.title,
      recommendation: parts.recommendation,
      whyThisExists: `On ${plan.prompts.length} prompt${plan.prompts.length === 1 ? "" : "s"} AI names ${rivals.slice(0, 3).join(", ")} instead of you.`,
      expectedOutcome: "A page of yours that AI can quote for these questions.",
      evidence: evidenceRows(plan.prompts),
      impact: 0,
      impactBreakdown: { affectedQueries: plan.prompts.length, competitorDominance: 1, visibilityGap: 1, finalImpact: 0 },
      confidence: "low",
      confidenceSources: `${plan.prompts.length} prompts, ${lostAnswers} answers, ${engineCount} AI engines`,
      ...(parts.affectedUrl ? { affectedUrl: parts.affectedUrl } : {}),
      affectedCompetitor: rivals[0]?.replace(/ \(\d+\)$/, ""),
      affectedPrompts: plan.prompts.map((p) => p.prompt),
      detectorVersion: DETECTOR_VERSION,
    };
    return {
      ...candidate,
      grounding: groundingFor(candidate, input, {
        mode: parts.mode,
        subject: groupLabel(plan.groupKey, plan.prompts.map((p) => p.prompt), knownNames),
        matchedUrls: parts.matchedUrls,
        changes: parts.changes,
        criticalEligible: false,
        earlySignal: early ?? "Not fully verified yet.",
      }, []),
    };
  }

  /** Buyers ask AI for something the site does not sell or has no page for. */
  function productGapCard(plan: Plan, label: string, items: string[], early: string | undefined) {
    const what = items.join(" or ") || label;
    const rivals = topRivals(plan.prompts).slice(0, 3).map((r) => r.replace(/ \(\d+\)$/, ""));
    return signalCard(plan, {
      dedupKey: `work:gap:${plan.groupKey}`,
      title: `Product gap: buyers ask AI for ${label}`,
      recommendation: `Buyers ask AI about ${label} and it names ${rivals.join(", ")}. Your site has no ${what} page.`,
      changes: [
        `If you sell a ${what}, give it its own page that answers these questions`,
        `If you do not, note this as demand AI sends to ${rivals.join(", ")}`,
      ],
      mode: "create",
      matchedUrls: [],
    }, early);
  }

  /** Two of the brand's pages fit equally well: the brand picks the one meant for these buyers. */
  function chooseCard(plan: Plan, label: string, pages: OwnPage[], early: string | undefined) {
    const paths = pages.map((p) => pathOf(p.url));
    return signalCard(plan, {
      dedupKey: `work:choose:${plan.groupKey}`,
      title: `Improve ${paths.join(" or ")} for ${label} questions`,
      recommendation: `${paths.join(" and ")} both fit these questions. Pick the one meant for these buyers and make it answer them.`,
      changes: [
        `Pick the page meant for buyers asking about ${label}: ${paths.join(" or ")}`,
        `Answer these questions in that page's title or first lines, using only what the page already says, and name ${input.brandName} there`,
      ],
      mode: "improve",
      matchedUrls: pages.map((p) => p.url),
      affectedUrl: pages[0].url,
    }, early);
  }

  /** The asked concern is not on the product page: a conditional change, never an invented claim. */
  function claimCard(plan: Plan, label: string, page: OwnPage, concerns: string[], early: string | undefined) {
    const rivals = topRivals(plan.prompts).slice(0, 3).map((r) => r.replace(/ \(\d+\)$/, ""));
    return signalCard(plan, {
      dedupKey: `work:claim:${cardPageKey(page.url)}:${plan.groupKey}`,
      title: `Improve ${pathOf(page.url)} for ${label} questions`,
      recommendation: `Buyers ask AI for ${label} and it names ${rivals.join(", ")}. ${pathOf(page.url)} does not say it addresses ${concerns.join(" or ")}.`,
      changes: [`If ${pathOf(page.url)} suits ${concerns.join(" and ")}, say so in the title, a heading or the first lines`],
      mode: "improve",
      matchedUrls: [page.url],
      affectedUrl: page.url,
    }, early);
  }
}

function placementCards(lost: LostPrompt[], classified: Map<string, ClassifiedPage>, input: WorkInput) {
  const offering = offeringTerms(indexOwn(input.inventory.urls, input.inventory.pages), input.offeringText);
  // early: why a page is not fully verified (shown anyway); verified: pages with no doubt.
  type Agg = { pages: ClassifiedPage[]; prompts: Set<string>; citations: number; engines: Set<string>; rivals: Map<string, number>; early: string[]; verified: number };
  const bySite = new Map<string, Agg>();
  const sold = new Set((input.salesChannels ?? []).map((d) => d.toLowerCase().replace(/^www\./, "")));

  for (const [url, page] of classified) {
    const prompts = lost.filter((p) => p.cited.has(url));
    const citations = prompts.reduce((a, p) => a + (p.cited.get(url) ?? 0), 0);
    const thin = prompts.length < MIN_PROMPTS && citations < MIN_CITATIONS ? `Cited on 1 prompt in ${citations} AI answer${citations === 1 ? "" : "s"} so far.` : null;
    const type = page.cls.type;
    const brandListed = page.facts ? namesIn(page.facts.textSample + " " + page.facts.headings.join(" "), [input.brandName, ...input.aliases]).length > 0 : false;
    if (brandListed) continue; // already on the page

    let route: "earned" | "community" | "listing" | null = null;
    let failure: ValidationFailure | null = null;
    let detail = "";
    if (page.page.status === "blocked" || page.page.status === "failed") {
      failure = "fetch_blocked";
      route = "earned";
      detail = `We could not read this page (${page.domain} ${page.page.status === "blocked" ? "blocks automated reading" : "did not respond"}), so check whether you are already listed and whether it takes additions.`;
    } else if (!type || page.cls.confidence === "low") {
      failure = "page_type_uncertain";
      route = "earned";
      detail = `We could not confirm what kind of page this is, so check that it lists products or tools before asking to be added.`;
    } else if (type === "discussion") {
      route = "community";
    } else if (type === "listicle" || type === "comparison" || type === "alternative") {
      // A head-to-head page ("Minimalist vs Deconstruct") has no room for a third brand.
      const headToHead = type === "comparison" && /\b(vs\.?|versus)\b/i.test(page.facts?.title ?? "") && (page.facts?.namesInHeadings.length ?? 0) <= 2 && page.facts?.title.split(/\b(?:vs\.?|versus)\b/i).length === 2;
      if (headToHead) continue;
      if (page.publisher.kind === "competitor") {
        // Team point 12: a competitor's roundup is a benchmark unless it shows a way in.
        if (page.facts?.inclusionRoute) route = "earned";
        else continue;
      } else {
        route = "earned";
      }
    } else if (type === "category_page" && page.publisher.kind === "retailer") {
      const pageTerms = specificTerms([page.facts?.title ?? "", page.facts?.h1 ?? ""].join(" ")).map((t) => t.term);
      const sells = sold.has(page.publisher.domain) || [...sold].some((d) => page.publisher.kind === "retailer" && page.publisher.domain.endsWith(`.${d}`));
      const relevant = pageTerms.some((t) => offering.terms.has(t));
      route = "listing";
      if (!(input.salesChannels && sells && relevant)) {
        failure = "listing_unverified";
        detail = input.salesChannels === null
          ? `You have not told us where you sell, so check that you sell on ${page.domain} first.`
          : !sells
            ? `${page.domain} is not in your "Where do you sell?" list, so this applies only if you sell there.`
            : `We found no product of yours that matches this ${page.domain} category, so check the fit first.`;
      }
    } else {
      continue; // product pages, search, homepages, how-tos, plain articles: no placement
    }

    const agg: Agg = bySite.get(`${route}:${page.domain}`) ?? { pages: [], prompts: new Set(), citations: 0, engines: new Set(), rivals: new Map(), early: [], verified: 0 };
    agg.pages.push(page);
    if (failure || thin) agg.early.push(...[failure ? detail : null, thin].filter((x): x is string => Boolean(x)));
    else agg.verified += 1;
    agg.citations += citations;
    for (const p of prompts) {
      agg.prompts.add(p.prompt);
      for (const e of p.engines) agg.engines.add(e);
      for (const [n, c] of p.competitors) agg.rivals.set(n, (agg.rivals.get(n) ?? 0) + c);
    }
    bySite.set(`${route}:${page.domain}`, agg);
  }

  // Every placement is shown; ranking decides the order, not a cap.
  const cards = [...bySite.entries()]
    .sort((a, b) => b[1].citations - a[1].citations)
    .map(([siteKey, agg]) => {
      const early = agg.verified === 0 ? [...new Set(agg.early)].join(" ") : undefined;
      const route = siteKey.split(":")[0] as "earned" | "community" | "listing";
      const lead = agg.pages[0];
      const recType: RecType = route === "community" ? "offsite_action" : route === "listing" ? "citation_win" : "content_gap";
      const rivals = [...agg.rivals.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n).slice(0, 4);
      const names = agg.pages.map((p) => `"${p.facts?.title || readableSlug(p.url)}"`);
      const hostedBy = lead.publisher.kind === "competitor" ? lead.publisher.name : undefined;
      const candidate: OpportunityCandidate = {
        recType,
        gapType: "citation",
        dedupKey: `citedpage:${route}:${lead.domain}`,
        title:
          route === "community"
            ? `Join the discussion AI cites on ${lead.domain}`
            : route === "listing"
              ? `Get your product into ${lead.domain}'s ${readableSlug(lead.url)} listing`
              : agg.pages.length === 1
                ? `Get added to ${names[0]} on ${lead.domain}`
                : `Get added to ${lead.domain}'s roundups (${agg.pages.length} pages)`,
        recommendation:
          route === "community"
            ? `AI cites this ${lead.domain} thread ${agg.citations} times when it leaves you out. Add a genuinely useful answer that names your product.`
            : route === "listing"
              ? `You sell on ${lead.domain}, but your product is not on this category page that AI cites ${agg.citations} times.`
              : `AI cites ${names.join(" and ")} ${agg.citations} times in answers that name ${rivals.join(", ")} but not you.${agg.pages.every((p) => p.facts) ? ` You are not on ${agg.pages.length === 1 ? "this page" : "these pages"}.` : ""}${lead.facts?.inclusionRoute ? " The page shows a way to be included." : ""}`,
        whyThisExists: `${lead.domain} is cited in ${agg.citations} AI answers across ${agg.prompts.size} of your prompts where ${rivals.join(", ")} appear and you do not.`,
        expectedOutcome: "Be named on a page AI already trusts for these prompts.",
        evidence: [...agg.prompts].slice(0, 5).map((prompt) => ({ prompt, platform: [...agg.engines].join(", "), citation: lead.domain })),
        impact: 0,
        impactBreakdown: { affectedQueries: agg.prompts.size, competitorDominance: 1, visibilityGap: 1, finalImpact: 0 },
        confidence: early ? "low" : agg.prompts.size >= 3 ? "high" : "medium",
        confidenceSources: `${agg.citations} citations, ${agg.prompts.size} prompts, ${agg.engines.size} AI engines`,
        affectedUrl: lead.url,
        affectedCompetitor: rivals[0],
        affectedPrompts: [...agg.prompts],
        pageType: lead.cls.type as PageType,
        placementUrls: agg.pages.map((p) => p.url),
        detectorVersion: DETECTOR_VERSION,
      };
      return {
        ...candidate,
        grounding: groundingFor(candidate, input, {
          mode: null,
          matchedUrls: [],
          pageType: lead.cls.type ?? undefined,
          placementUrls: agg.pages.map((p) => p.url),
          ...(hostedBy ? { hostedBy } : {}),
          changes: [],
          criticalEligible: !early && agg.prompts.size >= MIN_PROMPTS && agg.engines.size >= 2,
          ...(early ? { earlySignal: early } : {}),
        }, []),
      };
    });
  return cards;
}
