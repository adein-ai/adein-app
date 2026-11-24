// Site access policy (2026-10-08). Replaces the domain-verification gate for
// reading a brand's PUBLIC pages, matching how Semrush, Ahrefs, Otterly and the
// AI-visibility tools work: no ownership step, but a polite, identified crawler.
//
// Guardrails (the reason this is safe without verification):
//   - every fetch goes through safeFetch (private IPs, redirects, size, time)
//   - same host as the brand's own website only (lib/geo-audit/sitemap.ts)
//   - we identify ourselves as AdeinBot (lib/geo-audit/crawl.ts)
//   - robots.txt is obeyed: a site that disallows AdeinBot (or *) at the root
//     is not read, and disallowed paths are skipped
//   - small, cached reads: 500 sitemap URLs, ~15 pages a refresh (2 at a time), 30 per audit (4 at a time)
// Domain verification stays as an optional proof for future private-data features.

import { fetchRaw } from "@/lib/geo-audit/crawl";
import { matchingGroup, parseRobots, ruleMatches, type RobotsGroup } from "@/lib/geo-audit/robots";

export const ADEIN_BOT = "AdeinBot";
const LEGACY_BOT = "ClerAEOBot";

export interface SiteAccess {
  allowed: boolean;
  /** "robots_blocked" when robots.txt disallows us at the root. */
  reason: string | null;
  /** Path-level check for one URL on this site. */
  allowsPath: (url: string) => boolean;
}

function normalizedHost(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** A fetch policy for a brand site, applied to the first URL and every redirect. */
export function siteFetchPolicy(
  websiteUrl: string,
  access?: Pick<SiteAccess, "allowsPath">
): (url: string) => boolean {
  const host = normalizedHost(websiteUrl);
  return (url: string) => Boolean(host) && normalizedHost(url) === host && (!access || access.allowsPath(url));
}


/** Longest-match robots rule for one path; ties go to Allow. No rule = allowed. */
export function robotsAllowsPath(groups: RobotsGroup[], bot: string, path: string): boolean {
  const group = matchingGroup(groups, bot);
  if (!group) return true;
  let best: { allow: boolean; len: number } | null = null;
  for (const rule of group.rules) {
    if (rule.path === "") continue; // "Disallow:" (empty) allows everything
    if (!ruleMatches(rule.path, path)) continue;
    const len = rule.path.length;
    if (!best || len > best.len || (len === best.len && rule.allow && !best.allow)) {
      best = { allow: rule.allow, len };
    }
  }
  return best ? best.allow : true;
}

/** Pure: access decision from a robots.txt body (null = no robots.txt). */
export function siteAccessFromRobots(robotsTxt: string | null): SiteAccess {
  const groups = robotsTxt ? parseRobots(robotsTxt) : [];
  // Blocked = the whole site is disallowed for us. "Disallow: /*.pdf$" or
  // "Disallow: /admin" leave the site readable; those paths are skipped instead.
  // ("Disallow: /$" blocks only the homepage, so an inner page is probed too.)
  // Honor the user-agent we actually send and any old bot-specific denial. A
  // legacy Allow must never override a wildcard Disallow for AdeinBot.
  const hasLegacyGroup = groups.some((group) => group.agents.includes(LEGACY_BOT.toLowerCase()));
  const allows = (path: string) =>
    robotsAllowsPath(groups, ADEIN_BOT, path) &&
    (!hasLegacyGroup || robotsAllowsPath(groups, LEGACY_BOT, path));
  const allowed = allows("/") || allows("/adein-access-probe");
  return {
    allowed,
    reason: allowed ? null : "robots_blocked",
    allowsPath: (url: string) => {
      if (!allowed) return false;
      try {
        const u = new URL(url);
        return allows(`${u.pathname}${u.search}`);
      } catch {
        return false;
      }
    },
  };
}

/**
 * May we read this brand's public site? A missing or unreachable robots.txt
 * means allowed (the web's default); only an explicit disallow blocks us.
 */
export async function getSiteAccess(
  websiteUrl: string,
  fetcher: typeof fetchRaw = fetchRaw
): Promise<SiteAccess> {
  let origin: string;
  try {
    origin = new URL(websiteUrl).origin;
  } catch {
    return { allowed: false, reason: "invalid_website", allowsPath: () => false };
  }
  const result = await fetcher(`${origin}/robots.txt`, siteFetchPolicy(websiteUrl));
  // Ordinary 4xx = no robots.txt (allowed); 5xx, unreachable, and 429 rate
  // limiting pause the crawl and try again later.
  if ("error" in result) {
    if (result.error === "blocked" && result.status !== 429) return siteAccessFromRobots(null);
    return { allowed: false, reason: "robots_unreachable", allowsPath: () => false };
  }
  if (result.status >= 500) return { allowed: false, reason: "robots_unreachable", allowsPath: () => false };
  return siteAccessFromRobots(result.status >= 400 ? null : result.body);
}
