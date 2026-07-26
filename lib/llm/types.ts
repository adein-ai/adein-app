import type { PlatformScanResult, ScoreBreakdown, PromptResult } from "@/lib/types";

export type { PlatformScanResult };

export type ScanPlatformId =
  | "chatgpt"
  | "claude"
  | "perplexity"
  | "gemini"
  | "copilot";

export interface AnalysisCompetitorJson {
  name?: string;
  position?: number | null;
  sentiment?: string;
}

export interface AnalysisJson {
  mentioned?: boolean;
  position?: number | null;
  sentiment?: string;
  /** Legacy scans returned plain names; new scans return objects (B1). */
  competitors?: Array<string | AnalysisCompetitorJson>;
  answer_summary?: string;
  evidence?: string;
  cited_urls?: string[];
}
