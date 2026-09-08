// Run lifecycle fixes from review round 1: L2 (queued runs never expire, never starve), L3 (202 re-poll),
// L5 / L7 / L12 (per-prompt storage, dead-run requeue, finish when rows exist, spend only for inserted rows),
// L15 (transient download errors re-poll), L16 (analysis spend is method-agnostic), U2 (collector opt-out),
// S2 (global alerts carry no tenant context). All in memory, nothing spends.
// Collector routing asks whether the serving vendor is credentialed. Without both vendors present
// every collector engine falls back to the API and these tests stop testing the collector.
process.env.BRIGHT_DATA_API_TOKEN = process.env.BRIGHT_DATA_API_TOKEN || "test-bd-token";
process.env.BRIGHT_DATA_SERP_ZONE = process.env.BRIGHT_DATA_SERP_ZONE || "test-zone";
process.env.OXYLABS_USERNAME = process.env.OXYLABS_USERNAME || "test-user";
process.env.OXYLABS_PASSWORD = process.env.OXYLABS_PASSWORD || "test-pass";

import { collectorVendorFor } from "./config.ts";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { raiseAlert } from "./alerts.ts";
import { COLLECTOR_SCHEDULED_WINDOW_MINUTES, MAX_RUN_ATTEMPTS } from "./constants.ts";
import { promptHash } from "./hash.ts";
import { enqueueOnDemandBatch } from "./on-demand.ts";
import { storeRawAnswers } from "./raw-store.ts";
import { buildNeutralRequest } from "./request-builder.ts";
import { loadWorkspaceRoster } from "./roster.ts";
import { createBatch, getRun, listBatchRuns, markRun } from "./runs-store.ts";
import { runScheduledBatches } from "./scheduler.ts";
import { makeHarness, okAnswer, seedWorkspace, type Harness } from "./test-support/pipeline-harness.ts";
import { runTick } from "./tick.ts";
import type { PromptJob, RunRow } from "./types.ts";
import { completeRun, executeRun, expireRun } from "./worker.ts";

const minutes = (n: number) => n * 60_000;

function jobsFor(h: Harness, workspaceId: string): PromptJob[] {
  return h.db
    .rows("kb_prompts")
    .filter((r) => r.workspace_id === workspaceId)
    .map((r) => ({ promptId: String(r.id), promptText: String(r.prompt_text), promptHash: promptHash(String(r.prompt_text)), isBranded: false }));
}

async function seedRun(
  h: Harness,
  workspaceId: string,
  spec: { engine: RunRow["engine"]; method: RunRow["collection_method"]; kind: RunRow["kind"] }
): Promise<RunRow> {
  const created = await createBatch(
    {
      workspaceId,
      kind: spec.kind,
      engines: [{ engine: spec.engine, collectionMethod: spec.method, vendor: spec.method === "browser_collector" ? collectorVendorFor(spec.engine) : "openai" }],
      market: "IN",
      language: "en",
      scheduledFor: "2026-09-07",
      promptJobs: jobsFor(h, workspaceId),
      runKeyPrefix: `test:${randomUUID()}`,
    },
    h.deps
  );
  return created.runs[0];
}

const rawRowsOf = (h: Harness, runId: string) => h.db.rows("visibility_raw_answers").filter((r) => r.run_id === runId);
const fallbackOf = (h: Harness, runId: string) => h.db.rows("visibility_runs").find((r) => r.fallback_of === runId);

// ---- L2 ----------------------------------------------------------------------------------------

test("L2: a queued run is executed however old it is, never expired, and is not starved by a pile of in-flight batches", async () => {
  const h = makeHarness({
    overrides: {
      fetchBatchStatus: async () => ({ processingStatus: "in_progress", resultsUrl: null, counts: { processing: 3, succeeded: 0, errored: 0, canceled: 0, expired: 0 } }),
    },
  });
  const ws = seedWorkspace(h.db);
  // 30 submitted Claude batches with 24 h deadlines: more than the in-flight page of the tick.
  for (let i = 0; i < 30; i++) {
    const run = await seedRun(h, ws, { engine: "claude", method: "api", kind: "scheduled" });
    await executeRun(run.id, h.deps);
    assert.equal((await getRun(run.id, h.deps))?.status, "submitted");
  }
  // One queued API run created three days ago with no deadline (creation never stamps one).
  const stale = await seedRun(h, ws, { engine: "gemini", method: "api", kind: "scheduled" });
  const row = h.db.rows("visibility_runs").find((r) => r.id === stale.id);
  if (row) row.created_at = new Date(h.clock.now.getTime() - minutes(60 * 72)).toISOString();
  assert.equal(stale.deadline_at, null);

  const report = await runTick(h.clock.now, h.deps);
  assert.equal(report.expired, 0);
  assert.equal(report.executed, 1);
  assert.equal((await getRun(stale.id, h.deps))?.status, "completed");
  assert.equal(h.db.rows("visibility_runs").filter((r) => r.status === "expired").length, 0);
});

