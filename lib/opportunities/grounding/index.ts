// Grounding orchestrator (V1 2026-10-07, trimmed in V2 2026-10-09). Runs between the
// detectors and storage: the brand's site inventory (robots.txt checked every run, cached
// 7 days), then metric, control label, review dates and validation on every candidate.
// Content work (improve or create a page, placements) is built in ../work.ts on top of
// the inventory this returns.

import { crawlWithConcurrency } from "@/lib/geo-audit/crawl";
import { discoverSiteUrls, normalizeUrl, sameSite, siteHost } from "@/lib/geo-audit/sitemap";
import type { CannibalPair } from "@/lib/geo-audit/types";
import type { VisibilitySampleInput } from "@/lib/visibility/types";
import type { OpportunityCandidate } from "../detectors";
import { controlFor, TIME_TO_EFFECT } from "../rec-types";
import { metricFor } from "./measure";
import { PAGE_CHECKS_VERSION, type PageFacts } from "./page-checks";
import { validateGrounding, type Grounding } from "./validate";
import type { SiteAccess } from "@/lib/net/site-access";

export type { Grounding } from "./validate";

export interface StoredInventory {
  builtAt: string;
  /** siteHost() of the website the inventory was built for; a different host means rebuild. */
  host: string;
  ok: boolean;
  source: string;
  reason: string | null;
  urls: string[];
  pages: Record<string, PageFacts & { fetchedAt: string }>;
  /** Kept for stored inventories written by V1; no longer computed. */
  overlap: Record<string, CannibalPair[]>;
  /** Pages targeted by the last refresh's work cards; the Site Health audit checks these first. */
  matched: string[];
  /** Admin-only notes from the last refresh (shown on the admin brand page). */
  notes?: string[];
}

export interface GroundingDeps {
  now: Date;
  /** Public-site access (robots.txt for ClerAEOBot). Replaces domain verification for public reads. */
  siteAccess: () => Promise<SiteAccess>;
  loadInventory: () => Promise<StoredInventory | null>;
  saveInventory: (inv: StoredInventory) => Promise<void>;
  discover: typeof discoverSiteUrls;
  crawl: typeof crawlWithConcurrency;
}

export interface GroundingInput {
  /** Epoch ms after which no network work starts (cron time budget). Cached data is still used. */
  networkDeadline?: number;
  brandName: string;
  aliases: string[];
  websiteUrl: string;
  candidates: OpportunityCandidate[];
  samples: VisibilitySampleInput[];
  windowDays: number;
  trackedCompetitors: Array<{ name: string }>;
}

export interface GroundedCandidate extends OpportunityCandidate {
  grounding: Grounding;
}

const INVENTORY_TTL_DAYS = 7;
const FAILED_INVENTORY_TTL_DAYS = 1;

const ageDays = (iso: string, now: Date) => (now.getTime() - new Date(iso).getTime()) / 86_400_000;

/**
 * Identity of a page for comparison only: host without "www.", lowercased, plus
 * path and query. "www.x.com/a/" and "x.com/a" share a key. URLs themselves are
 * kept exactly as the site lists them, so fetches, dedup keys and the Site
 * Health audit all see the same string.
 */
export function pageKey(raw: string): string {
  try {
    const u = new URL(normalizeUrl(raw));
    return `${u.hostname.toLowerCase().replace(/^www\./, "")}${u.pathname}${u.search}`;
  } catch {
    return raw.trim().toLowerCase();
  }
}

function validDate(iso: string | undefined): boolean {
  return Boolean(iso) && Number.isFinite(new Date(iso as string).getTime());
}

async function buildInventory(
  input: GroundingInput,
  deps: GroundingDeps,
  previous: StoredInventory | null,
  access: SiteAccess,
  notes?: string[]
): Promise<StoredInventory> {
  const builtAt = deps.now.toISOString();
  const host = siteHost(input.websiteUrl);
  const empty = (reason: string): StoredInventory => ({
    builtAt,
    host,
    ok: false,
    source: "none",
    reason,
    urls: [],
    pages: {},
    overlap: {},
    matched: [],
  });
  let found: Awaited<ReturnType<typeof discoverSiteUrls>>;
  try {
    found = await deps.discover(input.websiteUrl, input.networkDeadline, access);
  } catch {
    return empty("discovery_failed");
  }
  // Cut short by the time budget: not evidence about the site. Keep the previous
  // inventory if there is one, else a placeholder that is never saved.
  if (!found.complete) {
    notes?.push("Site inventory rebuild cut short (time budget); using the previous one if any.");
    return previous ?? empty("deferred_time_budget");
  }
  if (found.source === "none" || found.urls.length === 0) return empty("no_urls_found");
  const byKey = new Map<string, string>();
  for (const raw of found.urls) {
    if (!sameSite(raw, host)) continue;
    const url = normalizeUrl(raw);
    if (!byKey.has(pageKey(url))) byKey.set(pageKey(url), url);
  }
  const urls = [...byKey.values()];
  if (urls.length === 0) return empty("no_urls_found");
  const keep = new Set(urls);
  const pages: StoredInventory["pages"] = {};
  if (previous?.host === host) {
    for (const [url, page] of Object.entries(previous.pages ?? {})) {
      if (keep.has(url) && page.checksVersion === PAGE_CHECKS_VERSION && validDate(page.fetchedAt) && ageDays(page.fetchedAt, deps.now) < INVENTORY_TTL_DAYS) pages[url] = page;
    }
  }
  return { builtAt, host, ok: true, source: found.source, reason: null, urls, pages, overlap: {}, matched: [] };
}

