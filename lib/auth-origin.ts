const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "0.0.0.0", "::1", "[::1]"]);

function parseOrigin(raw: string | undefined | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function isLocalOrigin(origin: string): boolean {
  try {
    const { hostname } = new URL(origin);
    return LOCAL_HOSTNAMES.has(hostname.toLowerCase());
  } catch {
    return false;
  }
}

function getRequestOrigin(request: Request, isProd: boolean): string | null {
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();

  if (forwardedHost) {
    const proto =
      forwardedProto === "http" || forwardedProto === "https"
        ? forwardedProto
        : isProd
          ? "https"
          : "http";
    const origin = parseOrigin(`${proto}://${forwardedHost}`);
    if (origin) return origin;
  }

  const host = request.headers.get("host")?.trim();
  if (host) {
    const proto = isProd && !isLocalOrigin(`http://${host}`) ? "https" : "http";
    const origin = parseOrigin(`${proto}://${host}`);
    if (origin) return origin;
  }

  return parseOrigin(request.url);
}

/**
 * Resolves the app origin strictly from environment variables (`NEXT_PUBLIC_APP_URL`,
 * `VERCEL_PROJECT_PRODUCTION_URL`, `VERCEL_URL`) without hardcoded URLs.
 */
export function resolveAppOriginFromEnv(): string | null {
  const isProd = process.env.NODE_ENV === "production";
  const configuredOrigin = parseOrigin(process.env.NEXT_PUBLIC_APP_URL);

  if (!isProd) {
    if (configuredOrigin) return configuredOrigin;
  } else if (configuredOrigin && !isLocalOrigin(configuredOrigin)) {
    return configuredOrigin;
  }

  const vercelProdOrigin = parseOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL);
  if (vercelProdOrigin && (!isProd || !isLocalOrigin(vercelProdOrigin))) {
    return vercelProdOrigin;
  }

  const vercelOrigin = parseOrigin(process.env.VERCEL_URL);
  if (vercelOrigin && (!isProd || !isLocalOrigin(vercelOrigin))) {
    return vercelOrigin;
  }

  return configuredOrigin;
}

/**
 * Resolves the canonical origin for auth email redirects and callbacks:
 * - Follows `NEXT_PUBLIC_APP_URL` from env in local dev (and in production when non-local).
 * - In production, if `NEXT_PUBLIC_APP_URL` is unset or still set to localhost,
 *   falls back to `VERCEL_PROJECT_PRODUCTION_URL` / `VERCEL_URL` / request origin.
 * - Falls back to the incoming request origin when env URLs are unset (no hardcoded URLs).
 */
export function resolveAuthRedirectOrigin(request: Request): string {
  const isProd = process.env.NODE_ENV === "production";
  const configuredOrigin = parseOrigin(process.env.NEXT_PUBLIC_APP_URL);
  const requestOrigin = getRequestOrigin(request, isProd);

  if (!isProd) {
    const origin = configuredOrigin ?? requestOrigin;
    if (origin) return origin;
    throw new Error("App URL is not configured (set NEXT_PUBLIC_APP_URL)");
  }

  if (configuredOrigin && !isLocalOrigin(configuredOrigin)) {
    return configuredOrigin;
  }

  const vercelProdOrigin = parseOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL);
  if (vercelProdOrigin && !isLocalOrigin(vercelProdOrigin)) {
    return vercelProdOrigin;
  }

  const vercelOrigin = parseOrigin(process.env.VERCEL_URL);
  if (vercelOrigin && !isLocalOrigin(vercelOrigin)) {
    return vercelOrigin;
  }

  if (requestOrigin && !isLocalOrigin(requestOrigin)) {
    return requestOrigin;
  }

  const fallback = configuredOrigin ?? requestOrigin;
  if (fallback) return fallback;
  throw new Error("App URL is not configured (set NEXT_PUBLIC_APP_URL)");
}
