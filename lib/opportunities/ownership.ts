// Who publishes a cited page (Recommendation Quality V2, team points 2 and 3). Pure.
//
// - A tracked competitor owns a page only when the page's host is that competitor's SAVED
//   website (or a subdomain of it). The competitor's name stays attached to its website
//   throughout; a citation is never assigned to whichever competitor an answer named first.
// - An untracked brand owns a domain only with two signals: the domain name matches the
//   brand name AND the page names itself as that brand (og:site_name or title). Name
//   normalisation ("&" as "and") resolves aliases; on its own it proves nothing.
// - Retailers and marketplaces (shared registry, lib/source-types.ts) publish pages about
//   other brands' products. A retailer is never a competing brand.

import { isRetailerDomain, isRetailerName } from "@/lib/source-types";

export interface CompetitorSite {
  name: string;
  url: string;
}

export const normName = (v: string) =>
  v
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]/g, "");

function hostOf(v: string): string {
  const t = v.trim().toLowerCase();
  if (!t) return "";
  try {
    return new URL(/^https?:\/\//.test(t) ? t : `https://${t}`).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** The registrable label: "blog.qualtrics.com" -> "qualtrics", "x.co.uk" -> "x". */
export function domainLabel(domainOrUrl: string): string {
  const parts = hostOf(domainOrUrl).split(".").filter(Boolean);
  if (parts.length < 2) return "";
  const sld = parts[parts.length - 2];
  if (parts.length >= 3 && ["co", "com", "org", "net", "ac", "gov"].includes(sld)) return parts[parts.length - 3];
  return sld;
}

/**
 * The tracked competitor whose saved website hosts this page, or null. A saved URL with a
 * path (medium.com/@rival) is a profile on a shared platform and never proves ownership.
 */
export function savedSiteOwner(domainOrUrl: string, sites: readonly CompetitorSite[]): string | null {
  const cited = hostOf(domainOrUrl);
  if (!cited) return null;
  for (const site of sites) {
    let path = "/";
    try {
      path = new URL(/^https?:\/\//i.test(site.url.trim()) ? site.url.trim() : `https://${site.url.trim()}`).pathname;
    } catch {
      continue;
    }
    if (path && path !== "/") continue;
    const h = hostOf(site.url);
    if (h && h.includes(".") && (cited === h || cited.endsWith(`.${h}`))) return site.name;
  }
  return null;
}

/**
 * An untracked brand that publishes this page, proven by two signals: the domain label
 * matches the name, and the page calls itself that name (site name or title).
 */
export function provenVendorOwner(domainOrUrl: string, names: readonly string[], selfName: string): string | null {
  const label = domainLabel(domainOrUrl);
  const self = normName(selfName);
  if (label.length < 3 || !self) return null;
  for (const name of names) {
    if (isRetailerName(name)) continue;
    const n = normName(name);
    if (n.length < 3) continue;
    const domainMatches = label === n || (n.length >= 4 && label.startsWith(n));
    if (domainMatches && self.includes(n)) return name;
  }
  return null;
}

export type Publisher =
  | { kind: "competitor"; name: string; proof: "saved_website" | "domain_and_site_name" | "sells_products" }
  | { kind: "retailer"; domain: string }
  | { kind: "independent" };

/** Who publishes a page: a competitor (with proof), a retailer, or an independent site. */
export function publisherOf(
  url: string,
  sites: readonly CompetitorSite[],
  untrackedNames: readonly string[],
  selfName: string
): Publisher {
  const saved = savedSiteOwner(url, sites);
  if (saved) return { kind: "competitor", name: saved, proof: "saved_website" };
  if (isRetailerDomain(url)) return { kind: "retailer", domain: hostOf(url) };
  const vendor = provenVendorOwner(url, untrackedNames, selfName);
  if (vendor) return { kind: "competitor", name: vendor, proof: "domain_and_site_name" };
  return { kind: "independent" };
}

/**
 * A store that is not a known retailer and sells products on the page itself (add to cart
 * with product schema or prices) is a seller in the category: its roundups rank its own
 * products, so they are benchmarks, not outreach targets.
 */
export function sellerPublisher(
  url: string,
  publisher: Publisher,
  page: { hasAddToCart: boolean; jsonLdTypes: string[]; priceCount: number; siteName: string; selfNames?: string[] }
): Publisher {
  if (publisher.kind !== "independent") return publisher;
  const types = page.jsonLdTypes.map((t) => t.toLowerCase());
  const sells = page.hasAddToCart && (types.includes("product") || types.includes("offer") || page.priceCount >= 1);
  if (!sells) return publisher;
  const name = page.siteName || page.selfNames?.[0] || domainLabel(url);
  return { kind: "competitor", name, proof: "sells_products" };
}

/** Brands an answer named, minus retailers (a place to buy is not a competing brand). */
export function competingNames(names: readonly string[]): string[] {
  return [...new Set(names.filter((n) => n.trim() && !isRetailerName(n)))];
}
