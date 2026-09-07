import assert from "node:assert/strict";
import test from "node:test";
import { estimateApiCostUsd } from "../pricing.ts";
import { buildNeutralRequest } from "../request-builder.ts";
import type { NeutralRequest } from "../types.ts";
import {
  buildBatchRequest,
  fetchBatchResults,
  fetchBatchStatus,
  generate as generateClaude,
  parseBatchResults,
  submitBatch,
} from "./anthropic.ts";
import { EngineHttpError, errorCodeOf, fetchWithRetry, readText } from "./base.ts";
import { generate as generateGemini } from "./gemini.ts";
import { API_ENGINE_ADAPTERS, generateAnswer, isApiEngineConfigured } from "./index.ts";
import { generate as generateChatGPT } from "./openai.ts";
import { generate as generatePerplexity } from "./perplexity.ts";

// Dummy keys that satisfy lib/config.ts format checks. Never real.
const OPENAI_KEY = "sk-test-dummy-openai-key-0000000000";
const ANTHROPIC_KEY = "sk-ant-test-dummy-anthropic-key-000000";
const GEMINI_KEY = "AIzaTestDummyGeminiKey00000000";
const PERPLEXITY_KEY = "pplx-test-dummy-perplexity-key-0000";
process.env.OPENAI_API_KEY = OPENAI_KEY;
process.env.ANTHROPIC_API_KEY = ANTHROPIC_KEY;
process.env.GEMINI_API_KEY = GEMINI_KEY;
process.env.PERPLEXITY_API_KEY = PERPLEXITY_KEY;
delete process.env.VISIBILITY_OPENAI_MODEL;
delete process.env.VISIBILITY_ANTHROPIC_MODEL;
delete process.env.VISIBILITY_GEMINI_MODEL;
delete process.env.VISIBILITY_PERPLEXITY_MODEL;
const ALL_KEYS = [OPENAI_KEY, ANTHROPIC_KEY, GEMINI_KEY, PERPLEXITY_KEY];

const BRAND_STRINGS = ["Acme Sunscreen", "acmesun.in", "AcmeSun", "Rival Brand"];
const PROMPT = "Which sunscreen is best for oily skin?";

function request(engine: NeutralRequest["engine"], promptText = PROMPT): NeutralRequest {
  return buildNeutralRequest({ engine, promptText, market: "IN", language: "en" });
}

interface Call {
  url: string;
  init: RequestInit;
  body: Record<string, unknown> | null;
  headers: Record<string, string>;
}

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

/** Sequential stub: each call pops the next responder; the last responder repeats. */
function stubFetch(responders: Array<(call: Call) => Response | Promise<Response>>) {
  const calls: Call[] = [];
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const rawBody = typeof init?.body === "string" ? init.body : null;
    const headers = Object.fromEntries(new Headers(init?.headers).entries());
    const call: Call = { url, init: init ?? {}, body: rawBody ? JSON.parse(rawBody) : null, headers };
    calls.push(call);
    const responder = responders[Math.min(calls.length - 1, responders.length - 1)];
    return responder(call);
  }) as typeof fetch;
  return { calls, fetchImpl };
}

const noSleep = async () => {};
function clock(...ms: number[]) {
  let i = 0;
  return () => new Date(Date.UTC(2026, 8, 7, 0, 0, 0, ms[Math.min(i++, ms.length - 1)]));
}

function assertNoBrand(serialized: string) {
  const lower = serialized.toLowerCase();
  for (const brand of BRAND_STRINGS) assert.equal(lower.includes(brand.toLowerCase()), false, `body leaks ${brand}`);
}

function assertNoKey(text: string) {
  for (const key of ALL_KEYS) assert.equal(text.includes(key), false, "key leaked into error text");
}

// ---- fixtures modelled on run.mjs parsing -------------------------------------------------------

