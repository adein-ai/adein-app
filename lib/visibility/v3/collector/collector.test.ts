import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { COLLECTOR_MAX_RECORD_BYTES, COLLECTOR_MAX_RECORDS_PER_JOB, COLLECTOR_MAX_SNAPSHOT_BYTES } from "../constants.ts";
import type { EngineId } from "../constants.ts";
import type { CollectorJobRecord, PromptJob } from "../types.ts";
import {
  COLLECTOR_MAX_WIRE_BYTES,
  readSnapshotRecords,
  CollectorInputError,
  CollectorNotConfiguredError,
  fetchCollectorProgress,
  fetchCollectorSnapshot,
  readBodyCapped,
  runSerpAiOverview,
  triggerCollectorJob,
} from "./client.ts";
import { mapSnapshotToJobs, recordToAnswer, schemaCheck } from "./ingest.ts";
import { isCollectorEngineConfigured } from "./index.ts";

// Tests never touch the network: fetch is stubbed and the token is a dummy so the config getter is satisfied.
process.env.BRIGHT_DATA_API_TOKEN = "test-token-not-real";
delete process.env.BRIGHT_DATA_SERP_ZONE;
delete process.env.VISIBILITY_ENGINE_DISABLED;

const FIXTURE_DIR = path.resolve(process.cwd(), "lib/visibility/v3/__fixtures__/collector");
const FIXTURE_ENGINES: EngineId[] = ["chatgpt", "gemini", "copilot", "ai_mode"];

function fixtureRecords(engine: EngineId): Array<Record<string, unknown>> {
  const parsed = JSON.parse(readFileSync(path.join(FIXTURE_DIR, `${engine}.json`), "utf8"));
  return parsed.records as Array<Record<string, unknown>>;
}

const CONTEXT = { market: "IN", language: "en", vendorJobId: "sd_testsnapshot01" };

function job(i: number): PromptJob {
  return { promptId: `p${i}`, promptText: `prompt ${i}`, promptHash: `hash${i}`, isBranded: false };
}

interface CapturedRequest {
  url: string;
  init: RequestInit;
}

function stubFetch(
  handler: (url: string, init: RequestInit) => Response | Promise<Response>,
  captured: CapturedRequest[] = []
): { fetchImpl: typeof fetch; captured: CapturedRequest[] } {
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    captured.push({ url, init: init ?? {} });
    return handler(url, init ?? {});
  }) as typeof fetch;
  return { fetchImpl, captured };
}

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
}

const noSleep = async () => undefined;

// ---------- ingest: fixtures ----------

for (const engine of FIXTURE_ENGINES) {
  test(`recordToAnswer maps every ${engine} fixture record to an ok answer`, () => {
    for (const record of fixtureRecords(engine)) {
      const answer = recordToAnswer(engine, record, CONTEXT);
      assert.equal(answer.status, "ok", `${engine} record index ${String(record.index)} error=${answer.error}`);
      assert.ok(answer.answerText && answer.answerText.length > 100);
      assert.equal(answer.vendorJobId, CONTEXT.vendorJobId);
      assert.ok(answer.costUsd > 0);
      assert.equal(answer.searchMode, engine === "chatgpt" ? "forced" : "vendor_default");
      assert.ok(answer.answerSectionHtml === null || Buffer.byteLength(answer.answerSectionHtml, "utf8") <= 65_536);
      assert.ok(!("answer_html" in answer));
      for (const c of answer.citations) {
        assert.equal(c.verified, true);
        assert.ok(!/utm_source=/.test(c.url), `tracking tag survived: ${c.url}`);
        assert.ok(!/^google\./.test(c.domain) && c.domain !== "google.com", `google wrapper survived: ${c.url}`);
      }
    }
  });
}

