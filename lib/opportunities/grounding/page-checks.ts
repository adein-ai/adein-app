// Grounding V1: page facts and on-page findings for pages matched to a
// recommendation. Pure: input is one fetched page, output is plain data.

import { decodeEntities, stripHtml } from "@/lib/geo-audit/crawl";
import { sameSite, siteHost } from "@/lib/geo-audit/sitemap";
import type { CrawledPage } from "@/lib/geo-audit/types";
import { cleanName, tokens } from "./match";
import { contentMainText, extractContentFacts } from "../page-content";

export type FindingId =
  | "opening_no_brand"
  | "no_visible_date"
  | "stale_modified"
  | "no_product_links"
  | "thin_content"
  | "no_faq_schema";

export const FINDING_TEXT: Record<FindingId, string> = {
  opening_no_brand: "The opening does not name your brand. Answer the question in the first two sentences and name the brand in both.",
  no_visible_date: "No visible 'Last updated' date. Add one near the top.",
  stale_modified: "The page has not been modified in over 90 days. Refresh it and update dateModified.",
  no_product_links: "The page does not link to your features or pricing pages. Add those links.",
  thin_content: "The page is thin (under 500 words). Expand it or merge it into a stronger page.",
  no_faq_schema: "No FAQPage schema. Add an FAQ section with FAQPage markup.",
};

/** Bump when a check changes, so page readings made by the old check are read again. */
export const PAGE_CHECKS_VERSION = 2;

export interface PageFacts {
  /** PAGE_CHECKS_VERSION the findings were made with (missing on readings before version 2). */
  checksVersion?: number;
  url: string;
  title: string;
  h1: string;
  wordCount: number;
  publishedAt: string | null;
  modifiedAt: string | null;
  findings: FindingId[];
  fetchError: string | null;
  httpStatus: number | null;
  /** Content facts for matching and page comparison (V2). Absent on facts cached before V2. */
  content?: OwnPageContent;
}

/** What V2 needs to know about one of the brand's own pages. */
export interface OwnPageContent {
  headings: string[];
  jsonLdTypes: string[];
  hasAddToCart: boolean;
  tables: number;
  hasFaq: boolean;
  listItems: number;
  priceCount: number;
  /** Opening main-content text (3,000 characters), so product pages can be matched on what they say. */
  textSample: string;
}

const STALE_DAYS = 90;
const THIN_WORDS = 500;
const OPENING_WORDS = 60;

