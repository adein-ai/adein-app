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
  disclaimer: string;
}

export interface ScanRequestBody {
  brandInput: string;
  brandName?: string;
  category: string;
}