export async function groundCandidates(
  input: GroundingInput,
  deps: GroundingDeps
): Promise<{ candidates: GroundedCandidate[]; inventory: StoredInventory; notes: string[]; access: SiteAccess }> {
  const notes: string[] = [];
  const now = deps.now;
  const host = siteHost(input.websiteUrl);
  const networkOpen = () => input.networkDeadline === undefined || Date.now() < input.networkDeadline;

  // Inventory (cached). SECURITY: public-site access is checked on EVERY run,
  // cached or not, and nothing is fetched or reused when robots blocks the bot.
  const access: SiteAccess = await deps
    .siteAccess()
    .catch(() => ({ allowed: false, reason: "robots_unreadable", allowsPath: () => false }));
  let inventory: StoredInventory;
  if (!access.allowed) {
    inventory = { builtAt: now.toISOString(), host, ok: false, source: "none", reason: access.reason ?? "site_not_readable", urls: [], pages: {}, overlap: {}, matched: [] };
  } else {
    const cached = await deps.loadInventory().catch(() => null);
    const usable = cached && cached.host === host && validDate(cached.builtAt) ? cached : null;
    const ttl = usable?.ok ? INVENTORY_TTL_DAYS : FAILED_INVENTORY_TTL_DAYS;
    const stale = !usable || ageDays(usable.builtAt, now) >= ttl;
    if (stale && networkOpen()) {
      inventory = await buildInventory(input, deps, usable, access, notes);
    } else if (usable) {
      inventory = usable; // fresh, or stale but the time budget is spent: still real evidence
      if (stale) notes.push("Site inventory rebuild deferred (time budget); using the previous one.");
    } else {
      inventory = { builtAt: now.toISOString(), host, ok: false, source: "none", reason: "deferred_time_budget", urls: [], pages: {}, overlap: {}, matched: [] };
    }
  }
  const inv = inventory;
  // Readings made by an older page check are read again rather than trusted.
  for (const [url, page] of Object.entries(inv.pages ?? {})) if (page.checksVersion !== PAGE_CHECKS_VERSION) delete inv.pages[url];
  if (!inv.ok) notes.push(`Site inventory unavailable (${inv.reason}); affected recommendations are early signals.`);

  // Metric, control label, review dates and validation on every detector candidate.
  const candidates: GroundedCandidate[] = input.candidates.map((c) => {
    const base = {
      version: 1 as const,
      mode: null,
      subject: null,
      matchedUrls: [],
      relatedUrls: [],
      weakMatches: [],
      competitorSite: false,
      inventory: { ok: inv.ok, source: inv.source, urlCount: inv.urls.length, reason: inv.reason },
      findings: c.affectedUrl ? (inv.pages[c.affectedUrl]?.findings ?? []) : [],
      control: controlFor(c.recType, c.gapType),
      metric: metricFor(c, {
        samples: input.samples,
        windowDays: input.windowDays,
        now,
        trackedCompetitorCount: input.trackedCompetitors.length,
      }),
      ...TIME_TO_EFFECT[c.recType],
    };
    return { ...c, grounding: { ...base, validation: validateGrounding(c.recType, base) } };
  });

  const uncertain = candidates.filter((c) => !c.grounding.validation.passed).length;
  if (uncertain > 0) notes.push(`${uncertain} recommendation${uncertain === 1 ? "" : "s"} need${uncertain === 1 ? "s" : ""} an early-signal label.`);
  return { candidates, inventory: inv, notes, access };
}

/**
 * Save the inventory after the refresh has added the pages it read. A blocked domain
 * stores nothing about the site, and a placeholder made because the time budget ran out
 * is never saved (it would block the next rebuild).
 */
export async function saveInventoryIfReadable(inv: StoredInventory, access: SiteAccess, deps: GroundingDeps, notes: string[]): Promise<void> {
  if (!access.allowed || inv.reason === "deferred_time_budget") return;
  inv.notes = notes.slice(0, 20);
  await deps.saveInventory(inv).catch(() => notes.push("Site inventory could not be saved."));
}
