import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

process.env.OXYLABS_USERNAME = "test-user";
process.env.OXYLABS_PASSWORD = "test-pass";

import { recordToAnswer } from "./ingest.ts";
import {
  assertOxylabsJobId,
  fetchOxylabsRecords,
  isValidOxylabsJobId,
  oxylabsCountry,
  submitOxylabsJobs,
  toBrightDataShape,
} from "./oxylabs.ts";
import { collectorVendorFor } from "../config.ts";
import type { PromptJob } from "../types.ts";

const FIXTURE = JSON.parse(
  readFileSync("lib/visibility/v3/__fixtures__/collector/oxylabs-chatgpt.json", "utf8")
) as { submitResponse: Record<string, unknown>; statusResponse: Record<string, unknown>; resultsResponse: { results: Array<{ content: Record<string, unknown> }> } };
const CONTENT = FIXTURE.resultsResponse.results[0].content;

function job(text: string, i: number): PromptJob {
  return { promptId: `p${i}`, promptText: text, promptHash: `h${i}`, isBranded: false };
}
const noSleep = async () => {};

/** Minimal fetch stub: routes by URL shape, records every call. */
function stubFetch(handler: (url: string, init?: RequestInit) => { status?: number; body: unknown }) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    const { status = 200, body } = handler(String(url), init);
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
  return { fetchImpl, calls };
}

// --- id validation ------------------------------------------------------------------------

test("job ids are validated before they reach a URL path", () => {
  assert.equal(isValidOxylabsJobId("7503206470301794305"), true);
  // Bright Data ids must not pass an Oxylabs check, and vice versa.
  assert.equal(isValidOxylabsJobId("sd_mtsgdwwg2etnalgzcu"), false);
  assert.equal(isValidOxylabsJobId("../../secrets"), false);
  assert.equal(isValidOxylabsJobId(""), false);
  assert.equal(isValidOxylabsJobId(12345), false);
  assert.throws(() => assertOxylabsJobId("../x"), /malformed/);
});

test("the captured fixture's real job id is accepted", () => {
  assert.equal(isValidOxylabsJobId(String(FIXTURE.submitResponse.id)), true);
});

// --- market translation -------------------------------------------------------------------

test("ISO markets become the country names Oxylabs expects", () => {
  assert.equal(oxylabsCountry("IN"), "India");
  assert.equal(oxylabsCountry("us"), "United States");
  // An unmapped market fails loudly rather than silently collecting from the wrong country.
  assert.throws(() => oxylabsCountry("ZZ"), /no Oxylabs country name/);
});

// --- record translation -------------------------------------------------------------------

test("a real Oxylabs response translates into the vocabulary ingest reads", () => {
  const raw = toBrightDataShape(CONTENT, "IN", "7503206470301794305");
  assert.equal(raw.answer_text, CONTENT.response_text);
  assert.equal(raw.answer_text_markdown, CONTENT.markdown_text);
  assert.equal(raw.model, CONTENT.llm_model);
  assert.equal(raw.web_search_triggered, true);
  // The ISO market, never the country name we sent: recordToAnswer compares this to context.market.
  assert.equal(raw.country, "IN");
  assert.equal((raw.citations as unknown[]).length, (CONTENT.citations as unknown[]).length);
  assert.equal((raw.shopping as unknown[]).length, (CONTENT.shopping_products as unknown[]).length);
});

test("citations get a position from their order, since Oxylabs supplies none", () => {
  const raw = toBrightDataShape(CONTENT, "IN", "1234567");
  const citations = raw.citations as Array<{ position: number; url: unknown }>;
  assert.deepEqual(citations.map((c) => c.position).slice(0, 4), [1, 2, 3, 4]);
  assert.equal(citations[0].url, (CONTENT.citations as Array<{ url: string }>)[0].url);
});

test("the translated record survives the real ingest path", () => {
  const raw = toBrightDataShape(CONTENT, "IN", "1234567");
  const answer = recordToAnswer("chatgpt", raw, { market: "IN", language: "en", vendorJobId: "1234567" });
  assert.equal(answer.status, "ok");
  assert.ok((answer.answerText ?? "").length > 100);
  assert.ok(answer.citations.length > 0, "citations survive canonicalisation");
  assert.ok(answer.shopping.length > 0, "shopping products survive");
  assert.equal(answer.model, CONTENT.llm_model);
});

test("a market mismatch is caught by ingest, not silently accepted", () => {
  // The adapter stamps the market it was asked for; ingest rejects a record collected elsewhere.
  const raw = toBrightDataShape(CONTENT, "US", "1234567");
  const answer = recordToAnswer("chatgpt", raw, { market: "IN", language: "en", vendorJobId: "1234567" });
  assert.equal(answer.status, "error");
  assert.match(answer.error ?? "", /country_mismatch/);
});

// --- submission ---------------------------------------------------------------------------

