// Marketplaces and retailers are not brand entities in a buyer answer ("buy it on Amazon" is not a competitor),
// unless the customer is that marketplace.
import { buildAliasList } from "../../parser";
import { canonicalBrandKey, matchesTrackedName } from "../../strings";
import { MARKETPLACE_DOMAINS, MARKETPLACE_NAMES } from "../constants";
import type { BrandContext } from "../types";
import { domainMatchesAny, normaliseDomain } from "./deterministic";

function looksLikeDomain(value: string): boolean {
  return /^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(value.trim()) || value.includes("://");
}

/** True when the name (or domain) is a listed marketplace. */
export function isMarketplaceName(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed) return false;
  if (looksLikeDomain(trimmed)) {
    const host = normaliseDomain(trimmed);
    if (host && domainMatchesAny(host, [...MARKETPLACE_DOMAINS])) return true;
  }
  const key = canonicalBrandKey(trimmed);
  if (!key) return false;
  return MARKETPLACE_NAMES.some((marketplace) => matchesTrackedName(key, marketplace));
}

function matchesCustomer(name: string, brand: BrandContext): boolean {
  const aliases = buildAliasList(brand.brandName, brand.aliases);
  if (aliases.some((alias) => matchesTrackedName(name, alias))) return true;
  if (looksLikeDomain(name) && domainMatchesAny(normaliseDomain(name), brand.domains)) return true;
  return false;
}

export function isMarketplaceEntity(name: string, brand: BrandContext): boolean {
  if (!isMarketplaceName(name)) return false;
  if (brand.isMarketplace && matchesCustomer(name, brand)) return false;
  return true;
}
