import { getAnthropicApiKey, getOpenAIApiKey } from "@/lib/config";
import type { DiscoveryPrompt } from "@/lib/prompts";
import { runAnthropicVisibilityScan } from "@/lib/anthropic";
import { runVisibilityScan } from "@/lib/openai";
import type { PlatformScanResult } from "@/lib/types";
import type { ScanPlatformId } from "@/lib/llm/types";
import {
  aggregateCompetitors,
  buildWhyThisScore,
  computeScore,
} from "@/lib/scoring";
import {
  ANTHROPIC_MODEL,
  OPENAI_MODEL,
} from "@/lib/config";

async function runPlatformPrompts(
  platform: ScanPlatformId,
  brandName: string,
  category: string,
  prompts: DiscoveryPrompt[]
): Promise<PlatformScanResult> {
  const promptResults =
    platform === "chatgpt"
      ? await runVisibilityScan(
          getOpenAIApiKey(),
          brandName,
          category,
          prompts
        )
      : await runAnthropicVisibilityScan(
          getAnthropicApiKey(),
          brandName,
          category,
          prompts
        );

  const breakdown = computeScore(promptResults);
  const topCompetitors = aggregateCompetitors(promptResults, brandName);
  const missingTopics = promptResults
    .filter((row) => !row.mentioned)
    .map((row) => row.topic);

  return {
    platform,
    model: platform === "chatgpt" ? OPENAI_MODEL : ANTHROPIC_MODEL,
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
}): Promise<PlatformScanResult[]> {
  const results: PlatformScanResult[] = [];

  for (const platform of input.platforms) {
    results.push(
      await runPlatformPrompts(
        platform,
        input.brandName,
        input.category,
        input.prompts
      )
    );
  }

  return results;
}