// ---- L3 ----------------------------------------------------------------------------------------

test("L3: a 202 snapshot releases the run and re-polls; only the deadline turns it into a fallback", async () => {
  const h = makeHarness({ overrides: { fetchCollectorSnapshot: async () => null } });
  const ws = seedWorkspace(h.db);
  const run = await seedRun(h, ws, { engine: "gemini", method: "browser_collector", kind: "scheduled" });
  await executeRun(run.id, h.deps);
  const first = await completeRun(run.id, h.deps);
  assert.equal(first?.status, "submitted");
  assert.equal(first?.locked_at, null);
  assert.equal(fallbackOf(h, run.id), undefined);
  assert.equal(rawRowsOf(h, run.id).length, 0, "no collector_missing rows for a 202");
  const second = await completeRun(run.id, h.deps);
  assert.equal(second?.status, "submitted");

  h.clock.now = new Date(h.clock.now.getTime() + minutes(COLLECTOR_SCHEDULED_WINDOW_MINUTES + 1));
  const late = await completeRun(run.id, h.deps);
  assert.equal(late?.status, "failed");
  assert.equal(late?.error, "deadline");
  assert.equal(fallbackOf(h, run.id)?.collection_method, "api_fallback");
});

// ---- L5 / L7 / L12 -----------------------------------------------------------------------------

test("L5: every raw answer is stored the moment it arrives, before the next prompt is asked", async () => {
  process.env.VISIBILITY_GENERATION_CONCURRENCY = "1";
  try {
    const seen: number[] = [];
    const h = makeHarness();
    h.deps.generateAnswer = async (request) => {
      seen.push(h.db.rows("visibility_raw_answers").length);
      return okAnswer(`Answer ${request.promptHash}`, h.clock.now);
    };
    const ws = seedWorkspace(h.db);
    const run = await seedRun(h, ws, { engine: "chatgpt", method: "api", kind: "on_demand" });
    const done = await executeRun(run.id, h.deps);
    assert.equal(done?.status, "completed");
    assert.deepEqual(seen, [0, 1, 2]);
  } finally {
    delete process.env.VISIBILITY_GENERATION_CONCURRENCY;
  }
});

test("L5 / L12 / L7: a dead inline run is requeued, keeps its paid rows, finishes with only the missing prompts re-asked, and records spend once per row", async () => {
  const h = makeHarness();
  const ws = seedWorkspace(h.db);
  const run = await seedRun(h, ws, { engine: "chatgpt", method: "api", kind: "on_demand" });
  const jobs = jobsFor(h, ws);
  // Simulate a worker that stored one answer and died: stale lock, deadline passed.
  const staleRun = { ...run, status: "running" as const };
  await storeRawAnswers(
    [{ run: staleRun, job: jobs[0], request: buildNeutralRequest({ engine: "chatgpt", promptText: jobs[0].promptText, market: "IN", language: "en" }), answer: okAnswer("paid already", h.clock.now) }],
    h.deps
  );
  await markRun(
    run.id,
    {
      status: "running",
      started_at: new Date(h.clock.now.getTime() - minutes(60)).toISOString(),
      deadline_at: new Date(h.clock.now.getTime() - minutes(30)).toISOString(),
      locked_at: new Date(h.clock.now.getTime() - minutes(60)).toISOString(),
      locked_by: "runner-dead",
    },
    h.deps
  );

  const requeued = await expireRun(run.id, h.deps);
  assert.equal(requeued?.status, "queued");
  assert.equal(requeued?.attempt, 2);
  assert.equal(requeued?.deadline_at, null);
  assert.equal(rawRowsOf(h, run.id).length, 1, "the paid row survives the requeue");

  const done = await executeRun(run.id, h.deps);
  assert.equal(done?.status, "completed");
  assert.equal(done?.ok_count, 3);
  assert.equal(rawRowsOf(h, run.id).length, 3);
  // Only the two missing prompts were generated and paid for again (L7).
  assert.equal(h.calls.filter((c) => c.startsWith("generate")).length, 2);
  assert.equal(h.spend.filter((s) => s.stage === "generation" && s.runId === run.id).length, 2);
  assert.equal(h.db.rows("visibility_analyses").filter((a) => a.run_id === run.id).length, 3);
});

