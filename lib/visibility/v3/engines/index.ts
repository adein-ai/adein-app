// Stage 1 dispatch for the four API engines. Collector-only engines never come through here.
import { API_ENGINES, type EngineId } from "../constants";
import { hasAnthropicApiKey, hasGeminiApiKey, hasOpenAIApiKey, hasPerplexityApiKey } from "../config";
import type { EngineAnswer, NeutralRequest } from "../types";
import { generate as generateClaude } from "./anthropic";
import type { EngineDeps } from "./base";
import { generate as generateGemini } from "./gemini";
import { generate as generateChatGPT } from "./openai";
import { generate as generatePerplexity } from "./perplexity";

export type ApiEngineId = "chatgpt" | "gemini" | "perplexity" | "claude";
export type EngineAdapter = (request: NeutralRequest, deps?: EngineDeps) => Promise<EngineAnswer>;

export const API_ENGINE_ADAPTERS: Record<ApiEngineId, EngineAdapter> = {
  chatgpt: generateChatGPT,
  gemini: generateGemini,
  perplexity: generatePerplexity,
  claude: generateClaude,
};

export function isApiEngine(engine: EngineId): engine is ApiEngineId {
  return API_ENGINES.includes(engine);
}

export async function generateAnswer(request: NeutralRequest, deps?: EngineDeps): Promise<EngineAnswer> {
  if (!isApiEngine(request.engine)) {
    throw new Error(`Engine ${request.engine} has no API adapter; use the browser collector`);
  }
  return API_ENGINE_ADAPTERS[request.engine](request, deps);
}

export function isApiEngineConfigured(engine: EngineId): boolean {
  switch (engine) {
    case "chatgpt":
      return hasOpenAIApiKey();
    case "gemini":
      return hasGeminiApiKey();
    case "perplexity":
      return hasPerplexityApiKey();
    case "claude":
      return hasAnthropicApiKey();
    default:
      return false;
  }
}

export type { EngineDeps } from "./base";
export { EngineHttpError, errorCodeOf, fetchWithRetry, emptyAnswer } from "./base";
