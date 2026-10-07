import { getSiteAccess, siteFetchPolicy } from "@/lib/net/site-access";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { loadVisibilitySamples } from "@/lib/visibility/sample-store";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  detectCitationOverlap,
  detectContentOverlap,
  mergeAndFilterPairs,
} from "./cannibalization";
import { crawlWithConcurrency, fetchRaw } from "./crawl";
import {
  bulkScore,
  DIMENSION_WEIGHTS,
  fullScore,
  RULE_REGISTRY,
  scoreAuthority,
  scoreCrawlability,
  scoreFreshness,
  scoreSchema,
  scoreStructure,
} from "./dimensions";
import { checkEntity } from "./entity-check";
import { detectLlmsTxt, generateLlmsTxt } from "./llms-txt";
import { checkAiBots, keyBotsStatus } from "./robots";
import { discoverUrls } from "./sitemap";
import type {
  AuditIssue,
  AuditResult,
  DimensionKey,
  ExecutiveSummary,
  PageAuditResult,
  PositiveFinding,
  Priority,
} from "./types";

const ENTITY_CHECK_CAP = 10;

function priorityFor(
  severity: string,
  impact: string,
  isCited: boolean
): Priority {
  if (severity === "high" && (impact === "Very High" || impact === "High" || isCited)) {
    return "critical";
  }
  if (severity === "high" || impact === "Very High") return "high";
  if (severity === "medium") return "medium";
  return "low";
}

const PRIORITY_ORDER: Record<Priority, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

function buildIssues(pages: PageAuditResult[]): AuditIssue[] {
  const issues: AuditIssue[] = [];
  for (const page of pages) {
    for (const [dimension, result] of Object.entries(page.dimensions)) {
      for (const check of result?.checks ?? []) {
        if (check.passed && check.points >= check.max) continue;
        const meta = RULE_REGISTRY[check.id];
        if (!meta) continue;
        issues.push({
          issue: meta.issue,
          ruleId: check.id,
          dimension: dimension as DimensionKey,
          severity: meta.severity,
          priority: priorityFor(meta.severity, meta.estimatedImpact, page.isCited),
          effort: meta.effort,
          estimatedImpact: meta.estimatedImpact,
          recommendation: meta.recommendation,
          evidence: `${page.url}, ${check.id} scored ${check.points}/${check.max}`,
          whyThisMatters: meta.whyThisMatters,
          url: page.url,
          isCited: page.isCited,
        });
      }
    }
    if (page.entity && page.entity.score < 40) {
      const meta = RULE_REGISTRY["entity.naming"];
      issues.push({
        issue: meta.issue,
        ruleId: "entity.naming",
        dimension: "entity",
        severity: meta.severity,
        priority: priorityFor(meta.severity, meta.estimatedImpact, page.isCited),
        effort: meta.effort,
        estimatedImpact: meta.estimatedImpact,
        recommendation: page.entity.fix || meta.recommendation,
        evidence: page.entity.evidence || page.entity.finding,
        whyThisMatters: meta.whyThisMatters,
        url: page.url,
        isCited: page.isCited,
      });
    }
  }
  return issues.sort(
    (a, b) =>
      PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] ||
      Number(b.isCited) - Number(a.isCited)
  );
}

function buildPositives(
  dimensionScores: Partial<Record<DimensionKey, number>>,
  robotsHealthy: boolean,
  llmsDetected: boolean
): PositiveFinding[] {
  const positives: PositiveFinding[] = [];
  if ((dimensionScores.schema ?? 0) >= 70) {
    positives.push({ finding: "Structured data is strong", detail: "JSON-LD schema detected on most scanned pages." });
  }
  if ((dimensionScores.crawlability ?? 0) >= 80) {
    positives.push({ finding: "Crawlability is excellent", detail: "Pages load fast and return healthy status codes." });
  }
  if (robotsHealthy) {
    positives.push({ finding: "Robots configuration is healthy", detail: "Key AI crawlers (GPTBot, ClaudeBot, PerplexityBot) are allowed." });
  }
  if ((dimensionScores.structure ?? 0) >= 70) {
    positives.push({ finding: "Strong heading hierarchy", detail: "Pages use clear H1/H2 structure AI can parse." });
  }
  if (llmsDetected) {
    positives.push({ finding: "llms.txt is live", detail: "Your site already publishes an llms.txt file." });
  }
  if ((dimensionScores.freshness ?? 0) >= 70) {
    positives.push({ finding: "Content is fresh", detail: "Recent dates and update markers found." });
  }
  return positives;
}

