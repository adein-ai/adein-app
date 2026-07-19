import { fetchRaw } from "./crawl";

const SITEMAP_ENTRY_CAP = 500;
export const AUDIT_PAGE_CAP = 30;

function normalizeUrl(raw: string): string {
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
    locs.push(match[1].trim());
    if (locs.length >= SITEMAP_ENTRY_CAP) break;
  }
  return locs;
}

export async function fetchSitemapUrls(websiteUrl: string): Promise<string[]> {
  let origin: string;
  try {
    origin = new URL(websiteUrl).origin;
  } catch {
    return [];
  }

  const result = await fetchRaw(`${origin}/sitemap.xml`);
  if ("error" in result || result.status >= 400) return [];

  const xml = result.body;
  if (/<sitemapindex/i.test(xml)) {
    // Follow one level of sitemap index.
    const childSitemaps = extractLocs(xml).slice(0, 3);
    const all: string[] = [];
    for (const child of childSitemaps) {
      const childResult = await fetchRaw(child);
      if (!("error" in childResult) && childResult.status < 400) {
        all.push(...extractLocs(childResult.body));
      }
      if (all.length >= SITEMAP_ENTRY_CAP) break;
    }
    return all.slice(0, SITEMAP_ENTRY_CAP);
  }
  return extractLocs(xml);
}

/**
 * URL selection (locked): owned cited URLs first, then sitemap order,
 * deduped and capped. Fallback when no sitemap: cited URLs + homepage.
 */
export async function discoverUrls(
  websiteUrl: string,
  ownedCitedUrls: string[]
): Promise<Array<{ url: string; isCited: boolean }>> {
  const seen = new Set<string>();
  const output: Array<{ url: string; isCited: boolean }> = [];

  for (const raw of ownedCitedUrls) {
    const url = normalizeUrl(raw);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    output.push({ url, isCited: true });
    if (output.length >= AUDIT_PAGE_CAP) return output;
  }

  const sitemapUrls = await fetchSitemapUrls(websiteUrl);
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