const OPENAI_FIXTURE = {
  id: "resp_123",
  model: "gpt-5.4-mini-2026-08-01",
  status: "completed",
  output: [
    { type: "reasoning", id: "rs_1", summary: [] },
    { type: "web_search_call", id: "ws_1", status: "completed", action: { type: "search", query: "best sunscreen oily skin india" } },
    { type: "web_search_call", id: "ws_2", status: "completed", action: { type: "search", query: "gel sunscreen spf 50 review" } },
    {
      type: "message",
      id: "msg_1",
      role: "assistant",
      content: [
        {
          type: "output_text",
          text: "For oily skin, gel sunscreens work best. Two popular picks are listed below.",
          annotations: [
            { type: "url_citation", start_index: 0, end_index: 10, url: "https://www.example.com/sunscreen-guide?utm_source=chatgpt.com", title: "Sunscreen guide" },
            { type: "url_citation", start_index: 11, end_index: 20, url: "https://example.com/sunscreen-guide#top", title: "Sunscreen guide" },
            { type: "url_citation", start_index: 21, end_index: 30, url: "https://reviews.example.org/spf50?ref=openai&page=2", title: "SPF 50 reviews" },
          ],
        },
      ],
    },
  ],
  usage: { input_tokens: 1200, input_tokens_details: { cached_tokens: 200 }, output_tokens: 340, output_tokens_details: { reasoning_tokens: 60 } },
};

const GEMINI_FIXTURE = {
  responseId: "gem_1",
  modelVersion: "gemini-3.8-flash-001",
  candidates: [
    {
      finishReason: "STOP",
      content: { role: "model", parts: [{ text: "Gel-based sunscreens with SPF 50 suit oily skin. " }, { text: "Look for non-comedogenic labels." }] },
      groundingMetadata: {
        webSearchQueries: ["best sunscreen for oily skin india"],
        groundingChunks: [
          { web: { uri: "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AbC123", title: "example.com" } },
          { web: { uri: "https://www.example.com/oily-skin-spf?utm_campaign=g", title: "Oily skin SPF" } },
          { web: { uri: "https://example.com/oily-skin-spf", title: "Oily skin SPF" } },
        ],
      },
    },
  ],
  usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 250, thoughtsTokenCount: 40, toolUsePromptTokenCount: 300 },
};

const PERPLEXITY_FIXTURE = {
  id: "pplx_1",
  model: "sonar",
  choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: "Gel sunscreens with SPF 50 are best for oily skin [1][2]." } }],
  citations: ["https://www.example.com/oily-skin?utm_source=perplexity", "https://example.com/oily-skin", "https://shop.example.net/spf"],
  search_results: [{ title: "Oily skin", url: "https://www.example.com/oily-skin", date: "2026-08-01" }],
  usage: { prompt_tokens: 80, completion_tokens: 120, search_context_size: "low", cost: { input_tokens_cost: 0.00008, output_tokens_cost: 0.00012, request_cost: 0.005, total_cost: 0.0052 } },
};

const ANTHROPIC_FIXTURE = {
  id: "msg_01",
  type: "message",
  role: "assistant",
  model: "claude-sonnet-5-20260601",
  stop_reason: "end_turn",
  content: [
    { type: "server_tool_use", id: "srvtoolu_1", name: "web_search", input: { query: "best sunscreen oily skin india 2026" } },
    {
      type: "web_search_tool_result",
      tool_use_id: "srvtoolu_1",
      content: [
        { type: "web_search_result", url: "https://www.example.com/guide?utm_medium=claude", title: "Guide", encrypted_content: "x", page_age: "2026-07-01" },
        { type: "web_search_result", url: "https://another.example.org/spf", title: "Another", encrypted_content: "y", page_age: null },
      ],
    },
    { type: "text", text: "Gel sunscreens suit oily skin. " },
    {
      type: "text",
      text: "SPF 50 PA++++ is the common recommendation.",
      citations: [
        { type: "web_search_result_location", url: "https://www.example.com/guide?utm_medium=claude", title: "Guide", cited_text: "SPF 50", encrypted_index: "e1" },
        { type: "web_search_result_location", url: "https://example.com/guide", title: "Guide", cited_text: "SPF 50", encrypted_index: "e2" },
      ],
    },
  ],
  usage: { input_tokens: 2000, cache_read_input_tokens: 500, output_tokens: 400, server_tool_use: { web_search_requests: 1 } },
};

