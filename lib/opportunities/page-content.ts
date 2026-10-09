// What a cited page actually is, read from its content (Recommendation Quality V2, team point 1).
// Title, headings, main content, schema and page structure are used together; no single
// signal (a number in the URL, product schema, four brand names) decides the type alone.
// When the rules cannot decide, the caller may ask a small model; unresolved pages become
// clearly labelled early signals rather than disappearing.
// Pure functions only.

import { decodeEntities, stripHtml } from "@/lib/geo-audit/crawl";
import { parseUrlParts } from "@/lib/citations";
import type { SourceType } from "@/lib/source-types";
import type { PageType } from "./cited-pages";

export interface ContentFacts {
  title: string;
  h1: string;
  /** H2 and H3 texts in the main content, max 40. */
  headings: string[];
  jsonLdTypes: string[];
  /** List items inside the main content. */
  listItems: number;
  /** Repeated price markers (₹, $, Rs, "MRP") in the page. */
  priceCount: number;
  hasAddToCart: boolean;
  siteName: string;
  wordCount: number;
  /** Known brand or tool names found in headings (the caller passes the names). */
  namesInHeadings: string[];
  /** Known names found anywhere in the main text. */
  namesInText: string[];
  /** A visible way to get included: submission form or "get featured" wording. */
  inclusionRoute: boolean;
  hasAuthor: boolean;
  /** Tables in the main content (comparison tables). */
  tables: number;
  /** FAQ schema or an FAQ heading. */
  hasFaq: boolean;
  /** Organisation names the page declares about itself (JSON-LD publisher, Organization, WebSite). */
  selfNames: string[];
}

function textOf(fragment: string): string {
  return decodeEntities(fragment.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
}

function mainHtml(html: string): string {
  return (
    html.match(/<article[\s>][\s\S]*?<\/article>/i)?.[0] ??
    html.match(/<main[\s>][\s\S]*?<\/main>/i)?.[0] ??
    html.replace(/<(header|footer|nav)[\s>][\s\S]*?<\/\1>/gi, " ")
  );
}

const ORG_TYPES = new Set(["organization", "corporation", "brand", "website", "localbusiness", "onlinestore", "store"]);
const MAX_JSON_LD_BLOCKS = 20;
const MAX_JSON_LD_BLOCK_LENGTH = 200_000;
const MAX_JSON_LD_NODES = 2_000;

/**
 * Organisation names the page declares about itself: JSON-LD publisher and author
 * organisations, and Organization, Brand or WebSite nodes. Parsed, not pattern-matched,
 * so nested blocks (a logo before the name) are read correctly.
 */
function selfNames(html: string): string[] {
  const out = new Set<string>();
  let remainingNodes = MAX_JSON_LD_NODES;
  const visit = (node: unknown, viaKey: string, depth: number) => {
    if (remainingNodes-- <= 0 || depth > 8 || !node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const n of node) visit(n, viaKey, depth + 1);
      return;
    }
    const o = node as Record<string, unknown>;
    const types = (Array.isArray(o["@type"]) ? o["@type"] : [o["@type"]]).map((t) => String(t ?? "").toLowerCase());
    const isOrg = types.some((t) => ORG_TYPES.has(t));
    if (typeof o.name === "string" && o.name.length >= 2 && o.name.length <= 80 && (isOrg || viaKey === "publisher")) {
      out.add(decodeEntities(o.name.trim()));
    }
    for (const [k, v] of Object.entries(o)) {
      if (k === "@context") continue;
      if (k === "publisher" || k === "author" || k === "brand" || k === "isPartOf" || k === "@graph" || k === "provider") visit(v, k, depth + 1);
    }
  };
  let blocks = 0;
  for (const block of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    if (blocks++ >= MAX_JSON_LD_BLOCKS || remainingNodes <= 0) break;
    if (block[1].length > MAX_JSON_LD_BLOCK_LENGTH) continue;
    try {
      visit(JSON.parse(block[1].trim()), "", 0);
    } catch {
      // malformed JSON-LD: no self names from this block
    }
  }
  return [...out].slice(0, 6);
}

/**
 * The site's own logo or name in links to its homepage (href "/" or the site root): link
 * text, image alt text, or the logo file name ("Sprig_Logo.svg" -> "Sprig Logo").
 */
