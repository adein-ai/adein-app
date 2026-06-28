import {
  MAX_TOKENS_PER_PROMPT,
  OPENAI_CONCURRENCY,
  OPENAI_MAX_RETRIES,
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
  cited_urls?: string[];
}

interface OpenAIErrorJson {
  error?: {
    message?: string;
    type?: string;
    code?: string;
  };
}

const VALID_SENTIMENTS = new Set<Sentiment>([
  "positive",
  "neutral",
  "mixed",
  "negative",
]);

export class OpenAIRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryable: boolean;

  constructor(message: string, status: number, code: string, retryable: boolean) {
    super(message);
    this.name = "OpenAIRequestError";
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseSentiment(value: string | undefined): Sentiment {
  if (value && VALID_SENTIMENTS.has(value as Sentiment)) {
    return value as Sentiment;
  }
  return "neutral";
}

function buildOpenAIRequestError(
  status: number,
  body: string,
  retryAfterHeader: string | null
): OpenAIRequestError {
  let parsed: OpenAIErrorJson = {};
  try {
    parsed = JSON.parse(body) as OpenAIErrorJson;
  } catch {
    // keep defaults
  }

  const code = parsed.error?.code ?? "";
  const apiMessage = parsed.error?.message?.trim() ?? "";

  if (status === 401) {
    return new OpenAIRequestError(
      "Invalid OpenAI API key. Check OPENAI_API_KEY in .env.local",
      status,
      code || "invalid_api_key",
      false
    );
  }

  if (
    status === 402 ||
    code === "insufficient_quota" ||
    apiMessage.toLowerCase().includes("exceeded your current quota")
  ) {
    return new OpenAIRequestError(
      "OpenAI billing quota exceeded. Add credits or a payment method at platform.openai.com/account/billing, then retry.",
      status === 402 ? status : 402,
      code || "insufficient_quota",
      false
    );
  }

  if (status === 429 && code === "rate_limit_exceeded") {
    return new OpenAIRequestError(
      "OpenAI rate limit hit. Wait a moment and try again.",
      status,
      code,
      true
    );
  }

  if (status === 429) {
    return new OpenAIRequestError(
      apiMessage ||
        "OpenAI rate limit or quota exceeded. Check billing and usage at platform.openai.com",
      status,
      code || "rate_limit",
      false
    );
  }

  return new OpenAIRequestError(
    apiMessage || `OpenAI request failed (${status})`,
    status,
    code || "openai_error",
    false
  );
}

function retryDelayMs(
  attempt: number,
  retryAfterHeader: string | null
): number {
  const retryAfterSeconds = Number.parseInt(retryAfterHeader ?? "", 10);
  if (Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
    return retryAfterSeconds * 1000;
  }
  return Math.min(30_000, 1_000 * 2 ** attempt);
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
evidence (one short sentence on target brand visibility in your answer),
cited_urls (string array of full https URLs referenced in your answer, max 10)`;

  let lastError: OpenAIRequestError | null = null;

  for (let attempt = 0; attempt <= OPENAI_MAX_RETRIES; attempt += 1) {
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
      const error = buildOpenAIRequestError(
        res.status,
        errBody,
        res.headers.get("retry-after")
      );
      lastError = error;
      if (!error.retryable || attempt === OPENAI_MAX_RETRIES) {
        throw error;
      }
      await sleep(retryDelayMs(attempt, res.headers.get("retry-after")));
      continue;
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
      citedUrls,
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

  throw lastError ?? new Error("OpenAI request failed");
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
