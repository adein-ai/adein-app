import { completeJson } from "@/lib/llm/complete";
import { crawlPage } from "@/lib/geo-audit/crawl";
import { fetchSitemapUrls } from "@/lib/geo-audit/sitemap";
import { competitorMentionedInSample } from "@/lib/visibility/parser";
import type { VisibilitySampleInput } from "@/lib/visibility/types";
import { lookup } from "node:dns/promises";
import { canonicalPromptForm, normalizePromptText, passesQualityGate } from "./scoring";

// Competitor Mining: (1) citation reverse-lookup over existing samples — the
// highest-signal, zero-cost source; (2) on-demand competitor site scrape with
// SSRF hardening (private-IP block, redirect caps, discover ≤100 / fetch ≤10).

const FAST_MODEL =
  process.env.ANTHROPIC_FAST_MODEL?.trim() || "claude-haiku-4-5-20251001";

export const GAP_MIN_ELIGIBLE_SAMPLES = 3;
export const GAP_MIN_COMPETITOR_SAMPLES = 2;
export const SCRAPE_DISCOVER_MAX = 100;
export const SCRAPE_FETCH_MAX = 10;

// ── Citation reverse-lookup (pure) ─────────────────────────────────

export interface GapCandidate {
  promptText: string;
  canonical: string;
  competitor: string;
  eligibleSampleCount: number;
  competitorSampleCount: number;
  brandSampleCount: number;
  competitorMentionRate: number; // 0–1
  brandMentionRate: number; // 0–1
  gapScore: number; // 0–1
  weakEvidence: boolean;
  contextLine: string;
}

/**
 * Prompts where a tracked competitor is mentioned and the brand is not,
 * excluding already-tracked prompts. Eligibility per PRD: parsed answer
 * (non-indeterminate), ≥1 tracked competitor, no brand mention in ANY sample
 * of that prompt, repeated competitor mentions count once per sample.
 * Minimum evidence: ≥3 eligible samples with the competitor in ≥2 — below
 * that the candidate is kept as weak evidence (excluded from top-N).
 */
export function citationReverseLookup(input: {
  samples: VisibilitySampleInput[];
  trackedCompetitors: string[];
  trackedPrompts: string[];
  topPerCompetitor?: number;
}): GapCandidate[] {
  const topN = input.topPerCompetitor ?? 10;
  const tracked = new Set(input.trackedPrompts.map(canonicalPromptForm));
  const eligible = input.samples.filter((s) => !s.indeterminate);

  const byPrompt = new Map<string, VisibilitySampleInput[]>();
  for (const sample of eligible) {
    const key = canonicalPromptForm(sample.prompt);
    if (!key || tracked.has(key)) continue;
    const list = byPrompt.get(key) ?? [];
    list.push(sample);
    byPrompt.set(key, list);
  }

  const results: GapCandidate[] = [];
  for (const [canonical, samples] of byPrompt) {
    const brandCount = samples.filter((s) => s.brandMentioned).length;
    if (brandCount > 0) continue; // brand appears — not a gap
    if (!passesQualityGate(samples[0].prompt)) continue;
    for (const competitor of input.trackedCompetitors) {
      const competitorCount = samples.filter((s) =>
        competitorMentionedInSample(s, competitor)
      ).length;
      if (competitorCount === 0) continue;
      const weakEvidence =
        samples.length < GAP_MIN_ELIGIBLE_SAMPLES ||
        competitorCount < GAP_MIN_COMPETITOR_SAMPLES;
      const competitorRate = competitorCount / samples.length;
      results.push({
        promptText: normalizePromptText(samples[0].prompt),
        canonical,
        competitor,
        eligibleSampleCount: samples.length,
        competitorSampleCount: competitorCount,
        brandSampleCount: brandCount,
        competitorMentionRate: round2(competitorRate),
        brandMentionRate: 0,
        gapScore: round2(competitorRate), // brand rate is 0 by construction
        weakEvidence,
        contextLine: `${competitor} appears in ${competitorCount} of ${samples.length} eligible AI answers; your brand in ${brandCount} of ${samples.length}.`,
      });
    }
  }

  // Top N per competitor by gap score, strong evidence first.
  const byCompetitor = new Map<string, GapCandidate[]>();
  for (const r of results) {
    const list = byCompetitor.get(r.competitor) ?? [];
    list.push(r);
    byCompetitor.set(r.competitor, list);
  }
  const output: GapCandidate[] = [];
  for (const list of byCompetitor.values()) {
    list.sort(
      (a, b) =>
        Number(a.weakEvidence) - Number(b.weakEvidence) ||
        b.gapScore - a.gapScore ||
        b.eligibleSampleCount - a.eligibleSampleCount
    );
    output.push(...list.slice(0, topN));
  }
  return output;
}

