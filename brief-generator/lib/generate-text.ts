import { ANTHROPIC_MAX_RETRIES, getAnthropicApiKey } from "@/lib/config";
import { LlmRequestError } from "@/lib/llm/errors";

// Prose generation with prompt caching (cache_control on the system block)
// and stop_reason surfaced for the truncation guard.

export interface GenerateTextResult {
  text: string;
  stopReason: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheCreationTokens: number;
}

export interface GenerateTextOptions {
  system: string;
  user: string;
  model: string;
  maxTokens?: number | null;
  temperature?: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function generateText(
  options: GenerateTextOptions
): Promise<GenerateTextResult> {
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
        temperature: options.temperature ?? 0.5,
        system: [
          {
            type: "text",
            text: options.system,
            cache_control: { type: "ephemeral" },
          },
        ],
        messages: [{ role: "user", content: options.user }],
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      let code = "anthropic_error";
      let message = `Anthropic request failed (${res.status})`;
      try {
        const parsed = JSON.parse(body) as { error?: { type?: string; message?: string } };
        code = parsed.error?.type ?? code;
        message = parsed.error?.message ?? message;
      } catch {
        // keep defaults
      }
      const retryable =
        res.status === 429 || res.status === 529 || code === "overloaded_error";
      lastError = new LlmRequestError("Anthropic", message, res.status, code, retryable);
      if (!retryable || attempt === ANTHROPIC_MAX_RETRIES) throw lastError;
      await sleep(Math.min(30_000, 1_000 * 2 ** attempt));
      continue;
    }

    const data = (await res.json()) as {
      content?: Array<{ type?: string; text?: string }>;
      stop_reason?: string;
      usage?: {
        input_tokens?: number;
        output_tokens?: number;
        cache_read_input_tokens?: number;
        cache_creation_input_tokens?: number;
      };
    };
    const text =
      data.content
        ?.filter((block) => block.type === "text" && typeof block.text === "string")
        .map((block) => block.text)
        .join("")
        .trim() ?? "";
    if (!text) throw new Error("Empty response from Anthropic");

    return {
      text,
      stopReason: String(data.stop_reason ?? "end_turn"),
      inputTokens: Number(data.usage?.input_tokens ?? 0),
      outputTokens: Number(data.usage?.output_tokens ?? 0),
      cacheReadTokens: Number(data.usage?.cache_read_input_tokens ?? 0),
      cacheCreationTokens: Number(data.usage?.cache_creation_input_tokens ?? 0),
    };
  }

  throw lastError ?? new Error("Anthropic request failed");
}
