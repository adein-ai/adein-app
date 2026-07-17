import type { AuditIssue, CannibalPair } from "@/lib/geo-audit/types";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { loadWorkspaceContext } from "@/lib/workspace-data";
import { runDetectors, type OpportunityCandidate } from "./detectors";
import { upsertCandidates } from "./store";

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
          evidence: `${page.url} — ${String(check.id ?? "")}`,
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

export async function refreshOpportunities(workspaceId: string): Promise<{
  storageAvailable: boolean;
  candidates: OpportunityCandidate[];
  inserted: number;
  refreshed: number;
  notes: string[];
}> {
  const context = await loadWorkspaceContext(workspaceId, {
    windowDays: 7,
    includeAnswerText: true,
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

  const geo = await loadStoredGeo(workspaceId);
  const totalPrompts = new Set(
    context.samples.map((s) => s.prompt.trim().toLowerCase())
  ).size;

  const { candidates, notes } = runDetectors({
    samples: context.samples,
    brandName: context.brandName,
    brandWebsiteUrl: context.brandWebsiteUrl,
    trackedCompetitors: context.trackedCompetitors,
    totalPrompts: Math.max(1, totalPrompts),
    windowDays: 7,
    now: new Date(),
    geo,
  });

  const result = await upsertCandidates(workspaceId, candidates);
  return { ...result, candidates, notes };
}
