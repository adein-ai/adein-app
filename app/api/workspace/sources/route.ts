import { getRequestUser } from "@/lib/auth-server";
import {
  buildCitationGap,
  buildDomainSplit,
  buildCitationSummary,
  buildSourceHealth,
  buildSourceMix,
  buildSourceRows,
  INSIGHT_MIN_OCCURRENCES,
} from "@/lib/citation-analysis";
import { getWorkspaceIdForUser } from "@/lib/onboarding";
import { runPageChecks } from "@/lib/page-check";
import { filterGenericAliases } from "@/lib/visibility/alias-guard";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { loadWorkspaceContext } from "@/lib/workspace-data";
import { NextResponse } from "next/server";

export const maxDuration = 60;

function clampWindowDays(raw: string | null): number {
  const value = Number.parseInt(raw ?? "", 10);
  return value === 30 || value === 60 || value === 90 ? value : 7;
}

const PAGE_CHECK_TOP_ROWS = 20;

export async function GET(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const workspaceId = await getWorkspaceIdForUser(user.id);
    if (!workspaceId) {
      return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json(
        { error: "Supabase service is not configured" },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    const windowDays = clampWindowDays(searchParams.get("windowDays"));

    // The competitor sites are needed for the ownership classification below
    // and depend on nothing here, so they ride the same round trip. The window
    // is the one the caller asked for: the wider 14-day floor would load
    // samples every consumer here then filters back out.
    const [context, { data: competitorSites }] = await Promise.all([
      loadWorkspaceContext(workspaceId, {
        windowDays,
        includeAnswerText: true,
        // Widened to two windows so the previous window can be read back for the
        // "vs previous N days" deltas. Everything below still filters to its own window.
        minWindowDays: windowDays * 2,
      }),
      supabase
        .from("competitors")
        .select("company_name, website_url")
        .eq("workspace_id", workspaceId),
    ]);
    if (!context) {
      return NextResponse.json({ error: "Brand not configured" }, { status: 404 });
    }
    const { brandName, aliases, brandWebsiteUrl, trackedCompetitors, samples } =
      context;

    const now = new Date();
    const windowStartMs = now.getTime() - windowDays * 86_400_000;
    const isPriorWindow = (sampledAt: string) => {
      const ts = new Date(sampledAt).getTime();
      return !Number.isNaN(ts) && ts < windowStartMs;
    };
    // Answers older than the requested window belong to the previous-window read only.
    const sampleCount = samples.filter((s) => !isPriorWindow(s.sampledAt)).length;
    const rows = buildSourceRows(samples, brandWebsiteUrl, windowDays, now);
    const mix = buildSourceMix(rows);
    const gap = buildCitationGap(
      samples,
      brandName,
      trackedCompetitors,
      brandWebsiteUrl,
      windowDays,
      now
    );

    const split = buildDomainSplit(
      samples,
      brandName,
      trackedCompetitors,
      brandWebsiteUrl,
      windowDays,
      now
    );

    // Cache reads only: fetching up to eight third-party pages inline is what
    // made this page load take tens of seconds. Uncached URLs stay unknown
    // ("na") rather than blocking the response.
    const pageChecks = await runPageChecks({
      workspaceId,
      urls: rows
        .slice(0, PAGE_CHECK_TOP_ROWS)
        .map((row) => ({ url: row.url, domain: row.domain, owned: row.owned })),
      brandName,
      aliases: filterGenericAliases(aliases, brandName),
      maxFetches: 0,
    });

    // Competitor-owned classification (Profound-style source classes): match
    // cited domains against tracked competitors' sites. trackedCompetitors
    // carries no website_url, so the host map comes from the read above.
    const competitorHosts = (competitorSites ?? [])
      .map((r) => {
        try {
          const raw = String(r.website_url ?? "");
          if (!raw) return null;
          const host = new URL(raw.startsWith("http") ? raw : `https://${raw}`).hostname
            .replace(/^www\./, "")
            .toLowerCase();
          return { name: String(r.company_name), host };
        } catch {
          return null;
        }
      })
      .filter((x): x is { name: string; host: string } => x !== null);
    // Shared platforms must never be classified as a competitor's site even
    // if a competitor's stored website_url points at their store page there.
    const PLATFORM_HOSTS = [
      "amazon.", "flipkart.", "nykaa.", "linkedin.", "instagram.",
      "facebook.", "youtube.", "x.com", "twitter.", "reddit.",
    ];
    const competitorFor = (domain: string): string | null => {
      const d = domain.replace(/^www\./, "").toLowerCase();
      const hit = competitorHosts.find(
        (c) =>
          // Exact host equality always counts (tracking Nykaa the brand means
          // nykaa.com IS their site); the platform guard only blocks fuzzy
          // subdomain matches against shared platforms.
          d === c.host ||
          (!PLATFORM_HOSTS.some((p) => c.host.startsWith(p) || c.host.includes(`.${p}`)) &&
            d.endsWith(`.${c.host}`))
      );
      return hit?.name ?? null;
    };

    const sources = rows.map((row) => {
      const check = pageChecks.checks.get(row.url);
      const brandOnPage =
        check?.brandMentioned === true
          ? "yes"
          : check?.brandMentioned === false
            ? "no"
            : "na";
      return {
        ...row,
        brandOnPage,
        competitorOwned: row.owned ? null : competitorFor(row.domain),
      };
    });

    // Owned pages are synthesized as brand-mentioned without fetching —
    // exclude them or the third-party stat inflates.
    const ownedUrls = new Set(rows.filter((r) => r.owned).map((r) => r.url));
    const checkedResults = [...pageChecks.checks.entries()]
      .filter(([url, c]) => c.brandMentioned !== null && !ownedUrls.has(url))
      .map(([, c]) => c);
    const brandFoundPct =
      checkedResults.length > 0
        ? Math.round(
            (checkedResults.filter((c) => c.brandMentioned).length /
              checkedResults.length) *
              100
          )
        : null;

    const totalOccurrences = rows.reduce((sum, row) => sum + row.count, 0);
    const health =
      totalOccurrences >= INSIGHT_MIN_OCCURRENCES
        ? buildSourceHealth(rows, gap)
        : [];
    const summary = buildCitationSummary(rows, mix, gap, health, brandFoundPct);

    // Read-only previous window: the same rows builder, anchored one window back.
    // Present only when that window holds citations, so a first scan shows no trend.
    const priorNow = new Date(windowStartMs);
    const priorRows = buildSourceRows(samples, brandWebsiteUrl, windowDays, priorNow);
    const priorDomains: Record<string, number> = {};
    for (const row of priorRows) {
      priorDomains[row.domain] = (priorDomains[row.domain] ?? 0) + row.count;
    }
    const previous =
      priorRows.length > 0
        ? {
            windowDays,
            totalCitations: priorRows.reduce((sum, row) => sum + row.count, 0),
            domains: priorDomains,
          }
        : null;

    return NextResponse.json(
      {
        brandName,
        windowDays,
        sampleCount,
        pageChecksAvailable: pageChecks.available,
        generatedAt: now.toISOString(),
        summary,
        mix,
        health,
        sources,
        gap,
        split,
        previous,
      },
      {
        // Per-user data, and a scan only lands every few hours — a minute of
        // browser cache absorbs tab switches without going stale.
        headers: {
          "Cache-Control": "private, max-age=60, stale-while-revalidate=300",
        },
      }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load sources";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
