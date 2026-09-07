// Calibration harness (permanent): proves that what leaves the request builder and reaches a
// vendor is exactly the neutral envelope (neutral system line + market + language + prompt +
// model + tool config) and nothing brand-shaped, for every API engine and the collector inputs.
import assert from "node:assert/strict";
import test from "node:test";
import { buildCollectorInputs, buildSerpUrl, COLLECTOR_INPUT_URLS } from "./collector/client.ts";
import { API_ENGINES, NEUTRAL_SYSTEM_LINE, type EngineId } from "./constants.ts";
import { buildAnthropicBody, buildBatchRequest } from "./engines/anthropic.ts";
import { buildGeminiBody } from "./engines/gemini.ts";
import { buildOpenAIBody } from "./engines/openai.ts";
import { buildPerplexityBody } from "./engines/perplexity.ts";
import { stableStringify } from "./hash.ts";
import { buildNeutralRequest } from "./request-builder.ts";
import type { BrandContext, PromptJob } from "./types.ts";

// Model ids come from config defaults; the test pins the literals so a silent default change shows up here.
delete process.env.VISIBILITY_OPENAI_MODEL;
delete process.env.VISIBILITY_ANTHROPIC_MODEL;
delete process.env.VISIBILITY_GEMINI_MODEL;
delete process.env.VISIBILITY_PERPLEXITY_MODEL;

const MARKET = "IN";
const LANGUAGE = "en";
const PROMPT = "Which sunscreen is best for oily skin in India?";
/** The literal neutral system line, written out independently of request-builder. */
const SYSTEM = "You are a helpful assistant. The user is in IN. Answer in en.";

const BRAND: BrandContext = {
  workspaceId: "ws-calibration",
  brandName: "Minimalist",
  aliases: ["Be Minimalist", "beminimalist", "Minimalist Skincare"],
  domains: ["beminimalist.co", "minimalist.in"],
  competitors: [
    { id: "c1", name: "The Derma Co", domain: "thedermaco.com" },
    { id: "c2", name: "Dot & Key", domain: "dotandkey.com" },
    { id: "c3", name: "Re'equil", domain: "reequil.com" },
  ],
  isMarketplace: false,
};

const BRAND_STRINGS = [
  BRAND.workspaceId,
  BRAND.brandName,
  ...BRAND.aliases,
  ...BRAND.domains,
  ...BRAND.competitors.map((c) => c.name),
  ...BRAND.competitors.map((c) => c.domain).filter((d): d is string => Boolean(d)),
];

/** Direct neutral requests, built by hand from the documented envelope. Nothing here reads request-builder. */
const DIRECT: Record<"chatgpt" | "gemini" | "perplexity" | "claude", Record<string, unknown>> = {
  chatgpt: {
    model: "gpt-5.4-mini",
    instructions: SYSTEM,
    input: PROMPT,
    tools: [{ type: "web_search", user_location: { type: "approximate", country: MARKET } }],
    max_output_tokens: 2500,
    reasoning: { effort: "low" },
    store: false,
  },
  gemini: {
    system_instruction: { parts: [{ text: SYSTEM }] },
    contents: [{ parts: [{ text: PROMPT }] }],
    tools: [{ google_search: {} }],
    generationConfig: { maxOutputTokens: 2500, thinkingConfig: { thinkingLevel: "low" } },
  },
  perplexity: {
    model: "sonar",
    max_tokens: 2500,
    messages: [
      { role: "system", content: SYSTEM },
      { role: "user", content: PROMPT },
    ],
    web_search_options: { user_location: { country: MARKET } },
  },
  claude: {
    model: "claude-sonnet-5",
    max_tokens: 2000,
    system: SYSTEM,
    messages: [{ role: "user", content: PROMPT }],
    tools: [
      {
        type: "web_search_20250305",
        name: "web_search",
        max_uses: 1,
        user_location: { type: "approximate", country: MARKET },
      },
    ],
  },
};

/**
 * Provider formatting fields: output caps, reasoning effort, storage flags and the tool block.
 * Stripping them must leave only model + system line + prompt; market and language live in the
 * system line (and the tool location), so nothing else may remain.
 */
const FORMATTING_FIELDS: Record<keyof typeof DIRECT, string[]> = {
  chatgpt: ["max_output_tokens", "reasoning", "store", "tools"],
  gemini: ["generationConfig", "tools"],
  perplexity: ["max_tokens", "web_search_options"],
  claude: ["max_tokens", "tools"],
};

const CORE: Record<keyof typeof DIRECT, Record<string, unknown>> = {
  chatgpt: { model: "gpt-5.4-mini", instructions: SYSTEM, input: PROMPT },
  gemini: { system_instruction: { parts: [{ text: SYSTEM }] }, contents: [{ parts: [{ text: PROMPT }] }] },
  perplexity: {
    model: "sonar",
    messages: [
      { role: "system", content: SYSTEM },
      { role: "user", content: PROMPT },
    ],
  },
  claude: { model: "claude-sonnet-5", system: SYSTEM, messages: [{ role: "user", content: PROMPT }] },
};

function productionBody(engine: keyof typeof DIRECT, promptText = PROMPT): Record<string, unknown> {
  const request = buildNeutralRequest({ engine, promptText, market: MARKET, language: LANGUAGE });
  switch (engine) {
    case "chatgpt":
      return buildOpenAIBody(request, "gpt-5.4-mini");
    case "gemini":
      return buildGeminiBody(request);
    case "perplexity":
      return buildPerplexityBody(request, "sonar", true);
    case "claude":
      return buildAnthropicBody(request, "claude-sonnet-5");
  }
}