function buildExecutiveSummary(
  healthScore: number | null,
  dimensionScores: Partial<Record<DimensionKey, number>>,
  issues: AuditIssue[],
  positives: PositiveFinding[],
  llmsDetected: boolean
): ExecutiveSummary {
  const needs: string[] = [];
  if (!llmsDetected) needs.push("Missing llms.txt");
  const weakDims = (Object.entries(dimensionScores) as Array<[DimensionKey, number]>)
    .filter(([, score]) => score < 50)
    .sort((a, b) => a[1] - b[1]);
  for (const [dim] of weakDims.slice(0, 3)) {
    needs.push(
      dim === "entity"
        ? "Weak entity coverage"
        : dim === "freshness"
          ? "Content freshness is declining"
          : `Weak ${dim}`
    );
  }
  const criticalCount = issues.filter((i) => i.priority === "critical").length;
  const highCount = issues.filter((i) => i.priority === "high").length;
  const topRiskIssues = [...new Set(issues.slice(0, 3).map((i) => i.issue))];

  return {
    healthScore,
    strengths: positives.slice(0, 3).map((p) => p.finding),
    needsAttention: needs.slice(0, 3),
    criticalCount,
    highCount,
    topWins: positives.slice(0, 3).map((p) => p.finding),
    topRisks: topRiskIssues,
  };
}

async function loadOwnedCitedUrls(
  supabase: SupabaseClient,
  workspaceId: string
): Promise<string[]> {
  const { data: latestScan } = await supabase
    .from("scans")
    .select("id")
    .eq("workspace_id", workspaceId)
    .eq("status", "completed")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!latestScan?.id) return [];

  const { data } = await supabase
    .from("scan_citations")
    .select("domain, url_path, citation_count")
    .eq("scan_id", latestScan.id)
    .eq("is_owned", true)
    .order("citation_count", { ascending: false });

  return (data ?? []).map((row) => `https://${row.domain}${row.url_path ?? "/"}`);
}