function firstH1(html: string): string {
  const raw = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? "";
  return decodeEntities(raw.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
}

function jsonLdDate(html: string, key: "datePublished" | "dateModified"): string | null {
  const m = html.match(new RegExp(`"${key}"\\s*:\\s*"([^"]+)"`));
  if (!m) return null;
  const d = new Date(m[1]);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Text of the main content after the first H1 (falls back to the whole page). */
function mainText(html: string): string {
  const scoped = mainHtml(html);
  const afterH1 = scoped.split(/<\/h1>/i);
  return stripHtml(afterH1.length > 1 ? afterH1.slice(1).join(" ") : scoped);
}

/** Main article text, for overlap comparison. */
// A plain written date near the top ("JUL 16 2026", "16 July 2026", "2026-07-16", "16/07/2026") is a visible date.
const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?";
const VISIBLE_DATE = new RegExp(
  `\\b(?:${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}|\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH},?\\s+\\d{4}|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}\\/\\d{1,2}\\/\\d{4})\\b`,
  "i"
);

export function mainContentText(html: string): string {
  return stripHtml(mainHtml(html));
}

/** The first two real paragraphs after the H1 (skips dek, byline and table of contents). */
export function openingText(html: string): string {
  const scoped = mainHtml(html);
  const parts = scoped.split(/<\/h1>/i);
  const after = parts.length > 1 ? parts.slice(1).join(" ") : scoped;
  const paragraphs = [...after.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((m) => decodeEntities(stripHtml(m[1])))
    .filter((t) => t.length >= 40);
  if (paragraphs.length > 0) return paragraphs.slice(0, 2).join(" ");
  return stripHtml(after).split(/\s+/).slice(0, OPENING_WORDS).join(" ");
}

/** <article> if present (main can hold sidebars and related posts), else <main>, else the page. */
function mainHtml(html: string): string {
  return (
    html.match(/<article[\s>][\s\S]*?<\/article>/i)?.[0] ??
    html.match(/<main[\s>][\s\S]*?<\/main>/i)?.[0] ??
    html
  );
}

/** Page text from a little above the H1 to the start of the opening, wherever the byline sits. */
function aroundH1(html: string, h1: string): string {
  const full = stripHtml(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " "));
  const at = h1 ? full.indexOf(h1) : -1;
  return at < 0 ? "" : full.slice(Math.max(0, at - 400), at + h1.length + 600);
}

export function brandNamedIn(text: string, brandName: string, aliases: string[] = []): boolean {
  const hay = tokens(text);
  return [brandName, ...aliases].some((name) => {
    const needle = tokens(cleanName(name));
    if (needle.length === 0) return false;
    for (let i = 0; i <= hay.length - needle.length; i += 1) {
      if (needle.every((t, j) => hay[i + j] === t)) return true;
    }
    return false;
  });
}

export function analyzePage(
  page: CrawledPage,
  brandName: string,
  aliases: string[] = [],
  now: Date = new Date()
): PageFacts {
  const html = page.html ?? "";
  if (!html || page.error) {
    return {
      url: page.url,
      title: page.error ? "" : page.title,
      h1: "",
      wordCount: page.error ? 0 : page.wordCount,
      publishedAt: null,
      modifiedAt: null,
      findings: [],
      fetchError: page.error ?? "empty",
      httpStatus: page.status,
    };
  }

  const h1 = firstH1(html);
  const publishedAt = jsonLdDate(html, "datePublished");
  const modifiedAt = jsonLdDate(html, "dateModified") ?? publishedAt;
  const body = mainText(html);
  const findings: FindingId[] = [];

  if (!brandNamedIn(openingText(html), brandName, aliases)) findings.push("opening_no_brand");

  const head = body.slice(0, 1500);
  const visibleDate =
    /\b(last\s+updated|updated|last\s+reviewed|revised)\b/i.test(head) ||
    VISIBLE_DATE.test(head) ||
    // Bylines often sit outside the article body, just above or below the H1.
    VISIBLE_DATE.test(aroundH1(html, h1)) ||
    /<time[\s>]/i.test(mainHtml(html).slice(0, 6000));
  if (!visibleDate) findings.push("no_visible_date");

  if (modifiedAt) {
    const ageDays = (now.getTime() - new Date(modifiedAt).getTime()) / 86_400_000;
    if (ageDays > STALE_DAYS) findings.push("stale_modified");
  }

  const host = siteHost(page.url);
  const productLink = [...mainHtml(html).matchAll(/<a\b[^>]*\bhref=["']([^"']+)["']/gi)].some((m) => {
    try {
      const u = new URL(m[1], page.url);
      return sameSite(u.toString(), host) && /^\/(features?|pricing|plans)(\/|$)/i.test(u.pathname);
    } catch {
      return false;
    }
  });
  if (!productLink) findings.push("no_product_links");

  const words = body ? body.split(/\s+/).length : 0;
  if (words < THIN_WORDS) findings.push("thin_content");

  if (!/"@type"\s*:\s*"FAQPage"/.test(html)) findings.push("no_faq_schema");

  const c = extractContentFacts(html);
  return {
    checksVersion: PAGE_CHECKS_VERSION,
    url: page.url,
    title: page.title,
    h1,
    wordCount: words,
    publishedAt,
    modifiedAt,
    findings,
    fetchError: null,
    httpStatus: page.status,
    content: {
      headings: c.headings.slice(0, 30),
      jsonLdTypes: c.jsonLdTypes,
      hasAddToCart: c.hasAddToCart,
      tables: c.tables,
      hasFaq: c.hasFaq,
      listItems: c.listItems,
      priceCount: c.priceCount,
      textSample: contentMainText(html).slice(0, 3000),
    },
  };
}
