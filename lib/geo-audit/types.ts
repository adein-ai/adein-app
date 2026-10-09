export type Severity = "high" | "medium" | "low";
export type Priority = "critical" | "high" | "medium" | "low";
export type Effort = "5 min" | "15 min" | "1 hour" | "Developer";
export type EstimatedImpact = "Very High" | "High" | "Medium" | "Low";

export type DimensionKey =
  | "crawlability"
  | "schema"
  | "structure"
  | "authority"
  | "freshness"
  | "entity";

export interface CrawledPage {
  url: string;
  html: string | null;
  text: string;
  status: number | null;
  headers: Record<string, string>;
  elapsedMs: number;
  error: "timeout" | "blocked" | "fetch_error" | "unsupported" | null;
  title: string;
  metaDescription: string;
  wordCount: number;
  /** URL after same-site redirects (absent when the fetch failed). */
  finalUrl?: string;
}

export interface DimensionCheck {
  id: string;
  passed: boolean;
  points: number;
  max: number;
}

export interface DimensionResult {
  score: number;
  checks: DimensionCheck[];
}

export interface AuditIssue {
  issue: string;
  ruleId: string;
  dimension: DimensionKey;
  severity: Severity;
  priority: Priority;
  effort: Effort;
  estimatedImpact: EstimatedImpact;
  recommendation: string;
  evidence: string;
  whyThisMatters: string;
  url: string;
  isCited: boolean;
}

export interface PositiveFinding {
  finding: string;
  detail: string;
}

export interface PageAuditResult {
  url: string;
  isCited: boolean;
  httpStatus: number | null;
  fetchError: string | null;
  title: string;
  metaDescription: string;
  wordCount: number;
  dimensions: Partial<Record<DimensionKey, DimensionResult>>;
  bulkScore: number | null;
  fullScore: number | null;
  entity: EntityCheckResult | null;
}

export interface EntityCheckResult {
  score: number;
  confidence: number;
  finding: string;
  fix: string;
  evidence: string;
}

export type BotType = "training" | "search" | "userQuery";

export interface BotMatrixRow {
  bot: string;
  type: BotType;
  status: "allowed" | "blocked" | "partial";
  matchedGroup: string;
  matchedRule: string;
  reason: string;
}

export interface CannibalPair {
  urlA: string;
  urlB: string;
  trigger: "citation" | "similarity";
  similarity?: number;
  prompt?: string;
  options: Array<"consolidate" | "differentiate" | "dismiss">;
}

export interface ExecutiveSummary {
  healthScore: number | null;
  strengths: string[];
  needsAttention: string[];
  criticalCount: number;
  highCount: number;
  topWins: string[];
  topRisks: string[];
}

export interface AuditResult {
  healthScore: number | null;
  auditConfidence: number;
  auditDate: string;
  dimensionScores: Partial<Record<DimensionKey, number>>;
  scoreDrivers: Array<{ dimension: DimensionKey; deduction: number }>;
  executiveSummary: ExecutiveSummary;
  positives: PositiveFinding[];
  issues: AuditIssue[];
  /** True when restored from storage without the persisted issue list. */
  issuesOmitted?: boolean;
  pages: PageAuditResult[];
  robotsMatrix: BotMatrixRow[];
  llmsTxt: {
    detected: boolean;
    detectedAt: string | null;
    generated: string;
    generatedAt: string;
  };
  cannibalization: CannibalPair[];
  crawlStats: {
    pagesAttempted: number;
    pagesScanned: number;
    pagesFailed: number;
    timeouts: number;
    averageResponseMs: number | null;
  };
  entityCheckedCount: number;
  robotsEvaluated: number;
  persisted: boolean;
  warning: string | null;
}