function homeLinkNames(html: string): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(/<a\b[^>]*\bhref=["'](?:\/|https?:\/\/[^/"'?#]+\/?)["'][^>]*>([\s\S]{0,600}?)<\/a>/gi)) {
    const inner = m[1];
    const text = textOf(inner);
    if (text && text.length <= 40) out.add(text);
    for (const img of inner.matchAll(/<img\b[^>]*>/gi)) {
      const alt = img[0].match(/\balt=["']([^"']{2,40})["']/i)?.[1];
      if (alt) out.add(decodeEntities(alt));
      const file = img[0].match(/\bsrc=["'][^"']*\/([^/"'?#]+)\.(svg|png|webp|jpe?g)/i)?.[1];
      if (file && /logo/i.test(file)) out.add(file.replace(/^[0-9a-f]{12,}_/i, "").replace(/[_-]+/g, " "));
    }
    if (out.size >= 4) break;
  }
  return [...out];
}

function jsonLdTypes(html: string): string[] {
  const out = new Set<string>();
  let blocks = 0;
  for (const block of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    if (blocks++ >= MAX_JSON_LD_BLOCKS) break;
    if (block[1].length > MAX_JSON_LD_BLOCK_LENGTH) continue;
    for (const m of block[1].matchAll(/"@type"\s*:\s*(\[[^\]]*\]|"[^"]+")/g)) {
      for (const t of m[1].matchAll(/"([^"]+)"/g)) out.add(t[1]);
    }
  }
  return [...out].slice(0, 20);
}

const normalize = (s: string) => ` ${s.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim()} `;

/** Main-content text of a page (article, else main, else the page without header/nav/footer). */
export function contentMainText(html: string): string {
  return stripHtml(mainHtml(html));
}

/** Which of these names appear in a text ("Dot & Key" also matches "dot and key"). */
export function namesIn(text: string, names: readonly string[]): string[] {
  const hay = normalize(text);
  return names.filter((n) => {
    const needle = normalize(n.replace(/\(.*?\)/g, ""));
    return needle.trim().length >= 3 && hay.includes(needle);
  });
}

const INCLUSION_RE =
  /\b(submit (your|a) (tool|product|brand|app|company|listing)|get (your (product|brand|tool) )?featured|suggest (a|your) (tool|product|brand)|add your (tool|product|brand|listing)|list your (product|brand|tool)|nominate (a|your) (product|brand)|want to be (featured|included)|apply to be (featured|listed))\b/i;

/** Read the facts the classifier needs from one fetched page. */
export function extractContentFacts(html: string, knownNames: readonly string[] = []): ContentFacts {
  const main = mainHtml(html);
  const title = decodeEntities(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? "");
  const h1 = textOf(main.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? "");
  const headings = [...main.matchAll(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/gi)].map((m) => textOf(m[1])).filter(Boolean).slice(0, 40);
  const mainText = stripHtml(main);
  const siteName =
    decodeEntities(html.match(/<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']*)["']/i)?.[1] ?? "") ||
    decodeEntities(html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+property=["']og:site_name["']/i)?.[1] ?? "");
  return {
    title,
    h1,
    headings,
    jsonLdTypes: jsonLdTypes(html),
    listItems: (main.match(/<li[\s>]/gi) ?? []).length,
    priceCount: (html.match(/(₹|&#8377;|\bRs\.?\s?\d|\bINR\s?\d|\$\s?\d|\bMRP\b)/g) ?? []).length,
    // A real cart action. "Buy now" alone is common on affiliate review sites, which do not sell.
    hasAddToCart: /add[\s-]?to[\s-]?(cart|bag|basket)|name=["']add["'][^>]*value=|\/cart\/add/i.test(html),
    siteName: siteName.trim(),
    wordCount: mainText ? mainText.split(/\s+/).length : 0,
    namesInHeadings: namesIn(headings.join(" | "), knownNames),
    namesInText: namesIn(mainText, knownNames),
    inclusionRoute: INCLUSION_RE.test(mainText) || INCLUSION_RE.test(stripHtml(html).slice(-4000)),
    hasAuthor: /"author"\s*:|rel=["']author["']|class=["'][^"']*\bauthor\b/i.test(html),
    tables: (main.match(/<table[\s>]/gi) ?? []).length,
    hasFaq: /"@type"\s*:\s*"FAQPage"/.test(html) || headings.some((h) => /\b(faq|frequently asked)/i.test(h)),
    selfNames: [...selfNames(html), ...homeLinkNames(html)].slice(0, 8),
  };
}

export interface Classification {
  /** null = the rules could not decide (an early signal unless a model resolves it). */
  type: PageType | "search" | null;
  confidence: "high" | "low";
  /** Signals that support the type, for admin review. */
  evidence: string[];
}

const SEARCH_PATH = /^\/(s|search|catalogsearch|find|results?)(\/|$)/i;
// A count only signals a list when it is small and names items ("10 best", "top 25", "13 serums"),
// never a year or a report horizon ("2034").
const LIST_TITLE = /\b(best|top|ranked|recommended|picks|must[- ]try|homegrown|brands|alternatives|vs\.?|versus|compared?)\b|\b\d{1,2}\s+(best|top|[a-z]+s)\b/i;
const ITEM_HEADING = /^\s*(\d+[.)]?\s|#\d+)|\b(by|from)\s+[A-Z]/;

/**
 * Decide a cited page's type from content. Each branch needs two independent signals;
 * anything less returns type null with low confidence.
 */
export function classifyContent(url: string, facts: ContentFacts, sourceType: SourceType): Classification {
  const parts = parseUrlParts(url);
  const path = parts?.path ?? "/";
  const query = (() => {
    try {
      return new URL(url).search;
    } catch {
      return "";
    }
  })();
  const types = facts.jsonLdTypes.map((t) => t.toLowerCase());
  const titleText = `${facts.title} ${facts.h1}`;
  const brandsInHeadings = new Set(facts.namesInHeadings.map((n) => n.toLowerCase())).size;
  const itemHeadings = facts.headings.filter((h) => ITEM_HEADING.test(h)).length;
  const ev: string[] = [];

  // Search results: the path and the query both say so.
  if (SEARCH_PATH.test(path) && (/[?&](q|k|query|search|text)=/i.test(query) || facts.priceCount >= 6)) {
    return { type: "search", confidence: "high", evidence: ["search path", "query or result grid"] };
  }
  if (path === "/" || path === "") return { type: "homepage", confidence: "high", evidence: ["site root"] };
  if (sourceType === "ugc") return { type: "discussion", confidence: "high", evidence: ["community site", "thread page"] };

  // Product page: a buy action and product schema, and not a multi-brand list.
  const productSignals = [types.includes("product") || types.includes("productgroup"), facts.hasAddToCart, facts.priceCount >= 1 && facts.priceCount <= 6];
  if (productSignals.filter(Boolean).length >= 2 && brandsInHeadings < 3 && itemHeadings < 4) {
    if (types.includes("product")) ev.push("product schema");
    if (facts.hasAddToCart) ev.push("add to cart");
    return { type: "product_page", confidence: "high", evidence: [...ev, `${facts.priceCount} prices`] };
  }

  // Category page: a grid of priced products, collection or list schema, few editorial headings.
  const categorySignals = [
    facts.priceCount >= 8,
    types.includes("itemlist") || types.includes("collectionpage") || /\/(collections?|categories|category|c)\//i.test(path),
    facts.headings.length <= 6 || facts.wordCount < 600,
  ];
  if (categorySignals.filter(Boolean).length >= 3) {
    return { type: "category_page", confidence: "high", evidence: [`${facts.priceCount} prices`, "collection or list schema", "few editorial headings"] };
  }

  // Comparison and alternatives pages: the title says so and the body names several options.
  if (/\b(vs\.?|versus|compared?|comparison)\b/i.test(titleText) && facts.namesInText.length >= 2) {
    return { type: "comparison", confidence: "high", evidence: ["comparison title", `${facts.namesInText.length} names in text`] };
  }
  if (/\balternatives?\b/i.test(titleText) && (brandsInHeadings >= 2 || itemHeadings >= 3)) {
    return { type: "alternative", confidence: "high", evidence: ["alternatives title", `${Math.max(brandsInHeadings, itemHeadings)} listed options`] };
  }

  // Roundup: a list-style title and list-shaped body (several named or numbered items).
  const listBody = brandsInHeadings >= 3 || itemHeadings >= 4 || (types.includes("itemlist") && facts.headings.length >= 4);
  if (LIST_TITLE.test(titleText) && listBody) {
    return {
      type: "listicle",
      confidence: "high",
      evidence: ["list title", brandsInHeadings >= 3 ? `${brandsInHeadings} brands in headings` : `${itemHeadings} numbered items`],
    };
  }
  if (listBody && facts.namesInText.length >= 4 && facts.wordCount >= 400) {
    return { type: "listicle", confidence: "low", evidence: ["list-shaped body", `${facts.namesInText.length} names in text`] };
  }

  // Directory profile on a review site: review-site domain and one company's page.
  if (sourceType === "review" && (types.includes("organization") || types.includes("softwareapplication") || types.includes("aggregaterating"))) {
    return { type: "profile", confidence: "high", evidence: ["review site", "single company schema"] };
  }

  // How-to and articles.
  if ((types.includes("howto") || /^how to\b/i.test(facts.h1 || facts.title)) && facts.headings.length >= 2) {
    return { type: "how_to", confidence: "high", evidence: ["how-to title or schema", "step headings"] };
  }
  if ((types.includes("article") || types.includes("blogposting") || types.includes("newsarticle") || facts.hasAuthor) && facts.wordCount >= 300) {
    return { type: "article", confidence: "high", evidence: ["article schema or author", `${facts.wordCount} words`] };
  }
  return { type: null, confidence: "low", evidence: ["no two signals agree"] };
}
