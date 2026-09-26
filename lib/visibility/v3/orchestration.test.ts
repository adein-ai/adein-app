// Collector routing asks whether the serving vendor is credentialed. Without both vendors present
// every collector engine falls back to the API and these tests stop testing the collector.
process.env.BRIGHT_DATA_API_TOKEN = process.env.BRIGHT_DATA_API_TOKEN || "test-bd-token";
process.env.BRIGHT_DATA_SERP_ZONE = process.env.BRIGHT_DATA_SERP_ZONE || "test-zone";
process.env.OXYLABS_USERNAME = process.env.OXYLABS_USERNAME || "test-user";
process.env.OXYLABS_PASSWORD = process.env.OXYLABS_PASSWORD || "test-pass";

import { fakePaidJournal } from "./test-support/paid-journal";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { canRunOnDemand, fallbackBudgetState, onDemandRunsUsed } from "./budgets.ts";
import { COLLECTOR_ON_DEMAND_WINDOW_MINUTES, COLLECTOR_SCHEDULED_WINDOW_MINUTES } from "./constants.ts";
import type { PipelineDeps } from "./deps.ts";
import { promptHash } from "./hash.ts";
import { enqueueOnDemandBatch } from "./on-demand.ts";
import { methodFor } from "./roster.ts";
import { claimRun, createBatch, getRun, listBatchRuns, markRun } from "./runs-store.ts";
import { dayIndexFor, runScheduledBatches, sliceForDay } from "./scheduler.ts";
import { FakeDb, fakeSupabase } from "./test-support/fake-supabase.ts";
import { runTick } from "./tick.ts";
import type { AnalysisResult, EngineAnswer, RunRow, SpendEvent } from "./types.ts";
import { completeRun, executeBatchRuns, executeRun } from "./worker.ts";

type Row = Record<string, unknown>;

// ---- fixtures --------------------------------------------------------------------------------

function okAnswer(text: string, generatedAt: Date): EngineAnswer {
  return {
    status: "ok",
    model: "test-model",
    searchUsed: true,
    searchMode: "model_chosen",
    searchQueries: [],
    citations: [{ url: "https://example.com/a", domain: "example.com", title: null, position: 1, verified: true }],
    sourcesConsulted: [],
    shopping: [],
    ads: [],
    answerText: text,
    answerMarkdown: null,
    answerSectionHtml: null,
    pageBuildId: null,
    inputTokens: 10,
    outputTokens: 20,
    cachedInputTokens: 0,
    searchUnits: 1,
    costUsd: 0.001,
    latencyMs: 5,
    error: null,
    vendorJobId: null,
    generatedAt: generatedAt.toISOString(),
  };
}

function errorAnswer(error: string, generatedAt: Date): EngineAnswer {
  return { ...okAnswer("", generatedAt), status: "error", answerText: null, costUsd: 0, inputTokens: null, outputTokens: null, searchUnits: null, error };
}

function okAnalysis(): AnalysisResult {
  return {
    status: "ok",
    brandMentioned: true,
    brandPosition: 1,
    brandSentiment: "positive",
    proseMention: true,
    cardPresence: false,
    citationPresence: false,
    citationVerified: false,
    indeterminate: false,
    answerType: "list",
    brands: [],
    competitorNames: [],
    mentionSpans: [],
    deterministicHits: {},
    model: "analysis-model",
    inputTokens: 5,
    outputTokens: 5,
    costUsd: 0.0001,
    error: null,
  };
}

interface Harness {
  db: FakeDb;
  deps: PipelineDeps;
  clock: { now: Date };
  calls: string[];
  spend: SpendEvent[];
}

