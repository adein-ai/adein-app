// Gemini via v1beta generateContent with Google Search grounding. Body ported from dry-run/cost-probe/run.mjs.
// The API has no location parameter: the market hint lives in the system line only.
import { canonicalizeCitations, type RawCitationLike } from "../citations";
import { geminiVisibilityModel, getGeminiApiKey } from "../config";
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

const MAX_OUTPUT_TOKENS = 2500;

export function geminiEndpoint(model: string): string {
  return `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
}

export function buildGeminiBody(request: NeutralRequest): Record<string, unknown> {
  return {
    system_instruction: { parts: [{ text: request.systemLine }] },
    contents: [{ parts: [{ text: request.promptText }] }],
    tools: [{ google_search: {} }],
    generationConfig: { maxOutputTokens: MAX_OUTPUT_TOKENS, thinkingConfig: { thinkingLevel: "low" } },
  };
}

export async function generate(request: NeutralRequest, deps: EngineDeps = {}): Promise<EngineAnswer> {
  const now = deps.now ?? (() => new Date());
  const startedAt = now();
  const model = geminiVisibilityModel();
  try {
    const apiKey = resolveApiKey(getGeminiApiKey);
    const response = await fetchWithRetry(
      geminiEndpoint(model),
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify(buildGeminiBody(request)),
      },
      { fetchImpl: deps.fetchImpl, sleepImpl: deps.sleepImpl }
    );
    const body = await readJson(response);
    return parseGeminiResponse(body, model, startedAt, now);
  } catch (err) {
    return errorAnswer(err, model, startedAt, now);
  }
}

export function parseGeminiResponse(
  body: Record<string, unknown>,
  requestedModel: string,
  startedAt: Date,
  now: () => Date
): EngineAnswer {
  const candidate = asRecord(asArray(body.candidates)[0]);
  const parts = asArray(asRecord(candidate.content).parts).map(asRecord);
  // Thought parts are flagged; only visible text is the answer.
  const text = parts
    .filter((p) => p.thought !== true)
    .map((p) => asString(p.text) ?? "")
    .join("");
  const grounding = asRecord(candidate.groundingMetadata);
  const rawCitations: RawCitationLike[] = asArray(grounding.groundingChunks)
    .map((c) => asRecord(asRecord(c).web))
    .map((w) => ({ url: asString(w.uri), title: asString(w.title) }));
  const searchQueries = asArray(grounding.webSearchQueries).filter((q): q is string => typeof q === "string");
  const usage = asRecord(body.usageMetadata);
  const inputTokens = toInt(usage.promptTokenCount);
  // Google bills thoughts as output; run.mjs summed them the same way.
  const outputTokens = (toInt(usage.candidatesTokenCount) ?? 0) + (toInt(usage.thoughtsTokenCount) ?? 0);
  const cachedInputTokens = toInt(usage.cachedContentTokenCount);
  const searchUnits = searchQueries.length;
  const model = asString(body.modelVersion) ?? requestedModel;
  const finished = now();

  const answerText = cleanAnswerText(text);
  const finishReason = asString(candidate.finishReason);
  const answer = emptyAnswer(
    answerText ? "ok" : "error",
    answerText ? null : finishReason && finishReason !== "STOP" ? `incomplete: ${finishReason}` : "empty_answer",
    finished
  );
  answer.model = model;
  answer.searchUsed = searchUnits > 0 || rawCitations.length > 0;
  answer.searchMode = "model_chosen";
  answer.searchQueries = searchQueries;
  // Grounding URIs are vertexaisearch redirect wrappers; the chunk title carries the real host.
  answer.citations = canonicalizeCitations(rawCitations, true).map((c) => {
    if (c.domain !== "vertexaisearch.cloud.google.com") return c;
    const host = (c.title ?? "").trim().toLowerCase();
    return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(host) ? { ...c, domain: host.replace(/^www\./, "") } : c;
  });
  answer.answerText = answerText;
  answer.inputTokens = inputTokens;
  answer.outputTokens = outputTokens;
  answer.cachedInputTokens = cachedInputTokens;
  answer.searchUnits = searchUnits;
  answer.costUsd = estimateApiCostUsd(model, { inputTokens, outputTokens, cachedInputTokens, searchUnits });
  answer.latencyMs = Math.max(0, finished.getTime() - startedAt.getTime());
  return answer;
}
