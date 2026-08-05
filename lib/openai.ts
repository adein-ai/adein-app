import {
  MAX_TOKENS_PER_PROMPT,
  OPENAI_CONCURRENCY,
  OPENAI_MAX_RETRIES,
  OPENAI_MODEL,
} from "@/lib/config";
import type { DiscoveryPrompt } from "@/lib/prompts";
import type { PromptResult } from "@/lib/types";
import {
  buildVisibilitySystemPrompt,
  parseAnalysisJson,
  runWithConcurrency,
} from "@/lib/llm/analysis";
import { LlmRequestError } from "@/lib/llm/errors";
import { SCAN_PLATFORM_LABELS } from "@/lib/platforms";

interface OpenAIErrorJson {
  error?: {
    message?: string;
    type?: string;
    code?: string;
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildOpenAIRequestError(
  status: number,
  body: string,
  retryAfterHeader: string | null
): LlmRequestError {
  let parsed: OpenAIErrorJson = {};
  try {
    parsed = JSON.parse(body) as OpenAIErrorJson;
  } catch {
    // keep defaults
  }

  const code = parsed.error?.code ?? "";
  const apiMessage = parsed.error?.message?.trim() ?? "";

  if (status === 401) {
    return new LlmRequestError(
      "OpenAI",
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
    return new LlmRequestError(
      "OpenAI",
      "OpenAI billing quota exceeded. Add credits or a payment method at platform.openai.com/account/billing, then retry.",
      status === 402 ? status : 402,
      code || "insufficient_quota",
      false
    );
  }

  if (status === 429 && code === "rate_limit_exceeded") {
    return new LlmRequestError(
      "OpenAI",
      "OpenAI rate limit hit. Wait a moment and try again.",
      status,
      code,
      true
    );
  }

  if (status === 429) {
    return new LlmRequestError(
      "OpenAI",
      apiMessage ||
        "OpenAI rate limit or quota exceeded. Check billing and usage at platform.openai.com",
      status,
      code || "rate_limit",
      false
    );
  }

  return new LlmRequestError(
    "OpenAI",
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
  const system = buildVisibilitySystemPrompt(
    SCAN_PLATFORM_LABELS.chatgpt,
    brandName,
    category
  );

  let lastError: LlmRequestError | null = null;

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

    return parseAnalysisJson(content, item);
  }

  throw lastError ?? new Error("OpenAI request failed");
}

export async function runVisibilityScan(
  apiKey: string,
  brandName: string,
  category: string,
  prompts: DiscoveryPrompt[],
  onResult?: (result: PromptResult) => void
): Promise<PromptResult[]> {
  return runWithConcurrency(prompts, OPENAI_CONCURRENCY, async (item) => {
    const result = await analyzePrompt(apiKey, brandName, category, item);
    // Progress reporting must never break the scan.
    try {
      onResult?.(result);
    } catch {
      // ignore
    }
    return result;
  });
}

export { LlmRequestError as OpenAIRequestError };