function harness(overrides: Partial<PipelineDeps> = {}): Harness {
  const clock = { now: new Date("2026-09-07T09:00:00.000Z") };
  const db = new FakeDb(() => clock.now);
  const calls: string[] = [];
  const spend: SpendEvent[] = [];
  const deps: PipelineDeps = {
    paidJournal: fakePaidJournal(() => deps),
    generateAnswer: async (request) => {
      calls.push(`generate:${request.engine}`);
      // Stage 1 must never see the brand outside a branded prompt.
      assert.ok(!request.systemLine.toLowerCase().includes("acme"), "system line leaked the brand");
      return okAnswer(`Answer for ${request.promptText}`, clock.now);
    },
    isApiEngineConfigured: () => true,
    buildBatchRequest: (request, customId) => ({ custom_id: customId, params: { prompt: request.promptHash } }),
    submitBatch: async () => ({ batchId: "msgbatch_test" }),
    fetchBatchStatus: async () => ({
      processingStatus: "ended",
      resultsUrl: "https://results.test/x",
      counts: { processing: 0, succeeded: 1, errored: 0, canceled: 0, expired: 0 },
    }),
    fetchBatchResults: async () => [],
    triggerCollectorJob: async (input) => {
      calls.push(`trigger:${input.engine}`);
      return { vendorJobId: "sd_testjob0001", submittedAt: clock.now.toISOString() };
    },
    fetchCollectorProgress: async () => ({ status: "ready", records: null, errors: null, raw: {} }),
    fetchCollectorSnapshot: async () => [],
    // Oxylabs: one job per prompt, ids aligned index-for-index with the submitted jobs.
    submitOxylabsJobs: async (jobs) => {
      calls.push(`oxylabs:submit:${jobs.length}`);
      return { jobIds: jobs.map((_, i) => `70000000000000000${i}`), submittedAt: clock.now.toISOString() };
    },
    fetchOxylabsRecords: async (jobIds: string[]) => jobIds.map((_, i) => ({ index: i + 1, raw: {} })),
    mapSnapshotToJobs: (records, jobs) =>
      jobs.map((job, i) => ({ job, answer: records[i] ? okAnswer(`Collected ${job.promptText}`, clock.now) : null })),
    runSerpAiOverview: async (input) => okAnswer(`Overview ${input.promptText}`, clock.now),
    isCollectorEngineConfigured: () => true,
    analyseAnswer: async (raw) => {
      calls.push("analyse");
      // Store-before-analyse: the raw row for this prompt must already be persisted.
      const stored = db.rows("visibility_raw_answers").some((r) => r.prompt_text === raw.prompt_text);
      assert.ok(stored, "analysis ran before the raw answer was stored");
      return okAnalysis();
    },
    recordSpend: async (event) => {
      spend.push(event);
      return true;
    },
    monthlySpend: async () => ({ totalUsd: 0, byMethod: {}, byEngine: {}, events: 0 }),
    getWorkspacePlan: async () => "pro",
    getWorkspaceAccess: async () => ({ active: true, plan: "pro" }),
    now: () => clock.now,
    supabase: fakeSupabase(db),
    runnerId: "runner-a",
    ...overrides,
  };
  return { db, deps, clock, calls, spend };
}

function seedWorkspace(db: FakeDb, opts: { prompts?: string[]; addons?: string[]; markets?: string[] } = {}): string {
  const workspaceId = randomUUID();
  db.rows("workspaces").push({ id: workspaceId, status: "active", plan: "pro" });
  db.rows("brand_profiles").push({
    workspace_id: workspaceId,
    brand_name: "Acme",
    brand_aliases: ["Acme Corp"],
    website_url: "https://www.acme.com",
    domain_variations: [],
    market: "IN",
    markets: opts.markets ?? ["IN"],
    language: "en",
    collector_opt_out: false,
  });
  db.rows("entitlements").push({ workspace_id: workspaceId, plan: "pro", addons: opts.addons ?? [] });
  db.rows("competitors").push({ id: randomUUID(), workspace_id: workspaceId, company_name: "Globex", website_url: "https://globex.com" });
  const prompts = opts.prompts ?? ["best crm for small teams", "top project tools 2026", "which sunscreen for oily skin"];
  for (const [i, text] of prompts.entries()) {
    db.rows("kb_prompts").push({
      id: randomUUID(),
      workspace_id: workspaceId,
      prompt_text: text,
      is_branded: text.toLowerCase().includes("acme"),
      created_at: new Date(2026, 0, 1 + i).toISOString(),
    });
  }
  return workspaceId;
}

function promptJobsFor(db: FakeDb, workspaceId: string) {
  return db
    .rows("kb_prompts")
    .filter((r) => r.workspace_id === workspaceId)
    .map((r) => ({
      promptId: String(r.id),
      promptText: String(r.prompt_text),
      promptHash: promptHash(String(r.prompt_text)),
      isBranded: Boolean(r.is_branded),
    }));
}

async function seedRun(
  h: Harness,
  workspaceId: string,
  spec: { engine: RunRow["engine"]; method: RunRow["collection_method"]; kind: RunRow["kind"]; prefix?: string }
): Promise<RunRow> {
  const vendor = spec.method === "browser_collector" ? "brightdata" : "openai";
  const created = await createBatch(
    {
      workspaceId,
      kind: spec.kind,
      engines: [{ engine: spec.engine, collectionMethod: spec.method, vendor }],
      market: "IN",
      language: "en",
      scheduledFor: "2026-09-07",
      promptJobs: promptJobsFor(h.db, workspaceId),
      runKeyPrefix: spec.prefix ?? `test:${randomUUID()}`,
    },
    h.deps
  );
  assert.equal(created.runs.length, 1);
  return created.runs[0];
}

const rawRowsOf = (h: Harness, runId: string) => h.db.rows("visibility_raw_answers").filter((r) => r.run_id === runId);
const minutes = (n: number) => n * 60_000;

// ---- scheduler -------------------------------------------------------------------------------

test("sliceForDay covers every prompt exactly once per cadence with sizes differing by at most one", () => {
  const ids = Array.from({ length: 23 }, () => randomUUID());
  for (const cadence of [3, 7]) {
    const seen = new Map<string, number>();
    const sizes: number[] = [];
    for (let day = 100; day < 100 + cadence; day++) {
      const slice = sliceForDay(ids, cadence, day);
      sizes.push(slice.length);
      for (const id of slice) seen.set(id, (seen.get(id) ?? 0) + 1);
    }
    assert.equal(seen.size, ids.length);
    assert.ok([...seen.values()].every((n) => n === 1));
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
    assert.deepEqual(sliceForDay(ids, cadence, 100), sliceForDay(ids, cadence, 100 + cadence));
  }
  assert.deepEqual(sliceForDay([], 7, 3), []);
});

