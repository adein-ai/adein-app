import type { AuditIssue, CannibalPair } from "@/lib/geo-audit/types";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isV3EnabledForWorkspace } from "@/lib/visibility/v3/config";
import { defaultDeps as v3DefaultDeps } from "@/lib/visibility/v3/deps";
import { coveringWindowDays, loadReportingScope } from "@/lib/visibility/v3/reporting-scope";
import { loadWorkspaceContext } from "@/lib/workspace-data";
import { getSiteAccess } from "@/lib/net/site-access";
import { detectContentOverlap } from "@/lib/geo-audit/cannibalization";
import { crawlWithConcurrency } from "@/lib/geo-audit/crawl";
import { discoverSiteUrls } from "@/lib/geo-audit/sitemap";
import { runDetectors } from "./detectors";
import {
  groundCandidates,
  type GroundedCandidate,
  type GroundingDeps,
  type StoredInventory,
} from "./grounding";
import { upsertCandidates } from "./store";

/** Storage + network adapters for grounding. persist=false never writes (preview). */
export function groundingDeps(
  workspaceId: string,
  now: Date,
  persist: boolean,
  websiteUrl: string
): GroundingDeps {
  const supabase = getSupabaseAdmin();
  return {
    now,
    // Public pages are read without domain verification (robots.txt decides),
    // the same policy as Semrush, Ahrefs and the AI-visibility tools.
    siteAccess: () => getSiteAccess(websiteUrl),
    loadInventory: async () => {
      if (!supabase) return null;
      const { data, error } = await supabase
        .from("site_inventories")
        .select("inventory")
        .eq("workspace_id", workspaceId)
        .maybeSingle();
      if (error || !data?.inventory) return null;
      return data.inventory as StoredInventory;
    },
    saveInventory: async (inventory) => {
      if (!persist || !supabase) return;
      const { error } = await supabase.from("site_inventories").upsert(
        {
          workspace_id: workspaceId,
          inventory,
          matched_urls: inventory.matched,
          built_at: inventory.builtAt,
          updated_at: now.toISOString(),
        },
        { onConflict: "workspace_id" }
      );
      if (error) throw new Error(error.message);
    },
    loadDismissedPairs: async () => {
      if (!supabase) return [];
      const { data, error } = await supabase
        .from("geo_cannibalization_dismissals")
        .select("url_a, url_b")
        .eq("workspace_id", workspaceId);
      if (error) return [];
      return (data ?? []).map((row) => ({ urlA: String(row.url_a), urlB: String(row.url_b) }));
    },
    discover: discoverSiteUrls,
    crawl: crawlWithConcurrency,
    overlap: detectContentOverlap,
  };
}

async function loadStoredGeo(
  workspaceId: string
): Promise<{ issues: AuditIssue[]; cannibalization: CannibalPair[] } | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;
  try {
    const { data: audit, error } = await supabase
      .from("geo_audits")
      .select("id, cannibalization")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error || !audit) return null;

    const { data: pages } = await supabase
      .from("geo_audit_pages")
      .select("url, is_cited, failed_checks")
      .eq("audit_id", audit.id);

    const issues: AuditIssue[] = [];
    for (const page of pages ?? []) {
      const checks = Array.isArray(page.failed_checks) ? page.failed_checks : [];
      for (const raw of checks) {
        const check = raw as Record<string, unknown>;
        issues.push({
          issue: String(check.fix ?? "Site issue"),
          ruleId: String(check.id ?? ""),
          dimension: (String(check.dimension ?? "structure") as AuditIssue["dimension"]),
          severity: (String(check.severity ?? "medium") as AuditIssue["severity"]),
          priority: "medium",
          effort: "1 hour" as AuditIssue["effort"],
          estimatedImpact:
            String(check.severity) === "high" ? "High" : ("Medium" as AuditIssue["estimatedImpact"]),
          recommendation: String(check.fix ?? ""),
          evidence: `${page.url}, ${String(check.id ?? "")}`,
          whyThisMatters: "",
          url: String(page.url),
          isCited: Boolean(page.is_cited),
        });
      }
    }
    const cannibalization = Array.isArray(audit.cannibalization)
      ? (audit.cannibalization as CannibalPair[])
      : [];
    return { issues, cannibalization };
  } catch {
    return null;
  }
}

export async function refreshOpportunities(
  workspaceId: string,
  options: { persist?: boolean; now?: Date; networkDeadline?: number } = {}
): Promise<{
  storageAvailable: boolean;
  candidates: GroundedCandidate[];
  inserted: number;
  refreshed: number;
  failed?: number;
  notes: string[];
  adminNotes?: string[];
}> {
  const useV3 = isV3EnabledForWorkspace(workspaceId);
  const context = await loadWorkspaceContext(workspaceId, {
    windowDays: 7,
    includeAnswerText: !useV3,
    skipSamples: useV3,
  });
  if (!context) {
    return {
      storageAvailable: false,
      candidates: [],
      inserted: 0,
      refreshed: 0,
      notes: ["Brand not configured"],
    };
  }

  const persist = options.persist !== false;
  const now = options.now ?? new Date();
  const reporting = useV3
    ? await loadReportingScope(workspaceId, { deps: v3DefaultDeps({ now: () => now }), now })
    : null;
  const samples = reporting?.scope.current.samples ?? context.samples;
  const windowDays = reporting ? coveringWindowDays(samples, now) : 7;
  const geo = await loadStoredGeo(workspaceId);
  const totalPrompts = new Set(
    samples.map((s) => s.prompt.trim().toLowerCase())
  ).size;

  const detected = runDetectors({
    samples,
    brandName: context.brandName,
    brandWebsiteUrl: context.brandWebsiteUrl,
    trackedCompetitors: context.trackedCompetitors,
    totalPrompts: Math.max(1, totalPrompts),
    windowDays,
    now,
    geo,
  });

  // Saved competitor websites, for the "competitor's own site" citation rule.
  let competitorUrls: string[] | null = null;
  let competitorNote: string | null = null;
  const admin = getSupabaseAdmin();
  if (admin) {
    const { data: competitorRows, error: competitorError } = await admin
      .from("competitors")
      .select("website_url")
      .eq("workspace_id", workspaceId);
    if (competitorError) {
      competitorNote = "Competitor websites could not be read; editorial citation recommendations were held this refresh.";
    } else {
      competitorUrls = (competitorRows ?? []).map((r) => String(r.website_url ?? "")).filter(Boolean);
    }
  }

  const grounded = await groundCandidates(
    {
      competitorUrls,
      networkDeadline: options.networkDeadline,
      brandName: context.brandName,
      aliases: context.aliases,
      websiteUrl: context.brandWebsiteUrl,
      candidates: detected.candidates,
      samples,
      windowDays,
      trackedCompetitors: context.trackedCompetitors,
    },
    groundingDeps(workspaceId, now, persist, context.brandWebsiteUrl)
  );
  const candidates = grounded.candidates;
  // Grounding notes mention held recs, which are admin-only; customers see detector notes only.
  const notes = detected.notes;
  const adminNotes = competitorNote ? [competitorNote, ...grounded.notes] : grounded.notes;

  if (!persist) {
    return { storageAvailable: true, candidates, inserted: 0, refreshed: 0, notes, adminNotes };
  }
  const result = await upsertCandidates(workspaceId, candidates);
  if (result.failed > 0) adminNotes.push(`${result.failed} recommendation${result.failed === 1 ? "" : "s"} could not be saved.`);
  return { ...result, candidates, notes, adminNotes };
}
