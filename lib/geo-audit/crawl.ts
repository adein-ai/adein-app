import { safeFetch } from "@/lib/net/safe-url";
import type { CrawledPage } from "./types";

// The single crawler seam: V1 = plain fetch (static HTML analysis).
// V1.5 replaces the body of crawlPage with Playwright rendering, nothing
// else in the audit pipeline changes.

const FETCH_TIMEOUT_MS = 8_000;
// We identify ourselves, like SiteAuditBot (Semrush) and AhrefsSiteAudit, so site
// owners can see and control us in robots.txt (lib/net/site-access.ts).
const UA = "Mozilla/5.0 (compatible; ClerAEOBot/1.0; +https://cleraeoai.com)";

export type CrawlUrlPolicy = (url: string) => boolean;

export async function fetchRaw(url: string, urlPolicy?: CrawlUrlPolicy): Promise<
  | { body: string; status: number; headers: Record<string, string>; elapsedMs: number; finalUrl: string }
  | { error: "timeout" | "blocked" | "fetch_error" | "unsupported"; status?: number; headers?: Record<string, string> }
> {
  if (!/^https?:\/\//i.test(url)) return { error: "unsupported" };
  const started = Date.now();
  try {
    // safeFetch enforces the SSRF policy and re-validates every redirect hop.
    const res = await safeFetch(url, {
      timeoutMs: FETCH_TIMEOUT_MS,
      headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml,text/plain,*/*" },
      urlPolicy,
    });
    const headers: Record<string, string> = {};
    res.headers.forEach((value, key) => {
      headers[key.toLowerCase()] = value;
    });
    if (res.status === 401 || res.status === 403 || res.status === 429) {
      return { error: "blocked", status: res.status, headers };
    }
    const body = await res.text();
    // safeFetch follows redirects hop by hop; the response belongs to the last hop.
    return { body, status: res.status, headers, elapsedMs: Date.now() - started, finalUrl: res.url || url };
  } catch (err) {
    if (err instanceof Error && (err.name === "AbortError" || err.name === "TimeoutError")) return { error: "timeout" };
    return { error: "fetch_error" };
  }
}

export function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#x([0-9a-f]{1,6});/gi, (_, hex: string) => safeChar(parseInt(hex, 16)))
    .replace(/&#(\d{1,7});/g, (_, dec: string) => safeChar(parseInt(dec, 10)));
}

function safeChar(code: number): string {
  return Number.isFinite(code) && code > 31 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : " ";
}

export function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function crawlPage(url: string, urlPolicy?: CrawlUrlPolicy): Promise<CrawledPage> {
  const result = await fetchRaw(url, urlPolicy);
  if ("error" in result) {
    return {
      url,
      html: null,
      text: "",
      status: null,
      headers: {},
      elapsedMs: 0,
      error: result.error,
      title: "",
      metaDescription: "",
      wordCount: 0,
    };
  }

  const html = result.body;
  const text = stripHtml(html);
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? "";
  const metaDescription =
    html.match(
      /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i
    )?.[1] ??
    html.match(
      /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i
    )?.[1] ??
    "";

  return {
    url,
    html,
    text,
    status: result.status,
    headers: result.headers,
    elapsedMs: result.elapsedMs,
    error: result.status >= 400 ? "fetch_error" : null,
    finalUrl: result.finalUrl,
    title: decodeEntities(title),
    metaDescription: decodeEntities(metaDescription.trim()),
    wordCount: text ? text.split(/\s+/).length : 0,
  };
}

export async function crawlWithConcurrency(
  urls: string[],
  limit: number,
  urlPolicy?: CrawlUrlPolicy
): Promise<CrawledPage[]> {
  const results: CrawledPage[] = new Array(urls.length);
  let index = 0;
  async function worker() {
    while (index < urls.length) {
      const i = index++;
      results[i] = await crawlPage(urls[i], urlPolicy);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, urls.length) }, () => worker())
  );
  return results;
}