test("dayIndexFor is stable per workspace and staggers workspaces", () => {
  const a = dayIndexFor("ws-a", "2026-09-07");
  assert.equal(a, dayIndexFor("ws-a", "2026-09-07"));
  assert.equal(dayIndexFor("ws-a", "2026-09-08"), a + 1);
  const offsets = new Set(["ws-a", "ws-b", "ws-c", "ws-d"].map((ws) => dayIndexFor(ws, "2026-09-07") % 7));
  assert.ok(offsets.size > 1);
});

test("methodFor keeps collector-only engines on the collector and API engines on the API off-schedule", () => {
  const roster = { collectorOptOut: false };
  assert.equal(methodFor("ai_mode", "on_demand", roster, false), "browser_collector");
  assert.equal(methodFor("chatgpt", "on_demand", roster, true), "browser_collector");
  assert.equal(methodFor("chatgpt", "onboarding", roster, true), "browser_collector");
  assert.equal(methodFor("chatgpt", "shadow", roster, true), "api");
  assert.equal(methodFor("gemini", "on_demand", roster, true), "browser_collector");
  assert.equal(methodFor("gemini", "onboarding", roster, true), "browser_collector");
  assert.equal(methodFor("gemini", "shadow", roster, true), "api");
  assert.equal(methodFor("gemini", "on_demand", { collectorOptOut: true }, true), "api");
  assert.equal(methodFor("perplexity", "onboarding", roster, true), "api");
  assert.equal(methodFor("chatgpt", "scheduled", roster, true), "browser_collector");
  assert.equal(methodFor("chatgpt", "scheduled", { collectorOptOut: true }, true), "api");
  assert.equal(methodFor("chatgpt", "scheduled", roster, false), "api");
  assert.equal(methodFor("perplexity", "scheduled", roster, true), "api");
  assert.equal(methodFor("claude", "scheduled", roster, true), "api");
});

// ---- runs store ------------------------------------------------------------------------------

test("createBatch inserts one run per engine with no deadline until start, then method-specific deadlines, and skips duplicates", async () => {
  const h = harness();
  const ws = seedWorkspace(h.db);
  const input = {
    workspaceId: ws,
    kind: "scheduled" as const,
    engines: [
      { engine: "chatgpt" as const, collectionMethod: "browser_collector" as const, vendor: "brightdata" },
      { engine: "perplexity" as const, collectionMethod: "api" as const, vendor: "perplexity" },
      { engine: "claude" as const, collectionMethod: "api" as const, vendor: "anthropic" },
    ],
    market: "IN",
    language: "en",
    scheduledFor: "2026-09-07",
    promptJobs: promptJobsFor(h.db, ws),
    runKeyPrefix: "sched:2026-09-07:2:IN",
  };
  const first = await createBatch(input, h.deps);
  assert.equal(first.runs.length, 3);
  assert.equal(first.duplicates, 0);
  const byEngine = Object.fromEntries(first.runs.map((r) => [r.engine, r]));
  const t = h.clock.now.getTime();
  // L2: a queued run has no deadline; it is stamped when the run starts.
  assert.ok(first.runs.every((r) => r.deadline_at === null));
  assert.equal(byEngine.chatgpt.run_key, "sched:2026-09-07:2:IN:chatgpt:browser_collector");
  assert.equal(byEngine.chatgpt.expected_count, 3);
  assert.equal(new Date((await executeRun(byEngine.chatgpt.id, h.deps))?.deadline_at as string).getTime(), t + minutes(COLLECTOR_SCHEDULED_WINDOW_MINUTES));
  assert.equal(new Date((await executeRun(byEngine.perplexity.id, h.deps))?.deadline_at as string).getTime(), t + minutes(20));
  assert.equal(new Date((await executeRun(byEngine.claude.id, h.deps))?.deadline_at as string).getTime(), t + minutes(24 * 60));

  const again = await createBatch(input, h.deps);
  assert.equal(again.runs.length, 0);
  assert.equal(again.duplicates, 3);

  const onDemand = await createBatch({ ...input, kind: "on_demand", runKeyPrefix: "ondemand:x" }, h.deps);
  const collector = onDemand.runs.find((r) => r.engine === "chatgpt");
  assert.equal(collector?.deadline_at, null);
  const started = await executeRun(String(collector?.id), h.deps);
  assert.equal(new Date(started?.deadline_at as string).getTime(), t + minutes(COLLECTOR_ON_DEMAND_WINDOW_MINUTES));
});

test("claimRun refuses a second claim and reclaims a stale lock", async () => {
  const h = harness();
  const ws = seedWorkspace(h.db);
  const run = await seedRun(h, ws, { engine: "chatgpt", method: "api", kind: "on_demand" });
  assert.equal(await claimRun(run.id, "runner-a", h.deps), true);
  assert.equal(await claimRun(run.id, "runner-b", h.deps), false);
  h.clock.now = new Date(h.clock.now.getTime() + minutes(16));
  assert.equal(await claimRun(run.id, "runner-b", h.deps), true);
  assert.equal((await getRun(run.id, h.deps))?.locked_by, "runner-b");
  await markRun(run.id, { status: "completed", locked_at: null }, h.deps);
  assert.equal(await claimRun(run.id, "runner-c", h.deps), false);
});

