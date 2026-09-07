// Perplexity Sonar via chat/completions. Body ported from dry-run/cost-probe/run.mjs plus the market
// hint in web_search_options.user_location; if the API rejects that field we retry once without it.
import { canonicalizeCitations, type RawCitationLike } from "../citations";
import { getPerplexityApiKey, perplexityVisibilityModel } from "../config";
import { estimateApiCostUsd } from "../pricing";
import { cleanAnswerText } from "../text-clean";
import type { EngineAnswer, NeutralRequest, SearchMode } from "../types";
import {
  asArray,
  asRecord,
  asString,
  emptyAnswer,
  EngineHttpError,
  errorAnswer,
  fetchWithRetry,
  readJson,
  resolveApiKey,
  toCost,
  toInt,
  type EngineDeps,
} from "./base";

export const PERPLEXITY_CHAT_URL = "https://api.perplexity.ai/chat/completions";
const MAX_TOKENS = 2500;

export function buildPerplexityBody(
  request: NeutralRequest,
  model: string,
  withLocation: boolean
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model,
    max_tokens: MAX_TOKENS,
    messages: [
      { role: "system", content: request.systemLine },
      { role: "user", content: request.promptText },
    ],
  };
  if (withLocation) body.web_search_options = { user_location: { country: request.market } };
  return body;
}

export async function generate(request: NeutralRequest, deps: EngineDeps = {}): Promise<EngineAnswer> {
  const now = deps.now ?? (() => new Date());
  const startedAt = now();
  const model = perplexityVisibilityModel();
  try {
    const apiKey = resolveApiKey(getPerplexityApiKey);
    const send = (withLocation: boolean) =>
      fetchWithRetry(
        PERPLEXITY_CHAT_URL,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify(buildPerplexityBody(request, model, withLocation)),
        },
        { fetchImpl: deps.fetchImpl, sleepImpl: deps.sleepImpl }
      );
    let searchMode: SearchMode = "model_chosen";
    let response: Response;
    try {
      response = await send(true);
    } catch (err) {
      if (!(err instanceof EngineHttpError) || err.status !== 400 || !/user_location/i.test(err.bodySnippet)) throw err;
      // The vendor rejected the location hint: fall back to its default locale and say so.
      searchMode = "vendor_default";
      response = await send(false);
    }
    const body = await readJson(response);
    return parsePerplexityResponse(body, model, startedAt, now, searchMode);
  } catch (err) {
    return errorAnswer(err, model, startedAt, now);
  }
}

export function parsePerplexityResponse(
  body: Record<string, unknown>,
  requestedModel: string,
  startedAt: Date,
  now: () => Date,
  searchMode: SearchMode = "model_chosen"
): EngineAnswer {
  const choice = asRecord(asArray(body.choices)[0]);
  const text = asString(asRecord(choice.message).content) ?? "";
  const citationStrings = asArray(body.citations).filter((c): c is string => typeof c === "string");
  const searchResults: RawCitationLike[] = asArray(body.search_results)
    .map(asRecord)
    .map((s) => ({ url: asString(s.url), title: asString(s.title) }));
  // run.mjs precedence: the numbered `citations` list first, search_results only when it is absent.
  const rawCitations: RawCitationLike[] = citationStrings.length > 0 ? citationStrings.map((url) => ({ url })) : searchResults;
  const usage = asRecord(body.usage);
  const inputTokens = toInt(usage.prompt_tokens);
  const outputTokens = toInt(usage.completion_tokens);
  const providerCost = toCost(asRecord(usage.cost).total_cost);
  // Sonar bills one search request per call regardless of how many sources it reads.
  const searchUnits = 1;
  const model = asString(body.model) ?? requestedModel;
  const finished = now();

  const answerText = cleanAnswerText(text);
  const finishReason = asString(choice.finish_reason);
  const answer = emptyAnswer(
    answerText ? "ok" : "error",
    answerText ? null : finishReason === "length" ? "incomplete: max_tokens" : "empty_answer",
    finished
  );
  answer.model = model;
  answer.citations = canonicalizeCitations(rawCitations, true);
  answer.searchUsed = answer.citations.length > 0;
  answer.searchMode = searchMode;
  answer.answerText = answerText;
  answer.inputTokens = inputTokens;
  answer.outputTokens = outputTokens;
  answer.cachedInputTokens = null;
  answer.searchUnits = searchUnits;
  answer.costUsd = providerCost ?? estimateApiCostUsd(model, { inputTokens, outputTokens, searchUnits });
  answer.latencyMs = Math.max(0, finished.getTime() - startedAt.getTime());
  return answer;
}
