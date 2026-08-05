export type Sentiment = "positive" | "neutral" | "mixed" | "negative";

export interface CompetitorDetail {
  name: string;
  position: number | null;
  sentiment: Sentiment;
}

export interface PromptResult {
  prompt: string;
  topic: string;
  mentioned: boolean;
  position: number | null;
  sentiment: Sentiment;
  competitors: string[];
  /** Per-competitor rank + tone within this answer (B1; new scans only). */
  competitorDetails?: CompetitorDetail[];
  answerSummary: string;
  evidence: string;
  citedUrls?: string[];
}

export interface ScoreBreakdown {
  mentionRate: number;
  mentionPoints: number;
  avgPosition: number | null;
  positionPoints: number;
  positionQuality?: number;
  sentimentLabel: string;
  sentimentPoints: number;
  coveragePoints: number;
  llmCoverage?: number;
  totalScore: number;
  scoreVersion?: string;
}

export type ConfidenceTier = "low" | "medium" | "high";

export interface VisibilityConfidence {
  tier: ConfidenceTier;
  margin: number | null;
  message: string | null;
}

export interface VisibilityDelta {
  value: number | null;
  label: "up" | "down" | "flat";
}

export interface PlatformScanResult {
  platform: "chatgpt" | "claude" | "perplexity" | "gemini" | "copilot";
  model: string;
  promptCount: number;
  score: number;
  breakdown: ScoreBreakdown;
  mentionRate: number;
  avgPosition: number | null;
  sentiment: string;
  topCompetitors: { name: string; count: number }[];
  missingTopics: string[];
  whyThisScore: string[];
  promptResults: PromptResult[];
}

export interface ScanResult {
  brandName: string;
  category: string;
  model: string;
  promptCount: number;
  score: number;
  breakdown: ScoreBreakdown;
  mentionRate: number;
  avgPosition: number | null;
  sentiment: string;
  topCompetitors: { name: string; count: number }[];
  missingTopics: string[];
  whyThisScore: string[];
  promptResults: PromptResult[];
  platformResults: PlatformScanResult[];
  disclaimer: string;
}

export interface ScanRequestBody {
  brandInput: string;
  brandName?: string;
  category: string;
}

export interface OnboardingCompetitorInput {
  companyName: string;
  websiteUrl: string;
}

export interface OnboardingSocialInput {
  platform: "linkedin" | "x" | "instagram" | "youtube" | "other";
  profileUrl: string;
}

export interface OnboardingPromptInput {
  topic: string;
  text: string;
}

export interface OnboardingInput {
  workspaceName: string;
  brandName: string;
  websiteUrl: string;
  primaryIndustry: string;
  goal?: string;
  description?: string;
  brandAliases?: string[];
  includeSubdomains?: boolean;
  domainVariations?: string[];
  subdomainUrl?: string;
  socials: OnboardingSocialInput[];
  competitors: OnboardingCompetitorInput[];
  prompts: OnboardingPromptInput[];
}

export interface DashboardTrendPoint {
  date: string;
  label: string;
  score: number;
}

export interface DashboardRankingRow {
  rank: number;
  name: string;
  initials: string;
  color: string;
  mentions: number;
  position: number;
  change: number;
  visibility: number;
  sov?: number | null;
  isYou?: boolean;
  /** True until requiredDays of data exist — value shown, flagged as early. */
  insufficientData?: boolean;
  dataDays?: number;
  requiredDays?: number;
}

export interface DashboardTopicRow {
  id: string;
  name: string;
  prompts: number;
  score: number;
  needsAttention: boolean;
}

export interface DashboardCitationRow {
  id: string;
  domain: string;
  path: string;
  url: string;
  owned: boolean;
  platforms: string[];
  count: number;
}

export interface DashboardPromptAnalysisRow {
  id: string;
  platform: string;
  prompt: string;
  topic: string;
  score: number;
  mentioned: boolean;
  position: number | null;
  sentiment: Sentiment;
  answerSummary: string;
  evidence: string;
  competitors: string[];
}

export interface DashboardPlatformScore {
  score?: number | null;
  mentionRate: number;
  avgPosition: number | null;
  promptCount: number;
  delta: number;
  hasData?: boolean;
}

export interface DashboardMatrixBrandRow {
  name: string;
  initials: string;
  color: string;
  isYou?: boolean;
}

export interface DashboardRadarAxis {
  key: string;
  label: string;
  description: string;
}

export interface DashboardRadarSeries {
  name: string;
  initials: string;
  color: string;
  isYou?: boolean;
  values: Array<number | null>;
}

export interface DashboardRadar {
  axes: DashboardRadarAxis[];
  series: DashboardRadarSeries[];
}

export interface DashboardPayload {
  workspaceSlug: string;
  brandName: string;
  score: number;
  scoreDisplay: number | null;
  confidence: VisibilityConfidence;
  scoreVersion: string;
  delta: number;
  deltaDisplay: VisibilityDelta;
  trend: DashboardTrendPoint[];
  matrixReady: boolean;
  ranking: DashboardRankingRow[];
  matrix: {
    platforms: string[];
    brands: DashboardMatrixBrandRow[];
    values: Array<Array<number | null>>;
  };
  topics: DashboardTopicRow[];
  citations: DashboardCitationRow[];
  promptAnalysis: DashboardPromptAnalysisRow[];
  radar: DashboardRadar;
  activePlatforms: string[];
  platformScores: Record<string, DashboardPlatformScore>;
  lastScanAt: string | null;
  scanCount: number;
  /** The displayed score's actual components (0-100 each) and weights —
      the breakdown strip must explain the number shown, not an older one. */
  scoreBreakdown: {
    mentionRate: number;
    positionQuality: number;
    llmCoverage: number;
    weights: { mention: number; position: number; coverage: number };
  } | null;
}