// ── SSRF guard ─────────────────────────────────────────────────────

const PRIVATE_V4 = [
  /^10\./, /^127\./, /^169\.254\./, /^192\.168\./, /^0\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
];

export function isPrivateAddress(address: string): boolean {
  if (address === "::1" || address.startsWith("fc") || address.startsWith("fd") || address.startsWith("fe80")) {
    return true;
  }
  const v4 = address.replace(/^::ffff:/, "");
  return PRIVATE_V4.some((p) => p.test(v4));
}

/** Sync policy check (fixture-testable): protocol + obvious-host rules. */
export function urlPolicyError(rawUrl: string): string | null {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return "Invalid URL";
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return "Only http(s) URLs can be scanned";
  }
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    return "Internal hosts cannot be scanned";
  }
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host) && isPrivateAddress(host)) {
    return "Private IP addresses cannot be scanned";
  }
  if (host === "[::1]" || host === "::1") return "Private IP addresses cannot be scanned";
  return null;
}

/** Full guard: policy + DNS resolution against private ranges. */
export async function assertPublicHttpUrl(rawUrl: string): Promise<void> {
  const policyError = urlPolicyError(rawUrl);
  if (policyError) throw new Error(policyError);
  const host = new URL(rawUrl).hostname;
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    try {
      const resolved = await lookup(host, { all: true });
      if (resolved.some((r) => isPrivateAddress(r.address))) {
        throw new Error("Host resolves to a private address");
      }
    } catch (err) {
      if (err instanceof Error && err.message === "Host resolves to a private address") throw err;
      throw new Error("Host could not be resolved");
    }
  }
}

// ── Page selection (PRD priority/exclusion lists) ──────────────────

const EXCLUDE_PATH = /\b(careers?|jobs|legal|privacy|terms|login|signin|account|press|media-kit|archive|page\/\d+|tag\/|category\/|wp-json|cdn-cgi)\b/i;
const PRIORITY_PATH = /\b(product|solution|compare|comparison|vs|use-case|industri|guide|blog|learn|resources|collection)\b/i;

export function selectScrapePages(urls: string[], domain: string): string[] {
  const seen = new Set<string>();
  const scored: Array<{ url: string; priority: number }> = [];
  for (const raw of urls.slice(0, SCRAPE_DISCOVER_MAX)) {
    try {
      const url = new URL(raw);
      if (!url.hostname.toLowerCase().endsWith(domain.toLowerCase())) continue;
      const normalized = `${url.origin}${url.pathname}`.replace(/\/$/, "");
      if (seen.has(normalized)) continue;
      seen.add(normalized);
      const path = url.pathname.toLowerCase();
      if (EXCLUDE_PATH.test(path)) continue;
      const priority = path === "" || path === "/" ? 1 : PRIORITY_PATH.test(path) ? 2 : 0;
      scored.push({ url: normalized, priority });
    } catch {
      // skip malformed
    }
  }
  return scored
    .sort((a, b) => b.priority - a.priority)
    .slice(0, SCRAPE_FETCH_MAX)
    .map((s) => s.url);
}

// ── Competitor site scrape (on-demand, 1/domain/day at the API layer) ─

export interface ScrapeOutcome {
  status: "completed" | "no_useful_prompts" | "could_not_scan";
  robotsStatus: "allowed" | "blocked" | "unknown";
  pagesDiscovered: number;
  pagesFetched: number;
  failureReason: string | null;
  prompts: Array<{
    promptText: string;
    sourceUrl: string;
    pageTitle: string;
    heading: string;
    generationReason: string;
  }>;
}

