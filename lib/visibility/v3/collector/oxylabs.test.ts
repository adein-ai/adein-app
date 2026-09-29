import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

process.env.OXYLABS_USERNAME = "test-user";
process.env.OXYLABS_PASSWORD = "test-pass";
// Both vendors credentialed, so these tests assert ROUTING rather than readiness.
process.env.BRIGHT_DATA_API_TOKEN = process.env.BRIGHT_DATA_API_TOKEN || "test-bd-token";
process.env.BRIGHT_DATA_SERP_ZONE = process.env.BRIGHT_DATA_SERP_ZONE || "test-zone";

import { recordToAnswer } from "./ingest.ts";
import {
  assertOxylabsJobId,
  fetchOxylabsRecords,
  isValidOxylabsJobId,
  oxylabsCountry,
  oxylabsSupportsMarket,
  submitOxylabsJobs,
  toBrightDataShape,
} from "./oxylabs.ts";
import { hasVendorJob } from "../worker.ts";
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

/** Minimal fetch stub: routes by URL shape, records every call. The handler may be async
    (awaited either way), so a concurrency test can make one call outlast another. */
function stubFetch(
  handler: (url: string, init?: RequestInit) => { status?: number; body: unknown } | Promise<{ status?: number; body: unknown }>
) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    const { status = 200, body } = await handler(String(url), init);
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

// --- concurrency (2026-09-13 dry-run speed fix) ---------------------------------------------

test("polling reads jobs concurrently and still maps each record to its own submission index, whichever finishes first", async () => {
  let inFlight = 0;
  let maxInFlight = 0;
  // Job 4 resolves fastest, job 1 slowest: a sequential loop would still return them in submission
  // order by luck, so this specifically proves indexing survives out-of-order completion.
  const yields: Record<string, number> = { "1111111": 12, "2222222": 8, "3333333": 4, "4444444": 1 };
  const { fetchImpl } = stubFetch(async (url) => {
    inFlight += 1;
    maxInFlight = Math.max(maxInFlight, inFlight);
    const id = Object.keys(yields).find((candidate) => url.includes(candidate));
    for (let i = 0; i < (id ? yields[id] : 1); i += 1) await Promise.resolve();
    inFlight -= 1;
    if (url.endsWith("/results")) return { body: FIXTURE.resultsResponse };
    return { body: { status: "done" } };
  });
  const records = await fetchOxylabsRecords(["1111111", "2222222", "3333333", "4444444"], "IN", { fetchImpl, sleepImpl: noSleep });
  assert.ok(records);
  assert.deepEqual(records.map((r) => r.index).sort((a, b) => a - b), [1, 2, 3, 4], "every submission index still present");
  assert.ok(maxInFlight > 1, `expected overlapping reads, saw at most ${maxInFlight} in flight at once`);
});

test("VISIBILITY_OXYLABS_POLL_CONCURRENCY narrows the pool without a deploy", async () => {
  process.env.VISIBILITY_OXYLABS_POLL_CONCURRENCY = "1";
  let inFlight = 0;
  let maxInFlight = 0;
  const { fetchImpl } = stubFetch(async (url) => {
    inFlight += 1;
    maxInFlight = Math.max(maxInFlight, inFlight);
    await Promise.resolve();
    inFlight -= 1;
    if (url.endsWith("/results")) return { body: FIXTURE.resultsResponse };
    return { body: { status: "done" } };
  });
  await fetchOxylabsRecords(["1111111", "2222222", "3333333"], "IN", { fetchImpl, sleepImpl: noSleep });
  assert.equal(maxInFlight, 1, "concurrency 1 must behave exactly like the old sequential loop");
  delete process.env.VISIBILITY_OXYLABS_POLL_CONCURRENCY;
});

