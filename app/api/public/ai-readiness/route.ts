import { crawlPage, fetchRaw } from "@/lib/geo-audit/crawl";
import { scoreFreshness, scoreSchema, scoreStructure } from "@/lib/geo-audit/dimensions";
import { detectLlmsTxt } from "@/lib/geo-audit/llms-txt";
import { checkAiBots } from "@/lib/geo-audit/robots";
import { normalizeAndValidateWebsite } from "@/lib/net/safe-url";
import { getSiteAccess, siteFetchPolicy } from "@/lib/net/site-access";
import { rateLimitShared, rateLimitResponseInit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-ip";
import { NextResponse } from "next/server";

export const maxDuration = 60;

/* Public AI-readiness check — the lead magnet. Deliberately constrained:
   STATIC checks only (plain HTTP fetches, zero LLM calls) on at most 5 pages,
   rate-limited per IP, nothing stored. The full 30-page audit with entity
   checks stays behind an account. Each anonymous run costs us bandwidth only. */

const MAX_PAGES = 5;
const PER_IP_LIMIT = 15; // checks per hour per IP
const GLOBAL_LIMIT = 300; // checks per hour across all IPs — abuse ceiling

function extractInternalLinks(html: string, origin: string): string[] {
  const found = new Set<string>();
  const re = /href=["']([^"'#?]+)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html)) !== null && found.size < 30) {
    const raw = match[1];
    try {
      const url = new URL(raw, origin);
      if (url.origin !== origin) continue;
      if (/\.(png|jpe?g|svg|gif|webp|css|js|ico|pdf|xml)$/i.test(url.pathname)) continue;
      if (url.pathname === "/") continue;
      found.add(`${url.origin}${url.pathname}`);
    } catch {
      // relative junk — skip
    }
  }
  return [...found];
}

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request) || "unknown";
    if (!(await rateLimitShared(`public-audit:${ip}`, PER_IP_LIMIT, 60 * 60 * 1000))) {
      return NextResponse.json(
        { error: "Limit reached — try again in an hour, or create a free account for the full audit." },
        { status: 429, ...rateLimitResponseInit() }
      );
    }
    if (!(await rateLimitShared("public-audit:global", GLOBAL_LIMIT, 60 * 60 * 1000))) {
      return NextResponse.json(
        { error: "We're at capacity right now — try again shortly." },
        { status: 429, ...rateLimitResponseInit() }
      );
    }

    const body = (await request.json()) as { url?: string };
    const raw = String(body.url ?? "").trim();
    if (!raw) {
      return NextResponse.json({ error: "Enter a website URL" }, { status: 400 });
    }

    let websiteUrl: string;
    try {
      // SSRF-safe: rejects private ranges, validates DNS, normalises.
      websiteUrl = await normalizeAndValidateWebsite(raw);
    } catch (err) {
      const message = err instanceof Error ? err.message : "That URL doesn't look valid";
      return NextResponse.json({ error: message }, { status: 400 });
    }

    const origin = new URL(websiteUrl).origin;
    const access = await getSiteAccess(websiteUrl);
    if (!access.allowed) {
      return NextResponse.json(
        { error: "This site does not currently allow ClerAEOBot to read its public pages." },
        { status: access.reason === "robots_blocked" ? 403 : 503 }
      );
    }
    const policy = siteFetchPolicy(websiteUrl, access);

    // Home page first — everything else derives from it.
    const home = await crawlPage(websiteUrl, policy);
    if (home.error || !home.html) {
      return NextResponse.json(
        { error: "We couldn't reach that site — check the URL and try again." },
        { status: 422 }
      );
    }

    const [llms, robotsRes] = await Promise.all([
      detectLlmsTxt(websiteUrl, access),
      fetchRaw(`${origin}/robots.txt`, siteFetchPolicy(websiteUrl)),
    ]);
    const robotsTxt =
      !("error" in robotsRes) && robotsRes.status === 200 ? robotsRes.body : null;
    const botRows = checkAiBots(robotsTxt);
    const blockedBots = botRows.filter((b) => b.status === "blocked");

    const extraUrls = extractInternalLinks(home.html, origin).slice(0, MAX_PAGES - 1);
    const extraPages = await Promise.all(
      extraUrls.filter((u) => access.allowsPath(u)).map((u) => crawlPage(u, policy))
    );
    const pages = [home, ...extraPages.filter((p) => !p.error && p.html)];

    // Static dimensions only — no entity/LLM checks in the public version.
    const per = pages.map((p) => ({
      schema: scoreSchema(p),
      structure: scoreStructure(p),
      freshness: scoreFreshness(p),
    }));
    const avg = (pick: (x: (typeof per)[number]) => number) =>
      Math.round(per.reduce((s, x) => s + pick(x), 0) / Math.max(1, per.length));

    const schemaScore = avg((x) => x.schema.score);
    const structureScore = avg((x) => x.structure.score);
    const freshnessScore = avg((x) => x.freshness.score);
    const crawlScore = Math.max(
      0,
      100 - blockedBots.length * Math.ceil(100 / Math.max(1, botRows.length))
    );
    const llmsBonus = llms.detected ? 100 : 0;

    // Same spirit as the in-app score, minus the dimensions we can't check
    // statically. Weights sum to 1.
    const score = Math.round(
      crawlScore * 0.3 +
        schemaScore * 0.25 +
        structureScore * 0.2 +
        freshnessScore * 0.15 +
        llmsBonus * 0.1
    );

    const verdict =
      score >= 80
        ? "Your site is in good shape for AI — assistants can read and cite it."
        : score >= 55
          ? "AI can read your site — but you're leaving citations on the table."
          : "AI has real trouble reading your site — the fixes below are the fastest wins.";

    return NextResponse.json({
      score,
      verdict,
      domain: new URL(websiteUrl).hostname.replace(/^www\./i, ""),
      pagesChecked: pages.length,
      checks: [
        {
          ok: llms.detected,
          label: llms.detected ? "llms.txt found" : "No llms.txt file",
        },
        {
          ok: blockedBots.length === 0,
          label:
            blockedBots.length === 0
              ? "All AI crawlers allowed"
              : `${blockedBots.length} AI crawler${blockedBots.length === 1 ? "" : "s"} blocked in robots.txt`,
        },
        {
          ok: schemaScore >= 60,
          label:
            schemaScore >= 60
              ? "Structured data on most pages"
              : "Structured data (JSON-LD) is missing or thin",
        },
        {
          ok: freshnessScore >= 60,
          label:
            freshnessScore >= 60
              ? "Content looks fresh"
              : "Content freshness is declining",
        },
      ],
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Check failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