export async function scrapeCompetitorQueries(
  websiteUrl: string,
  brandContext: { industry: string }
): Promise<ScrapeOutcome> {
  const fail = (reason: string, robots: ScrapeOutcome["robotsStatus"] = "unknown"): ScrapeOutcome => ({
    status: "could_not_scan",
    robotsStatus: robots,
    pagesDiscovered: 0,
    pagesFetched: 0,
    failureReason: reason,
    prompts: [],
  });

  let origin: string;
  try {
    await assertPublicHttpUrl(websiteUrl);
    origin = new URL(websiteUrl).origin;
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Invalid URL");
  }
  const domain = new URL(origin).hostname;

  // robots.txt gate
  let robotsStatus: ScrapeOutcome["robotsStatus"] = "unknown";
  try {
    const res = await fetch(`${origin}/robots.txt`, {
      headers: { "User-Agent": "ClerAEO-discovery/1.0" },
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      const txt = await res.text();
      // Simple check: a global Disallow: / blocks us.
      const blocked = /user-agent:\s*\*[\s\S]*?disallow:\s*\/\s*$/im.test(txt.slice(0, 20_000));
      robotsStatus = blocked ? "blocked" : "allowed";
      if (blocked) return fail("robots.txt disallows crawling", "blocked");
    } else {
      robotsStatus = "allowed"; // no robots file = crawlable
    }
  } catch {
    robotsStatus = "unknown";
  }

  // Discover URLs (sitemap → homepage fallback), select per PRD rules.
  let discovered: string[] = [];
  try {
    discovered = (await fetchSitemapUrls(origin)).slice(0, SCRAPE_DISCOVER_MAX);
  } catch {
    discovered = [];
  }
  if (discovered.length === 0) discovered = [origin];
  const pages = selectScrapePages([origin, ...discovered], domain);
  if (pages.length === 0) return fail("No scannable pages found", robotsStatus);

  // Fetch pages, collect titles + H1s.
  const headings: Array<{ url: string; title: string; h1: string }> = [];
  let fetched = 0;
  for (const url of pages) {
    try {
      await assertPublicHttpUrl(url);
      const page = await crawlPage(url);
      fetched++;
      if (page.error || !page.html) continue;
      const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(page.html)?.[1]?.replace(/<[^>]+>/g, "").trim() ?? "";
      if (page.title || h1) {
        headings.push({ url, title: page.title, h1: h1.slice(0, 200) });
      }
    } catch {
      // skip page
    }
  }
  if (headings.length === 0) {
    return {
      status: "could_not_scan",
      robotsStatus,
      pagesDiscovered: discovered.length,
      pagesFetched: fetched,
      failureReason: "No page content could be read",
      prompts: [],
    };
  }

  // Haiku turns titles/H1s into likely target queries.
  let prompts: ScrapeOutcome["prompts"] = [];
  try {
    const response = await completeJson<{
      queries: Array<{ query: string; sourceIndex: number; reason: string }>;
    }>({
      model: FAST_MODEL,
      maxTokens: 1500,
      temperature: 0,
      system:
        "You infer the AI-assistant questions a page is trying to win. Strict JSON only.",
      user: [
        `Industry: ${brandContext.industry || "consumer products"}.`,
        "For each page below, infer 0-2 realistic questions people ask AI",
        "assistants that this page targets. Skip legal/careers/support noise.",
        'Return JSON {"queries": [{"query": "...", "sourceIndex": N, "reason": "..."}]}.',
        "",
        ...headings.map((h, i) => `${i}. title: ${h.title} | h1: ${h.h1}`),
      ].join("\n"),
    });
    prompts = (response.queries ?? [])
      .filter((q) => q?.query && passesQualityGate(String(q.query)))
      .map((q) => {
        const src = headings[Number(q.sourceIndex)] ?? headings[0];
        return {
          promptText: normalizePromptText(String(q.query)),
          sourceUrl: src.url,
          pageTitle: src.title,
          heading: src.h1,
          generationReason: String(q.reason ?? "").slice(0, 200),
        };
      });
  } catch {
    prompts = [];
  }

  return {
    status: prompts.length > 0 ? "completed" : "no_useful_prompts",
    robotsStatus,
    pagesDiscovered: discovered.length,
    pagesFetched: fetched,
    failureReason: null,
    prompts,
  };
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}