test("L12: a dead run whose rows are all stored is finished, not expired; attempts exhausted with nothing stored expires", async () => {
  const h = makeHarness();
  const ws = seedWorkspace(h.db);
  const full = await seedRun(h, ws, { engine: "chatgpt", method: "api", kind: "on_demand" });
  const jobs = jobsFor(h, ws);
  const staleRun = { ...full, status: "running" as const };
  await storeRawAnswers(
    jobs.map((job) => ({ run: staleRun, job, request: buildNeutralRequest({ engine: "chatgpt", promptText: job.promptText, market: "IN", language: "en" }), answer: okAnswer("stored", h.clock.now) })),
    h.deps
  );
  const dead = {
    status: "running" as const,
    deadline_at: new Date(h.clock.now.getTime() - minutes(30)).toISOString(),
    locked_at: new Date(h.clock.now.getTime() - minutes(60)).toISOString(),
    locked_by: "runner-dead",
  };
  await markRun(full.id, dead, h.deps);
  const finished = await expireRun(full.id, h.deps);
  assert.equal(finished?.status, "completed");
  assert.equal(finished?.ok_count, 3);
  assert.equal(h.calls.filter((c) => c.startsWith("generate")).length, 0);
  assert.equal(h.db.rows("visibility_analyses").filter((a) => a.run_id === full.id).length, 3);

  const empty = await seedRun(h, ws, { engine: "gemini", method: "api", kind: "on_demand" });
  await markRun(empty.id, { ...dead, attempt: MAX_RUN_ATTEMPTS }, h.deps);
  const expired = await expireRun(empty.id, h.deps);
  assert.equal(expired?.status, "expired");
  assert.equal(expired?.error, "deadline");
});

// ---- L15 ---------------------------------------------------------------------------------------

test("L15: a transient snapshot download failure releases the run and re-polls; it never closes the run as failed", async () => {
  let attempts = 0;
  const h = makeHarness({
    overrides: {
      fetchCollectorSnapshot: async () => {
        attempts += 1;
        if (attempts === 1) throw Object.assign(new Error("server (503)"), { name: "EngineHttpError", retryable: true });
        return [1, 2, 3].map((index) => ({ index, raw: {} }));
      },
    },
  });
  const ws = seedWorkspace(h.db);
  const run = await seedRun(h, ws, { engine: "gemini", method: "browser_collector", kind: "scheduled" });
  await executeRun(run.id, h.deps);
  const first = await completeRun(run.id, h.deps);
  assert.equal(first?.status, "submitted");
  assert.equal(first?.locked_at, null);
  assert.equal(fallbackOf(h, run.id), undefined);
  const second = await completeRun(run.id, h.deps);
  assert.equal(second?.status, "completed");
  assert.equal(second?.ok_count, 3);
  assert.equal(attempts, 2);
});

test("L15: a non-retryable download failure still closes the run", async () => {
  const h = makeHarness({
    overrides: {
      fetchCollectorSnapshot: async () => {
        throw Object.assign(new Error("parse: non-JSON snapshot body"), { name: "EngineHttpError", retryable: false });
      },
    },
  });
  const ws = seedWorkspace(h.db);
  const run = await seedRun(h, ws, { engine: "gemini", method: "browser_collector", kind: "scheduled" });
  await executeRun(run.id, h.deps);
  const done = await completeRun(run.id, h.deps);
  assert.equal(done?.status, "failed");
  assert.equal(done?.error, "parse");
});

// ---- L16 ---------------------------------------------------------------------------------------

test("L16: analysis spend is recorded without a collection method so it never counts against the fallback budget", async () => {
  const h = makeHarness({ overrides: { fetchCollectorProgress: async () => ({ status: "failed", records: null, errors: 1, raw: {} }) } });
  const ws = seedWorkspace(h.db);
  const run = await seedRun(h, ws, { engine: "gemini", method: "browser_collector", kind: "scheduled" });
  await executeRun(run.id, h.deps);
  await completeRun(run.id, h.deps);
  const fb = fallbackOf(h, run.id);
  assert.equal(fb?.status, "completed");
  const generation = h.spend.filter((s) => s.stage === "generation" && s.runId === fb?.id);
  const analysis = h.spend.filter((s) => s.stage === "analysis" && s.runId === fb?.id);
  assert.ok(generation.length > 0 && generation.every((s) => s.collectionMethod === "api_fallback"));
  assert.ok(analysis.length > 0 && analysis.every((s) => s.collectionMethod === null));
});

// ---- U2 ----------------------------------------------------------------------------------------