test("chatgpt fixture: citations, consulted sources, shopping cards, search flag", () => {
  const [located, unlocated] = fixtureRecords("chatgpt");
  const answer = recordToAnswer("chatgpt", located, CONTEXT);
  assert.equal(answer.searchUsed, true);
  assert.equal(answer.model, null);
  assert.equal(answer.citations.length, 4);
  assert.equal(answer.citations[0].domain, "nykaa.com");
  assert.equal(answer.citations[0].url, "https://www.nykaa.com/beauty-blog/dermatologist-recommended-sunscreens-india-2026");
  assert.equal(answer.sourcesConsulted.length, 6);
  assert.equal(answer.shopping.length, 4);
  assert.deepEqual(
    { ...answer.shopping[0] },
    { title: "Re'equil Ultra Matte Dry Touch Sunscreen SPF 50 PA++++", seller: "Re'equil + others", price: 580.5, currency: "INR", link: null, rating: 4.6 }
  );
  assert.deepEqual(answer.ads, []);
  assert.ok(answer.latencyMs !== null && answer.latencyMs > 0);
  assert.ok(answer.answerMarkdown && answer.answerMarkdown.startsWith("*"));
  // The vendor ran the twin without a country: no country echoed means no mismatch, and no cards.
  const twin = recordToAnswer("chatgpt", unlocated, CONTEXT);
  assert.equal(twin.status, "ok");
  assert.equal(twin.shopping.length, 0);
});

test("gemini fixture: model, 1-based citation positions, no shopping", () => {
  const [record] = fixtureRecords("gemini");
  const answer = recordToAnswer("gemini", record, CONTEXT);
  assert.equal(answer.model, "Flash-Lite");
  assert.equal(answer.searchUsed, null);
  assert.equal(answer.citations.length, 2);
  assert.equal(answer.citations[0].position, 1);
  assert.equal(answer.citations[0].domain, "cutiskart.com");
  assert.ok(!answer.citations[0].url.includes("#"));
  assert.equal(answer.shopping.length, 0);
});

test("copilot fixture: sources become citations, products become shopping, copilot.com tag stripped", () => {
  const [record] = fixtureRecords("copilot");
  const answer = recordToAnswer("copilot", record, CONTEXT);
  assert.equal(answer.citations.length, 5);
  assert.equal(answer.citations[0].domain, "vijaysales.com");
  assert.equal(answer.citations[0].position, 1);
  assert.equal(answer.shopping.length, 5);
  assert.equal(answer.shopping[0].price, 629);
  assert.equal(answer.shopping[0].currency, "INR");
  assert.ok(answer.shopping[0].link?.startsWith("https://www.vijaysales.com/"));
});

test("ai_mode fixture: opaque google redirects dropped, real citations kept, shopping parsed", () => {
  const [earbuds, sunscreen] = fixtureRecords("ai_mode");
  const first = recordToAnswer("ai_mode", earbuds, CONTEXT);
  // Every citation is a google.com/goto token and links_attached holds only Google Shopping links.
  assert.equal(first.citations.length, 0);
  assert.equal(first.shopping.length, 3);
  assert.deepEqual(
    { ...first.shopping[0] },
    { title: "Realme Buds T310", seller: "JioMart Electronics & more", price: 2399, currency: "INR", link: first.shopping[0].link, rating: 4.44 }
  );
  const second = recordToAnswer("ai_mode", sunscreen, CONTEXT);
  assert.deepEqual(
    second.citations.map((c) => c.domain),
    ["amazon.in", "nykaa.com"]
  );
});

test("recordToAnswer: unwraps google.com/url redirects for ai_mode", () => {
  const answer = recordToAnswer(
    "ai_mode",
    {
      answer_text: "An answer long enough to count as text for this test.",
      country: "IN",
      citations: [{ url: "https://www.google.com/url?q=" + encodeURIComponent("https://example.com/page?utm_source=chatgpt.com&x=1"), title: "Example" }],
    },
    CONTEXT
  );
  assert.equal(answer.citations.length, 1);
  assert.equal(answer.citations[0].url, "https://example.com/page?x=1");
});

test("recordToAnswer: page build id is extracted and the full HTML is never carried", () => {
  const html = `<html data-build="prod-abc123"><body>${"x".repeat(100)}</body></html>`;
  const answer = recordToAnswer(
    "chatgpt",
    { answer_text: "Some answer text", citations: [], web_search_triggered: true, country: "IN", answer_html: html, answer_section_html: "<li>section</li>" },
    CONTEXT
  );
  assert.equal(answer.pageBuildId, "prod-abc123");
  assert.equal(answer.answerSectionHtml, "<li>section</li>");
  assert.ok(!JSON.stringify(answer).includes("<html"));
});