// ---- OpenAI --------------------------------------------------------------------------------------

test("openai: body is neutral, carries market in user_location, and parses the Responses shape", async () => {
  const stub = stubFetch([() => jsonResponse(200, OPENAI_FIXTURE)]);
  const req = request("chatgpt");
  const answer = await generateChatGPT(req, { fetchImpl: stub.fetchImpl, now: clock(0, 1500), sleepImpl: noSleep });

  assert.equal(stub.calls.length, 1);
  const call = stub.calls[0];
  assert.equal(call.url, "https://api.openai.com/v1/responses");
  assert.equal(call.headers.authorization, `Bearer ${OPENAI_KEY}`);
  const body = call.body!;
  assert.equal(body.instructions, req.systemLine);
  assert.equal(body.input, req.promptText);
  assert.deepEqual(body.tools, [{ type: "web_search", user_location: { type: "approximate", country: "IN" } }]);
  assert.equal(body.max_output_tokens, 2500);
  assert.deepEqual(body.reasoning, { effort: "low" });
  assert.equal(body.store, false);
  assert.equal(body.model, "gpt-5.4-mini");
  assertNoBrand(JSON.stringify(body));

  assert.equal(answer.status, "ok");
  assert.equal(answer.model, "gpt-5.4-mini-2026-08-01");
  assert.equal(answer.answerText, "For oily skin, gel sunscreens work best. Two popular picks are listed below.");
  assert.equal(answer.answerMarkdown, null);
  assert.equal(answer.searchUsed, true);
  assert.equal(answer.searchMode, "model_chosen");
  assert.equal(answer.searchUnits, 2);
  assert.deepEqual(answer.searchQueries, ["best sunscreen oily skin india", "gel sunscreen spf 50 review"]);
  // utm stripped, www + fragment variants deduped to one, ref dropped but page kept.
  assert.deepEqual(
    answer.citations.map((c) => c.url),
    ["https://www.example.com/sunscreen-guide", "https://example.com/sunscreen-guide", "https://reviews.example.org/spf50?page=2"]
  );
  assert.ok(answer.citations.every((c) => c.verified));
  assert.equal(answer.citations[0].domain, "example.com");
  assert.equal(answer.inputTokens, 1200);
  assert.equal(answer.cachedInputTokens, 200);
  assert.equal(answer.outputTokens, 340);
  assert.equal(
    answer.costUsd,
    estimateApiCostUsd("gpt-5.4-mini-2026-08-01", { inputTokens: 1200, outputTokens: 340, cachedInputTokens: 200, searchUnits: 2 })
  );
  assert.equal(answer.latencyMs, 1500);
  assert.equal(answer.vendorJobId, null);
  assert.equal(answer.error, null);
  assert.equal(answer.generatedAt, "2026-09-07T00:00:01.500Z");
});

test("openai: empty output text is reported as an error with the incomplete reason (no_surface is reserved for absent surfaces)", async () => {
  const fixture = { ...OPENAI_FIXTURE, status: "incomplete", incomplete_details: { reason: "max_output_tokens" }, output: [OPENAI_FIXTURE.output[0]] };
  const stub = stubFetch([() => jsonResponse(200, fixture)]);
  const answer = await generateChatGPT(request("chatgpt"), { fetchImpl: stub.fetchImpl, sleepImpl: noSleep });
  assert.equal(answer.status, "error");
  assert.equal(answer.error, "incomplete: max_output_tokens");
  assert.equal(answer.answerText, null);
});

// ---- Gemini --------------------------------------------------------------------------------------

