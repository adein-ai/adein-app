import { lookup } from "node:dns/promises";

/**
 * SSRF guard, the single place that decides whether the server may fetch a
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
 * Synchronous policy check, protocol, port and obvious host forms.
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

/** Consumers classify timeouts by error name, keep it stable. */
function makeTimeoutError(): Error {
  const err = new Error("timeout");
  err.name = "TimeoutError";
  return err;
}

function timeoutStyleError(message: string): Error {
  const err = new Error(message);
  err.name = "FetchAbortedError";
  return err;
}

/** Bodies larger than this are cut off, an attacker-controlled public site
    must not be able to exhaust instance memory with a multi-GB response. */
const MAX_RESPONSE_BYTES = 3 * 1024 * 1024;

/**
 * One HTTP(S) request over node's stack with the connection PINNED to a
 * pre-validated IP. fetch() re-resolves DNS on its own, which reopens the
 * classic rebinding race (validate public → attacker flips the record →
 * fetch connects private). Supplying a custom `lookup` makes the socket use
 * exactly the address we checked; TLS still verifies against the hostname.
 */
function pinnedRequest(
  url: URL,
  pinnedAddress: string,
  pinnedFamily: number,
  init: { method?: string; headers?: Record<string, string>; timeoutMs: number }
): Promise<Response> {
  return new Promise((resolve, reject) => {
    void (async () => {
      const { request } =
        url.protocol === "https:"
          ? await import("node:https")
          : await import("node:http");

      const req = request(
        url,
        {
          method: init.method ?? "GET",
          headers: init.headers,
          lookup: (
            _hostname: string,
            options: { all?: boolean },
            callback: (
              err: NodeJS.ErrnoException | null,
              address: string | Array<{ address: string; family: number }>,
              family?: number
            ) => void
          ) => {
            if (options.all) {
              callback(null, [{ address: pinnedAddress, family: pinnedFamily }]);
            } else {
              callback(null, pinnedAddress, pinnedFamily);
            }
          },
        },
        (res) => {
          const chunks: Buffer[] = [];
          let received = 0;
          let capped = false;
          let ended = false;
          res.on("data", (chunk: Buffer) => {
            received += chunk.length;
            if (received > MAX_RESPONSE_BYTES) {
              // Enough already, keep what we have, stop the transfer.
              capped = true;
              res.destroy();
              return;
            }
            chunks.push(chunk);
          });
          const finish = () => {
            const headers = new Headers();
            for (const [key, value] of Object.entries(res.headers)) {
              if (value === undefined) continue;
              headers.set(key, Array.isArray(value) ? value.join(", ") : value);
            }
            const status = res.statusCode ?? 0;
            const bodyAllowed = status !== 204 && status !== 205 && status !== 304;
            resolve(
              new Response(bodyAllowed ? Buffer.concat(chunks) : null, {
                status,
                headers,
              })
            );
          };
          res.on("end", () => {
            ended = true;
            finish();
          });
          // "close" without "end" is either our own deliberate cap (fine) or
          // the peer dying mid-body, a truncated page must not pass as a
          // complete 200, so only the capped case resolves.
          res.on("close", () => {
            if (ended) return;
            if (capped) {
              finish();
            } else {
              reject(timeoutStyleError("Connection closed before the response completed"));
            }
          });
        }
      );

      // Idle timeout (no bytes for timeoutMs)…
      req.setTimeout(init.timeoutMs, () => {
        req.destroy(makeTimeoutError());
      });
      // …AND a total-duration cap: a hostile server drip-feeding one byte per
      // interval must not hold the invocation open indefinitely.
      const hardTimer = setTimeout(() => {
        req.destroy(makeTimeoutError());
      }, init.timeoutMs * 3);
      req.on("close", () => clearTimeout(hardTimer));
      req.on("error", reject);
      req.end();
    })().catch(reject);
  });
}

/**
 * fetch() with SSRF protection: every redirect hop is re-validated AND the
 * connection is pinned to the validated IP, so a public URL can neither
 * bounce nor rebind the request into the internal network. Response bodies
 * are capped at MAX_RESPONSE_BYTES.
 */
export async function safeFetch(
  rawUrl: string,
  init: RequestInit & {
    timeoutMs?: number;
    /** Caller-specific policy, enforced for the initial URL and every redirect hop. */
    urlPolicy?: (url: string) => boolean;
  } = {}
): Promise<Response> {
  const { timeoutMs = 8_000, method, headers, urlPolicy } = init;
  const headerRecord: Record<string, string> = {};
  if (headers) {
    for (const [key, value] of Object.entries(headers as Record<string, string>)) {
      headerRecord[key] = String(value);
    }
  }
  let current = rawUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    if (urlPolicy && !urlPolicy(current)) {
      throw new Error("URL blocked by caller policy");
    }
    const policyError = urlPolicyError(current);
    if (policyError) throw new Error(policyError);

    const url = new URL(current);
    const host = url.hostname.replace(/^\[|\]$/g, "");

    let address = host;
    let family = host.includes(":") ? 6 : 4;
    if (!/^[\d.]+$/.test(host) && !host.includes(":")) {
      let resolved: Array<{ address: string; family: number }>;
      try {
        resolved = await lookup(host, { all: true });
      } catch {
        throw new Error("That domain could not be resolved");
      }
      if (
        resolved.length === 0 ||
        resolved.some((r) => isPrivateAddress(r.address))
      ) {
        throw new Error("That domain resolves to a private network address");
      }
      address = resolved[0].address;
      family = resolved[0].family;
    } else if (isPrivateAddress(host)) {
      throw new Error("Private network addresses cannot be reached");
    }

    const response = await pinnedRequest(url, address, family, {
      method: typeof method === "string" ? method : undefined,
      headers: headerRecord,
      timeoutMs,
    });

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