test("recordToAnswer: answer_section_html is capped at the storage limit", () => {
  const big = "<p>" + "y".repeat(70_000) + "</p>";
  const answer = recordToAnswer("gemini", { answer_text: "Some answer text", country: "IN", answer_section_html: big }, CONTEXT);
  assert.ok(answer.answerSectionHtml && Buffer.byteLength(answer.answerSectionHtml, "utf8") <= 65_536);
});

test("recordToAnswer: country mismatch, empty answer and vendor errors become error rows", () => {
  const [located] = fixtureRecords("chatgpt");
  const mismatch = recordToAnswer("chatgpt", located, { ...CONTEXT, market: "US" });
  assert.equal(mismatch.status, "error");
  assert.ok(mismatch.error?.startsWith("country_mismatch"));
  assert.equal(mismatch.answerText, null);

  const empty = recordToAnswer("gemini", { answer_text: "   \nSources\n  ", country: "IN" }, CONTEXT);
  assert.equal(empty.status, "error");
  assert.equal(empty.error, "empty_answer");

  const vendor = recordToAnswer("copilot", { error: "Page did not load", answer_text: "irrelevant", sources: [] }, CONTEXT);
  assert.equal(vendor.status, "error");
  assert.ok(vendor.error?.startsWith("vendor_error:"));
  assert.ok(vendor.costUsd > 0);
});

test("L14: a surface that can be absent (ai_mode, copilot, ai_overview) with an empty answer is observed as no_surface; a vendor warning is not an error", () => {
  const aiMode = recordToAnswer("ai_mode", { answer_text: "", country: "IN", warning: "AI answer not shown" }, CONTEXT);
  assert.equal(aiMode.status, "no_surface");
  assert.equal(aiMode.error, null);
  assert.equal(aiMode.searchMode, "none");
  const copilot = recordToAnswer("copilot", { answer_text: "   ", sources: [], country: "IN" }, CONTEXT);
  assert.equal(copilot.status, "no_surface");
  // A warning on a record that carries an answer leaves the answer intact.
  const warned = recordToAnswer("gemini", { answer_text: "Real answer text", country: "IN", warning: "slow page" }, CONTEXT);
  assert.equal(warned.status, "ok");
  assert.equal(warned.answerText, "Real answer text");
  // Engines that always answer keep treating an empty record as a collection error (drives delivery ratio).
  const chatgpt = recordToAnswer("chatgpt", { answer_text: "", citations: [], web_search_triggered: true, country: "IN" }, CONTEXT);
  assert.equal(chatgpt.status, "error");
  assert.equal(chatgpt.error, "empty_answer");
  // A real vendor error is still an error.
  const failed = recordToAnswer("ai_mode", { error: "Page did not load", answer_text: "" }, CONTEXT);
  assert.equal(failed.status, "error");
  assert.match(failed.error ?? "", /^vendor_error/);
});

test("S8: a vendor country that is not an ISO alpha-2 code is treated as unreported, never echoed into an error", () => {
  const junk = recordToAnswer("gemini", { answer_text: "fine", country: "<script>alert(1)</script> United States of America" }, CONTEXT);
  assert.equal(junk.status, "ok");
  assert.equal(junk.error, null);
  const mismatch = recordToAnswer("gemini", { answer_text: "fine", country: "us" }, CONTEXT);
  assert.equal(mismatch.status, "error");
  assert.equal(mismatch.error, "country_mismatch: expected IN, vendor ran US");
  const echoed = recordToAnswer("gemini", { answer_text: "fine", input: { country: "IN" } }, CONTEXT);
  assert.equal(echoed.status, "ok");
});

test("schemaCheck passes every fixture and lists missing fields otherwise", () => {
  for (const engine of FIXTURE_ENGINES) {
    for (const record of fixtureRecords(engine)) assert.deepEqual(schemaCheck(engine, record), { ok: true, missing: [] });
  }
  assert.deepEqual(schemaCheck("chatgpt", { answer_text: "x" }), { ok: false, missing: ["citations", "web_search_triggered"] });
  assert.deepEqual(schemaCheck("copilot", { sources: [] }), { ok: false, missing: ["answer_text"] });
  assert.deepEqual(schemaCheck("perplexity", {}), { ok: false, missing: ["answer_text"] });
});

