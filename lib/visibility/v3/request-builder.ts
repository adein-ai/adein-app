// The ONLY place a system line is built. The input type has no brand fields on purpose:
// stage 1 must never learn who is asking, so nothing brand-shaped can be threaded through here.
import { ENGINE_IDS, GENERATION_VERSION, NEUTRAL_SYSTEM_LINE, type EngineId } from "./constants";
import { promptHash, sha256, stableStringify } from "./hash";
import { containsName } from "./prompt-classifier";
import type { NeutralRequest } from "./types";

export interface NeutralRequestInput {
  engine: EngineId;
  promptText: string;
  market: string; // ISO 3166-1 alpha-2, uppercase
  language: string; // ISO 639-1, lowercase
}

const MARKET_RE = /^[A-Z]{2}$/;
const LANGUAGE_RE = /^[a-z]{2}$/;

export function buildSystemLine(market: string, language: string): string {
  return `${NEUTRAL_SYSTEM_LINE} The user is in ${market}. Answer in ${language}.`;
}

export function buildNeutralRequest(input: NeutralRequestInput): NeutralRequest {
  const { engine, market, language } = input;
  if (!ENGINE_IDS.includes(engine)) throw new Error(`Unknown engine: ${String(engine)}`);
  if (typeof market !== "string" || !MARKET_RE.test(market)) {
    throw new Error("market must be an uppercase ISO 3166-1 alpha-2 code");
  }
  if (typeof language !== "string" || !LANGUAGE_RE.test(language)) {
    throw new Error("language must be a lowercase ISO 639-1 code");
  }
  const promptText = typeof input.promptText === "string" ? input.promptText.trim() : "";
  if (!promptText) throw new Error("promptText must be a non-empty string");

  const systemLine = buildSystemLine(market, language);
  const generationVersion = GENERATION_VERSION;
  const requestHash = sha256(
    stableStringify({ engine, systemLine, promptText, market, language, generationVersion })
  );
  return {
    engine,
    promptText,
    promptHash: promptHash(promptText),
    market,
    language,
    systemLine,
    generationVersion,
    requestHash,
  };
}

export interface AssertNeutralOptions {
  /** True when the prompt itself is legitimately branded (a "brand X vs Y" buyer prompt). */
  allowInPrompt?: boolean;
}

/**
 * Throws when any forbidden string (brand name, alias, domain) appears case-insensitively in the
 * request envelope. The system line is checked as a substring (we wrote it, nothing of the brand may
 * be in it); the prompt is checked as a whole word with the same predicate the branded-prompt
 * classifier uses (R2-L9), so "zendesk vs freshdesk" for brand "Zen" is sent on every path and a
 * prompt that really names the brand is refused on every path. Empty forbidden entries are ignored
 * so a blank alias cannot match everything.
 */
export function assertNeutral(
  request: NeutralRequest,
  forbidden: readonly string[],
  options: AssertNeutralOptions = {}
): void {
  const needles = forbidden.map((s) => s.trim().toLowerCase()).filter((s) => s.length > 0);
  if (needles.length === 0) return;
  const system = request.systemLine.toLowerCase();
  const prompt = request.promptText.toLowerCase();
  for (const needle of needles) {
    if (system.includes(needle)) {
      throw new Error(`Neutrality violation: system line contains a forbidden string (${needle.length} chars)`);
    }
    if (!options.allowInPrompt && containsName(prompt, needle)) {
      throw new Error(`Neutrality violation: prompt contains a forbidden string (${needle.length} chars)`);
    }
  }
}