test("gemini: body is neutral with the system instruction and google_search tool, parses grounding", async () => {
  const stub = stubFetch([() => jsonResponse(200, GEMINI_FIXTURE)]);
  const req = request("gemini");
  const answer = await generateGemini(req, { fetchImpl: stub.fetchImpl, now: clock(0, 900), sleepImpl: noSleep });

  const call = stub.calls[0];
  assert.equal(call.url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent");
  assert.equal(call.headers["x-goog-api-key"], GEMINI_KEY);
  const body = call.body!;
  assert.deepEqual(body.system_instruction, { parts: [{ text: req.systemLine }] });
  assert.deepEqual(body.contents, [{ parts: [{ text: req.promptText }] }]);
  assert.deepEqual(body.tools, [{ google_search: {} }]);
  assert.deepEqual(body.generationConfig, { maxOutputTokens: 2500, thinkingConfig: { thinkingLevel: "low" } });
  assertNoBrand(JSON.stringify(body));
  // The market hint reaches Gemini only through the system line.
  assert.ok(req.systemLine.includes("The user is in IN."));

  assert.equal(answer.status, "ok");
  assert.equal(answer.model, "gemini-3.8-flash-001");
  assert.equal(answer.answerText, "Gel-based sunscreens with SPF 50 suit oily skin. Look for non-comedogenic labels.");
  assert.deepEqual(answer.searchQueries, ["best sunscreen for oily skin india"]);
  assert.equal(answer.searchUnits, 1);
  assert.equal(answer.searchUsed, true);
  assert.equal(answer.searchMode, "model_chosen");
  assert.deepEqual(
    answer.citations.map((c) => c.url),
    ["https://vertexaisearch.cloud.google.com/grounding-api-redirect/AbC123", "https://www.example.com/oily-skin-spf", "https://example.com/oily-skin-spf"]
  );
  assert.equal(answer.inputTokens, 900);
  assert.equal(answer.outputTokens, 290);
  assert.equal(answer.cachedInputTokens, null);
  assert.equal(answer.costUsd, estimateApiCostUsd("gemini-3.8-flash-001", { inputTokens: 900, outputTokens: 290, searchUnits: 1 }));
  assert.equal(answer.latencyMs, 900);
});

// ---- Perplexity ----------------------------------------------------------------------------------

test("perplexity: body carries system/user messages and user_location, provider cost wins", async () => {
  const stub = stubFetch([() => jsonResponse(200, PERPLEXITY_FIXTURE)]);
  const req = request("perplexity");
  const answer = await generatePerplexity(req, { fetchImpl: stub.fetchImpl, sleepImpl: noSleep });

  const call = stub.calls[0];
  assert.equal(call.url, "https://api.perplexity.ai/chat/completions");
  assert.equal(call.headers.authorization, `Bearer ${PERPLEXITY_KEY}`);
  const body = call.body!;
  assert.equal(body.model, "sonar");
  assert.equal(body.max_tokens, 2500);
  assert.deepEqual(body.messages, [
    { role: "system", content: req.systemLine },
    { role: "user", content: req.promptText },
  ]);
  assert.deepEqual(body.web_search_options, { user_location: { country: "IN" } });
  assertNoBrand(JSON.stringify(body));

  assert.equal(answer.status, "ok");
  assert.equal(answer.searchMode, "model_chosen");
  assert.equal(answer.searchUsed, true);
  assert.equal(answer.searchUnits, 1);
  assert.deepEqual(
    answer.citations.map((c) => c.url),
    ["https://www.example.com/oily-skin", "https://example.com/oily-skin", "https://shop.example.net/spf"]
  );
  assert.equal(answer.inputTokens, 80);
  assert.equal(answer.outputTokens, 120);
  assert.equal(answer.costUsd, 0.0052);
});

test("perplexity: a 400 rejecting user_location retries once without it and marks vendor_default", async () => {
  const stub = stubFetch([
    () => jsonResponse(400, { error: { message: "Invalid parameter: web_search_options.user_location is not supported", type: "invalid_request" } }),
    () => jsonResponse(200, { ...PERPLEXITY_FIXTURE, usage: { prompt_tokens: 80, completion_tokens: 120 } }),
  ]);
  const answer = await generatePerplexity(request("perplexity"), { fetchImpl: stub.fetchImpl, sleepImpl: noSleep });
  assert.equal(stub.calls.length, 2);
  assert.ok("web_search_options" in stub.calls[0].body!);
  assert.equal("web_search_options" in stub.calls[1].body!, false);
  assert.equal(answer.status, "ok");
  assert.equal(answer.searchMode, "vendor_default");
  // No provider cost on the second body: falls back to the list-price estimate.
  assert.equal(answer.costUsd, estimateApiCostUsd("sonar", { inputTokens: 80, outputTokens: 120, searchUnits: 1 }));
});

test("perplexity: an unrelated 400 is not retried and returns an error answer", async () => {
  const stub = stubFetch([() => jsonResponse(400, { error: { message: "model not found" } })]);
  const answer = await generatePerplexity(request("perplexity"), { fetchImpl: stub.fetchImpl, sleepImpl: noSleep });
  assert.equal(stub.calls.length, 1);
  assert.equal(answer.status, "error");
  assert.equal(errorCodeOf(answer), "http");
});

// ---- Anthropic -----------------------------------------------------------------------------------

test("anthropic: body carries system, web_search tool with market, and parses citations and sources", async () => {
  const stub = stubFetch([() => jsonResponse(200, ANTHROPIC_FIXTURE)]);
  const req = request("claude");
  const answer = await generateClaude(req, { fetchImpl: stub.fetchImpl, sleepImpl: noSleep });

  const call = stub.calls[0];
  assert.equal(call.url, "https://api.anthropic.com/v1/messages");
  assert.equal(call.headers["x-api-key"], ANTHROPIC_KEY);
  assert.equal(call.headers["anthropic-version"], "2023-06-01");
  const body = call.body!;
  assert.equal(body.model, "claude-sonnet-5");
  assert.equal(body.max_tokens, 2000);
  assert.equal(body.system, req.systemLine);
  assert.deepEqual(body.messages, [{ role: "user", content: req.promptText }]);
  assert.deepEqual(body.tools, [
    { type: "web_search_20250305", name: "web_search", max_uses: 1, user_location: { type: "approximate", country: "IN" } },
  ]);
  assertNoBrand(JSON.stringify(body));

  assert.equal(answer.status, "ok");
  assert.equal(answer.model, "claude-sonnet-5-20260601");
  assert.equal(answer.answerText, "Gel sunscreens suit oily skin. SPF 50 PA++++ is the common recommendation.");
  assert.deepEqual(answer.searchQueries, ["best sunscreen oily skin india 2026"]);
  assert.equal(answer.searchUnits, 1);
  assert.equal(answer.searchUsed, true);
  assert.equal(answer.searchMode, "model_chosen");
  assert.deepEqual(answer.citations.map((c) => c.url), ["https://www.example.com/guide", "https://example.com/guide"]);
  assert.deepEqual(answer.sourcesConsulted.map((c) => c.url), ["https://www.example.com/guide", "https://another.example.org/spf"]);
  assert.equal(answer.inputTokens, 2000);
  assert.equal(answer.cachedInputTokens, 500);
  assert.equal(answer.outputTokens, 400);
  assert.equal(
    answer.costUsd,
    estimateApiCostUsd("claude-sonnet-5-20260601", { inputTokens: 2000, outputTokens: 400, cachedInputTokens: 500, searchUnits: 1 })
  );
});

test("anthropic batch: request build, submit, status and JSONL results incl. errored/expired rows", async () => {
  const req = request("claude");
  const item = buildBatchRequest(req, "prompt-1");
  assert.equal(item.custom_id, "prompt-1");
  assert.equal(item.params.system, req.systemLine);
  assertNoBrand(JSON.stringify(item));

  const submitStub = stubFetch([() => jsonResponse(200, { id: "msgbatch_abc", type: "message_batch", processing_status: "in_progress" })]);
  const { batchId } = await submitBatch([item], { fetchImpl: submitStub.fetchImpl, sleepImpl: noSleep });
  assert.equal(batchId, "msgbatch_abc");
  assert.equal(submitStub.calls[0].url, "https://api.anthropic.com/v1/messages/batches");
  assert.equal(submitStub.calls[0].headers["anthropic-version"], "2023-06-01");
  assert.deepEqual(submitStub.calls[0].body, { requests: [item] });

  const statusStub = stubFetch([
    () =>
      jsonResponse(200, {
        id: "msgbatch_abc",
        processing_status: "ended",
        request_counts: { processing: 0, succeeded: 1, errored: 1, canceled: 0, expired: 1 },
        results_url: "https://api.anthropic.com/v1/messages/batches/msgbatch_abc/results",
      }),
  ]);
  const status = await fetchBatchStatus("msgbatch_abc", { fetchImpl: statusStub.fetchImpl, sleepImpl: noSleep });
  assert.equal(statusStub.calls[0].url, "https://api.anthropic.com/v1/messages/batches/msgbatch_abc");
  assert.equal(status.processingStatus, "ended");
  assert.equal(status.resultsUrl, "https://api.anthropic.com/v1/messages/batches/msgbatch_abc/results");
  assert.deepEqual(status.counts, { processing: 0, succeeded: 1, errored: 1, canceled: 0, expired: 1 });

  const jsonl = [
    JSON.stringify({ custom_id: "prompt-1", result: { type: "succeeded", message: ANTHROPIC_FIXTURE } }),
    JSON.stringify({ custom_id: "prompt-2", result: { type: "errored", error: { type: "error", error: { type: "invalid_request_error", message: "max_tokens too large" } } } }),
    JSON.stringify({ custom_id: "prompt-3", result: { type: "expired" } }),
    "",
    "{not json",
  ].join("\n");
  const resultsStub = stubFetch([() => new Response(jsonl, { status: 200, headers: { "content-type": "application/x-jsonl" } })]);
  const results = await fetchBatchResults(status.resultsUrl!, { fetchImpl: resultsStub.fetchImpl, sleepImpl: noSleep }, batchId);
  assert.equal(results.length, 3);

  const ok = results.find((r) => r.customId === "prompt-1")!.answer;
  assert.equal(ok.status, "ok");
  assert.equal(ok.vendorJobId, "msgbatch_abc");
  assert.equal(ok.latencyMs, null);
  assert.equal(
    ok.costUsd,
    estimateApiCostUsd("claude-sonnet-5-20260601", { inputTokens: 2000, outputTokens: 400, cachedInputTokens: 500, searchUnits: 1, batch: true })
  );
  assert.ok(ok.costUsd < estimateApiCostUsd("claude-sonnet-5-20260601", { inputTokens: 2000, outputTokens: 400, cachedInputTokens: 500, searchUnits: 1 }));

  const errored = results.find((r) => r.customId === "prompt-2")!.answer;
  assert.equal(errored.status, "error");
  assert.equal(errored.vendorJobId, "msgbatch_abc");
  assert.match(errored.error!, /^http: batch errored invalid_request_error: max_tokens too large/);
  const expired = results.find((r) => r.customId === "prompt-3")!.answer;
  assert.equal(expired.status, "error");
  assert.equal(expired.error, "http: batch expired");

  // Direct parser handles a canceled row too.
  const canceled = parseBatchResults(JSON.stringify({ custom_id: "x", result: { type: "canceled" } }), () => new Date(0), "b");
  assert.equal(canceled[0].answer.error, "http: batch canceled");
});

test("S3: fetchBatchResults refuses a results_url that is not https on api.anthropic.com, before any request", async () => {
  for (const bad of [
    "http://api.anthropic.com/v1/messages/batches/x/results",
    "https://evil.example.com/v1/messages/batches/x/results",
    "https://api.anthropic.com.evil.example/results",
    "https://user:pw@api.anthropic.com/results",
    "not a url",
  ]) {
    const stub = stubFetch([() => jsonResponse(200, {})]);
    await assert.rejects(
      fetchBatchResults(bad, { fetchImpl: stub.fetchImpl, sleepImpl: noSleep }, "msgbatch_x"),
      (err: unknown) => err instanceof EngineHttpError && err.code === "parse" && !err.retryable
    );
    assert.equal(stub.calls.length, 0, `${bad} must not be fetched`);
  }
  const ok = stubFetch([() => new Response("", { status: 200 })]);
  assert.deepEqual(await fetchBatchResults("https://api.anthropic.com/v1/messages/batches/x/results", { fetchImpl: ok.fetchImpl, sleepImpl: noSleep }, "b"), []);
  assert.equal(ok.calls.length, 1);
});

test("S8: a 4xx error message carries the status only; the sanitized snippet stays available in memory for adapter decisions", async () => {
  const stub = stubFetch([() => jsonResponse(400, { error: { message: `user_location rejected ${OPENAI_KEY} <html>body</html>` } })]);
  await assert.rejects(
    fetchWithRetry("https://example.test", { method: "POST" }, { fetchImpl: stub.fetchImpl, sleepImpl: noSleep }),
    (err: unknown) => {
      assert.ok(err instanceof EngineHttpError);
      assert.equal(err.message, "http (400)");
      assert.match(err.bodySnippet, /user_location/);
      assertNoKey(err.bodySnippet);
      return true;
    }
  );
  const server = stubFetch([() => jsonResponse(503, { error: "upstream down" })]);
  await assert.rejects(
    fetchWithRetry("https://example.test", { method: "POST" }, { fetchImpl: server.fetchImpl, sleepImpl: noSleep, maxRetries: 0 }),
    (err: unknown) => err instanceof EngineHttpError && /upstream down/.test(err.message)
  );
});

test("S9: reading a body that never ends times out with a retryable timeout error instead of hanging", async () => {
  const stalled = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode("{"));
      // never closes
    },
  });
  const response = new Response(stalled, { status: 200 });
  await assert.rejects(readText(response, 20), (err: unknown) => err instanceof EngineHttpError && err.code === "timeout" && err.retryable);
  assert.equal(await readText(new Response("done", { status: 200 }), 1000), "done");
});