test("mapSnapshotToJobs maps by 1-based index and returns null for a missing index", () => {
  const jobs = [job(1), job(2), job(3)];
  const records: CollectorJobRecord[] = [
    { index: 3, raw: { answer_text: "Third answer text", country: "IN" } },
    { index: 1, raw: { answer_text: "First answer text", country: "IN" } },
    { index: -1, raw: { answer_text: "Orphan without index" } },
  ];
  const mapped = mapSnapshotToJobs(records, jobs, { ...CONTEXT, engine: "gemini" });
  assert.equal(mapped.length, 3);
  assert.equal(mapped[0].job.promptId, "p1");
  assert.equal(mapped[0].answer?.answerText, "First answer text");
  assert.equal(mapped[1].answer, null);
  assert.equal(mapped[2].answer?.answerText, "Third answer text");
});

// ---------- client: trigger ----------

test("triggerCollectorJob builds the vendor URL and body per engine", async () => {
  const expectations: Array<{ engine: EngineId; url: string; dataset: string }> = [
    { engine: "chatgpt", url: "https://chatgpt.com/", dataset: "gd_m7aof0k82r803d5bjm" },
    { engine: "gemini", url: "https://gemini.google.com", dataset: "gd_mbz66arm2mf9cu856y" },
    { engine: "copilot", url: "https://copilot.microsoft.com", dataset: "gd_m7di5jy6s9geokz8w" },
    { engine: "ai_mode", url: "https://www.google.com", dataset: "gd_mcswdt6z2elth3zqr2" },
    { engine: "perplexity", url: "https://www.perplexity.ai", dataset: "gd_m7dhdot1vw9a7gc1n" },
  ];
  for (const expected of expectations) {
    const { fetchImpl, captured } = stubFetch(() => jsonResponse({ snapshot_id: "sd_abc123def456" }));
    const result = await triggerCollectorJob(
      { engine: expected.engine, jobs: [job(1), job(2)], market: "IN", language: "en" },
      { fetchImpl, now: () => new Date("2026-09-07T00:00:00Z") }
    );
    assert.equal(result.vendorJobId, "sd_abc123def456");
    assert.equal(result.submittedAt, "2026-09-07T00:00:00.000Z");
    assert.equal(captured.length, 1);
    const url = new URL(captured[0].url);
    assert.equal(url.origin + url.pathname, "https://api.brightdata.com/datasets/v3/trigger");
    assert.equal(url.searchParams.get("dataset_id"), expected.dataset);
    assert.equal(url.searchParams.get("format"), "json");
    assert.equal(url.searchParams.get("include_errors"), "true");
    assert.equal(url.searchParams.get("notify"), null);
    assert.equal(captured[0].init.method, "POST");
    const headers = captured[0].init.headers as Record<string, string>;
    assert.equal(headers.Authorization, "Bearer test-token-not-real");
    const body = JSON.parse(String(captured[0].init.body)) as Array<Record<string, unknown>>;
    assert.equal(body.length, 2);
    assert.deepEqual(Object.keys(body[0]).sort(), expected.engine === "chatgpt" ? ["country", "index", "prompt", "url", "web_search"] : ["country", "index", "prompt", "url"]);
    assert.equal(body[0].url, expected.url);
    assert.equal(body[0].country, "IN");
    assert.equal(body[0].index, 1);
    assert.equal(body[1].index, 2);
    assert.equal(body[1].prompt, "prompt 2");
    if (expected.engine === "chatgpt") assert.equal(body[0].web_search, true);
  }
});

test("triggerCollectorJob adds webhook params only when a webhook is given", async () => {
  const { fetchImpl, captured } = stubFetch(() => jsonResponse({ snapshot_id: "sd_abc123def456" }));
  await triggerCollectorJob(
    { engine: "chatgpt", jobs: [job(1)], market: "IN", language: "en", webhook: { url: "https://app.example.com/api/webhooks/brightdata", authHeader: "Bearer whsec" } },
    { fetchImpl }
  );
  const url = new URL(captured[0].url);
  assert.equal(url.searchParams.get("notify"), "true");
  assert.equal(url.searchParams.get("endpoint"), "https://app.example.com/api/webhooks/brightdata");
  assert.equal(url.searchParams.get("auth_header"), "Bearer whsec");
  assert.equal(url.searchParams.get("uncompressed_webhook"), "true");
  await assert.rejects(
    triggerCollectorJob({ engine: "chatgpt", jobs: [job(1)], market: "IN", language: "en", webhook: { url: "http://insecure.example.com/x", authHeader: "a" } }, { fetchImpl }),
    CollectorInputError
  );
});

