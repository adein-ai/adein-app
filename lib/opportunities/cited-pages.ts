// Cited pages (Recommendation Quality V1, 2026-10-08). Modelled on Peec's URL view:
// every page AI engines cite is classified by page type, and gaps are ranked per PAGE,
// not per domain: pages cited often, alongside many competitors, in answers that leave
// the brand out are the best targets.
//
// A roundup ("Best AI survey tools 2026") lists many brands, so it is a placement target
// even when a competitor hosts it, and it is the page the brand's own page has to beat.
// A competitor's homepage or product page will never list the brand: evidence only.

import { isOwnedDomain, parseUrlParts } from "@/lib/citations";
import { eligibleInWindow } from "@/lib/competitor-analysis";
import { classifySourceType, type SourceType } from "@/lib/source-types";
import type { VisibilitySampleInput } from "@/lib/visibility/types";

/** Peec's URL types (docs.peec.ai/urls), decided from the URL alone. */
export type PageType =
  | "homepage"
  | "listicle"
  | "comparison"
  | "alternative"
  | "profile"
  | "discussion"
  | "product_page"
  | "category_page"
  | "how_to"
  | "article";

export const PAGE_TYPE_LABEL: Record<PageType, string> = {
  homepage: "Homepage",
  listicle: "Roundup",
  comparison: "Comparison",
  alternative: "Alternatives page",
  profile: "Directory profile",
  discussion: "Discussion",
  product_page: "Product page",
  category_page: "Category page",
  how_to: "How-to guide",
  article: "Article",
};

/** Page types that list several brands, so a brand can be added to them. */
export const PLACEMENT_TYPES: ReadonlySet<PageType> = new Set<PageType>([
  "listicle",
  "comparison",
  "alternative",
  "profile",
  "discussion",
]);

/** Page types the brand's own page can be measured against (they answer the same question). */
export const BENCHMARK_TYPES: ReadonlySet<PageType> = new Set<PageType>(["listicle", "comparison", "alternative"]);

const MAX_CITATION_URL_LENGTH = 2_048;
const TRACKING_PARAM = /^(utm(?:_[a-z0-9_]+)?|gclid|dclid|fbclid|msclkid|mc_cid|mc_eid)$/i;

/**
 * A stable, fetchable citation URL. Tracking parameters and fragments do not
 * identify a page, but semantic query parameters do (for example, a retailer's
 * `?q=niacinamide` search results). Credentials and oversized URLs are rejected.
 */
export function canonicalCitedUrl(raw: string): string | null {
  if (!raw || raw.length > MAX_CITATION_URL_LENGTH) return null;
  try {
    const parsed = new URL(raw);
    if (!/^https?:$/.test(parsed.protocol) || parsed.username || parsed.password || !parsed.hostname) return null;
    parsed.protocol = "https:";
    parsed.hostname = parsed.hostname.replace(/^www\./i, "").toLowerCase();
    parsed.hash = "";
    for (const name of [...parsed.searchParams.keys()]) if (TRACKING_PARAM.test(name)) parsed.searchParams.delete(name);
    parsed.searchParams.sort();
    parsed.pathname = parsed.pathname.replace(/\/{2,}/g, "/").replace(/\/+$/, "") || "/";
    return parsed.toString().replace(/\?$/, "");
  } catch {
    return null;
  }
}

/** Directory-style paths; product paths only count on review sites and marketplaces. */
const PROFILE_PATH = /\/(reviews?|listing|listings|company|companies)(\/|$)/i;

