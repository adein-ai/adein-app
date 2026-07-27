import type { AuditResult } from "@/lib/geo-audit/types";

// Last in-session audit result. Lets the Issues panel show fresh results even
// when persistence is unavailable (migration not applied yet).
const KEY = "cleraeo.audit.latest";

export function saveSessionAudit(audit: AuditResult): void {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(audit));
  } catch {
    // best-effort
  }
}

export function loadSessionAudit(): AuditResult | null {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as AuditResult) : null;
  } catch {
    return null;
  }
}

const DIM_LABELS: Record<string, string> = {
  crawlability: "Crawlability",
  schema: "Schema",
  structure: "Structure",
  authority: "Authority",
  freshness: "Freshness",
  entity: "Entity",
};

/* Rebuild an AuditResult from stored rows (geo_audits + geo_audit_pages).
   Issues and pages are persisted since 20260728010000; older rows have
   issues = null → issuesOmitted stays true (never claim zero from no data).
   needsAttention is derived from persisted dimension scores (<70, worst 3). */
export function storedToResult(
  row: Record<string, unknown>,
  pageRows?: Array<Record<string, unknown>>
): AuditResult {
  const positives = Array.isArray(row.positives) ? row.positives : [];
  const dimensionScores = (row.dimension_scores ?? {}) as AuditResult["dimensionScores"];
  const issuesKnown = Array.isArray(row.issues);
  const issues = (issuesKnown ? row.issues : []) as AuditResult["issues"];
  const criticalCount = issues.filter((i) => i.priority === "critical").length;
  const highCount = issues.filter((i) => i.priority === "high").length;

  const needsAttention = Object.entries(dimensionScores)
    .filter(([, score]) => typeof score === "number" && score < 70)
    .sort(([, a], [, b]) => (a as number) - (b as number))
    .slice(0, 3)
    .map(([dim, score]) => `${DIM_LABELS[dim] ?? dim} is weak (${score}/100)`);

  const pages: AuditResult["pages"] = (pageRows ?? []).map((p) => ({
    url: String(p.url),
    isCited: Boolean(p.is_cited),
    httpStatus: p.http_status === null || p.http_status === undefined ? null : Number(p.http_status),
    fetchError: p.fetch_error ? String(p.fetch_error) : null,
    title: String(p.title ?? ""),
    metaDescription: String(p.meta_description ?? ""),
    wordCount: Number(p.word_count ?? 0),
    dimensions: {},
    bulkScore: p.bulk_score === null || p.bulk_score === undefined ? null : Number(p.bulk_score),
    fullScore: p.full_score === null || p.full_score === undefined ? null : Number(p.full_score),
    entity: null,
  }));

  return {
    issuesOmitted: !issuesKnown,
    healthScore: row.health_score === null ? null : Number(row.health_score),
    auditConfidence: Number(row.audit_confidence ?? 0),
    auditDate: String(row.created_at ?? new Date().toISOString()),
    dimensionScores,
    scoreDrivers: [],
    executiveSummary: {
      healthScore: row.health_score === null ? null : Number(row.health_score),
      strengths: positives.slice(0, 3).map((p) => String((p as { finding?: string }).finding ?? "")),
      needsAttention,
      criticalCount,
      highCount,
      topWins: [],
      topRisks: [],
    },
    positives: positives as AuditResult["positives"],
    issues,
    pages,
    robotsMatrix: (row.robots_matrix ?? []) as AuditResult["robotsMatrix"],
    llmsTxt: {
      detected: Boolean(row.llms_txt_detected),
      detectedAt: row.llms_txt_detected_at ? String(row.llms_txt_detected_at) : null,
      generated: String(row.llms_txt ?? ""),
      generatedAt: String(row.llms_txt_generated_at ?? ""),
    },
    cannibalization: (row.cannibalization ?? []) as AuditResult["cannibalization"],
    crawlStats: {
      pagesAttempted: Number(row.pages_attempted ?? 0),
      pagesScanned: Number(row.pages_scanned ?? 0),
      pagesFailed: Number(row.pages_failed ?? 0),
      timeouts: Number(row.timeouts ?? 0),
      averageResponseMs: row.avg_response_ms === null ? null : Number(row.avg_response_ms),
    },
    entityCheckedCount: Number(row.entity_checked_count ?? 0),
    robotsEvaluated: Array.isArray(row.robots_matrix) ? row.robots_matrix.length : 0,
    persisted: true,
    warning: null,
  };
}