// ---- worker: API path ------------------------------------------------------------------------

test("executeRun stores raw answers before analysis and closes the run with counts and spend", async () => {
  const h = harness();
  const ws = seedWorkspace(h.db);
  const run = await seedRun(h, ws, { engine: "chatgpt", method: "api", kind: "on_demand" });
  const done = await executeRun(run.id, h.deps);
  assert.equal(done?.status, "completed");
  assert.equal(done?.ok_count, 3);
  assert.equal(done?.delivered_count, 3);
  assert.equal(done?.error_count, 0);
  assert.equal(done?.locked_at, null);
  assert.ok(done?.analysis_version);
  const raw = rawRowsOf(h, run.id);
  assert.equal(raw.length, 3);
  assert.ok(raw.every((r) => r.collection_method === "api" && r.status === "ok"));
  assert.equal(h.db.rows("visibility_analyses").filter((a) => a.run_id === run.id).length, 3);
  assert.equal(h.calls.filter((c) => c.startsWith("generate")).length, 3);
  assert.equal(h.calls.filter((c) => c === "analyse").length, 3);
  assert.equal(h.spend.filter((s) => s.stage === "generation").length, 3);
  assert.equal(h.spend.filter((s) => s.stage === "analysis").length, 3);
  assert.ok((done?.cost_usd ?? 0) > 0.003);
});

test("an auth error on the first answer stops the run early", async () => {
  const h = harness({
    generateAnswer: async () => errorAnswer("auth (401): unauthorized", new Date()),
  });
  const ws = seedWorkspace(h.db);
  const run = await seedRun(h, ws, { engine: "gemini", method: "api", kind: "on_demand" });
  const done = await executeRun(run.id, h.deps);
  assert.equal(done?.status, "failed");
  assert.equal(done?.error, "auth");
  assert.equal(rawRowsOf(h, run.id).length, 1);
  assert.equal(h.calls.filter((c) => c === "analyse").length, 0);
});

test("an unflagged prompt that names the brand is classified branded at load (L8); classifier and neutrality gate share one word-boundary predicate (R2-L9)", async () => {
  const h = harness();
  // "acme vs globex crm" was written before v3 and never flagged; "acmeware pricing plans" only contains
  // the brand as a substring: the word-boundary predicate calls neither branded nor a violation, so it
  // is sent as the neutral discovery prompt it is.
  const ws = seedWorkspace(h.db, { prompts: ["best crm tools", "acme vs globex crm", "acmeware pricing plans"] });
  for (const row of h.db.rows("kb_prompts")) row.is_branded = false;
  const run = await seedRun(h, ws, { engine: "chatgpt", method: "api", kind: "on_demand" });
  const done = await executeRun(run.id, h.deps);
  assert.equal(done?.status, "completed");
  const raw = rawRowsOf(h, run.id);
  assert.equal(raw.filter((r) => r.error === "neutrality_violation").length, 0);
  assert.equal(raw.find((r) => r.prompt_text === "acme vs globex crm")?.is_branded, true);
  assert.equal(raw.find((r) => r.prompt_text === "acme vs globex crm")?.status, "ok");
  assert.equal(raw.find((r) => r.prompt_text === "acmeware pricing plans")?.is_branded, false);
  assert.equal(h.calls.filter((c) => c.startsWith("generate")).length, 3);
});

test("duplicate normalised prompt text collapses to one job so delivery ratios stay honest (L10)", async () => {
  const h = harness({
    fetchCollectorSnapshot: async () => [1, 2].map((index) => ({ index, raw: { answer_text: "x" } })),
  });
  const ws = seedWorkspace(h.db, { prompts: ["best crm for small teams", "Best CRM for small teams", "top project tools 2026"] });
  const run = await seedRun(h, ws, { engine: "gemini", method: "browser_collector", kind: "scheduled" });
  assert.equal(run.expected_count, 2);
  await executeRun(run.id, h.deps);
  const done = await completeRun(run.id, h.deps);
  assert.equal(done?.status, "completed");
  assert.equal(fallbackOf(h, run.id), undefined);
});

// ---- worker: collector path + fallback -------------------------------------------------------

test("collector run submits, then completes with collector-labelled rows", async () => {
  const h = harness({
    fetchCollectorSnapshot: async () => [1, 2, 3].map((index) => ({ index, raw: { answer_text: "x" } })),
  });
  const ws = seedWorkspace(h.db);
  const run = await seedRun(h, ws, { engine: "gemini", method: "browser_collector", kind: "scheduled" });
  const submitted = await executeRun(run.id, h.deps);
  assert.equal(submitted?.status, "submitted");
  assert.equal(submitted?.vendor_job_id, "sd_testjob0001");
  assert.equal(submitted?.locked_at, null);
  const done = await completeRun(run.id, h.deps);
  assert.equal(done?.status, "completed");
  assert.equal(done?.ok_count, 3);
  assert.ok(rawRowsOf(h, run.id).every((r) => r.collection_method === "browser_collector"));
  assert.equal(h.db.rows("visibility_runs").length, 1);
});

