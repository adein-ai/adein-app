import { RETAILERS } from "./source-types";

export interface SalesChannel {
  retailer: string;
  url: string | null;
}

export type SalesChannelsValidation =
  | { ok: true; value: SalesChannel[] }
  | { ok: false; error: string };

export const MAX_SALES_CHANNELS = 20;

const RETAILER_DOMAINS = new Set(RETAILERS.map((retailer) => retailer.domain));

function hostMatchesRetailer(host: string, retailer: string): boolean {
  const normalized = host.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
  return normalized === retailer || normalized.endsWith(`.${retailer}`);
}

function validateUrl(
  raw: unknown,
  retailer: string,
  ownSiteUrl?: string
): { ok: true; url: string | null } | { ok: false; error: string } {
  if (raw === undefined || raw === null || raw === "") {
    if (retailer === "other") return { ok: false, error: '"other" needs a store URL' };
    return { ok: true, url: null };
  }
  if (typeof raw !== "string") return { ok: false, error: "Each sales-channel URL must be a string or null" };

  const trimmed = raw.trim();
  if (!trimmed) {
    if (retailer === "other") return { ok: false, error: '"other" needs a store URL' };
    return { ok: true, url: null };
  }

  // Allow bare domain/path inputs (e.g. "store.example/shop") by defaulting to https://.
  const candidate = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return { ok: false, error: `Invalid URL for ${retailer}` };
  }
  if (url.protocol !== "https:") return { ok: false, error: `URL for ${retailer} must use https` };
  if (!url.hostname.includes(".")) return { ok: false, error: `Invalid URL for ${retailer}` };
  if (url.username || url.password) return { ok: false, error: `URL for ${retailer} must not contain credentials` };
  if (retailer !== "other" && retailer !== "own_site" && !hostMatchesRetailer(url.hostname, retailer)) {
    return { ok: false, error: `URL host must match ${retailer}` };
  }
  if (retailer === "own_site") {
    let ownHost = "";
    try {
      ownHost = ownSiteUrl ? new URL(ownSiteUrl).hostname : "";
    } catch {
      ownHost = "";
    }
    if (!ownHost || !hostMatchesRetailer(url.hostname, ownHost.toLowerCase().replace(/^www\./, ""))) {
      return { ok: false, error: "Our own website URL must match the brand website" };
    }
  }
  return { ok: true, url: url.toString() };
}

/** Strict at the API boundary, normalized for storage, and deterministic. */
export function validateSalesChannels(
  input: unknown,
  options: { ownSiteUrl?: string } = {}
): SalesChannelsValidation {
  if (!Array.isArray(input)) return { ok: false, error: "salesChannels must be a list" };
  if (input.length > MAX_SALES_CHANNELS) {
    return { ok: false, error: `salesChannels supports at most ${MAX_SALES_CHANNELS} entries` };
  }

  const seen = new Set<string>();
  const value: SalesChannel[] = [];
  for (const entry of input) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      return { ok: false, error: "Each sales channel must be an object" };
    }
    const raw = entry as { retailer?: unknown; url?: unknown };
    if (typeof raw.retailer !== "string") {
      return { ok: false, error: "Each sales channel needs a retailer" };
    }
    const retailer = raw.retailer.trim().toLowerCase();
    if (retailer !== "own_site" && retailer !== "other" && !RETAILER_DOMAINS.has(retailer)) {
      return { ok: false, error: `Unknown retailer: ${retailer || "(empty)"}` };
    }
    const checkedUrl = validateUrl(raw.url, retailer, options.ownSiteUrl);
    if (!checkedUrl.ok) return checkedUrl;
    if (seen.has(retailer)) continue;
    seen.add(retailer);
    value.push({ retailer, url: checkedUrl.url });
  }
  return { ok: true, value };
}