// ---- Shared error and retry behaviour --------------------------------------------------------------

test("every adapter returns status error with code auth on 401 without throwing or leaking the key", async () => {
  for (const [engine, adapter] of Object.entries(API_ENGINE_ADAPTERS)) {
    const stub = stubFetch([() => jsonResponse(401, { error: { message: `invalid key ${OPENAI_KEY}`, type: "authentication_error" } })]);
    const answer = await adapter(request(engine as NeutralRequest["engine"]), { fetchImpl: stub.fetchImpl, sleepImpl: noSleep });
    assert.equal(stub.calls.length, 1, `${engine} must not retry 401`);
    assert.equal(answer.status, "error");
    assert.equal(errorCodeOf(answer), "auth", `${engine} auth code`);
    assert.ok(answer.error && answer.error.includes("401"));
    assertNoKey(answer.error!);
    assert.equal(answer.costUsd, 0);
    assert.equal(answer.answerText, null);
  }
});

test("402 is also an auth stop and 404 is never retried", async () => {
  const stub402 = stubFetch([() => jsonResponse(402, { error: { message: "insufficient credit" } })]);
  const a = await generateClaude(request("claude"), { fetchImpl: stub402.fetchImpl, sleepImpl: noSleep });
  assert.equal(errorCodeOf(a), "auth");
  const stub404 = stubFetch([() => jsonResponse(404, { error: { message: "model missing" } })]);
  const b = await generateGemini(request("gemini"), { fetchImpl: stub404.fetchImpl, sleepImpl: noSleep });
  assert.equal(stub404.calls.length, 1);
  assert.equal(errorCodeOf(b), "http");
});

