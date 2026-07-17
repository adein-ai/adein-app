import type { CrawledPage } from "./types";

// The single crawler seam: V1 = plain fetch (static HTML analysis).
// V1.5 replaces the body of crawlPage with Playwright rendering — nothing
// else in the audit pipeline changes.

const FETCH_TIMEOUT_MS = 8_000;
const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

export async function fetchRaw(url: string): Promise<
  | { body: string; status: number; headers: Record<string, string>; elapsedMs: number }
  | { error: "timeout" | "blocked" | "fetch_error" | "unsupported" }
> {
  if (!/^https?:\/\//i.test(url)) return { error: "unsupported" };
  const started = Date.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml,text/plain,*/*" },
    });
    clearTimeout(timer);
    if (res.status === 401 || res.status === 403 || res.status === 429) {
      return { error: "blocked" };
    }
    const headers: Record<string, string> = {};
    res.headers.forEach((value, key) => {
      headers[key.toLowerCase()] = value;
    });
    const body = await res.text();
    return { body, status: res.status, headers, elapsedMs: Date.now() - started };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") return { error: "timeout" };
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
    .replace(/&nbsp;/g, " ");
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

export async function crawlPage(url: string): Promise<CrawledPage> {
  const result = await fetchRaw(url);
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
    title: decodeEntities(title),
    metaDescription: decodeEntities(metaDescription.trim()),
    wordCount: text ? text.split(/\s+/).length : 0,
  };
}

export async function crawlWithConcurrency(
  urls: string[],
  limit: number
): Promise<CrawledPage[]> {
  const results: CrawledPage[] = new Array(urls.length);
  let index = 0;
  async function worker() {
    while (index < urls.length) {
      const i = index++;
      results[i] = await crawlPage(urls[i]);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, urls.length) }, () => worker())
  );
  return results;
}
