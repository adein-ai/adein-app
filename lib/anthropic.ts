import {
  ANTHROPIC_CONCURRENCY,
  ANTHROPIC_MAX_RETRIES,
  ANTHROPIC_MODEL,
  MAX_TOKENS_PER_PROMPT,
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

interface AnthropicErrorJson {
  type?: string;
  error?: {
    type?: string;
    message?: string;
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildAnthropicRequestError(
  status: number,
  body: string,
  retryAfterHeader: string | null
): LlmRequestError {
  let parsed: AnthropicErrorJson = {};
  try {
    parsed = JSON.parse(body) as AnthropicErrorJson;
  } catch {
    // keep defaults
  }

  const code = parsed.error?.type ?? parsed.type ?? "";
  const apiMessage = parsed.error?.message?.trim() ?? "";

  if (status === 401) {
    return new LlmRequestError(
      "Anthropic",
      "Invalid Anthropic API key. Check ANTHROPIC_API_KEY in .env.local",
      status,
      code || "authentication_error",
      false
    );
  }

  if (status === 429) {
    return new LlmRequestError(
      "Anthropic",
      apiMessage || "Anthropic rate limit hit. Wait a moment and try again.",
      status,
      code || "rate_limit_error",
      true
    );
  }

  if (status === 529 || code === "overloaded_error") {
    return new LlmRequestError(
      "Anthropic",
      apiMessage || "Anthropic is temporarily overloaded. Try again shortly.",
      status,
      code || "overloaded_error",
      true
    );
  }

  if (status === 404 || code === "not_found_error") {
    const modelHint = apiMessage.includes("model")
      ? apiMessage
      : `model ${ANTHROPIC_MODEL} not found`;
    return new LlmRequestError(
      "Anthropic",
      `${modelHint}. Update ANTHROPIC_MODEL in .env.local (try claude-sonnet-4-6).`,
      status,
      code || "not_found_error",
      false
    );
  }

  return new LlmRequestError(
    "Anthropic",
    apiMessage || `Anthropic request failed (${status})`,
    status,
    code || "anthropic_error",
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
    SCAN_PLATFORM_LABELS.claude,
    brandName,
    category
  );

  let lastError: LlmRequestError | null = null;

  for (let attempt = 0; attempt <= ANTHROPIC_MAX_RETRIES; attempt += 1) {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: ANTHROPIC_MODEL,
        max_tokens: MAX_TOKENS_PER_PROMPT,
        temperature: 0.3,
        system,
        messages: [{ role: "user", content: item.prompt }],
      }),
    });

    if (!res.ok) {
      const errBody = await res.text();
      const error = buildAnthropicRequestError(
        res.status,
        errBody,
        res.headers.get("retry-after")
      );
      lastError = error;
      if (!error.retryable || attempt === ANTHROPIC_MAX_RETRIES) {
        throw error;
      }
      await sleep(retryDelayMs(attempt, res.headers.get("retry-after")));
      continue;
    }

    const data = (await res.json()) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    const textBlock = data.content?.find(
      (block) => block.type === "text" && typeof block.text === "string"
    );
    const content = textBlock?.text?.trim() ?? "";
    if (!content) {
      throw new Error("Empty response from Anthropic");
    }

    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error("Failed to parse Anthropic JSON response");
    }

    return parseAnalysisJson(jsonMatch[0], item);
  }

  throw lastError ?? new Error("Anthropic request failed");
}

export async function runAnthropicVisibilityScan(
  apiKey: string,
  brandName: string,
  category: string,
  prompts: DiscoveryPrompt[],
  onResult?: (result: PromptResult) => void
): Promise<PromptResult[]> {
  return runWithConcurrency(prompts, ANTHROPIC_CONCURRENCY, async (item) => {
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

// Backward-compatible alias for existing imports
export { LlmRequestError as AnthropicRequestError };