test("triggerCollectorJob validates input before any network call", async () => {
  const { fetchImpl, captured } = stubFetch(() => jsonResponse({ snapshot_id: "sd_abc123def456" }));
  await assert.rejects(triggerCollectorJob({ engine: "chatgpt", jobs: [job(1)], market: "in", language: "en" }, { fetchImpl }), CollectorInputError);
  await assert.rejects(triggerCollectorJob({ engine: "chatgpt", jobs: [], market: "IN", language: "en" }, { fetchImpl }), CollectorInputError);
  const tooMany = Array.from({ length: COLLECTOR_MAX_RECORDS_PER_JOB + 1 }, (_, i) => job(i));
  await assert.rejects(triggerCollectorJob({ engine: "chatgpt", jobs: tooMany, market: "IN", language: "en" }, { fetchImpl }), CollectorInputError);
  await assert.rejects(triggerCollectorJob({ engine: "ai_overview", jobs: [job(1)], market: "IN", language: "en" }, { fetchImpl }), CollectorNotConfiguredError);
  await assert.rejects(triggerCollectorJob({ engine: "claude", jobs: [job(1)], market: "IN", language: "en" }, { fetchImpl }), CollectorNotConfiguredError);
  assert.equal(captured.length, 0);
});

test("triggerCollectorJob rejects a malformed snapshot id from the vendor", async () => {
  const { fetchImpl } = stubFetch(() => jsonResponse({ snapshot_id: "../../etc" }));
  await assert.rejects(triggerCollectorJob({ engine: "gemini", jobs: [job(1)], market: "IN", language: "en" }, { fetchImpl }), /snapshot_id/);
});

test("triggerCollectorJob does not repeat a non-idempotent purchase after an ambiguous 503", async () => {
  let calls = 0;
  const { fetchImpl } = stubFetch(() => (calls++ === 0 ? new Response("busy", { status: 503 }) : jsonResponse({ snapshot_id: "sd_abc123def456" })));
  await assert.rejects(triggerCollectorJob({ engine: "gemini", jobs: [job(1)], market: "IN", language: "en" }, { fetchImpl, sleepImpl: noSleep }));
  assert.equal(calls, 1, "a retry could buy the same vendor job twice");
});

// ---------- client: progress + snapshot ----------

test("fetchCollectorProgress maps vendor status and counts", async () => {
  const { fetchImpl, captured } = stubFetch(() => jsonResponse({ status: "ready", records: 30, errors: 1 }));
  const progress = await fetchCollectorProgress("sd_abc123def456", { fetchImpl });
  assert.equal(captured[0].url, "https://api.brightdata.com/datasets/v3/progress/sd_abc123def456");
  assert.deepEqual({ status: progress.status, records: progress.records, errors: progress.errors }, { status: "ready", records: 30, errors: 1 });
  const { fetchImpl: odd } = stubFetch(() => jsonResponse({ status: "collecting" }));
  assert.equal((await fetchCollectorProgress("sd_abc123def456", { fetchImpl: odd })).status, "unknown");
});

test("fetchCollectorSnapshot returns null on 202 and records otherwise", async () => {
  const { fetchImpl: pending } = stubFetch(() => new Response("", { status: 202 }));
  assert.equal(await fetchCollectorSnapshot("sd_abc123def456", { fetchImpl: pending }), null);

  const { fetchImpl, captured } = stubFetch(() =>
    jsonResponse([
      { index: 2, answer_text: "two" },
      { input: { index: 1 }, answer_text: "one" },
      { answer_text: "no index at all" },
    ])
  );
  const records = await fetchCollectorSnapshot("sd_abc123def456", { fetchImpl });
  assert.equal(captured[0].url, "https://api.brightdata.com/datasets/v3/snapshot/sd_abc123def456?format=ndjson");
  assert.deepEqual(records?.map((r) => r.index), [2, 1, -1]);

  const { fetchImpl: single } = stubFetch(() => jsonResponse({ index: 1, answer_text: "one" }));
  assert.equal((await fetchCollectorSnapshot("sd_abc123def456", { fetchImpl: single }))?.length, 1);
});

