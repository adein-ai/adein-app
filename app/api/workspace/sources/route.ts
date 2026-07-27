import { getRequestUser } from "@/lib/auth-server";
import {
  buildCitationGap,
  buildCitationSummary,
  buildSourceHealth,
  buildSourceMix,
  buildSourceRows,
  INSIGHT_MIN_OCCURRENCES,
} from "@/lib/citation-analysis";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { runPageChecks } from "@/lib/page-check";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { loadWorkspaceContext } from "@/lib/workspace-data";
import { NextResponse } from "next/server";

export const maxDuration = 60;

function clampWindowDays(raw: string | null): number {
  const value = Number.parseInt(raw ?? "", 10);
  return value === 30 || value === 90 ? value : 7;
}

const PAGE_CHECK_TOP_ROWS = 20;

export async function GET(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const workspace = await getUserPrimaryWorkspace(user.id);
    if (!workspace) {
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

    const context = await loadWorkspaceContext(workspace.workspaceId, {
      windowDays,
      includeAnswerText: true,
    });
    if (!context) {
      return NextResponse.json({ error: "Brand not configured" }, { status: 404 });
    }
    const { brandName, aliases, brandWebsiteUrl, trackedCompetitors, samples } =
      context;

    const now = new Date();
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

    const pageChecks = await runPageChecks({
      workspaceId: workspace.workspaceId,
      urls: rows
        .slice(0, PAGE_CHECK_TOP_ROWS)
        .map((row) => ({ url: row.url, domain: row.domain, owned: row.owned })),
      brandName,
      aliases,
    });

    // Competitor-owned classification (Profound-style source classes): match
    // cited domains against tracked competitors' sites.
    const { data: competitorSites } = await supabase
      .from("competitors")
      .select("company_name, website_url")
      .eq("workspace_id", workspace.workspaceId);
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

    return NextResponse.json({
      brandName,
      windowDays,
      sampleCount: samples.length,
      pageChecksAvailable: pageChecks.available,
      generatedAt: now.toISOString(),
      summary,
      mix,
      health,
      sources,
      gap,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load sources";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
