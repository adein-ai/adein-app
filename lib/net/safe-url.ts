import { lookup } from "node:dns/promises";

/**
 * SSRF guard — the single place that decides whether the server may fetch a
 * URL. Users supply the URLs we crawl (their own site at onboarding,
 * competitor sites, cited pages from AI answers), so without this a user can
 * point our crawler at cloud metadata (169.254.169.254), internal services,
 * or localhost and read the response back through the audit UI.
 *
 * Validate at BOTH ends: when a URL is stored (onboarding, competitors) and
 * again at fetch time, because DNS can be re-pointed between the two and a
 * public host can redirect inward.
 */

const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);
const ALLOWED_PORTS = new Set(["", "80", "443"]);
const MAX_REDIRECTS = 3;

const PRIVATE_V4 = [
  /^0\./,
  /^10\./,
  /^127\./,
  /^169\.254\./, // link-local + cloud metadata
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./, // carrier-grade NAT
];

const BLOCKED_HOST_SUFFIXES = [".local", ".internal", ".localdomain"];

export function isPrivateAddress(address: string): boolean {
  const addr = address.toLowerCase().trim();
  if (
    addr === "::1" ||
    addr === "::" ||
    addr.startsWith("fc") ||
    addr.startsWith("fd") ||
    addr.startsWith("fe80")
  ) {
    return true;
  }
  const v4 = addr.replace(/^::ffff:/, "");
  return PRIVATE_V4.some((pattern) => pattern.test(v4));
}

/**
 * Synchronous policy check — protocol, port and obvious host forms.
 * Fixture-testable and safe to run at write time. Returns an error message
 * or null when the URL passes.
 */
export function urlPolicyError(rawUrl: string): string | null {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return "Enter a valid URL, including https://";
  }

  if (!ALLOWED_PROTOCOLS.has(url.protocol)) {
    return "Only http:// and https:// URLs are supported";
  }
  if (!ALLOWED_PORTS.has(url.port)) {
    return "Only the standard web ports (80 and 443) are supported";
  }

  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return "Enter a valid URL, including https://";
  if (host === "localhost" || BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s))) {
    return "Internal hostnames cannot be reached";
  }
  // Bare IP literals: block private ranges outright.
  if (/^[\d.]+$/.test(host) || host.includes(":")) {
    if (isPrivateAddress(host)) {
      return "Private network addresses cannot be reached";
    }
  }
  return null;
}

/** Throws when the URL fails policy or resolves to a private address. */
export async function assertSafePublicUrl(rawUrl: string): Promise<void> {
  const policyError = urlPolicyError(rawUrl);
  if (policyError) throw new Error(policyError);

  const host = new URL(rawUrl).hostname.replace(/^\[|\]$/g, "");
  if (/^[\d.]+$/.test(host) || host.includes(":")) return; // literal, already checked

  let resolved: Array<{ address: string }>;
  try {
    resolved = await lookup(host, { all: true });
  } catch {
    throw new Error("That domain could not be resolved");
  }
  if (resolved.length === 0 || resolved.some((r) => isPrivateAddress(r.address))) {
    throw new Error("That domain resolves to a private network address");
  }
}

/** True when the URL is safe to fetch. Never throws. */
export async function isSafePublicUrl(rawUrl: string): Promise<boolean> {
  try {
    await assertSafePublicUrl(rawUrl);
    return true;
  } catch {
    return false;
  }
}

/**
 * fetch() with SSRF protection: every redirect hop is re-validated, so a
 * public URL cannot bounce the request into the internal network.
 */
export async function safeFetch(
  rawUrl: string,
  init: RequestInit & { timeoutMs?: number } = {}
): Promise<Response> {
  const { timeoutMs = 8_000, ...rest } = init;
  let current = rawUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    await assertSafePublicUrl(current);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response: Response;
    try {
      response = await fetch(current, {
        ...rest,
        redirect: "manual",
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    const isRedirect = response.status >= 300 && response.status < 400;
    const location = response.headers.get("location");
    if (!isRedirect || !location) return response;

    current = new URL(location, current).toString();
  }

  throw new Error("Too many redirects");
}

/**
 * Normalize a user-supplied website into a storable URL, rejecting anything
 * unsafe. Used at write time (onboarding, competitors).
 */
export async function normalizeAndValidateWebsite(raw: string): Promise<string> {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) throw new Error("Website URL is required");
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  await assertSafePublicUrl(withScheme);
  const url = new URL(withScheme);
  return `${url.origin}${url.pathname.replace(/\/$/, "")}`;
}
