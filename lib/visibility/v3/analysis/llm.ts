// Stage 2, LLM half. Brand-agnostic entity extraction with Haiku, ported from dry-run/cost-probe/run.mjs analyze().
// The prompt never carries the target brand or its competitors so the extraction stays unbiased; matching happens after.
// Transport (timeout, backoff, 429/529/5xx retries) is shared with the engine adapters via engines/base fetchWithRetry.
import { getAnthropicApiKey } from "@/lib/config";
import { analysisModel } from "../config";
import { EngineHttpError, fetchWithRetry } from "../engines/base";
import { estimateApiCostUsd } from "../pricing";
import type { Sentiment } from "../constants";

export const ANALYSIS_SYSTEM_PROMPT =
  `You analyze an AI assistant's answer to a buyer question. Return ONLY JSON: {"brands":[{"name":string,"position":number|null,"sentiment":"positive"|"neutral"|"mixed"|"negative"}],"answer_type":"list"|"single"|"explanatory"|"refusal","complete":boolean}. position = rank order in which the brand appears (1 = first). Do not invent brands not in the text.`;
export const ANALYSIS_MAX_TOKENS = 800;
const ANTHROPIC_MESSAGES_URL = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION = "2023-06-01";

export type LlmAnswerType = "list" | "single" | "explanatory" | "refusal";

export interface LlmBrand {
  name: string;
  position: number | null;
  sentiment: Sentiment | null;
}

export interface LlmExtraction {
  brands: LlmBrand[];
  answerType: LlmAnswerType | null;
  complete: boolean | null;
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
  costUsd: number;
  status: "ok" | "parse_error" | "error";
  error: string | null;
}

export interface LlmDeps {
  fetchImpl?: typeof fetch;
  /** Injected by tests so retries do not wait (passed through to fetchWithRetry). */
  sleepImpl?: (ms: number) => Promise<void>;
  /** Injected by tests; production reads the key through lib/config. */
  apiKey?: string;
  model?: string;
}

const SENTIMENTS: readonly Sentiment[] = ["positive", "neutral", "mixed", "negative"];
const ANSWER_TYPES: readonly LlmAnswerType[] = ["list", "single", "explanatory", "refusal"];

/** Short, key-free error code for callers and spend logs. Bodies are never forwarded: they can echo the prompt. */
function errorCodeFor(err: unknown): string {
  if (err instanceof EngineHttpError) {
    if (err.status !== null) return `anthropic_http_${err.status}`;
    return err.code === "timeout" ? "timeout" : "network_error";
  }
  return "anthropic_request_failed";
}

function asNumberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Validates the model's JSON so a malformed field never reaches the merge step. */
export function parseExtraction(text: string): { brands: LlmBrand[]; answerType: LlmAnswerType | null; complete: boolean | null } | null {
  const block = text.match(/\{[\s\S]*\}/);
  if (!block) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(block[0]);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const obj = parsed as Record<string, unknown>;
  const rawBrands = Array.isArray(obj.brands) ? obj.brands : [];
  const brands: LlmBrand[] = [];
  for (const entry of rawBrands) {
    if (!entry || typeof entry !== "object") continue;
    const b = entry as Record<string, unknown>;
    const name = typeof b.name === "string" ? b.name.trim() : "";
    if (!name) continue;
    const position = asNumberOrNull(b.position);
    const sentiment = SENTIMENTS.includes(b.sentiment as Sentiment) ? (b.sentiment as Sentiment) : null;
    brands.push({ name, position: position !== null && position > 0 ? Math.round(position) : null, sentiment });
  }
  const answerType = ANSWER_TYPES.includes(obj.answer_type as LlmAnswerType) ? (obj.answer_type as LlmAnswerType) : null;
  const complete = typeof obj.complete === "boolean" ? obj.complete : null;
  return { brands, answerType, complete };
}

export async function extractBrandsWithLlm(
  input: { promptText: string; answerText: string },
  deps: LlmDeps = {}
): Promise<LlmExtraction> {
  const model = deps.model ?? analysisModel();
  const base: Omit<LlmExtraction, "status" | "error"> = {
    brands: [],
    answerType: null,
    complete: null,
    model,
    inputTokens: null,
    outputTokens: null,
    costUsd: 0,
  };

  let apiKey: string;
  try {
    apiKey = deps.apiKey ?? getAnthropicApiKey();
  } catch {
    return { ...base, status: "error", error: "anthropic_key_missing" };
  }

  const body = JSON.stringify({
    model,
    max_tokens: ANALYSIS_MAX_TOKENS,
    system: ANALYSIS_SYSTEM_PROMPT,
    messages: [{ role: "user", content: `Question: ${input.promptText}\n\nAnswer:\n${input.answerText}` }],
  });

  let res: Response;
  try {
    res = await fetchWithRetry(
      ANTHROPIC_MESSAGES_URL,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": ANTHROPIC_VERSION,
        },
        body,
      },
      { fetchImpl: deps.fetchImpl, sleepImpl: deps.sleepImpl }
    );
  } catch (err) {
    return { ...base, status: "error", error: errorCodeFor(err) };
  }

  let data: Record<string, unknown>;
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    return { ...base, status: "parse_error", error: "invalid_json_envelope" };
  }
  const usage = (data.usage ?? {}) as Record<string, unknown>;
  const inputTokens = asNumberOrNull(usage.input_tokens);
  const outputTokens = asNumberOrNull(usage.output_tokens);
  const costUsd = estimateApiCostUsd(model, { inputTokens, outputTokens });
  const content = Array.isArray(data.content) ? data.content : [];
  const text = content
    .map((c) => (c && typeof c === "object" && typeof (c as { text?: unknown }).text === "string" ? (c as { text: string }).text : ""))
    .join("");
  const parsed = parseExtraction(text);
  if (!parsed) {
    return { ...base, inputTokens, outputTokens, costUsd, status: "parse_error", error: "unparseable_extraction" };
  }
  return { ...base, ...parsed, inputTokens, outputTokens, costUsd, status: "ok", error: null };
}