test("fetchCollectorSnapshot replaces an oversized record with an error stub", async () => {
  const huge = "h".repeat(COLLECTOR_MAX_RECORD_BYTES + 10);
  const { fetchImpl } = stubFetch(() => jsonResponse([{ index: 1, answer_text: huge }, { index: 2, answer_text: "fine" }]));
  const records = await fetchCollectorSnapshot("sd_abc123def456", { fetchImpl });
  assert.equal(records?.length, 2);
  assert.equal(records?.[0].raw.error, "record_too_large");
  assert.ok(!("answer_text" in (records?.[0].raw ?? {})));
  assert.equal(records?.[1].raw.answer_text, "fine");
});

test("large browser transport fields do not discard a valid paid answer", async () => {
  const { fetchImpl } = stubFetch(() => jsonResponse({
    index: 1, country: "IN", answer_text: "A valid answer", citations: [], web_search_triggered: true,
    answer_html: '<html data-build="prod-test">' + "x".repeat(2_000_000),
    response_raw: "x".repeat(3_000_000), answer_section_html: "x".repeat(90_000),
  }));
  const records = await fetchCollectorSnapshot("sd_abc123def456", { fetchImpl });
  const raw = records![0].raw;
  assert.equal(records![0].index, 1);
  assert.equal(raw.country, "IN");
  assert.equal(raw.answer_text, "A valid answer");
  assert.ok(!("answer_html" in raw));
  assert.ok(!("response_raw" in raw));
  assert.ok(Buffer.byteLength(String(raw.answer_section_html)) <= 65_536);
  const answer = recordToAnswer("chatgpt", raw, CONTEXT);
  assert.equal(answer.status, "ok");
  assert.equal(answer.pageBuildId, "prod-test");
});

test("S4: a chunked snapshot over the ceiling is rejected while streaming, without buffering the whole body", async () => {
  const chunk = new TextEncoder().encode("x".repeat(1_000_000));
  let pulled = 0;
  const endless = () =>
    new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled += 1;
        controller.enqueue(chunk);
      },
    });
  // No content-length header: the declared-size guard cannot help, only the streaming cap can.
  const response = new Response(endless(), { status: 200 });
  await assert.rejects(readBodyCapped(response, COLLECTOR_MAX_SNAPSHOT_BYTES), (err: Error) => /size ceiling/.test(err.message));
  const ceilingChunks = Math.ceil(COLLECTOR_MAX_SNAPSHOT_BYTES / chunk.byteLength);
  assert.ok(pulled <= ceilingChunks + 2, `stopped reading after ${pulled} chunks`);

  const { fetchImpl } = stubFetch(() => new Response(endless(), { status: 200 }));
  await assert.rejects(fetchCollectorSnapshot("sd_abc123def456", { fetchImpl }), (err: Error) => /size ceiling/.test(err.message));

  const declared = stubFetch(() => new Response("[]", { status: 200, headers: { "content-length": String(COLLECTOR_MAX_WIRE_BYTES + 1) } }));
  await assert.rejects(fetchCollectorSnapshot("sd_abc123def456", { fetchImpl: declared.fetchImpl }), (err: Error) => /size ceiling/.test(err.message));

  const small = await readBodyCapped(new Response("[1,2]", { status: 200 }), 100);
  assert.equal(small, "[1,2]");
});

test("snapshot and progress reject an invalid snapshot id before any network call", async () => {
  const { fetchImpl, captured } = stubFetch(() => jsonResponse([]));
  for (const bad of ["sd_ABC", "../x", "sd_abc", "sd_abc123def456?x=1", "gd_m7aof0k82r803d5bjm", ""]) {
    await assert.rejects(fetchCollectorSnapshot(bad, { fetchImpl }), CollectorInputError);
    await assert.rejects(fetchCollectorProgress(bad, { fetchImpl }), CollectorInputError);
  }
  assert.equal(captured.length, 0);
});