// Bright Data collector lifecycle. Gemini, not ChatGPT: ChatGPT routes to Oxylabs, which is
// polled by fetching results rather than by fetchCollectorProgress.
async function submittedCollectorRun(h: Harness, engine: RunRow["engine"] = "gemini") {
  const ws = seedWorkspace(h.db, { prompts: Array.from({ length: 10 }, (_, i) => `prompt number ${i}`), addons: ["ai_mode"] });
  const run = await seedRun(h, ws, { engine, method: "browser_collector", kind: "scheduled" });
  await executeRun(run.id, h.deps);
  return { ws, run };
}

function fallbackOf(h: Harness, runId: string): Row | undefined {
  return h.db.rows("visibility_runs").find((r) => r.fallback_of === runId);
}

test("a failed collector job falls back to a separate api_fallback run; series never mix", async () => {
  const h = harness({ fetchCollectorProgress: async () => ({ status: "failed", records: null, errors: 1, raw: {} }) });
  const { run } = await submittedCollectorRun(h);
  const original = await completeRun(run.id, h.deps);
  assert.equal(original?.status, "failed");
  assert.equal(original?.error, "collector_failed");
  const fb = fallbackOf(h, run.id);
  assert.ok(fb, "fallback run created");
  assert.equal(fb?.collection_method, "api_fallback");
  assert.equal(fb?.run_key, `${run.run_key}:fallback`);
  assert.equal(fb?.fallback_reason, "collector_failed");
  assert.equal(fb?.status, "completed");
  assert.equal(fb?.ok_count, 10);
  assert.equal(rawRowsOf(h, run.id).length, 0);
  assert.ok(rawRowsOf(h, String(fb?.id)).every((r) => r.collection_method === "api_fallback"));
});

test("delivery under 90% falls back; delivery at or above 90% keeps collector rows and marks missing prompts", async () => {
  const low = harness({
    fetchCollectorSnapshot: async () => Array.from({ length: 8 }, (_, i) => ({ index: i + 1, raw: {} })),
  });
  const lowRun = (await submittedCollectorRun(low)).run;
  const lowDone = await completeRun(lowRun.id, low.deps);
  assert.equal(lowDone?.status, "failed");
  assert.equal(lowDone?.error, "low_delivery");
  const lowFb = fallbackOf(low, lowRun.id);
  assert.equal(lowFb?.status, "completed");
  assert.equal(rawRowsOf(low, String(lowFb?.id)).length, 10);
  assert.ok(rawRowsOf(low, lowRun.id).every((r) => r.collection_method === "browser_collector"));

  const high = harness({
    fetchCollectorSnapshot: async () => Array.from({ length: 9 }, (_, i) => ({ index: i + 1, raw: {} })),
  });
  const highRun = (await submittedCollectorRun(high)).run;
  const highDone = await completeRun(highRun.id, high.deps);
  assert.equal(highDone?.status, "partial");
  assert.equal(highDone?.ok_count, 9);
  assert.equal(highDone?.error_count, 1);
  assert.equal(fallbackOf(high, highRun.id), undefined);
  const missing = rawRowsOf(high, highRun.id).filter((r) => r.error === "collector_missing");
  assert.equal(missing.length, 1);
  assert.equal(missing[0].collection_method, "browser_collector");
});

test("a collector job still running past its deadline falls back", async () => {
  const h = harness({ fetchCollectorProgress: async () => ({ status: "running", records: null, errors: null, raw: {} }) });
  const { run } = await submittedCollectorRun(h);
  const early = await completeRun(run.id, h.deps);
  assert.equal(early?.status, "submitted");
  assert.equal(fallbackOf(h, run.id), undefined);
  h.clock.now = new Date(h.clock.now.getTime() + minutes(COLLECTOR_SCHEDULED_WINDOW_MINUTES + 1));
  const late = await completeRun(run.id, h.deps);
  assert.equal(late?.status, "failed");
  assert.equal(late?.error, "deadline");
  assert.equal(fallbackOf(h, run.id)?.collection_method, "api_fallback");
});

test("collector-only engines never fall back: the run is marked missing", async () => {
  const h = harness({ fetchCollectorProgress: async () => ({ status: "failed", records: null, errors: 1, raw: {} }) });
  const { run } = await submittedCollectorRun(h, "ai_mode");
  const done = await completeRun(run.id, h.deps);
  assert.equal(done?.status, "failed");
  assert.equal(done?.error, "collector_unavailable");
  assert.equal(fallbackOf(h, run.id), undefined);
  assert.equal(h.calls.filter((c) => c.startsWith("generate")).length, 0);
});

