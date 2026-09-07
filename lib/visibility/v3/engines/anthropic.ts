// Claude via the Messages API with the hosted web_search tool (direct path) and the Message Batches
// API (scheduled path, 50% discount, 24 h deadline). Body ported from dry-run/cost-probe/run.mjs.
import { canonicalizeCitations, type RawCitationLike } from "../citations";
import { anthropicVisibilityModel, getAnthropicApiKey } from "../config";
import { estimateApiCostUsd } from "../pricing";
import { cleanAnswerText } from "../text-clean";
import type { EngineAnswer, NeutralRequest } from "../types";
import {
  asArray,
  asRecord,
  asString,
  emptyAnswer,
  EngineHttpError,
  errorAnswer,
  fetchWithRetry,
  readJson,
  readText,
  resolveApiKey,
  sanitizeSnippet,
  toInt,
  type EngineDeps,
} from "./base";

export const ANTHROPIC_MESSAGES_URL = "https://api.anthropic.com/v1/messages";
export const ANTHROPIC_BATCHES_URL = "https://api.anthropic.com/v1/messages/batches";
export const ANTHROPIC_VERSION = "2023-06-01";
export const ANTHROPIC_API_HOST = "api.anthropic.com";

/**
 * The results_url comes from a vendor body; the API key is attached to the download, so the URL
 * must be https on the Anthropic API host and nothing else (S3). Throws a non-retryable parse error.
 */
export function assertAnthropicResultsUrl(resultsUrl: string): string {
  let url: URL;
  try {
    url = new URL(resultsUrl);
  } catch {
    throw new EngineHttpError("parse", null, false, "results_url is not a valid URL");
  }
  if (url.protocol !== "https:" || url.hostname.toLowerCase() !== ANTHROPIC_API_HOST || url.username || url.password) {
    throw new EngineHttpError("parse", null, false, "results_url is not on the Anthropic API host");
  }
  return url.toString();
}
const MAX_TOKENS = 2000;
const WEB_SEARCH_MAX_USES = 1;

export function buildAnthropicBody(request: NeutralRequest, model: string): Record<string, unknown> {
  return {
    model,
    max_tokens: MAX_TOKENS,
    system: request.systemLine,
    messages: [{ role: "user", content: request.promptText }],
    tools: [
      {
        type: "web_search_20250305",
        name: "web_search",
        max_uses: WEB_SEARCH_MAX_USES,
        user_location: { type: "approximate", country: request.market },
      },
    ],
  };
}

function headers(apiKey: string): Record<string, string> {
  return { "Content-Type": "application/json", "x-api-key": apiKey, "anthropic-version": ANTHROPIC_VERSION };
}

export async function generate(request: NeutralRequest, deps: EngineDeps = {}): Promise<EngineAnswer> {
  const now = deps.now ?? (() => new Date());
  const startedAt = now();
  const model = anthropicVisibilityModel();
  try {
    const apiKey = resolveApiKey(getAnthropicApiKey);
    const response = await fetchWithRetry(
      ANTHROPIC_MESSAGES_URL,
      { method: "POST", headers: headers(apiKey), body: JSON.stringify(buildAnthropicBody(request, model)) },
      { fetchImpl: deps.fetchImpl, sleepImpl: deps.sleepImpl }
    );
    const body = await readJson(response);
    return parseAnthropicMessage(body, model, startedAt, now, { batch: false });
  } catch (err) {
    return errorAnswer(err, model, startedAt, now);
  }
}

export interface ParseMessageOptions {
  batch: boolean;
  vendorJobId?: string | null;
}

export function parseAnthropicMessage(
  body: Record<string, unknown>,
  requestedModel: string,
  startedAt: Date | null,
  now: () => Date,
  options: ParseMessageOptions
): EngineAnswer {
  const blocks = asArray(body.content).map(asRecord);
  const textBlocks = blocks.filter((b) => b.type === "text");
  const text = textBlocks.map((b) => asString(b.text) ?? "").join("");
  const rawCitations: RawCitationLike[] = textBlocks
    .flatMap((b) => asArray(b.citations).map(asRecord))
    .filter((c) => c.type === "web_search_result_location")
    .map((c) => ({ url: asString(c.url), title: asString(c.title) }));
  const searchQueries = blocks
    .filter((b) => b.type === "server_tool_use" && b.name === "web_search")
    .map((b) => asString(asRecord(b.input).query))
    .filter((q): q is string => Boolean(q));
  // Every result the search returned, whether or not the answer cited it.
  const consulted: RawCitationLike[] = blocks
    .filter((b) => b.type === "web_search_tool_result")
    .flatMap((b) => asArray(b.content).map(asRecord))
    .filter((r) => r.type === "web_search_result")
    .map((r) => ({ url: asString(r.url), title: asString(r.title) }));
  const usage = asRecord(body.usage);
  const inputTokens = toInt(usage.input_tokens);
  const outputTokens = toInt(usage.output_tokens);
  const cachedInputTokens = toInt(usage.cache_read_input_tokens);
  const searchUnits = toInt(asRecord(usage.server_tool_use).web_search_requests) ?? searchQueries.length;
  const model = asString(body.model) ?? requestedModel;
  const finished = now();

  const answerText = cleanAnswerText(text);
  const stopReason = asString(body.stop_reason);
  const answer = emptyAnswer(
    answerText ? "ok" : "error",
    answerText ? null : stopReason === "max_tokens" ? "incomplete: max_tokens" : "empty_answer",
    finished
  );
  answer.model = model;
  answer.searchUsed = searchUnits > 0;
  answer.searchMode = "model_chosen";
  answer.searchQueries = searchQueries;
  answer.citations = canonicalizeCitations(rawCitations, true);
  answer.sourcesConsulted = canonicalizeCitations(consulted, true);
  answer.answerText = answerText;
  answer.inputTokens = inputTokens;
  answer.outputTokens = outputTokens;
  answer.cachedInputTokens = cachedInputTokens;
  answer.searchUnits = searchUnits;
  answer.costUsd = estimateApiCostUsd(model, { inputTokens, outputTokens, cachedInputTokens, searchUnits, batch: options.batch });
  answer.latencyMs = startedAt ? Math.max(0, finished.getTime() - startedAt.getTime()) : null;
  answer.vendorJobId = options.vendorJobId ?? null;
  return answer;
}

