// Grounding V1 orchestrator. Runs between the detectors and storage:
//   inventory -> match content recs to existing pages -> create/improve/consolidate
//   -> findings on matched pages -> metric + control + dates -> validation.
// Network work is capped and cached (7 days) so the daily cron stays fast.

import { detectContentOverlap } from "@/lib/geo-audit/cannibalization";
import { crawlWithConcurrency } from "@/lib/geo-audit/crawl";
import { discoverSiteUrls, normalizeUrl, sameSite, siteHost } from "@/lib/geo-audit/sitemap";
import type { CannibalPair } from "@/lib/geo-audit/types";
import type { VisibilitySampleInput } from "@/lib/visibility/types";
import type { OpportunityCandidate } from "../detectors";
import {
  CONTENT_REC_TYPES,
  controlFor,
  COMPETITOR_SITE_MESSAGE,
  isCitationGap,
  DETECTOR_VERSION,
  TIME_TO_EFFECT,
  type ActionMode,
} from "../rec-types";
import {
  cleanName,
  frequentSlugTokens,
  matchPage,
  nameInTokens,
  rankMatches,
  slugCandidate,
  tokens,
  type PageMatch,
  type Subject,
} from "./match";
import { metricFor } from "./measure";
import { analyzePage, FINDING_TEXT, mainContentText, type PageFacts } from "./page-checks";
import { validateGrounding, type Grounding } from "./validate";
import { siteFetchPolicy, type SiteAccess } from "@/lib/net/site-access";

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
  /** Overlap results keyed by the sorted URL group they were computed for. */
  overlap: Record<string, CannibalPair[]>;
  /** Pages matched on the last refresh; the Site Health audit checks these first. */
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
  loadDismissedPairs: () => Promise<Array<{ urlA: string; urlB: string }>>;
  discover: typeof discoverSiteUrls;
  crawl: typeof crawlWithConcurrency;
  overlap: typeof detectContentOverlap;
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
  /** Saved website_url of each tracked competitor (competitors table). */
  /** null means the database read failed; undefined is allowed for pure/test callers. */
  competitorUrls?: string[] | null;
}

export interface GroundedCandidate extends OpportunityCandidate {
  grounding: Grounding;
}

const INVENTORY_TTL_DAYS = 7;
const FAILED_INVENTORY_TTL_DAYS = 1;
const PAGE_FETCH_CAP = 15;
const OVERLAP_GROUP_CAP = 4;
/** Grounding adds at most this many recs (on-page + overlap) on top of the detectors' own cap. */
const EXTRA_CAP = 10;

const ageDays = (iso: string, now: Date) => (now.getTime() - new Date(iso).getTime()) / 86_400_000;

function shortUrl(url: string): string {
  try {
    const u = new URL(url);
    return u.pathname === "/" ? u.hostname : u.pathname;
  } catch {
    return url.slice(0, 60);
  }
}

/** The subject a content rec is about, or null when it is not about one page. */
export function subjectOf(
  c: OpportunityCandidate,
  trackedCompetitors: Array<{ name: string }>
): Subject | null {
  if (!CONTENT_REC_TYPES.has(c.recType)) return null;
  if (c.recType === "competitor_prompt_mining") {
    return c.affectedCompetitor ? { kind: "competitor", name: c.affectedCompetitor } : null;
  }
  if (c.recType === "prompt_winback") {
    const prompt = c.affectedPrompts[0] ?? c.evidence[0]?.prompt ?? "";
    if (!prompt) return null;
    // A prompt that names a competitor ("alternatives to Typeform") is about that competitor.
    const promptTokens = tokens(prompt);
    const named = trackedCompetitors.find((t) => nameInTokens(t.name, promptTokens));
    return named ? { kind: "competitor", name: cleanName(named.name) } : { kind: "prompt", text: prompt };
  }
  // content_gap: topic gaps describe a topic group and say "new page or expanded
  // coverage"; citation gaps are about another site. Neither names one page.
  return null;
}

function subjectLabel(s: Subject): string {
  return s.kind === "competitor" ? cleanName(s.name) : `"${s.text.slice(0, 80)}"`;
}

