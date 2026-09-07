import { MAX_CITATIONS_PER_ANSWER, TRACKING_PARAMS } from "./constants";
import type { CanonicalCitation } from "./types";

/** Lowercase host without a leading www. Returns null for non-http(s) or unparsable input. */
export function domainOf(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

/** Strip referral tags (utm_source=chatgpt.com, utm_source=openai, ...) and the fragment; keep other query params. */
export function canonicalUrl(url: string): string | null {
  try {
    const u = new URL(url.trim());
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    for (const key of [...u.searchParams.keys()]) {
      if (TRACKING_PARAMS.includes(key.toLowerCase())) u.searchParams.delete(key);
    }
    u.hash = "";
    u.hostname = u.hostname.toLowerCase();
    let out = u.toString();
    if (out.endsWith("?")) out = out.slice(0, -1);
    return out;
  } catch {
    return null;
  }
}

/** Google's redirect wrappers (google.com/url?q=..., google.com/goto?url=...) unwrap to the target when it is a plain URL. */
export function unwrapRedirect(url: string): string {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    if (/(^|\.)google\.[a-z.]+$/.test(host) && (u.pathname === "/url" || u.pathname === "/goto")) {
      const target = u.searchParams.get("q") ?? u.searchParams.get("url");
      if (target && /^https?:\/\//i.test(target)) return target;
    }
    return url;
  } catch {
    return url;
  }
}

export interface RawCitationLike {
  url?: string | null;
  href?: string | null;
  title?: string | null;
  position?: number | null;
  rank?: number | null;
}

/**
 * Canonical citation list: unwrap redirects, strip tracking, dedupe on canonical URL,
 * keep first occurrence, cap at MAX_CITATIONS_PER_ANSWER. `verified` = engine returned it as a citation.
 */
export function canonicalizeCitations(
  raw: ReadonlyArray<RawCitationLike | string>,
  verified: boolean
): CanonicalCitation[] {
  const seen = new Set<string>();
  const out: CanonicalCitation[] = [];
  raw.forEach((item, index) => {
    const source = typeof item === "string" ? { url: item } : item;
    const original = (source.url ?? source.href ?? "").toString();
    if (!original) return;
    const url = canonicalUrl(unwrapRedirect(original));
    if (!url) return;
    const domain = domainOf(url);
    if (!domain) return;
    const key = url.replace(/\/$/, "");
    if (seen.has(key)) return;
    seen.add(key);
    const position = typeof source.position === "number" ? source.position : typeof source.rank === "number" ? source.rank : index + 1;
    out.push({ url, domain, title: source.title ? String(source.title).slice(0, 300) : null, position, verified });
  });
  return out.slice(0, MAX_CITATIONS_PER_ANSWER);
}

const URL_IN_TEXT = /https?:\/\/[^\s)\]>"']+/gi;

/** URLs found inside answer text; never shown as verified. */
export function extractUrlsFromText(text: string): CanonicalCitation[] {
  const matches = text.match(URL_IN_TEXT) ?? [];
  return canonicalizeCitations(matches.map((m) => m.replace(/[.,;:!?]+$/, "")), false);
}