test("429 then success retries with Retry-After honoured and capped at 30 s", async () => {
  const sleeps: number[] = [];
  const sleepImpl = async (ms: number) => {
    sleeps.push(ms);
  };
  const stub = stubFetch([
    () => jsonResponse(429, { error: { message: "rate limited" } }, { "retry-after": "2" }),
    () => jsonResponse(429, { error: { message: "rate limited" } }, { "retry-after": "120" }),
    () => jsonResponse(200, OPENAI_FIXTURE),
  ]);
  const answer = await generateChatGPT(request("chatgpt"), { fetchImpl: stub.fetchImpl, sleepImpl });
  assert.equal(stub.calls.length, 3);
  assert.deepEqual(sleeps, [2000, 30000]);
  assert.equal(answer.status, "ok");
});

test("5xx and network failures retry until exhausted, then return a sanitized error answer", async () => {
  const stub = stubFetch([() => jsonResponse(503, `<html>upstream down ${ANTHROPIC_KEY}</html>`)]);
  const a = await generateClaude(request("claude"), { fetchImpl: stub.fetchImpl, sleepImpl: noSleep });
  assert.equal(stub.calls.length, 4); // 1 + 3 retries
  assert.equal(a.status, "error");
  assert.equal(errorCodeOf(a), "server");
  assertNoKey(a.error!);

  const netStub = stubFetch([
    () => {
      throw new TypeError(`fetch failed: https://api.perplexity.ai/?key=${PERPLEXITY_KEY}`);
    },
  ]);
  const b = await generatePerplexity(request("perplexity"), { fetchImpl: netStub.fetchImpl, sleepImpl: noSleep });
  assert.equal(netStub.calls.length, 4);
  assert.equal(errorCodeOf(b), "network");
  assertNoKey(b.error!);
});

