import { inferBrandFromInput } from "./brand";
import { PLAN_PROMPT_QUOTA } from "./plan";
import { runMultiPlatformScan } from "./llm/run-platform-scan";
import { buildDiscoveryPrompts, type DiscoveryPrompt } from "./prompts";
import { getActivePlatformLabels, getEnabledScanPlatforms } from "./platforms";
import type { PromptResult, ScanRequestBody, ScanResult } from "./types";
import {
  aggregateCompetitors,
  buildWhyThisScore,
  computeScoreAcrossPlatforms,
} from "./scoring";
import { buildAliasList } from "./visibility/parser";
import { activeScoreVersion } from "./visibility/config";

function buildDisclaimer(platformLabels: string[]): string {
  const joined =
    platformLabels.length === 1
      ? platformLabels[0]
      : `${platformLabels.slice(0, -1).join(", ")} and ${platformLabels.at(-1)}`;
  return `Estimated AI visibility scan using ${joined}. Results vary by prompt and are not guaranteed search rankings.`;
}

export async function executeScan(body: ScanRequestBody): Promise<ScanResult> {
  const brandInput = body.brandInput?.trim() ?? "";
  const category = body.category?.trim() ?? "";

  if (!brandInput) throw new Error("Brand or website is required");
  if (!category) throw new Error("Category or market is required");

  const brandName =
    body.brandName?.trim() || inferBrandFromInput(brandInput);
  if (!brandName) throw new Error("Could not determine brand name");

  const prompts = buildDiscoveryPrompts(category, brandName);
  return executeScanWithPrompts({
    brandInput,
    brandName,
    category,
    prompts,
  });
}

export async function executeScanWithPrompts(input: {
  brandInput: string;
  brandName: string;
  category: string;
  prompts: DiscoveryPrompt[];
  brandAliases?: string[];
  onResult?: (platform: string, result: PromptResult) => void;
}): Promise<ScanResult> {
  const brandInput = input.brandInput.trim();
  const category = input.category.trim();
  const brandName = input.brandName.trim();
  const prompts = input.prompts;

  if (!brandInput) throw new Error("Brand or website is required");
  if (!category) throw new Error("Category or market is required");
  if (!brandName) throw new Error("Could not determine brand name");
  if (prompts.length === 0) throw new Error("At least one prompt is required");

  // Hard safety cap = highest plan quota; callers slice to the workspace's own quota.
  const cappedPrompts = prompts.slice(0, PLAN_PROMPT_QUOTA.pro);
  const platforms = getEnabledScanPlatforms();
  const platformResults = await runMultiPlatformScan({
    platforms,
    brandName,
    category,
    prompts: cappedPrompts,
    onResult: input.onResult,
  });

  const aliases = buildAliasList(brandName, input.brandAliases ?? []);
  const sampledAt = new Date().toISOString();
  const breakdown = computeScoreAcrossPlatforms(
    platformResults.map((row) => ({
      platform: row.platform,
      promptResults: row.promptResults,
    })),
    aliases,
    sampledAt
  );
  breakdown.scoreVersion = activeScoreVersion();

  const allPromptResults = platformResults.flatMap((row) => row.promptResults);
  const topCompetitors = aggregateCompetitors(allPromptResults, brandName);
  const missingTopics = allPromptResults
    .filter((row) => !row.mentioned)
    .map((row) => row.topic);

  const model = platformResults.map((row) => row.model).join(", ");

  return {
    brandName,
    category,
    model,
    promptCount: cappedPrompts.length,
    score: breakdown.totalScore,
    breakdown,
    mentionRate: breakdown.mentionRate,
    avgPosition: breakdown.avgPosition,
    sentiment: breakdown.sentimentLabel,
    topCompetitors,
    missingTopics,
    whyThisScore: buildWhyThisScore(breakdown),
    promptResults: allPromptResults,
    platformResults,
    disclaimer: buildDisclaimer(getActivePlatformLabels()),
  };
}
