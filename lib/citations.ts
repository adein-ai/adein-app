import type { PromptResult } from "./types";

interface UrlParts {
  domain: string;
  path: string;
  url: string;
}

export interface ParsedCitation extends UrlParts {
  count: number;
}

const URL_PATTERN = /https?:\/\/[^\s"'<>)\]]+/gi;

export function parseHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return "";
  }
}

export function parseUrlParts(url: string): UrlParts | null {
  try {
    const parsed = new URL(url);
    const domain = parsed.hostname.replace(/^www\./i, "").toLowerCase();
    if (!domain) return null;
    const path = parsed.pathname && parsed.pathname !== "" ? parsed.pathname : "/";
    return { domain, path, url: parsed.toString() };
  } catch {
    return null;
  }
}

export function extractUrlsFromText(...chunks: string[]): string[] {
  const seen = new Set<string>();
  const urls: string[] = [];

  for (const chunk of chunks) {
    if (!chunk) continue;
    for (const match of chunk.matchAll(URL_PATTERN)) {
      const raw = match[0].replace(/[.,;:!?)]+$/, "");
      const parts = parseUrlParts(raw);
      if (!parts) continue;
      const key = `${parts.domain}|${parts.path}`;
      if (seen.has(key)) continue;
      seen.add(key);
      urls.push(parts.url);
    }
  }

  return urls;
}

export function collectCitationsFromPromptResults(
  results: PromptResult[],
  brandWebsiteUrl?: string
): ParsedCitation[] {
  const brandDomain = brandWebsiteUrl ? parseHostname(brandWebsiteUrl) : "";
  const map = new Map<string, ParsedCitation & { count: number }>();

  for (const result of results) {
    const urls = extractUrlsFromText(
      result.answerSummary,
      result.evidence,
      ...(result.citedUrls ?? [])
    );

    for (const url of urls) {
      const parts = parseUrlParts(url);
      if (!parts) continue;
      const key = `${parts.domain}|${parts.path}`;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
        continue;
      }
      map.set(key, { ...parts, count: 1 });
    }
  }

  if (brandDomain) {
    const mentioned = results.some((row) => row.mentioned);
    if (mentioned) {
      const key = `${brandDomain}|/`;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, {
          domain: brandDomain,
          path: "/",
          url: `https://${brandDomain}/`,
          count: 1,
        });
      }
    }
  }

  return [...map.values()]
    .sort((a, b) => b.count - a.count)
    .map(({ domain, path, url, count }) => ({ domain, path, url, count }));
}

export function buildCitationUrl(domain: string, path: string): string {
  const normalizedDomain = domain.trim().replace(/^www\./i, "");
  const normalizedPath = path.trim();
  const safePath =
    normalizedPath && normalizedPath !== "/"
      ? normalizedPath.startsWith("/")
        ? normalizedPath
        : `/${normalizedPath}`
      : "/";
  return `https://${normalizedDomain}${safePath}`;
}

export function isOwnedDomain(domain: string, brandWebsiteUrl?: string): boolean {
  const brandDomain = brandWebsiteUrl ? parseHostname(brandWebsiteUrl) : "";
  if (!brandDomain || !domain) return false;
  return domain === brandDomain || domain.endsWith(`.${brandDomain}`);
}