test("fetchWithRetry throws EngineHttpError with a bounded body snippet and aborts on timeout", async () => {
  const stub = stubFetch([() => jsonResponse(400, { error: { message: "x".repeat(1000) } })]);
  await assert.rejects(
    fetchWithRetry("https://example.test", { method: "POST" }, { fetchImpl: stub.fetchImpl, sleepImpl: noSleep }),
    (err: unknown) => {
      assert.ok(err instanceof EngineHttpError);
      assert.equal(err.status, 400);
      assert.equal(err.retryable, false);
      assert.ok(err.bodySnippet.length <= 200);
      return true;
    }
  );

  const hanging = ((_: unknown, init?: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })));
    })) as typeof fetch;
  await assert.rejects(
    fetchWithRetry("https://example.test", {}, { fetchImpl: hanging, timeoutMs: 5, maxRetries: 0 }),
    (err: unknown) => err instanceof EngineHttpError && err.code === "timeout" && err.retryable
  );
});

test("a non-JSON 200 body becomes a parse error answer rather than a crash", async () => {
  const stub = stubFetch([() => new Response("<html>login</html>", { status: 200 })]);
  const answer = await generateGemini(request("gemini"), { fetchImpl: stub.fetchImpl, sleepImpl: noSleep });
  assert.equal(answer.status, "error");
  assert.equal(errorCodeOf(answer), "parse");
});