export function pageTypeOf(url: string, sourceType?: SourceType): PageType {
  const parts = parseUrlParts(url);
  if (!parts) return "article";
  const path = parts.path.toLowerCase().replace(/\/+$/, "");
  const slug = path.split("/").pop() ?? "";
  if (path === "" || path === "/") return "homepage";
  if (sourceType === "ugc") return "discussion";
  if (/(^|[-_])(vs|versus)([-_]|$)|compar/.test(slug)) return "comparison";
  if (/alternative/.test(slug)) return "alternative";
  if (/(^|[-_])(best|top|\d+)([-_]|$)|(tools|apps|software|platforms|makers|builders|solutions|providers|vendors)([-_]|$)/.test(slug)) {
    return "listicle";
  }
  if (sourceType === "review" || sourceType === "marketplace" || PROFILE_PATH.test(path)) return "profile";
  if (/^\/?(product|products|features?|pricing|solutions?|platform)(\/|$)/.test(path)) return "product_page";
  if (/how-to|tutorial|step-by-step/.test(slug)) return "how_to";
  if (/\/(category|categories|collections?|tag)\//.test(path)) return "category_page";
  return "article";
}

export interface CitedPageGap {
  url: string;
  domain: string;
  pageType: PageType;
  sourceType: SourceType;
  /** Answers that cite this page and leave the brand out while a competitor appears. */
  citations: number;
  prompts: string[];
  engines: string[];
  competitors: string[];
  /** Peec's gap rule: cited often and alongside many competitors ranks first. */
  gapScore: number;
}

/** Pages cited in answers that leave the brand out, best targets first. Own site excluded. */
export function buildCitedPageGaps(
  samples: VisibilitySampleInput[],
  brandWebsiteUrl: string,
  windowDays: number,
  now: Date
): CitedPageGap[] {
  const eligible = eligibleInWindow(samples, windowDays, now);
  const byUrl = new Map<string, { domain: string; prompts: Set<string>; engines: Set<string>; competitors: Set<string>; citations: number; display: Map<string, string> }>();
  for (const s of eligible) {
    if (s.brandMentioned || s.indeterminate || (s.competitorNames ?? []).length === 0) continue;
    const seen = new Set<string>();
    for (const raw of s.citedUrls ?? []) {
      const canonical = canonicalCitedUrl(raw);
      const parts = canonical ? parseUrlParts(canonical) : null;
      if (!parts || isOwnedDomain(parts.domain, brandWebsiteUrl)) continue;
      const key = canonical!;
      if (seen.has(key)) continue;
      seen.add(key);
      const entry = byUrl.get(key) ?? { domain: parts.domain, prompts: new Set(), engines: new Set(), competitors: new Set(), citations: 0, display: new Map() };
      entry.citations += 1;
      const p = s.prompt.trim();
      entry.prompts.add(p.toLowerCase());
      entry.display.set(p.toLowerCase(), p);
      entry.engines.add(s.platform);
      for (const c of s.competitorNames ?? []) entry.competitors.add(c);
      byUrl.set(key, entry);
    }
  }
  return [...byUrl.entries()]
    .map(([url, e]) => {
      const sourceType = classifySourceType(e.domain, false).type;
      return {
        url,
        domain: e.domain,
        pageType: pageTypeOf(url, sourceType),
        sourceType,
        citations: e.citations,
        prompts: [...e.prompts].map((k) => e.display.get(k) ?? k),
        engines: [...e.engines],
        competitors: [...e.competitors],
        gapScore: e.citations * Math.max(1, e.competitors.size),
      };
    })
    .sort((a, b) => b.gapScore - a.gapScore || b.citations - a.citations || a.url.localeCompare(b.url));
}

const STOP = new Set([
  "the", "a", "an", "and", "or", "for", "of", "in", "to", "on", "with", "your", "you", "our", "is", "are",
  "best", "top", "guide", "guides", "blog", "edition", "ranked", "list", "review", "reviews", "buyers", "buyer",
  "complete", "ultimate", "vs", "versus", "compared", "comparison", "www", "html", "resources", "insights", "learn",
]);
const SYNONYM: Record<string, string> = {
  tools: "tool", tool: "tool", platforms: "tool", platform: "tool", software: "tool", apps: "tool", app: "tool",
  makers: "tool", maker: "tool", builders: "tool", builder: "tool", solutions: "tool", solution: "tool",
  surveys: "survey", alternatives: "alternative",
};

/** Topic words of a URL: "best-ai-survey-platforms-2026" -> {ai, survey, tool}. */
export function topicTokens(url: string): Set<string> {
  const parts = parseUrlParts(url);
  const path = parts ? parts.path : url;
  const words = path
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !/^\d+$/.test(w) && !STOP.has(w))
    .map((w) => SYNONYM[w] ?? w);
  return new Set(words);
}

