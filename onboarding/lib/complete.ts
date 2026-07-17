import { ANTHROPIC_MAX_RETRIES, getAnthropicApiKey } from "@/lib/config";
import { LlmRequestError } from "@/lib/llm/errors";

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

function buildRequestError(
  status: number,
  body: string
): LlmRequestError {
  let parsed: AnthropicErrorJson = {};
  try {
    parsed = JSON.parse(body) as AnthropicErrorJson;
  } catch {
    // keep defaults
  }

  const code = parsed.error?.type ?? parsed.type ?? "";
  const apiMessage = parsed.error?.message?.trim() ?? "";
  const retryable =
    status === 429 || status === 529 || code === "overloaded_error";

  return new LlmRequestError(
    "Anthropic",
    apiMessage || `Anthropic request failed (${status})`,
    status,
    code || "anthropic_error",
    retryable
  );
}

function retryDelayMs(attempt: number, retryAfterHeader: string | null): number {
  const retryAfterSeconds = Number.parseInt(retryAfterHeader ?? "", 10);
  if (Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
    return retryAfterSeconds * 1000;
  }
  return Math.min(30_000, 1_000 * 2 ** attempt);
}

export interface CompleteJsonOptions {
  system: string;
  user: string;
  model: string;
  maxTokens?: number;
  temperature?: number;
}

/**
 * Single-turn Anthropic completion that must return a JSON object.
 * Retries on rate-limit/overload; extracts the first {...} block leniently.
 */
export async function completeJson<T>(options: CompleteJsonOptions): Promise<T> {
  const apiKey = getAnthropicApiKey();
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
        model: options.model,
        max_tokens: options.maxTokens ?? 1024,
        temperature: options.temperature ?? 0.4,
        system: options.system,
        messages: [{ role: "user", content: options.user }],
      }),
    });

    if (!res.ok) {
      const errBody = await res.text();
      const error = buildRequestError(res.status, errBody);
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
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error("LLM response did not contain JSON");
    }

    return JSON.parse(jsonMatch[0]) as T;
  }

  throw lastError ?? new Error("Anthropic request failed");
}
