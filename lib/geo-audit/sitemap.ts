import { decodeEntities, fetchRaw } from "./crawl";
import { siteFetchPolicy, type SiteAccess } from "@/lib/net/site-access";

const SITEMAP_ENTRY_CAP = 500;
type RawFetcher = typeof fetchRaw;
export const AUDIT_PAGE_CAP = 30;

export function normalizeUrl(raw: string): string {
  try {
    const url = new URL(raw.trim());
    url.hash = "";
    for (const param of [...url.searchParams.keys()]) {
      if (param.startsWith("utm_") || param === "ref") url.searchParams.delete(param);
    }
    let out = url.toString();
    if (out.endsWith("/") && url.pathname !== "/") out = out.slice(0, -1);
    return out;
  } catch {
    return raw.trim();
  }
}

function extractLocs(xml: string): string[] {
  const locs: string[] = [];
  for (const match of xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)) {
    locs.push(decodeEntities(match[1].trim()));
    if (locs.length >= SITEMAP_ENTRY_CAP) break;
  }
  return locs;
}

const MAX_CHILD_SITEMAPS = 25;

/** Host without "www.", lowercased. "" when unparsable. */
export function siteHost(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** Only the brand's own host (www or not) is ever fetched or listed. */
export function sameSite(url: string, host: string): boolean {
  return Boolean(host) && siteHost(url) === host;
}

export type SiteUrlSource = "sitemap" | "robots_sitemap" | "links" | "none";

const ARTICLE_SITEMAP = /blog|post|article|news|guide|resource|compar|learn/i;
const CATALOG_SITEMAP = /product|collection|categor|shop|store/i;
const PAGE_SITEMAP = /page/i;
/** Shopify metaobject pages, media and variants: rarely what recommendations are about. */
const LOW_VALUE_SITEMAP = /metaobject|variant|image|video|agentic/i;
/**
 * A product or collection sitemap contributes at most this many URLs, so a large catalogue
 * is represented without crowding out articles and pages.
 */
export const CATALOG_ENTRY_CAP = 150;

export function isCatalogSitemap(url: string): boolean {
  const path = url.replace(/^https?:\/\/[^/]+/, "");
  return CATALOG_SITEMAP.test(path) && !LOW_VALUE_SITEMAP.test(path);
}

/**
 * Read order: articles, then products and collections (a D2C brand's products are what
 * product questions are about), then ordinary pages, then everything else; metaobject,
 * media and variant sitemaps last (a Shopify index can list dozens of them).
 */
export function orderChildSitemaps(children: string[]): string[] {
  const rank = (u: string) => {
    const path = u.replace(/^https?:\/\/[^/]+/, "");
    if (LOW_VALUE_SITEMAP.test(path)) return 4;
    if (ARTICLE_SITEMAP.test(path)) return 0;
    if (CATALOG_SITEMAP.test(path)) return 1;
    if (PAGE_SITEMAP.test(path)) return 2;
    return 3;
  };
  return children.map((u, i) => ({ u, i })).sort((a, b) => rank(a.u) - rank(b.u) || a.i - b.i).map((x) => x.u);
}

async function readSitemap(
  sitemapUrl: string,
  host: string,
  deadline?: number,
  policy?: (url: string) => boolean,
  fetcher: RawFetcher = fetchRaw
): Promise<string[] | null> {
  if (!sameSite(sitemapUrl, host)) return null;
  if (policy && !policy(sitemapUrl)) return null;
  if (deadline !== undefined && Date.now() >= deadline) return null;
  const result = await fetcher(sitemapUrl, policy);
  if ("error" in result || result.status >= 400) return null;
  const xml = result.body;
  if (!/<(urlset|sitemapindex)[\s>]/i.test(xml)) return null;
  if (!/<sitemapindex[\s>]/i.test(xml)) return extractLocs(xml).filter((u) => sameSite(u, host));
  // Follow one level of sitemap index, every child until the entry cap. Content
  // sitemaps (blogs, articles, pages) go first so a large product catalogue
  // cannot fill the cap before the pages that recommendations are about.
  const all: string[] = [];
  const children = orderChildSitemaps(extractLocs(xml).filter((u) => sameSite(u, host)));
  for (const child of children.slice(0, MAX_CHILD_SITEMAPS)) {
    if (deadline !== undefined && Date.now() >= deadline) return null; // partial index: not the whole site
    if (policy && !policy(child)) continue;
    const childResult = await fetcher(child, policy);
    if (!("error" in childResult) && childResult.status < 400) {
      const locs = extractLocs(childResult.body).filter((u) => sameSite(u, host));
      all.push(...(isCatalogSitemap(child) ? locs.slice(0, CATALOG_ENTRY_CAP) : locs));
    }
    if (all.length >= SITEMAP_ENTRY_CAP) break;
  }
  return all.slice(0, SITEMAP_ENTRY_CAP);
}

/** Same-origin page links on one HTML page (no assets, no fragments). */
export function extractSameOriginLinks(html: string, pageUrl: string): string[] {
  let base: URL;
  try {
    base = new URL(pageUrl);
  } catch {
    return [];
  }
  const out = new Set<string>();
  for (const match of html.matchAll(/<a\b[^>]*\bhref=["']([^"']+)["']/gi)) {
    if (match[1].trim().startsWith("#")) continue; // in-page anchor
    try {
      const url = new URL(match[1].trim(), base);
      url.hash = "";
      if (url.origin !== base.origin) continue;
      if (/\.(png|jpe?g|gif|svg|webp|pdf|zip|css|js|xml|ico|mp4)$/i.test(url.pathname)) continue;
      out.add(normalizeUrl(url.toString()));
    } catch {
      // skip malformed href
    }
  }
  return [...out];
}

/**
 * Every page URL we can find for a site, with where it came from.
 * Order: /sitemap.xml, then Sitemap: lines in robots.txt, then links on the
 * homepage and the blog index. "none" means discovery failed: callers must not
 * read an empty list as "the site has no pages".
 */
export async function discoverSiteUrls(
  websiteUrl: string,
  deadline?: number,
  access?: SiteAccess,
  fetcher: RawFetcher = fetchRaw
): Promise<{ urls: string[]; source: SiteUrlSource; complete: boolean }> {
  let origin: string;
  try {
    origin = new URL(websiteUrl).origin;
  } catch {
    return { urls: [], source: "none", complete: true };
  }
  const host = siteHost(websiteUrl);
  const policy = siteFetchPolicy(websiteUrl, access);
  // complete=false means the deadline cut discovery short: callers must not
  // treat the result as the whole site.
  let complete = true;
  const late = () => {
    if (deadline !== undefined && Date.now() >= deadline) complete = false;
    return !complete;
  };

  if (late()) return { urls: [], source: "none", complete };
  const direct = await readSitemap(`${origin}/sitemap.xml`, host, deadline, policy, fetcher);
  if (late()) return { urls: [], source: "none", complete };
  if (direct && direct.length > 0) return { urls: direct, source: "sitemap", complete };

  // robots.txt itself was already used to create access and is always safe to re-read.
  const robots = await fetcher(`${origin}/robots.txt`, siteFetchPolicy(websiteUrl));
  if (!("error" in robots) && robots.status < 400) {
    const declared = [...robots.body.matchAll(/^\s*sitemap:\s*(\S+)/gim)].map((m) => m[1]);
    const all: string[] = [];
    for (const sitemapUrl of declared.slice(0, 5)) {
      if (late()) return { urls: [], source: "none", complete };
      const urls = await readSitemap(sitemapUrl, host, deadline, policy, fetcher);
      if (urls) all.push(...urls);
      if (all.length >= SITEMAP_ENTRY_CAP) break;
    }
    if (late()) return { urls: [], source: "none", complete };
    if (all.length > 0) {
      return { urls: [...new Set(all)].slice(0, SITEMAP_ENTRY_CAP), source: "robots_sitemap", complete };
    }
  }

  const links = new Set<string>();
  for (const page of [origin, `${origin}/blog`]) {
    if (late()) return { urls: [], source: "none", complete };
    if (!policy(page)) continue;
    const result = await fetcher(page, policy);
    if ("error" in result || result.status >= 400) continue;
    for (const link of extractSameOriginLinks(result.body, page)) links.add(link);
  }
  if (links.size > 0) {
    return { urls: [...links].slice(0, SITEMAP_ENTRY_CAP), source: "links", complete };
  }
  return { urls: [], source: "none", complete };
}

export async function fetchSitemapUrls(websiteUrl: string, access?: SiteAccess): Promise<string[]> {
  const { urls, source } = await discoverSiteUrls(websiteUrl, undefined, access);
  return source === "links" ? [] : urls;
}

/**
 * URL selection (locked): owned cited URLs first, then sitemap order,
 * deduped and capped. Fallback when no sitemap: cited URLs + homepage.
 */
export async function discoverUrls(
  websiteUrl: string,
  ownedCitedUrls: string[],
  priorityUrls: string[] = [],
  access?: SiteAccess
): Promise<Array<{ url: string; isCited: boolean }>> {
  const seen = new Set<string>();
  const output: Array<{ url: string; isCited: boolean }> = [];
  const cited = new Set(ownedCitedUrls.map(normalizeUrl));

  // Grounding V1: pages matched to pending recommendations are audited first,
  // cited or not, so the pages that should perform get checked.
  const host = siteHost(websiteUrl);
  for (const raw of priorityUrls) {
    const url = normalizeUrl(raw);
    if (!url || seen.has(url) || !sameSite(url, host)) continue;
    seen.add(url);
    output.push({ url, isCited: cited.has(url) });
    if (output.length >= AUDIT_PAGE_CAP) return output;
  }

  for (const raw of ownedCitedUrls) {
    const url = normalizeUrl(raw);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    output.push({ url, isCited: true });
    if (output.length >= AUDIT_PAGE_CAP) return output;
  }

  const sitemapUrls = await fetchSitemapUrls(websiteUrl, access);
  for (const raw of sitemapUrls) {
    const url = normalizeUrl(raw);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    output.push({ url, isCited: false });
    if (output.length >= AUDIT_PAGE_CAP) return output;
  }

  if (output.length === 0 && websiteUrl) {
    output.push({ url: normalizeUrl(websiteUrl), isCited: false });
  } else if (!seen.has(normalizeUrl(websiteUrl)) && output.length < AUDIT_PAGE_CAP) {
    output.unshift({ url: normalizeUrl(websiteUrl), isCited: false });
    if (output.length > AUDIT_PAGE_CAP) output.pop();
  }

  return output;
}
