import {
  MAX_TOKENS_PER_PROMPT,
  OPENAI_CONCURRENCY,
  OPENAI_MODEL,
} from "./config";
import type { DiscoveryPrompt } from "./prompts";
import type { PromptResult, Sentiment } from "./types";

interface AnalysisJson {
  mentioned?: boolean;
  position?: number | null;
  sentiment?: string;
  competitors?: string[];
  answer_summary?: string;
  evidence?: string;
}

const VALID_SENTIMENTS = new Set<Sentiment>([
  "positive",
  "neutral",
  "mixed",
  "negative",
]);

function parseSentiment(value: string | undefined): Sentiment {
  if (value && VALID_SENTIMENTS.has(value as Sentiment)) {
    return value as Sentiment;
  }
  return "neutral";
}

async function analyzePrompt(
  apiKey: string,
  brandName: string,
  category: string,
  item: DiscoveryPrompt
): Promise<PromptResult> {
  const system = `You simulate how ChatGPT answers real user discovery questions.
Answer the user's question naturally for the category "${category}".
Mention real brands when appropriate.
Then analyze visibility for the target brand "${brandName}" in your answer.
Return ONLY valid JSON with keys:
answer_summary (2-3 sentences: how you answered the question),
mentioned (boolean), position (number 1-10 or null if not in a ranked list),
sentiment (positive|neutral|mixed|negative), competitors (string array of brand names only, max 8),
evidence (one short sentence on target brand visibility in your answer).`;

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      temperature: 0.3,
      max_tokens: MAX_TOKENS_PER_PROMPT,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: item.prompt },
      ],
    }),
  });

  if (!res.ok) {
    const errBody = await res.text();
    let message = "OpenAI request failed";
    if (res.status === 401) message = "Invalid OpenAI API key";
    else if (res.status === 429) message = "OpenAI rate limit or quota exceeded";
    else if (res.status === 402) message = "OpenAI billing or quota issue";
    throw new Error(`${message} (${res.status})`);
  }

  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content || typeof content !== "string") {
    throw new Error("Empty response from OpenAI");
  }

  let parsed: AnalysisJson;
  try {
    parsed = JSON.parse(content) as AnalysisJson;
  } catch {
    throw new Error("Failed to parse OpenAI JSON response");
  }

  const competitors = Array.isArray(parsed.competitors)
    ? parsed.competitors.filter((c): c is string => typeof c === "string")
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
    answerSummary:
      typeof parsed.answer_summary === "string"
        ? parsed.answer_summary.slice(0, 500)
        : "",
    evidence:
      typeof parsed.evidence === "string"
        ? parsed.evidence.slice(0, 300)
        : "",
  };
}

async function runWithConcurrency<T, R>(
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

export async function runVisibilityScan(
  apiKey: string,
  brandName: string,
  category: string,
  prompts: DiscoveryPrompt[]
): Promise<PromptResult[]> {
  return runWithConcurrency(prompts, OPENAI_CONCURRENCY, (item) =>
    analyzePrompt(apiKey, brandName, category, item)
  );
}
