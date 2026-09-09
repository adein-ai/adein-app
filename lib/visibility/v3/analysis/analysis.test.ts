import assert from "node:assert/strict";
import test from "node:test";
import { analyseAnswer } from "./analyse.ts";
import { deterministicMatch, findAliasSpans } from "./deterministic.ts";
import { ANALYSIS_SYSTEM_PROMPT, extractBrandsWithLlm, parseExtraction } from "./llm.ts";
import { isMarketplaceEntity } from "./marketplaces.ts";
import type { BrandContext, CanonicalCitation, ShoppingItem } from "../types.ts";

const noSleep = async () => {};
const TEST_KEY = "sk-ant-test-not-a-real-key";

const brand: BrandContext = {
  workspaceId: "ws_1",
  brandName: "Dot & Key",
  aliases: ["Dot and Key", "DotandKey"],
  domains: ["www.dotandkey.com"],
  competitors: [
    { id: "comp_minimalist", name: "Minimalist", domain: "beminimalist.co" },
    { id: "comp_plum", name: "Plum Goodness", domain: "plumgoodness.com" },
  ],
  isMarketplace: false,
};

function citation(url: string, domain: string, verified: boolean): CanonicalCitation {
  return { url, domain, title: null, position: null, verified };
}

function card(title: string, seller: string | null = null): ShoppingItem {
  return { title, seller, price: null, currency: null, link: null, rating: null };
}

interface StubOptions {
  status?: number;
  text?: string;
  usage?: { input_tokens: number; output_tokens: number };
  throwOnce?: boolean;
}