test("fallback is blocked and an alert raised when the fallback budget is exhausted", async () => {
  const h = harness({
    fetchCollectorProgress: async () => ({ status: "failed", records: null, errors: 1, raw: {} }),
    monthlySpend: async () => ({ totalUsd: 25, byMethod: { api_fallback: 25 }, byEngine: {}, events: 3 }),
  });
  const { ws, run } = await submittedCollectorRun(h);
  const budget = await fallbackBudgetState(ws, h.deps);
  assert.equal(budget.allowed, false);
  assert.equal(budget.alert, true);
  const done = await completeRun(run.id, h.deps);
  assert.equal(done?.status, "failed");
  assert.equal(fallbackOf(h, run.id), undefined);
  const alerts = h.db.rows("visibility_alerts");
  assert.equal(alerts.length, 2);
  assert.equal(alerts.find((alert) => alert.kind === "fallback_budget_exhausted")?.severity, "critical");
  assert.equal(alerts.find((alert) => alert.kind === "vendor_job_reconciliation")?.severity, "warning");
});

// ---- Claude batch ----------------------------------------------------------------------------

test("scheduled Claude submits a batch and ingests its results on completion", async () => {
  let submitted: Array<{ custom_id: string }> = [];
  const h = harness({
    submitBatch: async (items) => {
      submitted = items;
      return { batchId: "msgbatch_abc" };
    },
    fetchBatchResults: async () => submitted.map((item) => ({ customId: item.custom_id, answer: okAnswer("batch answer", new Date()) })),
  });
  const ws = seedWorkspace(h.db);
  const run = await seedRun(h, ws, { engine: "claude", method: "api", kind: "scheduled" });
  const after = await executeRun(run.id, h.deps);
  assert.equal(after?.status, "submitted");
  assert.equal(after?.vendor, "anthropic");
  assert.equal(after?.vendor_job_id, "msgbatch_abc");
  assert.equal(submitted.length, 3);
  assert.ok(submitted.every((i) => /^[a-f0-9]{8}-[a-f0-9]{16}$/.test(i.custom_id)));
  const done = await completeRun(run.id, h.deps);
  assert.equal(done?.status, "completed");
  assert.equal(done?.ok_count, 3);
});

// ---- on-demand quota -------------------------------------------------------------------------

test("on-demand quota counts every batch created this month, in-flight and failed included (L13); onboarding is exempt and retryable (L9)", async () => {
  const h = harness({ getWorkspacePlan: async () => "standard", getWorkspaceAccess: async () => ({ active: true, plan: "standard" }) });
  const ws = seedWorkspace(h.db);
  assert.equal(await onDemandRunsUsed(ws, h.clock.now, h.deps), 0);
  for (let i = 0; i < 3; i++) {
    const batch = await createBatch(
      {
        workspaceId: ws,
        kind: "on_demand",
        engines: [
          { engine: "chatgpt", collectionMethod: "api", vendor: "openai" },
          { engine: "gemini", collectionMethod: "api", vendor: "google" },
        ],
        market: "IN",
        language: "en",
        scheduledFor: "2026-09-07",
        promptJobs: promptJobsFor(h.db, ws),
        runKeyPrefix: `ondemand:${i}`,
      },
      h.deps
    );
    // Both engines in the same batch count once. Batch 0 delivered nothing, batch 1 is still queued,
    // batch 2 failed: all three were paid for and all three count. Spread over past days so the
    // daily cap does not interfere with the monthly assertion.
    for (const run of batch.runs) {
      const row = h.db.rows("visibility_runs").find((r) => r.id === run.id);
      if (row) row.created_at = new Date(h.clock.now.getTime() - minutes(60 * 24 * (i + 1))).toISOString();
      if (i === 0) await markRun(run.id, { ok_count: 0, status: "completed" }, h.deps);
      if (i === 2) await markRun(run.id, { status: "failed", error: "auth" }, h.deps);
    }
  }
  assert.equal(await onDemandRunsUsed(ws, h.clock.now, h.deps), 3);
  const quota = await canRunOnDemand(ws, "standard", h.deps);
  assert.deepEqual({ allowed: quota.allowed, used: quota.used, limit: quota.limit, reason: quota.reason }, { allowed: true, used: 3, limit: 4, reason: "ok" });

  const fourth = await enqueueOnDemandBatch({ workspaceId: ws, kind: "on_demand", requestedBy: "u1" }, h.deps);
  assert.equal(fourth.ok, true);
  if (fourth.ok) {
    assert.equal(fourth.kind, "on_demand");
    const runs = await listBatchRuns(fourth.batchId, h.deps);
    // Day-scoped quota slot (R2-S1), not the batch id: the first Run Now of 2026-09-07 is slot 1.
    assert.ok(runs.every((r) => r.run_key.startsWith("ondemand:2026-09-07:1:")));
  }
  // Still queued (never delivered) and already counted: the monthly cap is closed.
  const blocked = await enqueueOnDemandBatch({ workspaceId: ws, kind: "on_demand", requestedBy: "u1" }, h.deps);
  assert.equal(blocked.ok, false);
  if (!blocked.ok) assert.equal(blocked.reason, "quota");
  assert.equal((await canRunOnDemand(ws, "standard", h.deps)).reason, "monthly");

  // Onboarding: exempt from the quota, retryable while nothing delivered, then closed for good.
  const onboarding = await enqueueOnDemandBatch({ workspaceId: ws, kind: "onboarding", requestedBy: "u1" }, h.deps);
  assert.equal(onboarding.ok, true);
  if (!onboarding.ok) return;
  assert.equal(onboarding.kind, "onboarding");
  const firstRuns = await listBatchRuns(onboarding.batchId, h.deps);
  assert.ok(firstRuns.every((r) => r.run_key.startsWith("onboarding:v3:a1:")));
  const inFlight = await enqueueOnDemandBatch({ workspaceId: ws, kind: "onboarding", requestedBy: "u1" }, h.deps);
  assert.equal(inFlight.ok, false);
  if (!inFlight.ok) assert.equal(inFlight.reason, "duplicate");
  for (const run of firstRuns) await markRun(run.id, { status: "expired", error: "deadline" }, h.deps);
  const retry = await enqueueOnDemandBatch({ workspaceId: ws, kind: "onboarding", requestedBy: "u1" }, h.deps);
  assert.equal(retry.ok, true);
  if (!retry.ok) return;
  const retryRuns = await listBatchRuns(retry.batchId, h.deps);
  assert.ok(retryRuns.every((r) => r.run_key.startsWith("onboarding:v3:a2:")));
  for (const run of retryRuns) await executeRun(run.id, h.deps);
  const done = await enqueueOnDemandBatch({ workspaceId: ws, kind: "onboarding", requestedBy: "u1" }, h.deps);
  assert.equal(done.ok, false);
  if (!done.ok) assert.equal(done.reason, "duplicate");
  // None of the onboarding batches touched the on-demand counter.
  assert.equal(await onDemandRunsUsed(ws, h.clock.now, h.deps), 4);
});