/** Topic words of a prompt, same vocabulary as URLs. */
function promptTokens(prompt: string): string[] {
  return prompt
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !/^\d+$/.test(w) && !STOP.has(w) && !PROMPT_STOP.has(w))
    .map((w) => SYNONYM[w] ?? w);
}
const PROMPT_STOP = new Set([
  "what", "which", "that", "can", "how", "should", "get", "need", "want", "good", "are", "there", "options",
  "they", "them", "who", "does", "have", "has", "use", "using", "with", "into", "from", "beyond", "basic",
]);

/**
 * The brand's own page closest in topic to a cited roundup, or null. Words are weighted by
 * how rare they are across the brand's own URLs (TF-IDF), so a specific word ("market")
 * outweighs one every page shares ("survey"), and the prompts the roundup is cited for add
 * context at half weight. Needs two shared slug words and a cosine of at least 0.3.
 */
export function closestOwnPage(
  citedUrl: string,
  ownUrls: readonly string[],
  prompts: readonly string[] = []
): { url: string; similarity: number } | null {
  const slug = topicTokens(citedUrl);
  if (slug.size === 0 || ownUrls.length === 0) return null;
  const ownTokens = ownUrls.map((u) => topicTokens(u));
  const df = new Map<string, number>();
  for (const set of ownTokens) for (const w of set) df.set(w, (df.get(w) ?? 0) + 1);
  const idf = (w: string) => Math.log((ownUrls.length + 1) / ((df.get(w) ?? 0) + 1)) + 1;

  const target = new Map<string, number>();
  for (const w of slug) target.set(w, idf(w));
  const promptCounts = new Map<string, number>();
  for (const p of prompts) for (const w of new Set(promptTokens(p))) promptCounts.set(w, (promptCounts.get(w) ?? 0) + 1);
  for (const [w, n] of promptCounts) {
    if (prompts.length > 1 && n < 2) continue; // words from one prompt only are noise
    target.set(w, (target.get(w) ?? 0) + 0.5 * idf(w) * Math.min(1, n / Math.max(1, prompts.length)));
  }
  const norm = (m: Map<string, number>) => Math.sqrt([...m.values()].reduce((a, v) => a + v * v, 0));
  const targetNorm = norm(target);

  let best: { url: string; similarity: number } | null = null;
  ownUrls.forEach((url, i) => {
    const own = new Map([...ownTokens[i]].map((w) => [w, idf(w)] as const));
    let sharedSlug = 0;
    for (const w of own.keys()) if (slug.has(w)) sharedSlug += 1;
    if (sharedSlug < 2) return;
    let dot = 0;
    for (const [w, v] of own) dot += v * (target.get(w) ?? 0);
    const cosine = dot / (norm(own) * targetNorm || 1);
    if (cosine < 0.3) return;
    if (!best || cosine > best.similarity) best = { url, similarity: Math.round(cosine * 100) / 100 };
  });
  return best;
}

/** "https://sprig.com/guides/best-ai-survey-platforms-2026-buyers-guide" -> "best ai survey platforms 2026 buyers guide". */
export function readableSlug(url: string): string {
  const parts = parseUrlParts(url);
  // A search results page ("/x/s?k=depigmentation+serum") reads as its search term, not as "s".
  try {
    const k = new URL(url).searchParams.get("k") ?? new URL(url).searchParams.get("q");
    if (k?.trim()) return k.replace(/\+/g, " ").trim().slice(0, 80);
  } catch {
    // not a full URL: fall through to the path
  }
  const segs = (parts?.path ?? url).replace(/\/+$/, "").split("/").filter(Boolean);
  const slug = [...segs].reverse().find((s) => s.length > 2) ?? "";
  return slug.replace(/\.[a-z]+$/, "").replace(/[-_]+/g, " ").trim() || (parts?.domain ?? url);
}
