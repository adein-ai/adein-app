import type { PromptResult } from "../types";
import type { TrackedPlatformId } from "./constants";
import { parseBrandMention } from "./parser";
import type { VisibilitySampleInput } from "./types";

export function promptResultToSample(
  result: PromptResult,
  platform: TrackedPlatformId | string,
  sampledAt: string,
  aliases: string[] = []
): VisibilitySampleInput {
  const responseText = `${result.answerSummary} ${result.evidence}`.trim();
  const parsed = parseBrandMention(
    responseText,
    aliases,
    result.citedUrls ?? [],
    result.mentioned,
    result.position,
    result.competitors ?? []
  );

  return {
    platform,
    topic: result.topic.trim() || "General",
    prompt: result.prompt,
    brandMentioned: parsed.mentioned,
    position: parsed.position,
    indeterminate: parsed.indeterminate,
    sampledAt,
    citedUrls: result.citedUrls ?? [],
    competitorNames: result.competitors,
  };
}

export function promptResultsToSamples(
  results: PromptResult[],
  platform: TrackedPlatformId | string,
  sampledAt: string,
  aliases: string[] = []
): VisibilitySampleInput[] {
  return results.map((result) =>
    promptResultToSample(result, platform, sampledAt, aliases)
  );
}

export function mergePlatformSamples(
  platformResults: Array<{
    platform: string;
    promptResults: PromptResult[];
  }>,
  sampledAt: string,
  aliases: string[] = []
): VisibilitySampleInput[] {
  return platformResults.flatMap((row) =>
    promptResultsToSamples(row.promptResults, row.platform, sampledAt, aliases)
  );
}
