import { inferBrandFromInput } from "./brand";
import { MAX_PROMPTS_PER_SCAN } from "./config";
import { runMultiPlatformScan } from "./llm/run-platform-scan";
import { buildDiscoveryPrompts, type DiscoveryPrompt } from "./prompts";
import { getActivePlatformLabels, getEnabledScanPlatforms } from "./platforms";
import type { ScanRequestBody, ScanResult } from "./types";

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
}): Promise<ScanResult> {
  const brandInput = input.brandInput.trim();
  const category = input.category.trim();
  const brandName = input.brandName.trim();
  const prompts = input.prompts;

  if (!brandInput) throw new Error("Brand or website is required");
  if (!category) throw new Error("Category or market is required");
  if (!brandName) throw new Error("Could not determine brand name");
  if (prompts.length === 0) throw new Error("At least one prompt is required");

  const cappedPrompts = prompts.slice(0, MAX_PROMPTS_PER_SCAN);
  const platforms = getEnabledScanPlatforms();
  const platformResults = await runMultiPlatformScan({
    platforms,
    brandName,
    category,
    prompts: cappedPrompts,
  });

  const primary =
    platformResults.find((row) => row.platform === "chatgpt") ??
    platformResults[0];
  const model = platformResults.map((row) => row.model).join(", ");
  const promptResults = platformResults.flatMap((row) => row.promptResults);

  return {
    brandName,
    category,
    model,
    promptCount: primary.promptCount,
    score: primary.score,
    breakdown: primary.breakdown,
    mentionRate: primary.mentionRate,
    avgPosition: primary.avgPosition,
    sentiment: primary.sentiment,
    topCompetitors: primary.topCompetitors,
    missingTopics: primary.missingTopics,
    whyThisScore: primary.whyThisScore,
    promptResults,
    platformResults,
    disclaimer: buildDisclaimer(getActivePlatformLabels()),
  };
}
