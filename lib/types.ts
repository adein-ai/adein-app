export type Sentiment = "positive" | "neutral" | "mixed" | "negative";

export interface PromptResult {
  prompt: string;
  topic: string;
  mentioned: boolean;
  position: number | null;
  sentiment: Sentiment;
  competitors: string[];
  answerSummary: string;
  evidence: string;
  citedUrls?: string[];
}

export interface ScoreBreakdown {
  mentionRate: number;
  mentionPoints: number;
  avgPosition: number | null;
  positionPoints: number;
  sentimentLabel: string;
  sentimentPoints: number;
  coveragePoints: number;
  totalScore: number;
}

export interface PlatformScanResult {
  platform: "chatgpt" | "claude";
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

export interface OnboardingInput {
  workspaceName: string;
  brandName: string;
  websiteUrl: string;
  primaryIndustry: string;
  subdomainUrl?: string;
  socials: OnboardingSocialInput[];
  competitors: OnboardingCompetitorInput[];
  prompts: string[];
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
  isYou?: boolean;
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
  score: number;
  mentionRate: number;
  avgPosition: number | null;
  promptCount: number;
  delta: number;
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
  delta: number;
  trend: DashboardTrendPoint[];
  ranking: DashboardRankingRow[];
  matrix: {
    platforms: string[];
    brands: DashboardMatrixBrandRow[];
    values: number[][];
  };
  topics: DashboardTopicRow[];
  citations: DashboardCitationRow[];
  promptAnalysis: DashboardPromptAnalysisRow[];
  radar: DashboardRadar;
  activePlatforms: string[];
  platformScores: Record<string, DashboardPlatformScore>;
  lastScanAt: string | null;
  scanCount: number;
}