// ---------- client: SERP AI Overviews ----------

test("runSerpAiOverview throws CollectorNotConfiguredError without a zone", async () => {
  delete process.env.BRIGHT_DATA_SERP_ZONE;
  const { fetchImpl, captured } = stubFetch(() => jsonResponse({}));
  await assert.rejects(runSerpAiOverview({ promptText: "best whey protein", market: "IN", language: "en" }, { fetchImpl }), CollectorNotConfiguredError);
  assert.equal(captured.length, 0);
});

test("runSerpAiOverview parses an overview into an ok answer with verified references", async () => {
  process.env.BRIGHT_DATA_SERP_ZONE = "serp_test_zone";
  try {
    const { fetchImpl, captured } = stubFetch(() =>
      jsonResponse({
        ai_overview: {
          texts: [
            { type: "paragraph", snippet: "Whey isolate suits beginners who want low lactose.", reference_indexes: [0] },
            { type: "list", snippet: "Optimum Nutrition Gold Standard is widely available.", reference_indexes: [1] },
          ],
          references: [
            { href: "https://www.healthkart.com/blog/whey?utm_source=chatgpt.com", title: "HealthKart guide", source: "HealthKart", index: 0 },
            { href: "https://www.optimumnutrition.com/", title: "ON", source: "ON", index: 1 },
          ],
        },
      })
    );
    const answer = await runSerpAiOverview({ promptText: "best whey protein for beginners", market: "IN", language: "en" }, { fetchImpl });
    assert.equal(captured[0].url, "https://api.brightdata.com/request");
    const body = JSON.parse(String(captured[0].init.body)) as { zone: string; url: string; format: string };
    assert.equal(body.zone, "serp_test_zone");
    assert.equal(body.format, "raw");
    const serp = new URL(body.url);
    assert.equal(serp.origin + serp.pathname, "https://www.google.com/search");
    assert.equal(serp.searchParams.get("q"), "best whey protein for beginners");
    assert.equal(serp.searchParams.get("gl"), "in");
    assert.equal(serp.searchParams.get("hl"), "en");
    assert.equal(serp.searchParams.get("brd_json"), "1");
    assert.equal(serp.searchParams.get("brd_ai_overview"), "2");
    assert.equal(answer.status, "ok");
    assert.ok(answer.answerText?.includes("Whey isolate"));
    assert.equal(answer.citations.length, 2);
    assert.equal(answer.citations[0].url, "https://www.healthkart.com/blog/whey");
    assert.equal(answer.citations[0].verified, true);
    assert.equal(answer.citations[1].position, 2);
    assert.equal(answer.searchMode, "vendor_default");
    assert.ok(answer.costUsd > 0);
    assert.equal(answer.vendorJobId, null);
  } finally {
    delete process.env.BRIGHT_DATA_SERP_ZONE;
  }
});

test("runSerpAiOverview reports no_surface on the vendor warning header or a missing key", async () => {
  process.env.BRIGHT_DATA_SERP_ZONE = "serp_test_zone";
  try {
    const { fetchImpl: warned } = stubFetch(() =>
      jsonResponse({ organic: [] }, 200, { "x-brd-warning": "AI Overview did not appear on original SERP" })
    );
    const a = await runSerpAiOverview({ promptText: "x", market: "IN", language: "en" }, { fetchImpl: warned });
    assert.equal(a.status, "no_surface");
    assert.equal(a.error, null);
    assert.ok(a.costUsd > 0);
    const { fetchImpl: missing } = stubFetch(() => jsonResponse({ organic: [{ link: "https://example.com" }] }));
    const b = await runSerpAiOverview({ promptText: "x", market: "IN", language: "en" }, { fetchImpl: missing });
    assert.equal(b.status, "no_surface");
    const { fetchImpl: failing } = stubFetch(() => new Response("nope", { status: 401 }));
    const c = await runSerpAiOverview({ promptText: "x", market: "IN", language: "en" }, { fetchImpl: failing });
    assert.equal(c.status, "error");
    assert.ok(c.error?.startsWith("auth"));
  } finally {
    delete process.env.BRIGHT_DATA_SERP_ZONE;
  }
});