test("U2: collector opt-out removes collector-only engines from the roster with a labelled reason; nothing schedules them, nothing substitutes an API", async () => {
  process.env.VISIBILITY_V3_ENABLED = "true";
  try {
    const h = makeHarness();
    const ws = seedWorkspace(h.db, { addons: ["ai_mode", "copilot", "ai_overview", "claude"] });
    const profile = h.db.rows("brand_profiles").find((r) => r.workspace_id === ws);
    if (profile) profile.collector_opt_out = true;

    const roster = await loadWorkspaceRoster(ws, h.deps);
    assert.equal(roster.collectorOptOut, true);
    assert.deepEqual([...roster.optedOutEngines].sort(), ["ai_mode", "ai_overview", "copilot"]);
    assert.deepEqual([...roster.entitledEngines].sort(), ["chatgpt", "claude", "gemini", "perplexity"]);
    assert.equal(roster.missingReasons.ai_mode, "collector_opt_out");
    assert.equal(roster.missingReasons.copilot, "collector_opt_out");
    assert.equal(roster.missingReasons.ai_overview, "collector_opt_out");

    const onDemand = await enqueueOnDemandBatch({ workspaceId: ws, kind: "on_demand", requestedBy: "u1" }, h.deps);
    assert.equal(onDemand.ok, true);
    if (!onDemand.ok) return;
    const runs = await listBatchRuns(onDemand.batchId, h.deps);
    assert.deepEqual(runs.map((r) => r.engine).sort(), ["chatgpt", "claude", "gemini", "perplexity"]);
    assert.ok(runs.every((r) => r.collection_method === "api"));

    const scheduled = await runScheduledBatches(new Date("2026-09-08T06:00:00.000Z"), h.deps, 0);
    const mine = scheduled.runs.filter((r) => r.workspace_id === ws);
    assert.ok(mine.length > 0);
    assert.ok(mine.every((r) => !["ai_mode", "copilot", "ai_overview"].includes(r.engine)));
    // Opt-out also keeps API engines off the collector on the scheduled path.
    assert.ok(mine.every((r) => r.collection_method === "api"));
    assert.equal(h.calls.filter((c) => c.startsWith("trigger")).length, 0);
  } finally {
    delete process.env.VISIBILITY_V3_ENABLED;
  }
});

// ---- S2 ----------------------------------------------------------------------------------------

test("S2: a global-scope alert stores no workspace id and no per-tenant spend in its context", async () => {
  const h = makeHarness();
  await raiseAlert(
    {
      workspaceId: null,
      kind: "fallback_budget_warning",
      severity: "warning",
      message: "fleet",
      context: { workspaceId: "ws-secret", workspaceUsd: 12.5, ratio: 0.9, globalUsd: 270, runId: "run-1" },
      dedupeKey: "s2:test",
    },
    h.deps
  );
  const alert = h.db.rows("visibility_alerts")[0];
  assert.equal(alert.workspace_id, null);
  assert.deepEqual(alert.context, { ratio: 0.9, globalUsd: 270, runId: "run-1" });

  await raiseAlert(
    { workspaceId: "ws-1", kind: "run_stuck", severity: "warning", message: "own", context: { workspaceId: "ws-1", runId: "r" }, dedupeKey: "s2:own" },
    h.deps
  );
  assert.deepEqual(h.db.rows("visibility_alerts")[1].context, { workspaceId: "ws-1", runId: "r" });
});

test("S2: the tick's global fallback budget alert carries fleet numbers only", async () => {
  const h = makeHarness({
    overrides: {
      monthlySpend: async (workspaceId) =>
        workspaceId
          ? { totalUsd: 5, byMethod: { api_fallback: 5 }, byEngine: {}, events: 1 }
          : { totalUsd: 290, byMethod: { api_fallback: 290 }, byEngine: {}, events: 40 },
    },
  });
  const ws = seedWorkspace(h.db);
  h.db.rows("visibility_runs").push({
    id: randomUUID(),
    workspace_id: ws,
    batch_id: randomUUID(),
    kind: "scheduled",
    engine: "chatgpt",
    collection_method: "api_fallback",
    status: "completed",
    run_key: "x:fallback",
    created_at: h.clock.now.toISOString(),
  });
  h.clock.now = new Date("2026-09-07T05:00:00.000Z");
  await runTick(h.clock.now, h.deps);
  const alert = h.db.rows("visibility_alerts").find((a) => String(a.kind).startsWith("fallback_budget"));
  assert.ok(alert, "global budget alert raised");
  assert.equal(alert?.workspace_id, null);
  const context = alert?.context as Record<string, unknown>;
  assert.ok(!("workspaceId" in context));
  assert.ok(!("workspaceUsd" in context));
  assert.equal(context.globalUsd, 290);
  assert.equal(context.workspacesOnFallback, 1);
});