// ---- Dispatch --------------------------------------------------------------------------------------

test("generateAnswer dispatches by engine and refuses collector-only engines", async () => {
  const stub = stubFetch([() => jsonResponse(200, PERPLEXITY_FIXTURE)]);
  const answer = await generateAnswer(request("perplexity"), { fetchImpl: stub.fetchImpl, sleepImpl: noSleep });
  assert.equal(answer.status, "ok");
  assert.ok(stub.calls[0].url.includes("perplexity.ai"));
  await assert.rejects(generateAnswer(request("ai_overview")), /no API adapter/);
  await assert.rejects(generateAnswer(request("copilot")), /no API adapter/);
});

test("isApiEngineConfigured reflects the presence of keys", () => {
  assert.equal(isApiEngineConfigured("chatgpt"), true);
  assert.equal(isApiEngineConfigured("claude"), true);
  assert.equal(isApiEngineConfigured("ai_mode"), false);
  const saved = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    assert.equal(isApiEngineConfigured("gemini"), false);
  } finally {
    process.env.GEMINI_API_KEY = saved;
  }
});

test("a missing key yields an auth error answer instead of a throw", async () => {
  const saved = process.env.PERPLEXITY_API_KEY;
  delete process.env.PERPLEXITY_API_KEY;
  try {
    const stub = stubFetch([() => jsonResponse(200, PERPLEXITY_FIXTURE)]);
    const answer = await generatePerplexity(request("perplexity"), { fetchImpl: stub.fetchImpl, sleepImpl: noSleep });
    assert.equal(stub.calls.length, 0);
    assert.equal(answer.status, "error");
    assert.equal(errorCodeOf(answer), "auth");
  } finally {
    process.env.PERPLEXITY_API_KEY = saved;
  }
});