function without(body: Record<string, unknown>, fields: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(body)) if (!fields.includes(key)) out[key] = value;
  return out;
}

function assertNoBrandStrings(serialised: string, label: string) {
  const haystack = serialised.toLowerCase();
  for (const needle of BRAND_STRINGS) {
    assert.ok(!haystack.includes(needle.toLowerCase()), `${label} leaked "${needle}"`);
  }
}

test("every API engine sends byte-for-byte the direct neutral request", () => {
  assert.equal(NEUTRAL_SYSTEM_LINE, "You are a helpful assistant.");
  for (const engine of API_ENGINES as readonly (keyof typeof DIRECT)[]) {
    const production = productionBody(engine);
    assert.equal(stableStringify(production), stableStringify(DIRECT[engine]), `${engine} full body`);
    assert.equal(JSON.stringify(production), JSON.stringify(DIRECT[engine]), `${engine} full body, key order`);
    const core = without(production, FORMATTING_FIELDS[engine]);
    assert.equal(stableStringify(core), stableStringify(CORE[engine]), `${engine} core after stripping formatting fields`);
    assert.deepEqual(Object.keys(core).sort(), Object.keys(CORE[engine]).sort(), `${engine} has no undocumented field`);
  }
  assert.deepEqual(new Set(Object.keys(DIRECT)), new Set(API_ENGINES));
});

test("the request envelope carries only the neutral system line, market and language", () => {
  const request = buildNeutralRequest({ engine: "chatgpt", promptText: PROMPT, market: MARKET, language: LANGUAGE });
  assert.equal(request.systemLine, SYSTEM);
  assert.equal(request.market, MARKET);
  assert.equal(request.language, LANGUAGE);
  assert.equal(request.promptText, PROMPT);
  assert.deepEqual(Object.keys(request).sort(), [
    "engine",
    "generationVersion",
    "language",
    "market",
    "promptHash",
    "promptText",
    "requestHash",
    "systemLine",
  ]);
  // Perplexity without a location differs from the located body by exactly that one field.
  const located = buildPerplexityBody(request, "sonar", true);
  const plain = buildPerplexityBody(request, "sonar", false);
  assert.deepEqual(without(located, ["web_search_options"]), plain);
  // The Claude batch item wraps the same body under the given custom id.
  const item = buildBatchRequest(request, "abc-123");
  assert.equal(item.custom_id, "abc-123");
  assert.equal(stableStringify(item.params), stableStringify(DIRECT.claude));
});

test("no brand, alias, domain or competitor string reaches any API body for an unbranded prompt", () => {
  for (const engine of API_ENGINES as readonly (keyof typeof DIRECT)[]) {
    assertNoBrandStrings(JSON.stringify(productionBody(engine)), `${engine} body`);
  }
  const request = buildNeutralRequest({ engine: "claude", promptText: PROMPT, market: MARKET, language: LANGUAGE });
  assertNoBrandStrings(JSON.stringify(buildBatchRequest(request, "abc-123")), "claude batch item");
  assertNoBrandStrings(JSON.stringify(request), "neutral request");
});

test("collector inputs and the SERP URL are equally brand-free", () => {
  const jobs: PromptJob[] = [
    { promptId: "p1", promptText: PROMPT, promptHash: "h1", isBranded: false },
    { promptId: "p2", promptText: "Best budget wireless earbuds under 3000 rupees", promptHash: "h2", isBranded: false },
  ];
  const engines = Object.keys(COLLECTOR_INPUT_URLS) as EngineId[];
  assert.ok(engines.length >= 4);
  for (const engine of engines) {
    const inputs = buildCollectorInputs({ engine, jobs, market: MARKET, language: LANGUAGE });
    assert.equal(inputs.length, jobs.length);
    for (const [i, row] of inputs.entries()) {
      // Exactly: url + prompt + country + index (+ web_search on ChatGPT). Nothing else.
      const expected = engine === "chatgpt"
        ? { url: COLLECTOR_INPUT_URLS[engine], prompt: jobs[i].promptText, country: MARKET, index: i + 1, web_search: true }
        : { url: COLLECTOR_INPUT_URLS[engine], prompt: jobs[i].promptText, country: MARKET, index: i + 1 };
      assert.equal(stableStringify(row), stableStringify(expected), `${engine} input ${i}`);
    }
    assertNoBrandStrings(JSON.stringify(inputs), `${engine} collector inputs`);
  }

  const serp = buildSerpUrl({ promptText: PROMPT, market: MARKET, language: LANGUAGE });
  const url = new URL(serp);
  assert.equal(url.origin + url.pathname, "https://www.google.com/search");
  assert.equal(url.searchParams.get("q"), PROMPT);
  assert.equal(url.searchParams.get("gl"), "in");
  assert.equal(url.searchParams.get("hl"), "en");
  assert.deepEqual([...url.searchParams.keys()].sort(), ["brd_ai_overview", "brd_json", "gl", "hl", "q"]);
  assertNoBrandStrings(serp, "SERP URL");
  assertNoBrandStrings(decodeURIComponent(serp), "SERP URL (decoded)");
});