function groupKey(urls: string[]): string {
  return [...urls].sort().join("|");
}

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

/** Domain-level match against saved competitor URLs; "blog.x.com" matches "x.com". Empty or bad URLs never match. */
export function isCompetitorDomain(domainOrUrl: string, competitorUrls: string[]): boolean {
  const host = (v: string) => {
    const t = v.trim().toLowerCase();
    if (!t) return "";
    try {
      return new URL(/^https?:\/\//.test(t) ? t : `https://${t}`).hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  };
  const cited = host(domainOrUrl);
  if (!cited) return false;
  return competitorUrls.some((u) => {
    // A saved URL with a path (medium.com/@rival, github.com/rival) is a profile on
    // a shared platform, not the competitor's own site: never used for this rule.
    try {
      const path = new URL(/^https?:\/\//i.test(u.trim()) ? u.trim() : `https://${u.trim()}`).pathname;
      if (path && path !== "/") return false;
    } catch {
      return false;
    }
    const h = host(u);
    return Boolean(h) && h.includes(".") && (cited === h || cited.endsWith(`.${h}`));
  });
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
      if (keep.has(url) && validDate(page.fetchedAt) && ageDays(page.fetchedAt, deps.now) < INVENTORY_TTL_DAYS) pages[url] = page;
    }
  }
  return { builtAt, host, ok: true, source: found.source, reason: null, urls, pages, overlap: {}, matched: [] };
}

export async function groundCandidates(
  input: GroundingInput,
  deps: GroundingDeps
): Promise<{ candidates: GroundedCandidate[]; inventory: StoredInventory; notes: string[] }> {
  const notes: string[] = [];
  const now = deps.now;

  const host = siteHost(input.websiteUrl);
  const networkOpen = () => input.networkDeadline === undefined || Date.now() < input.networkDeadline;

  // 1. Inventory (cached). SECURITY: public-site access is checked on EVERY run,
  // cached or not, and nothing is fetched or reused when robots blocks the bot.
  const access: SiteAccess = await deps
    .siteAccess()
    .catch(() => ({ allowed: false, reason: "robots_unreadable", allowsPath: () => false }));
  const verified = access.allowed; // "may we read the site", kept as one flag below
  let inventory: StoredInventory | null = null;
  if (!verified) {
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
  if (!inv.ok) notes.push(`Site inventory unavailable (${inv.reason}); create recommendations are held.`);

  // 2. Subjects and slug candidates.
  const subjects = new Map<OpportunityCandidate, Subject>();
  for (const c of input.candidates) {
    const s = subjectOf(c, input.trackedCompetitors);
    if (s) subjects.set(c, s);
  }
  const slugHits = new Map<OpportunityCandidate, string[]>();
  const wanted = new Map<string, number>();
  const frequent = frequentSlugTokens(inv.urls);
  if (inv.ok) {
    for (const [c, s] of subjects) {
      const hits = inv.urls.filter((u) => slugCandidate(s, u, input.brandName, frequent));
      slugHits.set(c, hits);
      for (const u of hits) wanted.set(u, (wanted.get(u) ?? 0) + c.impact + 1);
    }
  }

  // 3. Fetch page facts for likely matches that are not cached (capped).
  const toFetch = [...wanted.entries()]
    .filter(([u]) => access.allowsPath(u)) // robots.txt path rules for ClerAEOBot
    .filter(([u]) => !inv.pages[u] || ageDays(inv.pages[u].fetchedAt, now) >= INVENTORY_TTL_DAYS)
    .sort((a, b) => b[1] - a[1])
    .slice(0, PAGE_FETCH_CAP)
    .map(([u]) => u);
  if (toFetch.length > 0 && verified && networkOpen()) {
    const crawled = await deps.crawl(toFetch, 2, siteFetchPolicy(input.websiteUrl, access)); // polite: 2 at a time
    crawled.forEach((page, i) => {
      if (!page) return;
      const key = toFetch[i]; // keyed by the URL we asked for, not a redirect target
      inv.pages[key] = { ...analyzePage(page, input.brandName, input.aliases, now), url: key, fetchedAt: now.toISOString() };
    });
  }

  // Any URL form (www or not, from overlap pairs, dismissals or detectors) maps to
  // the inventory's own string for that page.
  const known = new Map<string, string>();
  for (const u of [...inv.urls, ...Object.keys(inv.pages)]) if (!known.has(pageKey(u))) known.set(pageKey(u), u);
  const canon = (u: string) => known.get(pageKey(u)) ?? normalizeUrl(u);
  const dismissed = new Set(
    (await deps.loadDismissedPairs().catch(() => [])).map((d) => groupKey([canon(d.urlA), canon(d.urlB)]))
  );

  // Site Health keys carry a URL in whatever form it audited (cited form, www or
  // not). Compare by page identity, not by exact string.
  const keyOf = (prefix: string, rest: string) =>
    prefix === "cannibal"
      ? `cannibal:${rest.split("|").map(pageKey).sort().join("|")}`
      : `${prefix}:${pageKey(rest)}`;
  const existingIds = new Set(
    input.candidates.map((c) => {
      const m = c.dedupKey.match(/^(geo:onpage|geo:schema|cannibal):(.*)$/);
      return m ? keyOf(m[1], m[2]) : c.dedupKey;
    })
  );
  const exists = (prefix: string, rest: string) => existingIds.has(keyOf(prefix, rest));

  // 4. Match, decide mode, collect matched pages.
  const out: GroundedCandidate[] = [];
  const extra: OpportunityCandidate[] = [];
  const pageRecs = new Map<string, { facts: PageFacts; prompts: Set<string>; subject: string }>();
  const matchedAll = new Set<string>();
  const decided = new Map<OpportunityCandidate, Pick<Grounding, "mode" | "subject" | "matchedUrls" | "relatedUrls" | "weakMatches">>();

  for (const c of input.candidates) {
    const s = subjects.get(c);
    if (!s) {
      decided.set(c, { mode: null, subject: null, matchedUrls: [], relatedUrls: [], weakMatches: [] });
      continue;
    }
    if (!inv.ok) {
      decided.set(c, { mode: "unknown", subject: subjectLabel(s), matchedUrls: [], relatedUrls: [], weakMatches: [] });
      continue;
    }
    const matches: PageMatch[] = [];
    for (const url of slugHits.get(c) ?? []) {
      const facts = inv.pages[url];
      // A confirmed 404/410 is not an existing page. A timeout or block is: the
      // sitemap lists it, so we match on the slug rather than advise "create".
      if (facts?.httpStatus === 404 || facts?.httpStatus === 410) continue;
      const m = matchPage(s, { url, title: facts?.title ?? "", h1: facts?.h1 ?? "" }, input.brandName, frequent);
      if (m) matches.push(m);
    }
    const wordCounts = Object.fromEntries(Object.entries(inv.pages).map(([u, p]) => [u, p.wordCount]));
    const ranked = rankMatches(matches, wordCounts);
    const strong = ranked.filter((m) => m.strength === "strong").map((m) => m.url);
    const weak = ranked.filter((m) => m.strength === "weak").map((m) => m.url);

    let mode: ActionMode = strong.length > 0 ? "improve" : "create";
    let matchedUrls = strong.slice(0, 1);
    let relatedUrls = strong.slice(1);

    if (strong.length >= 2) {
      const group = strong.slice(0, OVERLAP_GROUP_CAP);
      const key = groupKey(group);
      if (!inv.overlap[key] && verified && networkOpen()) {
        // Compare main content only: shared nav and footer inflate similarity.
        const crawled = (await deps.crawl(
          group.filter((u) => access.allowsPath(u)),
          2,
          siteFetchPolicy(input.websiteUrl, access)
        )).filter(Boolean).map((p) => ({
          ...p,
          text: p.html ? mainContentText(p.html) : p.text,
          wordCount: p.html ? mainContentText(p.html).split(/\s+/).filter(Boolean).length : p.wordCount,
        }));
        inv.overlap[key] = await deps.overlap(crawled).catch(() => []);
      }
      const primary = canon(strong[0]);
      const pairs = (inv.overlap[key] ?? []).filter(
        (p) =>
          !dismissed.has(groupKey([canon(p.urlA), canon(p.urlB)])) &&
          (canon(p.urlA) === primary || canon(p.urlB) === primary)
      );
      if (pairs.length > 0) {
        mode = "consolidate";
        const inPairs = new Set(pairs.flatMap((p) => [p.urlA, p.urlB].map(canon)));
        matchedUrls = [strong[0], ...strong.slice(1).filter((u) => inPairs.has(u))];
        relatedUrls = strong.filter((u) => !matchedUrls.includes(u));
        for (const pair of pairs) {
          const k = [pair.urlA, pair.urlB].sort().join("|");
          // The Site Health audit may already have produced this pair: never emit a duplicate key.
          if (exists("cannibal", k) || extra.some((e) => e.dedupKey === `cannibal:${k}`)) continue;
          extra.push({
            recType: "cannibalization_fix",
            gapType: "cannibalization",
            dedupKey: `cannibal:${k}`,
            title: `Two pages competing: ${shortUrl(pair.urlA)} vs ${shortUrl(pair.urlB)}`,
            recommendation: "Consolidate: 301-redirect the weaker page to the stronger one · Or differentiate: retarget one page to a different angle/audience · Or dismiss if the pages intentionally serve different purposes",
            whyThisExists: `Both pages target ${subjectLabel(s)} and are ${Math.round((pair.similarity ?? 0.85) * 100)}% similar in content, AI can't tell which to cite.`,
            expectedOutcome: "One authoritative page instead of two competing ones.",
            evidence: [{ url: pair.urlA }, { url: pair.urlB }],
            impact: Math.min(100, Math.max(45, Math.round(c.impact * 0.8))),
            impactBreakdown: { affectedQueries: c.affectedPrompts.length, competitorDominance: 0.5, visibilityGap: 1, finalImpact: Math.min(100, Math.max(45, Math.round(c.impact * 0.8))) },
            confidence: "medium",
            confidenceSources: `Site inventory: ${strong.length} pages target ${subjectLabel(s)}`,
            affectedUrl: pair.urlA,
            affectedPrompts: c.affectedPrompts,
            detectorVersion: DETECTOR_VERSION,
          });
        }
      }
    }

    // On-page work goes to the page the customer keeps: the primary, plus related
    // pages only when nothing is being merged into the primary.
    const workPages = mode === "consolidate" ? [matchedUrls[0]] : [...matchedUrls, ...relatedUrls];
    for (const url of [...matchedUrls, ...relatedUrls]) matchedAll.add(url);
    for (const url of workPages) {
      const facts = inv.pages[url];
      if (!facts || facts.fetchError) continue;
      const entry = pageRecs.get(url) ?? { facts, prompts: new Set<string>(), subject: subjectLabel(s) };
      for (const p of c.affectedPrompts) entry.prompts.add(p);
      pageRecs.set(url, entry);
    }
    decided.set(c, { mode, subject: subjectLabel(s), matchedUrls, relatedUrls, weakMatches: weak.slice(0, 5) });
  }

  // 5. On-page findings for matched pages (cited or not).
  for (const [url, { facts: rawFacts, prompts, subject }] of pageRecs) {
    // Site Health already owns schema advice for this page: no duplicate FAQ step.
    const facts = exists("geo:schema", url)
      ? { ...rawFacts, findings: rawFacts.findings.filter((f) => f !== "no_faq_schema") }
      : rawFacts;
    if (facts.findings.length === 0) continue;
    const key = `geo:onpage:${url}`;
    if (exists("geo:onpage", url) || extra.some((e) => e.dedupKey === key)) continue;
    const impact = facts.findings.length >= 3 ? 65 : 45;
    extra.push({
      recType: "onpage_rewrite",
      gapType: "geo_issue",
      dedupKey: key,
      title: subject.startsWith('"') ? `Improve your page ${shortUrl(url)}` : `Improve your ${subject} page, ${shortUrl(url)}`,
      recommendation: facts.findings.map((f) => FINDING_TEXT[f]).join(" "),
      whyThisExists: `This existing page targets ${subject}, but AI engines do not name you on the prompts it should win. ${facts.findings.length} issue${facts.findings.length === 1 ? "" : "s"} found on the page.`,
      expectedOutcome: `Get ${shortUrl(url)} cited for ${subject} prompts.`,
      evidence: [{ url, citation: facts.findings.join(", ") }],
      impact,
      impactBreakdown: { affectedQueries: prompts.size, competitorDominance: 0.5, visibilityGap: impact / 100, finalImpact: impact },
      confidence: "high",
      confidenceSources: `Page check on ${shortUrl(url)}, ${facts.wordCount} words`,
      affectedUrl: url,
      affectedPrompts: [...prompts],
      detectorVersion: DETECTOR_VERSION,
    });
  }

  // 6. Rewrite content recs by mode, then attach grounding to every candidate.
  // Detector recs are never displaced: grounding extras are capped on their own.
  const extras = [...extra].sort((a, b) => b.impact - a.impact);
  if (extras.length > EXTRA_CAP) notes.push(`${extras.length - EXTRA_CAP} grounding recs dropped (cap ${EXTRA_CAP}).`);
  const all = [...input.candidates, ...extras.slice(0, EXTRA_CAP)];
  for (const c of all) {
    const d = decided.get(c) ?? { mode: null, subject: null, matchedUrls: [], relatedUrls: [], weakMatches: [] };
    const next: OpportunityCandidate = { ...c };
    if (d.mode === "improve") {
      next.recommendation = `You already have a page for this: ${shortUrl(d.matchedUrls[0])}. Improve that page instead of publishing a new one.`;
      next.affectedUrl = d.matchedUrls[0];
    } else if (d.mode === "consolidate") {
      next.recommendation = `You have ${d.matchedUrls.length} overlapping pages on ${d.subject}: ${d.matchedUrls.map(shortUrl).join(", ")}. Keep one, merge or redirect the others, then improve the one you keep.`;
      next.affectedUrl = d.matchedUrls[0];
    } else if (d.mode === "create") {
      next.recommendation = `${c.recommendation} We checked ${inv.urls.length} pages on your site and none targets ${d.subject} yet.`;
    }
    // A citation gap on a competitor's own site: it will not list the brand, so the
    // work is the brand's own page (in-house), not outreach.
    const citationGap = isCitationGap(c.recType, c.gapType);
    const competitorSite = citationGap && isCompetitorDomain(c.affectedUrl ?? "", input.competitorUrls ?? []);
    if (competitorSite) next.recommendation = COMPETITOR_SITE_MESSAGE;
    const base = {
      version: 1 as const,
      ...d,
      competitorSite,
      inventory: { ok: inv.ok, source: inv.source, urlCount: inv.urls.length, reason: inv.reason },
      findings: next.affectedUrl ? (inv.pages[canon(next.affectedUrl)]?.findings ?? []) : [],
      control: competitorSite ? ("in_house" as const) : controlFor(c.recType, c.gapType),
      metric: metricFor(next, {
        samples: input.samples,
        windowDays: input.windowDays,
        now,
        trackedCompetitorCount: input.trackedCompetitors.length,
        matchedUrls: d.matchedUrls,
      }),
      ...TIME_TO_EFFECT[c.recType],
    };
    const validation = validateGrounding(c.recType, base);
    if (citationGap && input.competitorUrls === null) {
      validation.failures.push("competitor_domains_unavailable");
      validation.passed = false;
    }
    out.push({ ...next, grounding: { ...base, validation } });
  }

  inv.matched = [...matchedAll];
  const held = out.filter((c) => !c.grounding.validation.passed).length;
  if (held > 0) notes.push(`${held} recommendation${held === 1 ? "" : "s"} held for review.`);
  inv.notes = notes.slice(0, 20);
  // A blocked domain stores nothing about the site, and a placeholder made
  // because the time budget ran out is never saved (it would block the next rebuild).
  if (verified && inv.reason !== "deferred_time_budget") {
    await deps.saveInventory(inv).catch(() => notes.push("Site inventory could not be saved."));
  }
  return { candidates: out, inventory: inv, notes };
}