test("submission is always one at a time: Oxylabs answers 429 to bursts, which drops prompts", async () => {
  const h = makeHarness();
  let inFlight = 0;
  let maxInFlight = 0;
  h.deps.submitOxylabsJobs = async () => {
    inFlight += 1;
    maxInFlight = Math.max(maxInFlight, inFlight);
    for (let i = 0; i < 5; i += 1) await Promise.resolve();
    inFlight -= 1;
    return { jobIds: [`2222${maxInFlight}${Math.random().toString().slice(2, 8)}`], submittedAt: h.clock.now.toISOString() };
  };
  const { run } = await auditRun(h);
  await executeRun(run.id, h.deps);
  assert.equal(maxInFlight, 1, "measured 2026-09-13: 2+ concurrent submits lost 3-6 of 16 prompts to 429");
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

// --- the double-spend guard ---------------------------------------------------------------

test("hasVendorJob sees a job in either shape, so an Oxylabs run is never re-submitted", () => {
  // Reverting this to a bare vendor_job_id check is what would buy every answer twice.
  assert.equal(hasVendorJob({ vendor_job_id: "sd_abc1234567", vendor_job_ids: [] }), true);
  assert.equal(hasVendorJob({ vendor_job_id: null, vendor_job_ids: ["7503206470301794305"] }), true);
  // A submission where every prompt was refused holds only empty slots: nothing was bought.
  assert.equal(hasVendorJob({ vendor_job_id: null, vendor_job_ids: ["", ""] }), false);
  assert.equal(hasVendorJob({ vendor_job_id: null, vendor_job_ids: [] }), false);
  // A partially refused submission DID buy something and must not be re-submitted.
  assert.equal(hasVendorJob({ vendor_job_id: null, vendor_job_ids: ["", "7503206470301794305"] }), true);
});

// --- market and engine routing guards ------------------------------------------------------

test("every market the product sells has an Oxylabs country name", () => {
  // BrandPanel.tsx MARKET_OPTIONS. A market missing here used to throw inside the paid call.
  for (const market of ["IN", "US", "GB", "CA", "AU", "DE", "FR", "NL", "SG", "AE", "JP", "BR"]) {
    assert.equal(oxylabsSupportsMarket(market), true, `${market} must be collectable`);
    assert.ok(oxylabsCountry(market).length > 0);
  }
});

test("an engine Oxylabs cannot serve is refused rather than collected as ChatGPT", async () => {
  const { fetchImpl } = stubFetch(() => ({ status: 202, body: { id: "1234567890" } }));
  // The request body hardcodes source:"chatgpt"; routing gemini here would store ChatGPT answers
  // under Gemini's name.
  await assert.rejects(
    () => submitOxylabsJobs([job("one", 0)], "IN", { fetchImpl, sleepImpl: noSleep }, "gemini"),
    /does not serve this engine/
  );
});

test("routing refuses a vendor that cannot serve the engine or market", () => {
  // Oxylabs has no country name for ZZ, so ChatGPT falls back to Bright Data rather than
  // submitting into a throw that would strand the budget reservation.
  assert.equal(collectorVendorFor("chatgpt", "ZZ"), "brightdata");
  assert.equal(collectorVendorFor("chatgpt", "IN"), "oxylabs");
});

test("with no Oxylabs credentials ChatGPT falls back to Bright Data instead of stranding a reservation", () => {
  const user = process.env.OXYLABS_USERNAME;
  const pass = process.env.OXYLABS_PASSWORD;
  delete process.env.OXYLABS_USERNAME;
  delete process.env.OXYLABS_PASSWORD;
  assert.equal(collectorVendorFor("chatgpt"), "brightdata");
  process.env.OXYLABS_USERNAME = user;
  process.env.OXYLABS_PASSWORD = pass;
});

test("with neither vendor credentialed no collector is offered at all", () => {
  const saved = { u: process.env.OXYLABS_USERNAME, p: process.env.OXYLABS_PASSWORD, b: process.env.BRIGHT_DATA_API_TOKEN };
  delete process.env.OXYLABS_USERNAME;
  delete process.env.OXYLABS_PASSWORD;
  delete process.env.BRIGHT_DATA_API_TOKEN;
  // null, not a vendor that will fail at submit time inside a paid reservation.
  assert.equal(collectorVendorFor("chatgpt"), null);
  assert.equal(collectorVendorFor("copilot"), null);
  process.env.OXYLABS_USERNAME = saved.u;
  process.env.OXYLABS_PASSWORD = saved.p;
  process.env.BRIGHT_DATA_API_TOKEN = saved.b;
});

// --- partial delivery ----------------------------------------------------------------------

test("at the deadline a partial delivery is taken rather than every paid answer discarded", async () => {
  const { fetchImpl } = stubFetch((url) => {
    if (url.endsWith("/results")) return { body: FIXTURE.resultsResponse };
    return { body: { status: url.includes("111") ? "done" : "running" } };
  });
  const ids = ["1111111", "2222222"];
  // Before the deadline: null, meaning poll again.
  assert.equal(await fetchOxylabsRecords(ids, "IN", { fetchImpl, sleepImpl: noSleep }), null);
  // At the deadline: take what finished. Discarding it would re-buy the whole run on the API.
  const partial = await fetchOxylabsRecords(ids, "IN", { fetchImpl, sleepImpl: noSleep }, { allowPartial: true });
  assert.ok(partial);
  assert.deepEqual(partial.map((r) => r.index), [1]);
});

test("one unreadable job waits until the deadline and then preserves fetched answers", async () => {
  const { fetchImpl } = stubFetch((url) => {
    if (url.includes("2222222")) throw new Error("network");
    if (url.endsWith("/results")) return { body: FIXTURE.resultsResponse };
    return { body: { status: "done" } };
  });
  const records = await fetchOxylabsRecords(["1111111", "2222222", "3333333"], "IN", { fetchImpl, sleepImpl: noSleep });
  assert.equal(records, null);
  const partial = await fetchOxylabsRecords(["1111111", "2222222", "3333333"], "IN", { fetchImpl, sleepImpl: noSleep }, { allowPartial: true });
  assert.ok(partial);
  assert.deepEqual(partial.map((r) => r.index), [1, 3]);
});

// Offline release regressions: run the actual worker and journal with in-memory storage.
import { makeHarness, seedWorkspace } from "../test-support/pipeline-harness.ts";
import { createBatch, getRun, markRun, vendorFor } from "../runs-store.ts";
import { executeRun, completeRun } from "../worker.ts";
import { promptHash } from "../hash.ts";
import { methodFor } from "../roster.ts";

async function auditRun(h: ReturnType<typeof makeHarness>, market = "IN") {
  const ws = seedWorkspace(h.db, { prompts: ["best project tools", "best team software"] });
  const jobs = h.db.rows("kb_prompts").map(row => ({ promptId: String(row.id), promptText: String(row.prompt_text), promptHash: promptHash(String(row.prompt_text)), isBranded: false }));
  const batch = await createBatch({ workspaceId: ws, kind: "scheduled", engines: [{ engine: "chatgpt", collectionMethod: "browser_collector", vendor: vendorFor("chatgpt", "browser_collector", market) }], market, language: "en", scheduledFor: "2026-09-09", promptJobs: jobs, runKeyPrefix: "audit-oxy" }, h.deps);
  return { run: batch.runs[0], jobs };
}

test("uncertain per-prompt purchases retain their holds and do not buy a fallback", async () => {
  const h = makeHarness();
  let calls = 0;
  h.deps.submitOxylabsJobs = async () => {
    calls++;
    if (calls === 2) throw new Error("response lost after acceptance");
    return { jobIds: ["1111111"], submittedAt: h.clock.now.toISOString() };
  };
  h.deps.fetchOxylabsRecords = async () => [{ index: 1, raw: { oxylabs_job_id: "1111111" } }];
  const { run, jobs } = await auditRun(h);
  await executeRun(run.id, h.deps);
  assert.deepEqual((await getRun(run.id, h.deps))?.vendor_job_ids, ["1111111", ""]);
  await completeRun(run.id, h.deps);
  assert.equal((await h.deps.paidJournal.read(`${run.id}:submission:${jobs[1].promptHash}`))?.ready, false);
  assert.equal(h.db.rows("visibility_runs").some(row => row.fallback_of === run.id), false);
  assert.equal(calls, 2);
});

test("recovery reuses each durable prompt id without another vendor purchase", async () => {
  const h = makeHarness();
  let calls = 0;
  h.deps.submitOxylabsJobs = async () => ({ jobIds: [`111111${++calls}`], submittedAt: h.clock.now.toISOString() });
  const { run } = await auditRun(h);
  await executeRun(run.id, h.deps);
  const ids = (await getRun(run.id, h.deps))?.vendor_job_ids;
  // Simulate lost aggregate run-row persistence after individual ids were journalled.
  await markRun(run.id, { status: "queued", vendor_job_ids: [], locked_at: null }, h.deps);
  await executeRun(run.id, h.deps);
  assert.equal(calls, 2);
  assert.deepEqual((await getRun(run.id, h.deps))?.vendor_job_ids, ids);
});

test("worker routes an unmapped Oxylabs market to Bright Data before reserving spend", async () => {
  const h = makeHarness();
  const { run } = await auditRun(h, "NZ");
  await executeRun(run.id, h.deps);
  assert.equal((await getRun(run.id, h.deps))?.vendor, "brightdata");
  assert.ok(h.calls.includes("trigger:chatgpt"));
  assert.equal(h.calls.some(call => call.startsWith("oxylabs:submit")), false);
  assert.equal(methodFor("chatgpt", "scheduled", { collectorOptOut: false, market: "NZ" }, true), "browser_collector");
});

test("all uncertain submissions remain recoverable without repeating a POST", async () => {
  const h = makeHarness();
  let calls = 0;
  h.deps.submitOxylabsJobs = async () => { calls++; throw new Error("lost response"); };
  const { run, jobs } = await auditRun(h);
  await executeRun(run.id, h.deps);
  await markRun(run.id, { status: "queued", locked_at: null }, h.deps);
  await executeRun(run.id, h.deps);
  assert.equal(calls, 2);
  for (const job of jobs) assert.equal((await h.deps.paidJournal.read(`${run.id}:submission:${job.promptHash}`))?.ready, false);
  assert.equal(h.db.rows("visibility_runs").some(row => row.fallback_of === run.id), false);
});

// --- straggler cutoff (founder call 2026-09-29) --------------------------------------------

async function stragglerRun(h: ReturnType<typeof makeHarness>, prompts: string[]) {
  const ws = seedWorkspace(h.db, { prompts });
  const jobs = h.db.rows("kb_prompts").filter((r) => r.workspace_id === ws).map((row) => ({ promptId: String(row.id), promptText: String(row.prompt_text), promptHash: promptHash(String(row.prompt_text)), isBranded: false }));
  const batch = await createBatch({ workspaceId: ws, kind: "on_demand", engines: [{ engine: "chatgpt", collectionMethod: "browser_collector", vendor: vendorFor("chatgpt", "browser_collector", "IN") }], market: "IN", language: "en", scheduledFor: "2026-09-29", promptJobs: jobs, runKeyPrefix: "straggler" }, h.deps);
  return batch.runs[0];
}

test("4 minutes after submission, 60% or more arrived: the collector answers stand, no API rebuy", async () => {
  const h = makeHarness();
  const prompts = Array.from({ length: 10 }, (_, i) => `straggler prompt number ${i + 1}`);
  h.deps.submitOxylabsJobs = async (jobs) => ({ jobIds: jobs.map((_, i) => `9${String(i).padStart(6, "0")}`), submittedAt: h.clock.now.toISOString() });
  const partialCalls: boolean[] = [];
  // 7 of 10 done; three stragglers never finish.
  h.deps.fetchOxylabsRecords = async (ids, _m, options) => {
    partialCalls.push(Boolean(options?.allowPartial));
    if (!options?.allowPartial) return null;
    return ids.slice(0, 7).map((id, i) => ({ index: i + 1, raw: { oxylabs_job_id: id, answer_text: `answer ${i}`, citations: [], web_search_triggered: true, country: "IN" } }));
  };
  const run = await stragglerRun(h, prompts);
  await executeRun(run.id, h.deps);
  // Under 4 minutes (3 in): poll again, nothing closed.
  h.clock.now = new Date(h.clock.now.getTime() + 3 * 60_000);
  await completeRun(run.id, h.deps);
  assert.equal(partialCalls.at(-1), false);
  assert.ok(["submitted", "running"].includes(String((await getRun(run.id, h.deps))?.status)));
  // Past 4 minutes with 7 of 10 (70%, over the 60% bar): take the 7, mark 3 missing, buy nothing on the API.
  h.clock.now = new Date(h.clock.now.getTime() + 90_000);
  await completeRun(run.id, h.deps);
  assert.equal(partialCalls.at(-1), true);
  const closed = await getRun(run.id, h.deps);
  assert.notEqual(closed?.status, "submitted");
  assert.equal(h.db.rows("visibility_raw_answers").filter((r) => r.run_id === run.id).length, 10);
  assert.equal(h.db.rows("visibility_raw_answers").filter((r) => r.run_id === run.id && r.status !== "error").length, 7);
  assert.equal(h.db.rows("visibility_runs").some((r) => r.fallback_of === run.id), false);
});

test("4 minutes after submission with nothing back, the run is re-bought on the API at once", async () => {
  const h = makeHarness();
  h.deps.submitOxylabsJobs = async (jobs) => ({ jobIds: jobs.map((_, i) => `8${String(i).padStart(6, "0")}`), submittedAt: h.clock.now.toISOString() });
  h.deps.fetchOxylabsRecords = async (_ids, _m, options) => (options?.allowPartial ? [] : null);
  const run = await stragglerRun(h, ["only prompt one", "only prompt two"]);
  await executeRun(run.id, h.deps);
  h.clock.now = new Date(h.clock.now.getTime() + 4 * 60_000 + 1_000);
  await completeRun(run.id, h.deps);
  assert.equal(h.db.rows("visibility_runs").some((r) => r.fallback_of === run.id), true);
});

test("4 minutes after submission under 60% arrived (5 of 10): the API fires at once", async () => {
  const h = makeHarness();
  const prompts = Array.from({ length: 10 }, (_, i) => `under bar prompt ${i + 1}`);
  h.deps.submitOxylabsJobs = async (jobs) => ({ jobIds: jobs.map((_, i) => `5${String(i).padStart(6, "0")}`), submittedAt: h.clock.now.toISOString() });
  h.deps.fetchOxylabsRecords = async (ids, _m, options) =>
    options?.allowPartial
      ? ids.slice(0, 5).map((id, i) => ({ index: i + 1, raw: { oxylabs_job_id: id, answer_text: `answer ${i}`, citations: [], web_search_triggered: true, country: "IN" } }))
      : null;
  const run = await stragglerRun(h, prompts);
  await executeRun(run.id, h.deps);
  h.clock.now = new Date(h.clock.now.getTime() + 4 * 60_000 + 1_000);
  await completeRun(run.id, h.deps);
  assert.equal(h.db.rows("visibility_runs").some((r) => r.fallback_of === run.id), true);
});

test("4 minutes after submission exactly 60% arrived (6 of 10): the collector answers stand", async () => {
  const h = makeHarness();
  const prompts = Array.from({ length: 10 }, (_, i) => `at bar prompt ${i + 1}`);
  h.deps.submitOxylabsJobs = async (jobs) => ({ jobIds: jobs.map((_, i) => `4${String(i).padStart(6, "0")}`), submittedAt: h.clock.now.toISOString() });
  h.deps.fetchOxylabsRecords = async (ids, _m, options) =>
    options?.allowPartial
      ? ids.slice(0, 6).map((id, i) => ({ index: i + 1, raw: { oxylabs_job_id: id, answer_text: `answer ${i}`, citations: [], web_search_triggered: true, country: "IN" } }))
      : null;
  const run = await stragglerRun(h, prompts);
  await executeRun(run.id, h.deps);
  h.clock.now = new Date(h.clock.now.getTime() + 4 * 60_000 + 1_000);
  await completeRun(run.id, h.deps);
  assert.equal(h.db.rows("visibility_runs").some((r) => r.fallback_of === run.id), false);
  assert.equal(h.db.rows("visibility_raw_answers").filter((r) => r.run_id === run.id && r.status !== "error").length, 6);
});

test("scheduled Oxylabs runs are not cut off at 4 minutes", async () => {
  const { isPastStragglerCutoff } = await import("../worker.ts");
  assert.equal(isPastStragglerCutoff({ started_at: "2026-09-29T06:00:00.000Z", created_at: "2026-09-29T06:00:00.000Z" }, new Date("2026-09-29T06:04:01.000Z")), true);
  assert.equal(isPastStragglerCutoff({ started_at: "2026-09-29T06:00:00.000Z", created_at: "2026-09-29T06:00:00.000Z" }, new Date("2026-09-29T06:03:59.000Z")), false);
  const h = makeHarness();
  let partial = false;
  h.deps.submitOxylabsJobs = async (jobs) => ({ jobIds: jobs.map((_, i) => `6${String(i).padStart(6, "0")}`), submittedAt: h.clock.now.toISOString() });
  h.deps.fetchOxylabsRecords = async (_ids, _m, options) => { partial = partial || Boolean(options?.allowPartial); return null; };
  const { run } = await auditRun(h);
  await executeRun(run.id, h.deps);
  h.clock.now = new Date(h.clock.now.getTime() + 6 * 60_000);
  await completeRun(run.id, h.deps);
  assert.equal(partial, false);
});