/** Records every request body so tests can assert on what the LLM actually received. */
function stubFetch(options: StubOptions = {}) {
  const bodies: string[] = [];
  let calls = 0;
  let threw = false;
  const fetchImpl = (async (_url: string | URL | Request, init?: RequestInit) => {
    calls += 1;
    bodies.push(String(init?.body ?? ""));
    if (options.throwOnce && !threw) {
      threw = true;
      throw new Error("socket hang up");
    }
    const status = options.status ?? 200;
    const payload =
      status === 200
        ? {
            content: [{ type: "text", text: options.text ?? '{"brands":[],"answer_type":"explanatory","complete":true}' }],
            usage: options.usage ?? { input_tokens: 400, output_tokens: 60 },
          }
        : { type: "error", error: { type: "x", message: "y" } };
    return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  return { fetchImpl, bodies, calls: () => calls };
}

function raw(overrides: Partial<Parameters<typeof analyseAnswer>[0]> = {}) {
  return {
    status: "ok" as const,
    engine: "chatgpt" as const,
    prompt_text: "Which sunscreen is best for oily skin in India?",
    answer_text: "For oily skin, Minimalist SPF 50 is a strong pick. Dot & Key Vitamin C sunscreen is popular too, and Plum Goodness offers a budget option.",
    citations: [] as CanonicalCitation[],
    shopping: [] as ShoppingItem[],
    ads: [],
    ...overrides,
  };
}

test("deterministic: alias, ampersand/and variants and word boundaries", () => {
  const spans = findAliasSpans("Dot & Key, dot and key, Dot-and-Key and DotandKey are one brand; a Keyboard is not.", [
    "Dot & Key",
    "Dot and Key",
    "DotandKey",
    "Key",
  ]);
  // Separators collapse to zero, so the compact spelling is caught by the "Dot & Key" pattern too; spans never overlap.
  const dotKey = spans.filter((s) => s.alias !== "Key");
  assert.equal(dotKey.length, 4);
  assert.ok(dotKey.every((s, i) => i === 0 || s.start >= dotKey[i - 1].end), "spans must not overlap");
  assert.ok(!spans.some((s) => s.alias === "Key" && s.start > 60), "Key must not match inside Keyboard");
  const result = deterministicMatch({ answerText: "Dot & Key and Dot and Key.", citations: [], shopping: [] }, brand);
  assert.equal(result.targetHits, 2);
  assert.equal(result.targetSpans[0].start, 0);
});

test("deterministic: domain hit on citation and card hit on shopping", () => {
  const result = deterministicMatch(
    {
      answerText: "No brand here.",
      citations: [citation("https://shop.dotandkey.com/spf", "shop.dotandkey.com", true), citation("https://beminimalist.co/x", "beminimalist.co", false)],
      shopping: [card("Plum Goodness SPF 50 Gel", "Nykaa"), card("Vitamin C Sunscreen", "Dot & Key")],
    },
    brand
  );
  assert.equal(result.domainHits.target, true);
  assert.deepEqual(result.domainHits.competitors, ["comp_minimalist"]);
  assert.equal(result.cardHits.target, true);
  assert.deepEqual(result.cardHits.competitors, ["comp_plum"]);
  assert.equal(result.targetHits, 0);
});

test("marketplaces: names and domains are excluded unless the customer is that marketplace", () => {
  assert.equal(isMarketplaceEntity("Amazon", brand), true);
  assert.equal(isMarketplaceEntity("amazon.in", brand), true);
  assert.equal(isMarketplaceEntity("Nykaa", brand), true);
  assert.equal(isMarketplaceEntity("Minimalist", brand), false);
  const nykaa: BrandContext = { ...brand, brandName: "Nykaa", aliases: [], domains: ["nykaa.com"], isMarketplace: true };
  assert.equal(isMarketplaceEntity("Nykaa", nykaa), false);
  assert.equal(isMarketplaceEntity("nykaa.com", nykaa), false);
  assert.equal(isMarketplaceEntity("Amazon", nykaa), true);
});

test("analyse: mention-order positions across three brands, marketplace dropped", async () => {
  const stub = stubFetch({
    text: '{"brands":[{"name":"Minimalist","position":1,"sentiment":"positive"},{"name":"Dot and Key","position":2,"sentiment":"neutral"},{"name":"Plum","position":3,"sentiment":"neutral"},{"name":"Amazon","position":4,"sentiment":"neutral"}],"answer_type":"list","complete":true}',
  });
  const result = await analyseAnswer(raw({ answer_text: raw().answer_text + " Buy them on Amazon." }), brand, {
    fetchImpl: stub.fetchImpl,
    sleepImpl: noSleep,
    apiKey: TEST_KEY,
  });
  assert.equal(result.status, "ok");
  assert.equal(result.brandMentioned, true);
  assert.equal(result.brandPosition, 2);
  assert.equal(result.brandSentiment, "neutral");
  assert.equal(result.answerType, "list");
  const byName = Object.fromEntries(result.brands.map((b) => [b.name, b]));
  assert.equal(byName["Minimalist"].position, 1);
  assert.equal(byName["Dot & Key"].position, 2);
  assert.equal(byName["Plum Goodness"].position, 3);
  assert.equal(byName["Minimalist"].source, "both");
  assert.equal(byName["Minimalist"].competitorId, "comp_minimalist");
  assert.equal(byName["Amazon"], undefined);
  assert.deepEqual(result.competitorNames.sort(), ["Minimalist", "Plum Goodness"]);
  assert.equal(result.deterministicHits.target, 1);
  assert.equal(result.deterministicHits.comp_minimalist, 1);
  assert.ok(result.costUsd > 0);
  assert.equal(stub.calls(), 1);
});

test("analyse: LLM prompt body contains neither brand name nor competitor names", async () => {
  const stub = stubFetch();
  await analyseAnswer(raw({ answer_text: "Some neutral answer text about sunscreens that is long enough to count." }), brand, {
    fetchImpl: stub.fetchImpl,
    sleepImpl: noSleep,
    apiKey: TEST_KEY,
  });
  assert.equal(stub.bodies.length, 1);
  const body = JSON.parse(stub.bodies[0]);
  assert.equal(body.system, ANALYSIS_SYSTEM_PROMPT);
  assert.equal(body.max_tokens, 800);
  const serialized = stub.bodies[0].toLowerCase();
  for (const forbidden of ["dot & key", "dot and key", "dotandkey", "minimalist", "plum goodness", "plumgoodness", "beminimalist", "ws_1"]) {
    assert.ok(!serialized.includes(forbidden), `LLM request must not carry "${forbidden}"`);
  }
});

test("analyse: LLM parse error falls back to the deterministic result", async () => {
  const stub = stubFetch({ text: "Sure! Here are the brands I found: none, really." });
  const result = await analyseAnswer(raw(), brand, { fetchImpl: stub.fetchImpl, sleepImpl: noSleep, apiKey: TEST_KEY });
  // The deterministic half still stands, but the row must not claim to be a complete analysis:
  // "ok" would let the read model count an un-analysable answer as an observed non-mention.
  assert.equal(result.status, "parse_error");
  assert.equal(result.brandMentioned, true);
  assert.equal(result.brandSentiment, null);
  assert.equal(result.answerType, null);
  assert.equal(result.deterministicHits.llm_failed, 1);
  assert.equal(result.error, "unparseable_extraction");
  const names = result.brands.map((b) => b.name).sort();
  assert.deepEqual(names, ["Dot & Key", "Minimalist", "Plum Goodness"]);
  assert.ok(result.brands.every((b) => b.source === "deterministic"));
  assert.equal(result.brands.find((b) => b.isTarget)?.position, 2);
});

test("analyse: LLM HTTP error after retries keeps deterministic result and never throws", async () => {
  const stub = stubFetch({ status: 529 });
  const result = await analyseAnswer(raw(), brand, { fetchImpl: stub.fetchImpl, sleepImpl: noSleep, apiKey: TEST_KEY });
  // Transport failure is not a verdict: the answer is marked un-analysable so downstream drops it
  // from the denominator instead of scoring it as an absence.
  assert.equal(result.status, "error");
  assert.equal(result.brandMentioned, true);
  assert.equal(result.deterministicHits.llm_failed, 1);
  assert.equal(result.error, "anthropic_http_529");
  assert.equal(result.costUsd, 0);
  assert.equal(stub.calls(), 4);
});

test("llm: 401 is not retried, network error is retried once then succeeds", async () => {
  const unauthorised = stubFetch({ status: 401 });
  const a = await extractBrandsWithLlm({ promptText: "q", answerText: "a" }, { fetchImpl: unauthorised.fetchImpl, sleepImpl: noSleep, apiKey: TEST_KEY });
  assert.equal(a.status, "error");
  assert.equal(a.error, "anthropic_http_401");
  assert.equal(unauthorised.calls(), 1);

  const flaky = stubFetch({ throwOnce: true, text: '{"brands":[{"name":"X","position":1,"sentiment":"positive"}],"answer_type":"single","complete":true}' });
  const b = await extractBrandsWithLlm({ promptText: "q", answerText: "a" }, { fetchImpl: flaky.fetchImpl, sleepImpl: noSleep, apiKey: TEST_KEY });
  assert.equal(b.status, "ok");
  assert.equal(b.brands[0].name, "X");
  assert.equal(b.inputTokens, 400);
  assert.equal(b.outputTokens, 60);
  assert.equal(flaky.calls(), 2);
  assert.equal(b.model, "claude-haiku-4-5");
});

test("llm: missing api key returns error status without a network call", async () => {
  const saved = process.env.ANTHROPIC_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  try {
    const stub = stubFetch();
    const r = await extractBrandsWithLlm({ promptText: "q", answerText: "a" }, { fetchImpl: stub.fetchImpl, sleepImpl: noSleep });
    assert.equal(r.status, "error");
    assert.equal(r.error, "anthropic_key_missing");
    assert.equal(stub.calls(), 0);
  } finally {
    if (saved !== undefined) process.env.ANTHROPIC_API_KEY = saved;
  }
});

test("llm: parseExtraction validates fields and tolerates prose around the JSON", () => {
  const parsed = parseExtraction('Here you go:\n{"brands":[{"name":"A","position":"2","sentiment":"great"},{"name":"","position":1},{"name":"B","position":2.4,"sentiment":"mixed"}],"answer_type":"weird","complete":"yes"}');
  assert.ok(parsed);
  assert.deepEqual(parsed.brands, [
    { name: "A", position: null, sentiment: null },
    { name: "B", position: 2, sentiment: "mixed" },
  ]);
  assert.equal(parsed.answerType, null);
  assert.equal(parsed.complete, null);
  assert.equal(parseExtraction("no json here"), null);
});

test("analyse: no_surface costs nothing and calls no fetch", async () => {
  const stub = stubFetch();
  const result = await analyseAnswer(raw({ status: "no_surface", answer_text: null }), brand, { fetchImpl: stub.fetchImpl, sleepImpl: noSleep, apiKey: TEST_KEY });
  assert.equal(result.status, "ok");
  assert.equal(result.answerType, "no_surface");
  assert.equal(result.brandMentioned, false);
  assert.equal(result.indeterminate, false);
  assert.equal(result.costUsd, 0);
  assert.equal(result.model, null);
  assert.equal(stub.calls(), 0);
});

test("analyse: error rows and empty answers are skipped without a fetch", async () => {
  const stub = stubFetch();
  const errored = await analyseAnswer(raw({ status: "error", answer_text: "irrelevant" }), brand, { fetchImpl: stub.fetchImpl, sleepImpl: noSleep, apiKey: TEST_KEY });
  assert.equal(errored.status, "skipped");
  assert.equal(errored.error, "raw_answer_error");
  const empty = await analyseAnswer(raw({ answer_text: "   " }), brand, { fetchImpl: stub.fetchImpl, sleepImpl: noSleep, apiKey: TEST_KEY });
  assert.equal(empty.status, "skipped");
  assert.equal(empty.error, "empty_answer");
  assert.equal(stub.calls(), 0);
});

// Changed 2026-09-08 (detection fix): an extractor claim is no longer sufficient on its own.
// A mention must be locatable in the answer text and clear the evidence gate, so a brand the
// model asserts but never names is reported as detected-without-a-prose-mention.
test("analyse: sentiment mapping, and an unlocatable extractor claim is not a mention", async () => {
  const stub = stubFetch({
    text: '{"brands":[{"name":"Dot and Key","position":1,"sentiment":"negative"},{"name":"Minimalist","position":2,"sentiment":"positive"}],"answer_type":"list","complete":true}',
  });
  const result = await analyseAnswer(
    raw({ answer_text: "Two Indian brands stand out: the vitamin C one from the Kolkata house, then Minimalist for its transparent labels." }),
    brand,
    { fetchImpl: stub.fetchImpl, sleepImpl: noSleep, apiKey: TEST_KEY }
  );
  assert.equal(result.brandMentioned, false);
  assert.equal(result.brandPosition, null);
  // Sentiment follows detection, not the prose gate: it is extractor output, not a mention count.
  assert.equal(result.brandSentiment, "negative");
  const target = result.brands.find((b) => b.isTarget);
  assert.equal(target?.source, "llm");
  // Not locatable in the text, so no position may be asserted.
  assert.equal(target?.position, null);
  const minimalist = result.brands.find((b) => b.competitorId === "comp_minimalist");
  assert.equal(minimalist?.sentiment, "positive");
  assert.equal(minimalist?.position, 1);
});

test("analyse: indeterminate only when the answer is a refusal and nothing was detected", async () => {
  const stub = stubFetch({ text: '{"brands":[],"answer_type":"refusal","complete":false}' });
  const refusal = await analyseAnswer(raw({ answer_text: "I cannot provide product recommendations for medical conditions." }), brand, {
    fetchImpl: stub.fetchImpl,
    sleepImpl: noSleep,
    apiKey: TEST_KEY,
  });
  assert.equal(refusal.indeterminate, true);
  assert.equal(refusal.brandMentioned, false);
  assert.equal(refusal.answerType, "refusal");
  const short = await analyseAnswer(raw({ answer_text: "Dot & Key." }), brand, { fetchImpl: stub.fetchImpl, sleepImpl: noSleep, apiKey: TEST_KEY });
  assert.equal(short.indeterminate, false);
  assert.equal(short.brandMentioned, true);
});

test("analyse: card, citation and citationVerified signals stay separate from prose mention", async () => {
  const stub = stubFetch({ text: '{"brands":[{"name":"Minimalist","position":1,"sentiment":"neutral"}],"answer_type":"single","complete":true}' });
  const verified = await analyseAnswer(
    raw({
      answer_text: "Minimalist is the usual answer for oily skin; see the linked page for a fuller comparison.",
      citations: [citation("https://www.dotandkey.com/blog/spf", "dotandkey.com", true)],
      shopping: [card("Dot & Key Vitamin C SPF 50", "Nykaa")],
    }),
    brand,
    { fetchImpl: stub.fetchImpl, sleepImpl: noSleep, apiKey: TEST_KEY }
  );
  assert.equal(verified.proseMention, false);
  assert.equal(verified.brandMentioned, false);
  assert.equal(verified.cardPresence, true);
  assert.equal(verified.citationPresence, true);
  assert.equal(verified.citationVerified, true);
  assert.equal(verified.brands.find((b) => b.isTarget), undefined);

  const unverified = await analyseAnswer(
    raw({
      answer_text: "Minimalist is the usual answer for oily skin; see the linked page for a fuller comparison.",
      citations: [citation("https://dotandkey.com/blog/spf", "dotandkey.com", false)],
    }),
    brand,
    { fetchImpl: stub.fetchImpl, sleepImpl: noSleep, apiKey: TEST_KEY }
  );
  assert.equal(unverified.citationPresence, true);
  assert.equal(unverified.citationVerified, false);
  assert.equal(unverified.cardPresence, false);
});