// ---------- index ----------

test("isCollectorEngineConfigured follows token, dataset, zone and kill switch", () => {
  delete process.env.BRIGHT_DATA_SERP_ZONE;
  delete process.env.VISIBILITY_ENGINE_DISABLED;
  assert.equal(isCollectorEngineConfigured("chatgpt"), true);
  assert.equal(isCollectorEngineConfigured("claude"), false);
  assert.equal(isCollectorEngineConfigured("ai_overview"), false);
  process.env.BRIGHT_DATA_SERP_ZONE = "serp_test_zone";
  assert.equal(isCollectorEngineConfigured("ai_overview"), true);
  process.env.VISIBILITY_ENGINE_DISABLED = "copilot,ai_overview";
  assert.equal(isCollectorEngineConfigured("copilot"), false);
  assert.equal(isCollectorEngineConfigured("ai_overview"), false);
  assert.equal(isCollectorEngineConfigured("gemini"), true);
  delete process.env.VISIBILITY_ENGINE_DISABLED;
  delete process.env.BRIGHT_DATA_SERP_ZONE;
});

// ---------- round 2: body deadline + empty snapshot ----------

test("R2-L6: a snapshot stream that sends one chunk and then stalls times out with a retryable error and is cancelled", async () => {
  let cancelled = false;
  const stalled = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode("[{\"index\":1,"));
      // never enqueues again and never closes
    },
    cancel() {
      cancelled = true;
    },
  });
  const response = new Response(stalled, { status: 200 });
  const startedAt = Date.now();
  await assert.rejects(readBodyCapped(response, COLLECTOR_MAX_SNAPSHOT_BYTES, 50), (err: Error & { retryable?: boolean }) => {
    return /timeout/.test(err.message) && err.retryable === true;
  });
  assert.ok(Date.now() - startedAt < 5_000, "the read returned at the deadline, not when the stream felt like it");
  assert.equal(cancelled, true, "the stalled reader is cancelled so the socket is released");
});

test("R2-L7: a 200 snapshot with an empty or whitespace body is a still-warming snapshot (null), while malformed JSON stays a non-retryable parse error", async () => {
  for (const body of ["", "   ", "\n"]) {
    const { fetchImpl } = stubFetch(() => new Response(body, { status: 200 }));
    assert.equal(await fetchCollectorSnapshot("sd_abc123def456", { fetchImpl }), null, JSON.stringify(body));
  }
  const { fetchImpl: broken } = stubFetch(() => new Response("{not json", { status: 200 }));
  await assert.rejects(fetchCollectorSnapshot("sd_abc123def456", { fetchImpl: broken }), (err: Error & { retryable?: boolean }) => {
    return /parse/.test(err.message) && err.retryable === false;
  });
});


test("NDJSON projects multiple large browser records without buffering the whole snapshot", async () => {
  const record = JSON.stringify({index:1,country:"IN",answer_text:"valid",response_raw:"x".repeat(17_000_000)});
  const body = new ReadableStream({start(controller) {
    controller.enqueue(new TextEncoder().encode(record + "\n"));
    controller.enqueue(new TextEncoder().encode(record.replace('"index":1','"index":2') + "\n"));
    controller.close();
  }});
  const records = await readSnapshotRecords(new Response(body));
  assert.deepEqual(records?.map(r=>r.index),[1,2]);
  assert.ok(records?.every(r=>r.raw.answer_text === "valid" && !("response_raw" in r.raw)));
});

test("NDJSON stalls are cancelled at the body deadline", async () => {
  let cancelled=false;
  const body=new ReadableStream({start(c){c.enqueue(new TextEncoder().encode('{"index":1}\n'));},cancel(){cancelled=true;}});
  await assert.rejects(readSnapshotRecords(new Response(body),20),/timed out/);
  assert.equal(cancelled,true);
});


test("browser connection-error text is a vendor failure, not an AI answer", () => {
  const answer=recordToAnswer("chatgpt",{answer_text:"Unable to connect Retry",country:"IN",citations:[],web_search_triggered:true},CONTEXT);
  assert.equal(answer.status,"error");
  assert.equal(answer.error,"vendor_interface_error: unable_to_connect");
});