test("submit posts one job per prompt and keeps ids index-aligned", async () => {
  let n = 0;
  const { fetchImpl, calls } = stubFetch(() => ({ status: 202, body: { id: `100000000000000${n++}`, created_at: "2026-09-08T00:00:00Z" } }));
  const jobs = [job("one", 0), job("two", 1), job("three", 2)];
  const result = await submitOxylabsJobs(jobs, "IN", { fetchImpl, sleepImpl: noSleep });
  assert.equal(calls.length, 3, "one POST per prompt");
  assert.equal(result.jobIds.length, 3);
  const body = JSON.parse(String(calls[0].init?.body));
  assert.equal(body.source, "chatgpt");
  assert.equal(body.prompt, "one");
  assert.equal(body.geo_location, "India");
  assert.equal(body.search, true);
  assert.equal(body.parse, true);
});

test("a rejected prompt keeps its slot so later ids do not shift onto the wrong prompt", async () => {
  let i = 0;
  const { fetchImpl } = stubFetch(() => {
    i += 1;
    // The middle prompt is refused.
    if (i === 2) return { status: 400, body: { message: "bad" } };
    return { status: 202, body: { id: `20000000000000${i}` } };
  });
  const jobs = [job("one", 0), job("two", 1), job("three", 2)];
  const result = await submitOxylabsJobs(jobs, "IN", { fetchImpl, sleepImpl: noSleep });
  assert.equal(result.jobIds.length, 3, "one slot per prompt, always");
  assert.equal(result.jobIds[1], "", "the refused prompt holds an empty slot");
  assert.ok(result.jobIds[2], "the third prompt keeps its own id");
});

test("a submission where nothing was accepted fails rather than persisting an empty run", async () => {
  const { fetchImpl } = stubFetch(() => ({ status: 500, body: { message: "down" } }));
  await assert.rejects(() => submitOxylabsJobs([job("one", 0)], "IN", { fetchImpl, sleepImpl: noSleep }));
});

// --- collection ---------------------------------------------------------------------------

test("records are null while any job is still running, not an empty delivery", async () => {
  const { fetchImpl } = stubFetch((url) => {
    if (url.endsWith("/results")) return { body: FIXTURE.resultsResponse };
    return { body: { status: url.includes("111") ? "done" : "running" } };
  });
  const records = await fetchOxylabsRecords(["1111111", "2222222"], "IN", { fetchImpl, sleepImpl: noSleep });
  // null means "poll again"; an empty array would turn every prompt into a missing answer and
  // buy a fallback run for a snapshot that simply was not ready.
  assert.equal(records, null);
});

test("finished jobs come back stamped with their submission index", async () => {
  const { fetchImpl } = stubFetch((url) => {
    if (url.endsWith("/results")) return { body: FIXTURE.resultsResponse };
    return { body: { status: "done" } };
  });
  const records = await fetchOxylabsRecords(["1111111", "2222222"], "IN", { fetchImpl, sleepImpl: noSleep });
  assert.ok(records);
  assert.deepEqual(records.map((r) => r.index), [1, 2]);
});

test("an empty slot is skipped but does not shift the indexes of the jobs around it", async () => {
  const { fetchImpl } = stubFetch((url) => {
    if (url.endsWith("/results")) return { body: FIXTURE.resultsResponse };
    return { body: { status: "done" } };
  });
  // Prompt 2 was never accepted at submit time.
  const records = await fetchOxylabsRecords(["1111111", "", "3333333"], "IN", { fetchImpl, sleepImpl: noSleep });
  assert.ok(records);
  assert.deepEqual(records.map((r) => r.index), [1, 3], "index 2 is absent, 3 stays 3");
});

test("a faulted job is dropped without blocking the rest of the run", async () => {
  const { fetchImpl } = stubFetch((url) => {
    if (url.endsWith("/results")) return { body: FIXTURE.resultsResponse };
    return { body: { status: url.includes("111") ? "faulted" : "done" } };
  });
  const records = await fetchOxylabsRecords(["1111111", "2222222"], "IN", { fetchImpl, sleepImpl: noSleep });
  assert.ok(records);
  assert.deepEqual(records.map((r) => r.index), [2]);
});

// --- routing ------------------------------------------------------------------------------

test("only chatgpt routes to Oxylabs; the engines it cannot serve stay on Bright Data", () => {
  assert.equal(collectorVendorFor("chatgpt"), "oxylabs");
  // Verified 2026-09-08: Oxylabs returns 400 Unsupported source for these.
  assert.equal(collectorVendorFor("copilot"), "brightdata");
  assert.equal(collectorVendorFor("ai_overview"), "brightdata");
  assert.equal(collectorVendorFor("ai_mode"), "brightdata");
  assert.equal(collectorVendorFor("gemini"), "brightdata");
});

test("an env override can move an engine between vendors without a deploy", () => {
  process.env.VISIBILITY_COLLECTOR_VENDOR_CHATGPT = "brightdata";
  assert.equal(collectorVendorFor("chatgpt"), "brightdata");
  delete process.env.VISIBILITY_COLLECTOR_VENDOR_CHATGPT;
  assert.equal(collectorVendorFor("chatgpt"), "oxylabs");
  // An unknown vendor name is ignored rather than routing into nothing.
  process.env.VISIBILITY_COLLECTOR_VENDOR_GEMINI = "nonsense";
  assert.equal(collectorVendorFor("gemini"), "brightdata");
  delete process.env.VISIBILITY_COLLECTOR_VENDOR_GEMINI;
});
