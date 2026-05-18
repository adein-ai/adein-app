import { inferBrandFromInput } from "./brand";
import { getOpenAIApiKey, OPENAI_MODEL } from "./config";
import { runVisibilityScan } from "./openai";
import { buildDiscoveryPrompts } from "./prompts";
import {
  aggregateCompetitors,
  buildWhyThisScore,
  computeScore,
} from "./scoring";
import type { ScanRequestBody, ScanResult } from "./types";

const DISCLAIMER =
  "Estimated AI visibility scan using OpenAI only. Results vary by prompt and are not guaranteed search rankings.";

export async function executeScan(body: ScanRequestBody): Promise<ScanResult> {
  const brandInput = body.brandInput?.trim() ?? "";
  const category = body.category?.trim() ?? "";

  if (!brandInput) throw new Error("Brand or website is required");
  if (!category) throw new Error("Category or market is required");

  const brandName =
    body.brandName?.trim() || inferBrandFromInput(brandInput);
  if (!brandName) throw new Error("Could not determine brand name");

  const apiKey = getOpenAIApiKey();
  const prompts = buildDiscoveryPrompts(category, brandName);
  const promptResults = await runVisibilityScan(
    apiKey,
    brandName,
    category,
    prompts
  );

  const breakdown = computeScore(promptResults);
  const topCompetitors = aggregateCompetitors(promptResults, brandName);
  const missingTopics = promptResults
    .filter((r) => !r.mentioned)
    .map((r) => r.topic);

  return {
    brandName,
    category,
    model: OPENAI_MODEL,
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
    disclaimer: DISCLAIMER,
  };
}