test("on-demand queues ChatGPT and collector-only engines to the collector, every other engine to its API", async () => {
  const h = harness();
  const ws = seedWorkspace(h.db, { addons: ["ai_mode"] });
  const result = await enqueueOnDemandBatch({ workspaceId: ws, kind: "on_demand", requestedBy: "u1" }, h.deps);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const runs = await listBatchRuns(result.batchId, h.deps);
  const methods = Object.fromEntries(runs.map((r) => [r.engine, r.collection_method]));
  // Gemini is collector-first on a fresh check too (founder call 2026-09-27); its API is the fallback.
  assert.deepEqual(methods, { chatgpt: "browser_collector", gemini: "browser_collector", perplexity: "api", claude: "api", ai_mode: "browser_collector" });
  assert.ok(runs.every((r) => r.status === "queued"));
});

test("a fresh check runs its engines side by side, not one after another", async () => {
  const events: string[] = [];
  const h = harness({
    generateAnswer: async (request) => {
      events.push(`start:${request.engine}`);
      await new Promise((resolve) => setTimeout(resolve, 15));
      events.push(`end:${request.engine}`);
      return okAnswer(`Answer for ${request.promptText}`, new Date("2026-09-07T09:00:00.000Z"));
    },
  });
  const ws = seedWorkspace(h.db);
  const result = await enqueueOnDemandBatch({ workspaceId: ws, kind: "on_demand", requestedBy: "u1" }, h.deps);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const executed = await executeBatchRuns(result.batchId, h.deps);
  const runs = await listBatchRuns(result.batchId, h.deps);
  assert.equal(executed, runs.length);
  // Every API engine starts before any engine finishes its first prompt.
  const firstEnd = events.findIndex((e) => e.startsWith("end:"));
  const startedBeforeFirstEnd = new Set(events.slice(0, firstEnd).map((e) => e.slice("start:".length)));
  assert.deepEqual([...startedBeforeFirstEnd].sort(), ["claude", "perplexity"]);
  // The collector engine was submitted in the same batch, and every run left the queue.
  assert.ok(h.calls.some((c) => c.startsWith("oxylabs:submit") || c.startsWith("trigger:")));
  assert.ok(runs.every((r) => r.status !== "queued"));
});

test("one engine failing does not stop the rest of a parallel batch", async () => {
  const h = harness({
    generateAnswer: async (request) => {
      if (request.engine === "gemini") throw new Error("boom");
      return okAnswer(`Answer for ${request.promptText}`, new Date("2026-09-07T09:00:00.000Z"));
    },
  });
  const ws = seedWorkspace(h.db);
  const result = await enqueueOnDemandBatch({ workspaceId: ws, kind: "on_demand", requestedBy: "u1" }, h.deps);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  await executeBatchRuns(result.batchId, h.deps);
  const byEngine = Object.fromEntries((await listBatchRuns(result.batchId, h.deps)).map((r) => [r.engine, r.status]));
  assert.equal(byEngine.claude, "completed");
  assert.equal(byEngine.perplexity, "completed");
  assert.notEqual(byEngine.gemini, "queued");
});

// ---- tick ------------------------------------------------------------------------------------

