import { getAnthropicApiKey, getOpenAIApiKey } from "@/lib/config";
import type { DiscoveryPrompt } from "@/lib/prompts";
import { runAnthropicVisibilityScan } from "@/lib/anthropic";
import { runVisibilityScan } from "@/lib/openai";
import type { PlatformScanResult, PromptResult } from "@/lib/types";
import type { ScanPlatformId } from "@/lib/llm/types";
import {
  aggregateCompetitors,
  buildWhyThisScore,
  computeScore,
} from "@/lib/scoring";
import { isScanPlatformConfigured } from "@/lib/platforms";
import { ANTHROPIC_MODEL, OPENAI_MODEL } from "@/lib/config";
import { LlmRequestError } from "@/lib/llm/errors";

async function runPlatformPrompts(
  platform: ScanPlatformId,
  brandName: string,
  category: string,
  prompts: DiscoveryPrompt[],
  onResult?: (platform: ScanPlatformId, result: PromptResult) => void
): Promise<PlatformScanResult> {
  if (!isScanPlatformConfigured(platform)) {
    throw new LlmRequestError(
      platform,
      `${platform} is not configured`,
      503,
      "platform_not_configured",
      false
    );
  }

  const promptResults =
    platform === "chatgpt"
      ? await runVisibilityScan(
          getOpenAIApiKey(),
          brandName,
          category,
          prompts,
          (result) => onResult?.(platform, result)
        )
      : await runAnthropicVisibilityScan(
          getAnthropicApiKey(),
          brandName,
          category,
          prompts,
          (result) => onResult?.(platform, result)
        );

  const sampledAt = new Date().toISOString();
  const breakdown = computeScore(promptResults, platform, sampledAt);
  const topCompetitors = aggregateCompetitors(promptResults, brandName);
  const missingTopics = promptResults
    .filter((row) => !row.mentioned)
    .map((row) => row.topic);

  const model =
    platform === "chatgpt"
      ? OPENAI_MODEL
      : platform === "claude"
        ? ANTHROPIC_MODEL
        : platform;

  return {
    platform,
    model,
    promptCount: promptResults.length,
    score: breakdown.totalScore,
    breakdown,
    mentionRate: breakdown.mentionRate,
    avgPosition: breakdown.avgPosition,
    sentiment: breakdown.sentimentLabel,
    topCompetitors,
    missingTopics,
    whyThisScore: buildWhyThisScore(breakdown),
    promptResults,
  };
}

export async function runMultiPlatformScan(input: {
  platforms: ScanPlatformId[];
  brandName: string;
  category: string;
  prompts: DiscoveryPrompt[];
  onResult?: (platform: ScanPlatformId, result: PromptResult) => void;
}): Promise<PlatformScanResult[]> {
  const results: PlatformScanResult[] = [];

  for (const platform of input.platforms) {
    if (!isScanPlatformConfigured(platform)) continue;
    results.push(
      await runPlatformPrompts(
        platform,
        input.brandName,
        input.category,
        input.prompts,
        input.onResult
      )
    );
  }

  if (results.length === 0) {
    throw new Error("No configured LLM platforms available for scan");
  }

  return results;
}
