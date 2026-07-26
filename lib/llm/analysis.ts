import type { DiscoveryPrompt } from "@/lib/prompts";
import type { PromptResult, Sentiment } from "@/lib/types";
import type { AnalysisJson } from "./types";

const VALID_SENTIMENTS = new Set<Sentiment>([
  "positive",
  "neutral",
  "mixed",
  "negative",
]);

export function buildVisibilitySystemPrompt(
  platformLabel: string,
  brandName: string,
  category: string
): string {
  return `You simulate how ${platformLabel} answers real user discovery questions.
Answer the user's question naturally for the category "${category}".
Mention real brands when appropriate.
Then analyze visibility for the target brand "${brandName}" in your answer.
Return ONLY valid JSON with keys:
answer_summary (2-3 sentences: how you answered the question),
mentioned (boolean), position (number 1-10 or null if not in a ranked list),
sentiment (positive|neutral|mixed|negative),
competitors (array of objects, max 8: {name (brand name), position (its rank 1-10 in your answer or null), sentiment (positive|neutral|negative tone toward that brand)}),
evidence (one short sentence on target brand visibility in your answer),
cited_urls (string array of full https URLs referenced in your answer, max 10)`;
}

export function parseSentiment(value: string | undefined): Sentiment {
  if (value && VALID_SENTIMENTS.has(value as Sentiment)) {
    return value as Sentiment;
  }
  return "neutral";
}

export function parseAnalysisJson(
  content: string,
  item: DiscoveryPrompt
): PromptResult {
  let parsed: AnalysisJson;
  try {
    parsed = JSON.parse(content) as AnalysisJson;
  } catch {
    // Models sometimes wrap the JSON in markdown fences or prose —
    // recover the outermost object before giving up.
    const fenced = content.match(/```(?:json)?\s*([\s\S]*?)```/);
    const candidate = fenced?.[1] ?? content.slice(content.indexOf("{"), content.lastIndexOf("}") + 1);
    try {
      parsed = JSON.parse(candidate) as AnalysisJson;
    } catch {
      throw new Error("Failed to parse LLM JSON response");
    }
  }

  const rawCompetitors = Array.isArray(parsed.competitors) ? parsed.competitors : [];
  const competitors: string[] = [];
  const competitorDetails: NonNullable<PromptResult["competitorDetails"]> = [];
  for (const entry of rawCompetitors) {
    if (typeof entry === "string") {
      competitors.push(entry);
    } else if (entry && typeof entry === "object" && typeof entry.name === "string") {
      competitors.push(entry.name);
      competitorDetails.push({
        name: entry.name,
        position:
          typeof entry.position === "number" && entry.position > 0
            ? entry.position
            : null,
        sentiment: parseSentiment(entry.sentiment),
      });
    }
  }
  const citedUrls = Array.isArray(parsed.cited_urls)
    ? parsed.cited_urls.filter((url): url is string => typeof url === "string")
    : [];

  return {
    prompt: item.prompt,
    topic: item.topic,
    mentioned: Boolean(parsed.mentioned),
    position:
      typeof parsed.position === "number" && parsed.position > 0
        ? parsed.position
        : null,
    sentiment: parseSentiment(parsed.sentiment),
    competitors,
    competitorDetails: competitorDetails.length > 0 ? competitorDetails : undefined,
    citedUrls,
    answerSummary:
      typeof parsed.answer_summary === "string"
        ? parsed.answer_summary.slice(0, 500)
        : "",
    evidence:
      typeof parsed.evidence === "string" ? parsed.evidence.slice(0, 300) : "",
  };
}

export async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let index = 0;

  async function worker() {
    while (index < items.length) {
      const i = index++;
      results[i] = await fn(items[i]);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => worker())
  );
  return results;
}
