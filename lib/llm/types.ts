import type { PlatformScanResult, ScoreBreakdown, PromptResult } from "@/lib/types";

export type { PlatformScanResult };

export type ScanPlatformId =
  | "chatgpt"
  | "claude"
  | "perplexity"
  | "gemini"
  | "copilot";

export interface AnalysisJson {
  mentioned?: boolean;
  position?: number | null;
  sentiment?: string;
  competitors?: string[];
  answer_summary?: string;
  evidence?: string;
  cited_urls?: string[];
}