test("runTick executes queued runs, polls submitted ones, requeues dead ones and schedules the day once per workspace", async () => {
  process.env.VISIBILITY_V3_ENABLED = "true";
  try {
    const h = harness({
      fetchCollectorSnapshot: async () => [1, 2, 3].map((index) => ({ index, raw: {} })),
    });
    // Before 06:00 UTC nothing is scheduled, so the first tick only drives the seeded runs.
    h.clock.now = new Date("2026-09-07T05:00:00.000Z");
    const ws = seedWorkspace(h.db);
    const queued = await seedRun(h, ws, { engine: "gemini", method: "api", kind: "on_demand" });
    const submitted = await seedRun(h, ws, { engine: "gemini", method: "browser_collector", kind: "on_demand" });
    await executeRun(submitted.id, h.deps);
    const dead = await seedRun(h, ws, { engine: "perplexity", method: "api", kind: "on_demand" });
    await markRun(
      dead.id,
      {
        status: "running",
        locked_at: new Date(h.clock.now.getTime() - minutes(3 * 60)).toISOString(),
        locked_by: "runner-dead",
        deadline_at: new Date(h.clock.now.getTime() - minutes(60)).toISOString(),
      },
      h.deps
    );

    const report = await runTick(h.clock.now, h.deps);
    assert.equal(report.executed, 1);
    assert.equal(report.polled, 1);
    assert.equal(report.expired, 0);
    assert.equal(report.stuck, 1);
    assert.equal((await getRun(queued.id, h.deps))?.status, "completed");
    assert.equal((await getRun(submitted.id, h.deps))?.status, "completed");
    // L5 / L12: a dead inline run with nothing stored is requeued for another attempt, not thrown away.
    const revived = await getRun(dead.id, h.deps);
    assert.equal(revived?.status, "queued");
    assert.equal(revived?.attempt, 2);
    assert.equal(revived?.deadline_at, null);
    assert.ok(h.db.rows("visibility_alerts").some((a) => a.kind === "run_stuck"));
    assert.equal(report.scheduledRuns, 0);
    // The next tick picks the requeued run up and finishes it.
    h.clock.now = new Date("2026-09-07T05:05:00.000Z");
    await runTick(h.clock.now, h.deps);
    assert.equal((await getRun(dead.id, h.deps))?.status, "completed");

    // From 06:00 UTC the day is scheduled; a later tick the same day adds nothing for that workspace (L11).
    h.clock.now = new Date("2026-09-08T06:02:00.000Z");
    const morning = await runTick(h.clock.now, h.deps);
    assert.ok(morning.scheduledRuns > 0);
    const scheduledRuns = h.db.rows("visibility_runs").filter((r) => String(r.run_key).startsWith("sched:2026-09-08:"));
    assert.equal(scheduledRuns.length, morning.scheduledRuns);
    // Scheduled runs take the method methodFor decides: chatgpt and gemini collect, the API
    // engines do not. This used to read "every run is api" only because the test environment had
    // no collector credentials at all.
    assert.ok(
      scheduledRuns.every((r) =>
        ["chatgpt", "gemini"].includes(String(r.engine)) ? r.collection_method === "browser_collector" : r.collection_method === "api"
      )
    );
    h.clock.now = new Date("2026-09-08T06:40:00.000Z");
    const later = await runTick(h.clock.now, h.deps);
    assert.equal(later.scheduledRuns, 0);
    // A late cron (11:00 UTC) still schedules a workspace that missed the morning (L11).
    const lateWs = seedWorkspace(h.db);
    h.clock.now = new Date("2026-09-08T11:00:00.000Z");
    const late = await runTick(h.clock.now, h.deps);
    assert.ok(late.scheduledRuns > 0);
    assert.ok(h.db.rows("visibility_runs").some((r) => r.workspace_id === lateWs && String(r.run_key).startsWith("sched:2026-09-08:")));
    assert.equal(h.db.rows("visibility_runs").filter((r) => r.workspace_id === ws && String(r.run_key).startsWith("sched:2026-09-08:")).length, scheduledRuns.length);
  } finally {
    delete process.env.VISIBILITY_V3_ENABLED;
  }
});

test("runScheduledBatches creates one batch per market for Pro and executes inline runs up to maxRuns", async () => {
  process.env.VISIBILITY_V3_ENABLED = "true";
  try {
    const h = harness();
    seedWorkspace(h.db, { markets: ["IN", "US"] });
    const result = await runScheduledBatches(h.clock.now, h.deps, 1);
    assert.equal(result.batches, 2);
    // 4 engines x 2 markets = 8 runs. ChatGPT and Gemini now take the collector, Perplexity and
    // Claude the API, so six runs submit asynchronously instead of running inline.
    assert.equal(result.runs.length, 8);
    assert.deepEqual(
      result.runs.map((r) => `${r.engine}:${r.collection_method}`).sort(),
      ["chatgpt:browser_collector", "chatgpt:browser_collector", "claude:api", "claude:api",
       "gemini:browser_collector", "gemini:browser_collector", "perplexity:api", "perplexity:api"]
    );
    assert.equal(result.executed, 7);
    // `queued` counts runs left in the queued state, and is not the complement of `executed`.
    assert.equal(result.queued, 3);
    // Second call the same day: the workspace is skipped before any insert is attempted (L11 / L19).
    const again = await runScheduledBatches(h.clock.now, h.deps, 1);
    assert.equal(again.runs.length, 0);
    assert.equal(again.duplicates, 0);
    assert.equal(again.executed, 0);
  } finally {
    delete process.env.VISIBILITY_V3_ENABLED;
  }
});