export async function runGeoAudit(workspaceId: string): Promise<AuditResult> {
  const supabase = getSupabaseAdmin();
  if (!supabase) throw new Error("Supabase service is not configured");


  const { data: brandProfile } = await supabase
    .from("brand_profiles")
    .select("brand_name, website_url, description, brand_aliases, domain_variations")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  const brandName = String(brandProfile?.brand_name ?? "").trim();
  const websiteUrl = String(brandProfile?.website_url ?? "").trim();
  if (!brandName || !websiteUrl) throw new Error("Brand not configured");
  const aliases = Array.isArray(brandProfile?.brand_aliases)
    ? brandProfile.brand_aliases.filter((a): a is string => typeof a === "string")
    : [];
  const description = String(brandProfile?.description ?? "").trim();

  let ownedDomain = "";
  try {
    ownedDomain = new URL(websiteUrl).hostname.replace(/^www\./, "");
  } catch {
    // keep empty
  }
  const ownedDomains = [ownedDomain].filter(Boolean);

  // Robots + llms.txt detection (site-level, one fetch each).
  let robotsTxt: string | null = null;
  try {
    const origin = new URL(websiteUrl).origin;
    const robotsResult = await fetchRaw(`${origin}/robots.txt`, siteFetchPolicy(websiteUrl));
    if (!("error" in robotsResult) && robotsResult.status === 200) {
      robotsTxt = robotsResult.body;
    }
  } catch {
    robotsTxt = null;
  }
  const robotsMatrix = checkAiBots(robotsTxt);
  const botsStatus = keyBotsStatus(robotsMatrix);
  // Public-site access is resolved before any content read. robots.txt itself is
  // fetched above only to report the AI-bot matrix.
  const access = await getSiteAccess(websiteUrl);
  if (!access.allowed) throw new Error(access.reason ?? "robots_blocked");
  const policy = siteFetchPolicy(websiteUrl, access);
  const llmsDetection = await detectLlmsTxt(websiteUrl, access);

  // URL discovery + crawl.
  const ownedCitedUrls = await loadOwnedCitedUrls(supabase, workspaceId);
  // Grounding V1: pages matched to pending recommendations are audited first.
  let matchedUrls: string[] = [];
  try {
    const { data: inventory } = await supabase
      .from("site_inventories")
      .select("matched_urls")
      .eq("workspace_id", workspaceId)
      .maybeSingle();
    if (Array.isArray(inventory?.matched_urls)) {
      matchedUrls = inventory.matched_urls.filter((u): u is string => typeof u === "string");
    }
  } catch {
    // table missing pre-migration, keep the cited-first order
  }
  // Public pages, no ownership step: robots.txt decides (ClerAEOBot). 4 at a time
  // keeps the 30-page audit inside the route's 60 s.
  const targets = (await discoverUrls(websiteUrl, ownedCitedUrls, matchedUrls, access)).filter((t) => access.allowsPath(t.url));
  const crawled = await crawlWithConcurrency(
    targets.map((t) => t.url),
    4,
    policy
  );

  const now = new Date();
  const pages: PageAuditResult[] = crawled.map((page, index) => {
    const isCited = targets[index]?.isCited ?? false;
    if (page.error && page.status === null) {
      return {
        url: page.url,
        isCited,
        httpStatus: null,
        fetchError: page.error,
        title: "",
        metaDescription: "",
        wordCount: 0,
        dimensions: {},
        bulkScore: null,
        fullScore: null,
        entity: null,
      };
    }
    const dimensions = {
      crawlability: scoreCrawlability(page, botsStatus),
      schema: scoreSchema(page),
      structure: scoreStructure(page),
      authority: scoreAuthority(page),
      freshness: scoreFreshness(page, now),
    };
    return {
      url: page.url,
      isCited,
      httpStatus: page.status,
      fetchError: page.error,
      title: page.title,
      metaDescription: page.metaDescription,
      wordCount: page.wordCount,
      dimensions,
      bulkScore: bulkScore(dimensions),
      fullScore: null,
      entity: null,
    };
  });

  // Entity checks: cited first, then lowest bulk scores. Cap 10, concurrency 2.
  const entityCandidates = pages
    .filter((p) => !p.fetchError && p.wordCount >= 50)
    .sort(
      (a, b) =>
        Number(b.isCited) - Number(a.isCited) ||
        (a.bulkScore ?? 100) - (b.bulkScore ?? 100)
    )
    .slice(0, ENTITY_CHECK_CAP);

  let entityIndex = 0;
  async function entityWorker() {
    while (entityIndex < entityCandidates.length) {
      const page = entityCandidates[entityIndex++];
      const crawledPage = crawled.find((c) => c.url === page.url);
      if (!crawledPage) continue;
      const entity = await checkEntity(crawledPage, brandName, aliases);
      if (entity) {
        page.entity = entity;
        page.fullScore = fullScore(page.dimensions, entity.score);
      }
    }
  }
  await Promise.all([entityWorker(), entityWorker()]);

  // Cannibalization.
  const samples = await loadVisibilitySamples({ workspaceId, windowDays: 30 });
  const citationPairs = detectCitationOverlap(samples, ownedDomains);
  const contentPairs = await detectContentOverlap(crawled);
  let dismissed: Array<{ urlA: string; urlB: string }> = [];
  try {
    const { data } = await supabase
      .from("geo_cannibalization_dismissals")
      .select("url_a, url_b")
      .eq("workspace_id", workspaceId);
    dismissed = (data ?? []).map((row) => ({
      urlA: String(row.url_a),
      urlB: String(row.url_b),
    }));
  } catch {
    // table missing pre-migration, no dismissals
  }
  const cannibalization = mergeAndFilterPairs(citationPairs, contentPairs, dismissed);

  // Aggregates.
  const scannedPages = pages.filter((p) => !p.fetchError || p.httpStatus !== null);
  const okPages = pages.filter((p) => p.bulkScore !== null);
  const dimensionScores: Partial<Record<DimensionKey, number>> = {};
  for (const dim of ["crawlability", "schema", "structure", "authority", "freshness"] as DimensionKey[]) {
    const values = okPages
      .map((p) => p.dimensions[dim]?.score)
      .filter((v): v is number => typeof v === "number");
    if (values.length > 0) {
      dimensionScores[dim] = Math.round(
        values.reduce((a, b) => a + b, 0) / values.length
      );
    }
  }
  const entityScores = pages
    .map((p) => p.entity?.score)
    .filter((v): v is number => typeof v === "number");
  if (entityScores.length > 0) {
    dimensionScores.entity = Math.round(
      entityScores.reduce((a, b) => a + b, 0) / entityScores.length
    );
  }

  // Health score: weighted page scores, cited pages ×2.
  let weightTotal = 0;
  let weightedSum = 0;
  for (const page of okPages) {
    const score = page.fullScore ?? page.bulkScore ?? 0;
    const weight = page.isCited ? 2 : 1;
    weightedSum += score * weight;
    weightTotal += weight;
  }
  const healthScore =
    weightTotal > 0 ? Math.round((weightedSum / weightTotal) * 10) / 10 : null;

  const scoreDrivers = (Object.entries(dimensionScores) as Array<[DimensionKey, number]>)
    .map(([dimension, score]) => ({
      dimension,
      deduction: -Math.round(DIMENSION_WEIGHTS[dimension] * (100 - score)),
    }))
    .filter((d) => d.deduction < 0)
    .sort((a, b) => a.deduction - b.deduction);

  const issues = buildIssues(pages);
  const robotsHealthy = botsStatus === "allowed";
  const positives = buildPositives(dimensionScores, robotsHealthy, llmsDetection.detected);
  const executiveSummary = buildExecutiveSummary(
    healthScore,
    dimensionScores,
    issues,
    positives,
    llmsDetection.detected
  );

  const llmsGenerated = generateLlmsTxt(pages, brandName, description);

  // Crawl stats + confidence.
  const pagesFailed = pages.filter((p) => p.fetchError && p.httpStatus === null).length;
  const timeouts = crawled.filter((c) => c.error === "timeout").length;
  const elapsed = crawled.filter((c) => c.elapsedMs > 0).map((c) => c.elapsedMs);
  const averageResponseMs =
    elapsed.length > 0
      ? Math.round(elapsed.reduce((a, b) => a + b, 0) / elapsed.length)
      : null;
  const eligibleEntityPages = Math.min(
    ENTITY_CHECK_CAP,
    pages.filter((p) => !p.fetchError && p.wordCount >= 50).length || 1
  );
  const auditConfidence = Math.round(
    50 * (targets.length > 0 ? okPages.length / targets.length : 0) +
      25 * (entityScores.length / eligibleEntityPages) +
      25 * (robotsTxt !== null || robotsMatrix.length > 0 ? 1 : 0)
  );

  const result: AuditResult = {
    healthScore,
    auditConfidence,
    auditDate: now.toISOString(),
    dimensionScores,
    scoreDrivers,
    executiveSummary,
    positives,
    issues,
    pages,
    robotsMatrix,
    llmsTxt: {
      detected: llmsDetection.detected,
      detectedAt: llmsDetection.detectedAt,
      generated: llmsGenerated,
      generatedAt: now.toISOString(),
    },
    cannibalization,
    crawlStats: {
      pagesAttempted: targets.length,
      pagesScanned: okPages.length,
      pagesFailed,
      timeouts,
      averageResponseMs,
    },
    entityCheckedCount: entityScores.length,
    robotsEvaluated: robotsMatrix.length,
    persisted: false,
    warning: null,
  };

  // Persist (graceful degrade if migration unapplied).
  try {
    const { data: auditRow, error: auditError } = await supabase
      .from("geo_audits")
      .insert({
        workspace_id: workspaceId,
        status: "complete",
        health_score: healthScore,
        audit_confidence: auditConfidence,
        dimension_scores: dimensionScores,
        pages_attempted: targets.length,
        pages_scanned: okPages.length,
        pages_failed: pagesFailed,
        timeouts,
        avg_response_ms: averageResponseMs,
        entity_checked_count: entityScores.length,
        robots_matrix: robotsMatrix,
        llms_txt_detected: llmsDetection.detected,
        llms_txt_detected_at: llmsDetection.detectedAt,
        llms_txt: llmsGenerated,
        llms_txt_generated_at: now.toISOString(),
        cannibalization,
        positives,
        issues,
      })
      .select("id")
      .single();
    if (auditError || !auditRow) throw auditError ?? new Error("insert failed");

    await supabase.from("geo_audit_pages").insert(
      pages.map((page) => ({
        audit_id: auditRow.id,
        workspace_id: workspaceId,
        url: page.url,
        is_cited: page.isCited,
        http_status: page.httpStatus,
        fetch_error: page.fetchError,
        title: page.title,
        meta_description: page.metaDescription,
        word_count: page.wordCount,
        bulk_score: page.bulkScore,
        full_score: page.fullScore,
        dimension_scores: Object.fromEntries(
          Object.entries(page.dimensions).map(([k, v]) => [k, v?.score ?? null])
        ),
        failed_checks: issues
          .filter((i) => i.url === page.url)
          .map((i) => ({ id: i.ruleId, dimension: i.dimension, severity: i.severity, fix: i.recommendation })),
        entity_score: page.entity?.score ?? null,
        entity_confidence: page.entity?.confidence ?? null,
        entity_finding: page.entity?.finding ?? null,
        entity_fix: page.entity?.fix ?? null,
        entity_evidence: page.entity?.evidence ?? null,
      }))
    );
    result.persisted = true;
  } catch {
    result.warning =
      "Results not saved, apply the latest database migration to persist audits.";
  }

  return result;
}
