import type { PromptResult } from "../types";
import type { TrackedPlatformId } from "./constants";
import { parseBrandMention } from "./parser";
import type { VisibilitySampleInput } from "./types";

// Legacy read bridge; no writer exists. The primed generation path that once
// produced PromptResult rows was deleted with the v3 pipeline; this adapter
// only re-reads historical scan_prompt_results rows so old dashboards can
// still aggregate them. Nothing may call it with a freshly generated answer.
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