// ---- Batch path -------------------------------------------------------------------------------

export interface BatchRequestItem {
  custom_id: string;
  params: Record<string, unknown>;
}

export function buildBatchRequest(request: NeutralRequest, customId: string): BatchRequestItem {
  return { custom_id: customId, params: buildAnthropicBody(request, anthropicVisibilityModel()) };
}

/** POST /v1/messages/batches. Throws EngineHttpError (sanitized) on failure: the worker decides how to mark the run. */
export async function submitBatch(requests: BatchRequestItem[], deps: EngineDeps = {}): Promise<{ batchId: string }> {
  if (requests.length === 0) throw new Error("submitBatch requires at least one request");
  const apiKey = resolveApiKey(getAnthropicApiKey);
  const response = await fetchWithRetry(
    ANTHROPIC_BATCHES_URL,
    { method: "POST", headers: headers(apiKey), body: JSON.stringify({ requests }) },
    { fetchImpl: deps.fetchImpl, sleepImpl: deps.sleepImpl, maxRetries: 0 }
  );
  const body = await readJson(response);
  const batchId = asString(body.id);
  if (!batchId) throw new EngineHttpError("parse", response.status, false, "batch response has no id");
  return { batchId };
}

export type BatchProcessingStatus = "in_progress" | "ended" | "canceling";

export interface BatchCounts {
  processing: number;
  succeeded: number;
  errored: number;
  canceled: number;
  expired: number;
}

export interface BatchStatus {
  processingStatus: BatchProcessingStatus;
  resultsUrl: string | null;
  counts: BatchCounts;
}

export async function fetchBatchStatus(batchId: string, deps: EngineDeps = {}): Promise<BatchStatus> {
  const apiKey = resolveApiKey(getAnthropicApiKey);
  const response = await fetchWithRetry(
    `${ANTHROPIC_BATCHES_URL}/${encodeURIComponent(batchId)}`,
    { method: "GET", headers: headers(apiKey) },
    { fetchImpl: deps.fetchImpl, sleepImpl: deps.sleepImpl }
  );
  const body = await readJson(response);
  const raw = asString(body.processing_status);
  const processingStatus: BatchProcessingStatus = raw === "ended" || raw === "canceling" ? raw : "in_progress";
  const c = asRecord(body.request_counts);
  return {
    processingStatus,
    resultsUrl: asString(body.results_url),
    counts: {
      processing: toInt(c.processing) ?? 0,
      succeeded: toInt(c.succeeded) ?? 0,
      errored: toInt(c.errored) ?? 0,
      canceled: toInt(c.canceled) ?? 0,
      expired: toInt(c.expired) ?? 0,
    },
  };
}

export interface BatchResultItem {
  customId: string;
  answer: EngineAnswer;
}

/** GET the JSONL results file. `batchId` becomes vendorJobId on every answer. */
export async function fetchBatchResults(
  resultsUrl: string,
  deps: EngineDeps = {},
  batchId: string | null = null
): Promise<BatchResultItem[]> {
  const safeUrl = assertAnthropicResultsUrl(resultsUrl);
  const apiKey = resolveApiKey(getAnthropicApiKey);
  const response = await fetchWithRetry(
    safeUrl,
    { method: "GET", headers: headers(apiKey) },
    { fetchImpl: deps.fetchImpl, sleepImpl: deps.sleepImpl }
  );
  const text = await readText(response);
  return parseBatchResults(text, deps.now ?? (() => new Date()), batchId);
}

export function parseBatchResults(jsonl: string, now: () => Date, batchId: string | null): BatchResultItem[] {
  const model = anthropicVisibilityModel();
  const out: BatchResultItem[] = [];
  for (const line of jsonl.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let row: Record<string, unknown>;
    try {
      row = asRecord(JSON.parse(trimmed));
    } catch {
      continue; // a torn line cannot be attributed to a prompt; the worker sees it as undelivered
    }
    const customId = asString(row.custom_id);
    if (!customId) continue;
    const result = asRecord(row.result);
    const type = asString(result.type);
    let answer: EngineAnswer;
    if (type === "succeeded") {
      answer = parseAnthropicMessage(asRecord(result.message), model, null, now, { batch: true, vendorJobId: batchId });
    } else {
      const inner = asRecord(asRecord(result.error).error);
      const reason = [asString(inner.type), asString(inner.message)].filter(Boolean).join(": ");
      const code = type === "errored" && /auth|permission|billing/i.test(reason) ? "auth" : "http";
      answer = emptyAnswer("error", `${code}: batch ${type ?? "unknown"}${reason ? ` ${sanitizeSnippet(reason)}` : ""}`, now());
      answer.model = model;
      answer.vendorJobId = batchId;
    }
    out.push({ customId, answer });
  }
  return out;
}
