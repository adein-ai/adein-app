// ChatGPT via the OpenAI Responses API with hosted web_search. Body ported from dry-run/cost-probe/run.mjs
// (proven 2026-09-06) plus the market hint in user_location.
import { canonicalizeCitations, type RawCitationLike } from "../citations";
import { getOpenAIApiKey, openAIVisibilityModel } from "../config";
import { estimateApiCostUsd } from "../pricing";
import { cleanAnswerText } from "../text-clean";
import type { EngineAnswer, NeutralRequest } from "../types";
import {
  asArray,
  asRecord,
  asString,
  emptyAnswer,
  errorAnswer,
  fetchWithRetry,
  readJson,
  resolveApiKey,
  toInt,
  type EngineDeps,
} from "./base";

export const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";
const MAX_OUTPUT_TOKENS = 2500;

export function buildOpenAIBody(request: NeutralRequest, model: string): Record<string, unknown> {
  return {
    model,
    instructions: request.systemLine,
    input: request.promptText,
    tools: [{ type: "web_search", user_location: { type: "approximate", country: request.market } }],
    max_output_tokens: MAX_OUTPUT_TOKENS,
    reasoning: { effort: "low" },
    store: false,
  };
}

export async function generate(request: NeutralRequest, deps: EngineDeps = {}): Promise<EngineAnswer> {
  const now = deps.now ?? (() => new Date());
  const startedAt = now();
  const model = openAIVisibilityModel();
  try {
    const apiKey = resolveApiKey(getOpenAIApiKey);
    const response = await fetchWithRetry(
      OPENAI_RESPONSES_URL,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify(buildOpenAIBody(request, model)),
      },
      { fetchImpl: deps.fetchImpl, sleepImpl: deps.sleepImpl }
    );
    const body = await readJson(response);
    return parseOpenAIResponse(body, model, startedAt, now);
  } catch (err) {
    return errorAnswer(err, model, startedAt, now);
  }
}

export function parseOpenAIResponse(
  body: Record<string, unknown>,
  requestedModel: string,
  startedAt: Date,
  now: () => Date
): EngineAnswer {
  const output = asArray(body.output).map(asRecord);
  const messageParts = output.filter((o) => o.type === "message").flatMap((o) => asArray(o.content).map(asRecord));
  const text = messageParts
    .filter((c) => c.type === "output_text")
    .map((c) => asString(c.text) ?? "")
    .join("");
  const rawCitations: RawCitationLike[] = messageParts
    .flatMap((c) => asArray(c.annotations).map(asRecord))
    .filter((a) => a.type === "url_citation")
    .map((a) => ({ url: asString(a.url), title: asString(a.title) }));
  const searches = output.filter((o) => o.type === "web_search_call");
  const searchQueries = searches
    .map((s) => asString(asRecord(s.action).query))
    .filter((q): q is string => Boolean(q));
  const usage = asRecord(body.usage);
  const inputTokens = toInt(usage.input_tokens);
  const outputTokens = toInt(usage.output_tokens);
  const cachedInputTokens = toInt(asRecord(usage.input_tokens_details).cached_tokens);
  const searchUnits = searches.length;
  const model = asString(body.model) ?? requestedModel;
  const finished = now();

  const answerText = cleanAnswerText(text);
  const incomplete = asString(asRecord(body.incomplete_details).reason);
  const answer = emptyAnswer(answerText ? "ok" : "error", answerText ? null : incomplete ? `incomplete: ${incomplete}` : "empty_answer", finished);
  answer.model = model;
  answer.searchUsed = searchUnits > 0;
  answer.searchMode = "model_chosen";
  answer.searchQueries = searchQueries;
  answer.citations = canonicalizeCitations(rawCitations, true);
  answer.answerText = answerText;
  answer.inputTokens = inputTokens;
  answer.outputTokens = outputTokens;
  answer.cachedInputTokens = cachedInputTokens;
  answer.searchUnits = searchUnits;
  answer.costUsd = estimateApiCostUsd(model, { inputTokens, outputTokens, cachedInputTokens, searchUnits });
  answer.latencyMs = Math.max(0, finished.getTime() - startedAt.getTime());
  return answer;
}
