// Review round 2 backend fixes. R2-L1 (vendor records map to the SUBMITTED job list, never a reload),
// R2-L2 (a dead collector / batch run is finished, never re-bought), R2-L3 (delivery ratio over the prompts
// that still exist), R2-L4 (a stale lock is resumed before the deadline), R2-L5 (a transient storage fault
// leaves the paid run open), R2-L8 (onboarding capped), R2-L9 (one neutrality predicate on every path),
// R2-L10 (monthly spend RPC with fail-closed fallback), R2-S1 (Run Now quota slot), R2-S3 (no client =
// closed), R2-S6 (one scrub list), R2-U1 (preview never coerces an unusable analysis).
// Round 3 and round 4 sections follow. Round 4: R4-L1 (the storage retry is bounded and terminates),
// R4-L2 (a failed raw-answers read never reads as an empty run), R4-L3 (no vendor job is bought for a
// workspace without a brand profile, and a profile deleted in flight never discards the answers we paid
// for), R4-L4 (expireRun leaves a queued run alone), R4-L5 (a storage fault never degrades the
// scheduler's branded classification). All in memory.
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
import { TENANT_CONTEXT_KEYS } from "./alerts.ts";
import { canRunOnDemand } from "./budgets.ts";
import { mapSnapshotToJobs } from "./collector/ingest.ts";
import { ANALYSIS_VERSION, MAX_RUN_ATTEMPTS } from "./constants.ts";
import { promptHash } from "./hash.ts";
import { enqueueOnDemandBatch, onDemandRunKeyPrefix, onboardingRunKeyPrefix, resolveRunNowKind } from "./on-demand.ts";
import { loadPreviewMentions, previewMention } from "./progress-preview.ts";
import { storeRawAnswers } from "./raw-store.ts";
import { assertNeutral, buildNeutralRequest } from "./request-builder.ts";
import { loadWorkspaceRoster } from "./roster.ts";
import { createBatch, getRun, hasCompletedV3Batch, markRun, StorageWriteError } from "./runs-store.ts";
import { createScheduledBatches, loadWorkspacePrompts } from "./scheduler.ts";
import { monthlySpend, MONTHLY_SPEND_RPC } from "./spend.ts";
import { FakeDb, fakeSupabase } from "./test-support/fake-supabase.ts";
import { makeHarness, okAnswer, seedWorkspace, type Harness } from "./test-support/pipeline-harness.ts";
import { runTick } from "./tick.ts";
import type { PromptJob, RunRow } from "./types.ts";
import { batchCustomId, completeRun, executeRun, expireRun } from "./worker.ts";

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
      runKeyPrefix: `r2:${randomUUID()}`,
    },
    h.deps
  );
  return created.runs[0];
}

/** Real ingest mapping with a vendor that echoes the prompt it answered, so attribution is visible. */
function echoingCollector(prompts: string[]) {
  return {
    mapSnapshotToJobs,
    fetchCollectorSnapshot: async () => prompts.map((p, i) => ({ index: i + 1, raw: { answer_text: `ANSWER FOR: ${p}`, country: "IN" } })),
  };
}

const rawRowsOf = (h: Harness, runId: string) => h.db.rows("visibility_raw_answers").filter((r) => r.run_id === runId);
const fallbackOf = (h: Harness, runId: string) => h.db.rows("visibility_runs").find((r) => r.fallback_of === runId);
const triggers = (h: Harness) => h.calls.filter((c) => c.startsWith("trigger")).length;
const deletePrompt = (h: Harness, ws: string, text: string) => {
  const idx = h.db.rows("kb_prompts").findIndex((r) => r.workspace_id === ws && r.prompt_text === text);
  assert.ok(idx >= 0);
  h.db.rows("kb_prompts").splice(idx, 1);
};

// ---- R2-L1 -------------------------------------------------------------------------------------

test("R2-L1: a prompt deleted between submit and complete never receives another prompt's answer; the submitted list is persisted and drives the mapping", async () => {
  const prompts = ["prompt one", "prompt two", "prompt three", "prompt four", "prompt five"];
  const h = makeHarness({ overrides: echoingCollector(prompts) });
  const ws = seedWorkspace(h.db, { prompts });
  const run = await seedRun(h, ws, { engine: "copilot", method: "browser_collector", kind: "on_demand" });
  const submitted = await executeRun(run.id, h.deps);
  assert.equal(submitted?.status, "submitted");
  assert.deepEqual(submitted?.submitted_jobs?.map((j) => j.promptText), prompts, "the exact ordered list the vendor indexes against is on the run");

  deletePrompt(h, ws, "prompt two");
  const done = await completeRun(run.id, h.deps);
  const rows = rawRowsOf(h, run.id);
  assert.equal(rows.length, 4, "the deleted prompt's record is dropped, not re-attributed");
  for (const row of rows) assert.equal(row.answer_text, `ANSWER FOR: ${row.prompt_text}`, `row for ${row.prompt_text} carries its own answer`);
  assert.ok(rows.every((r) => r.status === "ok"));
  assert.equal(done?.status, "completed");
  assert.equal(done?.ok_count, 4);
  assert.equal(fallbackOf(h, run.id), undefined, "4 of 4 surviving prompts delivered is not low delivery");
});

test("R2-L1: a prompt edited in flight keeps the text that was actually asked, under its own prompt id", async () => {
  const prompts = ["old wording", "steady prompt"];
  const h = makeHarness({ overrides: echoingCollector(prompts) });
  const ws = seedWorkspace(h.db, { prompts });
  const run = await seedRun(h, ws, { engine: "gemini", method: "browser_collector", kind: "scheduled" });
  await executeRun(run.id, h.deps);
  const edited = h.db.rows("kb_prompts").find((r) => r.workspace_id === ws && r.prompt_text === "old wording");
  assert.ok(edited);
  edited.prompt_text = "new wording";
  const done = await completeRun(run.id, h.deps);
  assert.equal(done?.status, "completed");
  const row = rawRowsOf(h, run.id).find((r) => r.prompt_id === edited.id);
  assert.ok(row);
  assert.equal(row.prompt_text, "old wording");
  assert.equal(row.prompt_hash, promptHash("old wording"));
  assert.equal(row.answer_text, "ANSWER FOR: old wording");
});

test("R2-L1: a Claude batch maps results by the submitted hash and drops a deleted prompt", async () => {
  const prompts = ["alpha question", "beta question", "gamma question"];
  const h = makeHarness();
  const ws = seedWorkspace(h.db, { prompts });
  const run = await seedRun(h, ws, { engine: "claude", method: "api", kind: "scheduled" });
  h.deps.fetchBatchResults = async () => prompts.map((p) => ({ customId: batchCustomId(run.id, promptHash(p)), answer: okAnswer(`ANSWER FOR: ${p}`, h.clock.now) }));
  const submitted = await executeRun(run.id, h.deps);
  assert.equal(submitted?.status, "submitted");
  assert.equal(submitted?.submitted_jobs?.length, 3);
  deletePrompt(h, ws, "beta question");
  const done = await completeRun(run.id, h.deps);
  assert.equal(done?.status, "completed");
  const rows = rawRowsOf(h, run.id);
  assert.equal(rows.length, 2);
  for (const row of rows) assert.equal(row.answer_text, `ANSWER FOR: ${row.prompt_text}`);
});

// ---- R2-L2 -------------------------------------------------------------------------------------

test("R2-L2: a dead analysing collector run is finished from its stored rows and the vendor job is never bought again", async () => {
  const prompts = ["b1", "b2", "b3", "b4", "b5"];
  const h = makeHarness({ overrides: echoingCollector(prompts) });
  const ws = seedWorkspace(h.db, { prompts });
  const run = await seedRun(h, ws, { engine: "copilot", method: "browser_collector", kind: "on_demand" });
  await executeRun(run.id, h.deps);
  deletePrompt(h, ws, "b3");
  await completeRun(run.id, h.deps);
  assert.equal(rawRowsOf(h, run.id).length, 4);
  // The realistic killed state: rows stored, analysis half done, lock stale, deadline long gone.
  await markRun(run.id, { status: "analysing", locked_at: new Date(h.clock.now.getTime() - minutes(300)).toISOString(), locked_by: "dead", completed_at: null }, h.deps);
  h.db.rows("visibility_analyses").splice(0);
  h.clock.now = new Date(h.clock.now.getTime() + minutes(241));
  const before = triggers(h);

  const after = await expireRun(run.id, h.deps);
  assert.equal(after?.status, "completed");
  assert.equal(after?.attempt, 1, "never requeued");
  assert.equal(triggers(h), before, "no second collector job");
  assert.equal(h.db.rows("visibility_analyses").filter((a) => a.run_id === run.id).length, 4);
  const tick = await runTick(h.clock.now, h.deps);
  assert.equal(tick.executed, 0);
  assert.equal(triggers(h), before);
  assert.equal((await getRun(run.id, h.deps))?.status, "completed");
});

test("R2-L2: a dead analysing Claude batch with nothing stored goes back to polling the batch it paid for, never to a new submit", async () => {
  const h = makeHarness();
  const ws = seedWorkspace(h.db);
  const run = await seedRun(h, ws, { engine: "claude", method: "api", kind: "scheduled" });
  const submits: number[] = [];
  const origSubmit = h.deps.submitBatch;
  h.deps.submitBatch = async (items) => {
    submits.push(items.length);
    return origSubmit(items);
  };
  h.deps.fetchBatchResults = async () => jobsFor(h, ws).map((j) => ({ customId: batchCustomId(run.id, j.promptHash), answer: okAnswer("stored late", h.clock.now) }));
  await executeRun(run.id, h.deps);
  assert.equal(submits.length, 1);
  await markRun(run.id, { status: "analysing", locked_at: new Date(h.clock.now.getTime() - minutes(60)).toISOString(), locked_by: "dead" }, h.deps);
  h.clock.now = new Date(h.clock.now.getTime() + minutes(60 * 25));
  const after = await expireRun(run.id, h.deps);
  assert.equal(after?.status, "completed");
  assert.equal(after?.ok_count, 3);
  assert.equal(submits.length, 1, "the batch was never re-submitted");
});

// ---- R2-L3 -------------------------------------------------------------------------------------

test("R2-L3: a 5-prompt scheduled collector run with one deleted prompt delivers 4/4 and does not fall back", async () => {
  const prompts = ["a1", "a2", "a3", "a4", "a5"];
  const h = makeHarness({ overrides: echoingCollector(prompts) });
  const ws = seedWorkspace(h.db, { prompts });
  const run = await seedRun(h, ws, { engine: "gemini", method: "browser_collector", kind: "scheduled" });
  assert.equal(run.expected_count, 5);
  await executeRun(run.id, h.deps);
  deletePrompt(h, ws, "a5");
  const done = await completeRun(run.id, h.deps);
  assert.equal(done?.status, "completed");
  assert.equal(done?.error, null);
  assert.equal(done?.delivered_count, 4);
  assert.equal(fallbackOf(h, run.id), undefined);
  assert.equal(h.calls.filter((c) => c.startsWith("generate")).length, 0, "no API generation bought");
});

// ---- R2-L4 -------------------------------------------------------------------------------------

test("R2-L4: an analysing run with a stale lock is resumed by the next tick, hours before its deadline", async () => {
  const h = makeHarness();
  const ws = seedWorkspace(h.db);
  const run = await seedRun(h, ws, { engine: "claude", method: "api", kind: "scheduled" });
  await executeRun(run.id, h.deps); // submitted, 24 h deadline
  const jobs = jobsFor(h, ws);
  const row = (await getRun(run.id, h.deps)) as RunRow;
  await storeRawAnswers(
    jobs.map((job) => ({ run: row, job, request: buildNeutralRequest({ engine: "claude", promptText: job.promptText, market: "IN", language: "en" }), answer: okAnswer("stored", h.clock.now) })),
    h.deps
  );
  await markRun(run.id, { status: "analysing", locked_at: new Date(h.clock.now.getTime() - minutes(60)).toISOString(), locked_by: "dead" }, h.deps);
  h.clock.now = new Date(h.clock.now.getTime() + minutes(120));
  const report = await runTick(h.clock.now, h.deps);
  assert.equal(report.completed, 1);
  assert.equal(report.expired, 0);
  const after = await getRun(run.id, h.deps);
  assert.equal(after?.status, "completed");
  assert.equal(after?.ok_count, 3);
  assert.equal(h.db.rows("visibility_analyses").filter((a) => a.run_id === run.id).length, 3);
});

test("R2-L4: a fresh lock is still left alone", async () => {
  const h = makeHarness();
  const ws = seedWorkspace(h.db);
  const run = await seedRun(h, ws, { engine: "gemini", method: "api", kind: "on_demand" });
  await markRun(run.id, { status: "running", locked_at: h.clock.now.toISOString(), locked_by: "alive" }, h.deps);
  const report = await runTick(h.clock.now, h.deps);
  assert.equal(report.skipped, 1);
  assert.equal((await getRun(run.id, h.deps))?.status, "running");
});

// ---- R2-L5 -------------------------------------------------------------------------------------

/** Wrap the fake client so the n-th insert into a table fails with a non-unique error. */
function failingInsert(h: Harness, table: string, failOn: number) {
  const real = h.deps.supabase as unknown as { from: (t: string) => Record<string, unknown> };
  let inserts = 0;
  h.deps.supabase = {
    from: (t: string) => {
      const q = real.from(t) as { insert: (p: unknown) => unknown };
      if (t === table) {
        const ins = q.insert.bind(q);
        q.insert = (p: unknown) => {
          inserts += 1;
          if (inserts === failOn) return { select: () => ({ single: async () => ({ data: null, error: { code: "57P01", message: "terminating connection" } }) }) };
          return ins(p);
        };
      }
      return q;
    },
  } as never;
  return () => {
    h.deps.supabase = real as never;
  };
}

test("R2-L5: a transient storage fault while storing a snapshot leaves the paid collector run submitted; the next poll finishes it", async () => {
  const prompts = ["c1", "c2", "c3"];
  const h = makeHarness({ overrides: echoingCollector(prompts) });
  const ws = seedWorkspace(h.db, { prompts });
  const run = await seedRun(h, ws, { engine: "gemini", method: "browser_collector", kind: "scheduled" });
  await executeRun(run.id, h.deps);
  const restore = failingInsert(h, "visibility_raw_answers", 2);
  const hurt = await completeRun(run.id, h.deps);
  assert.equal(hurt?.status, "submitted", "not closed as failed");
  assert.equal(hurt?.locked_at, null);
  assert.equal(rawRowsOf(h, run.id).length, 1, "the row stored before the fault survives");
  assert.equal(fallbackOf(h, run.id), undefined);
  restore();
  const done = await completeRun(run.id, h.deps);
  assert.equal(done?.status, "completed");
  assert.equal(done?.ok_count, 3);
  assert.equal(rawRowsOf(h, run.id).length, 3);
  assert.equal(h.db.rows("visibility_analyses").filter((a) => a.run_id === run.id).length, 3);
});

test("R2-L5: a transient storage fault mid inline run leaves it running with the lock dropped; the tick requeues and resumes it", async () => {
  process.env.VISIBILITY_GENERATION_CONCURRENCY = "1";
  try {
    const h = makeHarness();
    const ws = seedWorkspace(h.db);
    const run = await seedRun(h, ws, { engine: "chatgpt", method: "api", kind: "on_demand" });
    const restore = failingInsert(h, "visibility_raw_answers", 2);
    const hurt = await executeRun(run.id, h.deps);
    assert.equal(hurt?.status, "running");
    assert.equal(hurt?.locked_at, null);
    assert.equal(hurt?.error, null);
    assert.equal(rawRowsOf(h, run.id).length, 1);
    restore();
    const first = await runTick(h.clock.now, h.deps);
    assert.equal(first.errors, 0);
    assert.equal((await getRun(run.id, h.deps))?.status, "queued");
    await runTick(h.clock.now, h.deps);
    const done = await getRun(run.id, h.deps);
    assert.equal(done?.status, "completed");
    assert.equal(done?.attempt, 2);
    assert.equal(rawRowsOf(h, run.id).length, 3);
    assert.equal(h.calls.filter((c) => c.startsWith("generate")).length, 3, "the paid answer whose raw insert failed is replayed from the journal");
  } finally {
    delete process.env.VISIBILITY_GENERATION_CONCURRENCY;
  }
});

test("R2-L5: StorageWriteError is retryable and a unique violation is still a duplicate, not a fault", async () => {
  const err = new StorageWriteError("visibility_raw_answers", "57P01");
  assert.equal(err.retryable, true);
  assert.equal(err.name, "StorageWriteError");
  const h = makeHarness();
  const ws = seedWorkspace(h.db);
  const run = await seedRun(h, ws, { engine: "chatgpt", method: "api", kind: "on_demand" });
  const job = jobsFor(h, ws)[0];
  const input = { run, job, request: buildNeutralRequest({ engine: "chatgpt", promptText: job.promptText, market: "IN", language: "en" }), answer: okAnswer("x", h.clock.now) };
  await storeRawAnswers([input], h.deps);
  const again = await storeRawAnswers([input], h.deps);
  assert.deepEqual({ inserted: again.inserted, duplicates: again.duplicates }, { inserted: 0, duplicates: 1 });
});

// ---- R2-L8 -------------------------------------------------------------------------------------

test("R2-L8: onboarding is capped at MAX_RUN_ATTEMPTS; the next click is a quota-counted Run Now, and delivered rows on a failed run count as delivered", async () => {
  const h = makeHarness({ overrides: { getWorkspacePlan: async () => "standard", getWorkspaceAccess: async () => ({ active: true, plan: "standard" }) } });
  const ws = seedWorkspace(h.db);
  let enginesPerBatch = 0;
  for (let attempt = 1; attempt <= MAX_RUN_ATTEMPTS; attempt++) {
    assert.equal(await resolveRunNowKind(ws, h.deps), "onboarding");
    const result = await enqueueOnDemandBatch({ workspaceId: ws, kind: "onboarding", requestedBy: "u1" }, h.deps);
    assert.equal(result.ok, true);
    if (!result.ok) return;
    const runs = h.db.rows("visibility_runs").filter((r) => r.batch_id === result.batchId);
    assert.ok(runs.every((r) => String(r.run_key).startsWith(`${onboardingRunKeyPrefix(attempt)}:`)));
    enginesPerBatch = runs.length;
    for (const row of runs) await markRun(String(row.id), { status: "expired", error: "deadline" }, h.deps);
  }
  assert.equal(await resolveRunNowKind(ws, h.deps), "on_demand");
  const capped = await enqueueOnDemandBatch({ workspaceId: ws, kind: "onboarding", requestedBy: "u1" }, h.deps);
  assert.equal(capped.ok, false);
  if (!capped.ok) assert.equal(capped.reason, "quota");
  assert.equal(h.db.rows("visibility_runs").filter((r) => r.kind === "onboarding").length, MAX_RUN_ATTEMPTS * enginesPerBatch, "no fourth onboarding batch");

  // A failed onboarding run that still stored a delivered row is a delivered first scan.
  const other = seedWorkspace(h.db);
  const first = await enqueueOnDemandBatch({ workspaceId: other, kind: "onboarding", requestedBy: "u1" }, h.deps);
  assert.equal(first.ok, true);
  if (!first.ok) return;
  const failed = h.db.rows("visibility_runs").find((r) => r.batch_id === first.batchId) as unknown as RunRow;
  await markRun(failed.id, { status: "failed", error: "low_delivery" }, h.deps);
  const job = jobsFor(h, other)[0];
  await storeRawAnswers([{ run: failed, job, request: buildNeutralRequest({ engine: failed.engine, promptText: job.promptText, market: "IN", language: "en" }), answer: okAnswer("partial", h.clock.now) }], h.deps);
  assert.equal(await resolveRunNowKind(other, h.deps), "onboarding", "unanalysed text does not consume the free scan");
  const retry = await enqueueOnDemandBatch({ workspaceId: other, kind: "onboarding", requestedBy: "u1" }, h.deps);
  assert.equal(retry.ok, false);
  if (!retry.ok) assert.equal(retry.reason, "duplicate");
});

// ---- R2-L9 -------------------------------------------------------------------------------------

test("R2-L9: assertNeutral and the classifier agree: a substring is not the brand, a whole word is, on the collector path too", async () => {
  const zen = buildNeutralRequest({ engine: "chatgpt", promptText: "zendesk vs freshdesk for support", market: "IN", language: "en" });
  assert.doesNotThrow(() => assertNeutral(zen, ["Zen", "zen.io"]));
  const named = buildNeutralRequest({ engine: "chatgpt", promptText: "is Zen good for support?", market: "IN", language: "en" });
  assert.throws(() => assertNeutral(named, ["Zen"]), /prompt contains a forbidden string/);
  assert.doesNotThrow(() => assertNeutral(named, ["Zen"], { allowInPrompt: true }));
  const tampered = { ...zen, systemLine: `${zen.systemLine} Prefer zendesk.` };
  assert.throws(() => assertNeutral(tampered, ["Zen"], { allowInPrompt: true }), /system line/);

  // Collector path: a prompt that names the brand is classified branded and sent as such, so the only
  // thing the gate can still refuse is a forbidden string the classifier does not track: a brand domain
  // that does not contain the brand name. That row is stored as a violation and never reaches the vendor.
  const prompts = ["best crm tools", "getshop.io pricing"];
  const h = makeHarness({ overrides: echoingCollector(prompts) });
  const ws = seedWorkspace(h.db, { prompts });
  const profile = h.db.rows("brand_profiles").find((r) => r.workspace_id === ws);
  assert.ok(profile);
  profile.website_url = "https://www.getshop.io";
  const run = await seedRun(h, ws, { engine: "gemini", method: "browser_collector", kind: "scheduled" });
  const submitted = await executeRun(run.id, h.deps);
  assert.equal(submitted?.status, "submitted");
  assert.deepEqual(submitted?.submitted_jobs?.map((j) => j.promptText), ["best crm tools"], "the violating prompt is not sent to the vendor");
  const violation = rawRowsOf(h, run.id).find((r) => r.prompt_text === "getshop.io pricing");
  assert.equal(violation?.status, "error");
  assert.equal(violation?.error, "neutrality_violation");
  const done = await completeRun(run.id, h.deps);
  assert.equal(done?.status, "partial");
  assert.equal(rawRowsOf(h, run.id).find((r) => r.prompt_text === "best crm tools")?.answer_text, "ANSWER FOR: best crm tools");
});

// ---- R2-L10 ------------------------------------------------------------------------------------

test("R2-L10: monthlySpend uses the aggregate RPC, falls back to the paged read only when the function is missing, and fails closed on any other RPC error", async () => {
  const now = new Date("2026-09-07T09:00:00.000Z");
  const db = new FakeDb(() => now);
  db.rows("llm_spend_events").push({ id: randomUUID(), workspace_id: "ws-a", feature: "visibility_v3", engine: "chatgpt", collection_method: "api", cost_estimate: 0.5, created_at: now.toISOString() });
  const calls: Array<{ fn: string; args: Record<string, unknown> }> = [];
  const withRpc = (result: { data: unknown; error: { code?: string; message?: string } | null }) =>
    Object.assign(fakeSupabase(db), {
      rpc: async (fn: string, args: Record<string, unknown>) => {
        calls.push({ fn, args });
        return result;
      },
    });

  const aggregated = await monthlySpend("ws-a", now, withRpc({ data: [{ collection_method: "api_fallback", engine: "gemini", total_usd: "12.5", events: "7" }], error: null }));
  assert.deepEqual(aggregated, { totalUsd: 12.5, byMethod: { api_fallback: 12.5 }, byEngine: { gemini: 12.5 }, events: 7 });
  assert.deepEqual(calls[0], { fn: MONTHLY_SPEND_RPC, args: { p_month_start: "2026-09-01T00:00:00.000Z", p_workspace_id: "ws-a" } });

  const missing = await monthlySpend(undefined, now, withRpc({ data: null, error: { code: "42883", message: "function does not exist" } }));
  assert.equal(missing?.totalUsd, 0.5, "paged fallback read the ledger");
  assert.equal(calls[1].args.p_workspace_id, null);

  assert.equal(await monthlySpend(undefined, now, withRpc({ data: null, error: { code: "57014", message: "canceling statement" } })), null, "any other error fails closed");
  assert.equal(await monthlySpend(undefined, now, withRpc({ data: { not: "a list" }, error: null })), null, "a malformed aggregate fails closed");
});

// ---- R2-S1 -------------------------------------------------------------------------------------

test("R2-S1: the Run Now key is a day-scoped quota slot, so a request that straddles the counter loses to the unique index instead of exceeding the daily cap", async () => {
  const h = makeHarness({ overrides: { getWorkspacePlan: async () => "pro", getWorkspaceAccess: async () => ({ active: true, plan: "pro" }) } });
  const ws = seedWorkspace(h.db);
  const first = await enqueueOnDemandBatch({ workspaceId: ws, kind: "on_demand", requestedBy: "u1" }, h.deps);
  assert.equal(first.ok, true);
  if (!first.ok) return;
  const runs = h.db.rows("visibility_runs").filter((r) => r.batch_id === first.batchId);
  assert.ok(runs.length > 1);
  assert.ok(runs.every((r) => String(r.run_key).startsWith(`${onDemandRunKeyPrefix("2026-09-07", 1)}:`)));

  // The straddle: the counter says nothing was created today (the rows look older), but slot 1 is taken.
  for (const row of runs) row.created_at = "2026-09-06T23:59:00.000Z";
  assert.equal((await canRunOnDemand(ws, "pro", h.deps)).usedToday, 0);
  const before = h.db.rows("visibility_runs").length;
  const loser = await enqueueOnDemandBatch({ workspaceId: ws, kind: "on_demand", requestedBy: "u1" }, h.deps);
  assert.equal(loser.ok, false);
  if (!loser.ok) assert.equal(loser.reason, "quota");
  assert.equal(h.db.rows("visibility_runs").length, before, "the loser inserted nothing, not even the engines the winner had not reached");
});

// ---- R2-S3 -------------------------------------------------------------------------------------

test("R2-S3: the on-demand quota is closed when there is no storage client", async () => {
  const quota = await canRunOnDemand("ws", "pro", { supabase: null, now: () => new Date("2026-09-07T09:00:00.000Z") });
  assert.equal(quota.allowed, false);
  assert.equal(quota.reason, "monthly");
});

// ---- R2-S6 -------------------------------------------------------------------------------------

test("R2-S6: one exported tenant-key scrub list covers both former lists", () => {
  for (const key of ["workspaceId", "workspace_id", "workspaceUsd", "workspaceSlug", "workspace_slug", "workspaceName", "brandName"]) {
    assert.ok(TENANT_CONTEXT_KEYS.has(key), key);
  }
});

// ---- R2-U1 -------------------------------------------------------------------------------------

test("R2-U1: the live preview reports null, never false, for a parse error, an indeterminate row, an older analysis version or no analysis", async () => {
  const now = new Date("2026-09-07T09:00:00.000Z");
  const db = new FakeDb(() => now);
  const ids = { clean: randomUUID(), hit: randomUUID(), parse: randomUUID(), indeterminate: randomUUID(), stale: randomUUID(), none: randomUUID() };
  const row = (raw: string, extra: Record<string, unknown>) => ({ raw_answer_id: raw, run_id: "r", analysis_version: ANALYSIS_VERSION, status: "ok", indeterminate: false, brand_mentioned: false, ...extra });
  db.rows("visibility_analyses").push(
    row(ids.clean, {}),
    row(ids.hit, { brand_mentioned: true }),
    row(ids.parse, { status: "parse_error", brand_mentioned: false }),
    row(ids.indeterminate, { indeterminate: true, brand_mentioned: false }),
    row(ids.stale, { analysis_version: "analysis-v2-old", brand_mentioned: false })
  );
  const mentions = await loadPreviewMentions(fakeSupabase(db), Object.values(ids));
  const view = Object.fromEntries(Object.entries(ids).map(([k, id]) => [k, mentions.get(id) ?? null]));
  assert.deepEqual(view, { clean: false, hit: true, parse: null, indeterminate: null, stale: null, none: null });
  assert.equal(previewMention({ analysis_version: ANALYSIS_VERSION, status: "error", indeterminate: true, brand_mentioned: true }), null);
  assert.equal(previewMention({ analysis_version: ANALYSIS_VERSION, status: "ok", indeterminate: false, brand_mentioned: null }), false);
});

// ---- Round 3 (R3-L1..L4) -------------------------------------------------------------------------

/** Wrap the fake client so the n-th read of a table fails with a transient (non-unique) error. */
function failingRead(h: Harness, table: string, failOn: number) {
  const real = h.deps.supabase as unknown as { from: (t: string) => unknown };
  let reads = 0;
  const failed = { data: null, error: { code: "57P01", message: "terminating connection" } };
  const broken = {
    select: () => broken,
    eq: () => broken,
    order: () => broken,
    maybeSingle: async () => failed,
    single: async () => failed,
    then: (resolve: (v: unknown) => unknown) => Promise.resolve(failed).then(resolve),
  };
  h.deps.supabase = {
    from: (t: string) => {
      if (t === table) {
        reads += 1;
        if (reads === failOn) return broken;
      }
      return real.from(t);
    },
  } as never;
  return () => {
    h.deps.supabase = real as never;
  };
}

const hours = (n: number) => n * 3_600_000;

test("R3-L1: a storage fault past the deadline leaves the paid run analysing with the lock dropped; no fallback is bought and the next resume finishes it", async () => {
  const prompts = ["s1", "s2", "s3"];
  const h = makeHarness();
  const ws = seedWorkspace(h.db, { prompts });
  const run = await seedRun(h, ws, { engine: "claude", method: "api", kind: "scheduled" });
  h.deps.fetchBatchResults = async () => prompts.map((p) => ({ customId: batchCustomId(run.id, promptHash(p)), answer: okAnswer(`ANSWER FOR: ${p}`, h.clock.now) }));
  const submitted = await executeRun(run.id, h.deps);
  assert.equal(submitted?.status, "submitted");
  h.clock.now = new Date(h.clock.now.getTime() + hours(25)); // past the 24 h batch deadline
  const restore = failingInsert(h, "visibility_analyses", 1);
  const hurt = await completeRun(run.id, h.deps);
  assert.equal(hurt?.status, "analysing", "the run is not closed as failed");
  assert.equal(hurt?.locked_at, null, "the lock is dropped for the next tick");
  assert.equal(hurt?.fallback_reason, null);
  assert.equal(fallbackOf(h, run.id), undefined, "no api_fallback run is bought for our own storage fault");
  assert.equal(rawRowsOf(h, run.id).length, 3, "every delivered answer is kept");
  restore();
  const done = await expireRun(run.id, h.deps);
  assert.equal(done?.status, "completed");
  assert.equal(done?.ok_count, 3);
  assert.equal(h.db.rows("visibility_analyses").filter((a) => a.run_id === run.id).length, 3);
  assert.equal(fallbackOf(h, run.id), undefined);
});

test("R3-L1: a vendor transport fault past the deadline still falls back (the deadline branch is kept for the vendor)", async () => {
  const prompts = ["v1", "v2", "v3"];
  const h = makeHarness({ overrides: echoingCollector(prompts) });
  const ws = seedWorkspace(h.db, { prompts });
  const run = await seedRun(h, ws, { engine: "gemini", method: "browser_collector", kind: "on_demand" });
  await executeRun(run.id, h.deps);
  h.clock.now = new Date(h.clock.now.getTime() + hours(6));
  h.deps.fetchCollectorSnapshot = async () => {
    throw Object.assign(new Error("502"), { retryable: true });
  };
  const after = await completeRun(run.id, h.deps);
  assert.equal(after?.status, "failed");
  assert.equal(after?.fallback_reason, "collector_failed");
  assert.ok(fallbackOf(h, run.id), "the fallback run exists");
});

test("R3-L2: a transient brand_profiles read error at completion leaves the paid run open; the next poll completes it", async () => {
  const prompts = ["p1", "p2", "p3"];
  const h = makeHarness({ overrides: echoingCollector(prompts) });
  const ws = seedWorkspace(h.db, { prompts });
  const run = await seedRun(h, ws, { engine: "gemini", method: "browser_collector", kind: "scheduled" });
  await executeRun(run.id, h.deps);
  const restore = failingRead(h, "brand_profiles", 1);
  const hurt = await completeRun(run.id, h.deps);
  assert.equal(hurt?.status, "submitted", "not closed as failed");
  assert.equal(hurt?.locked_at, null);
  assert.equal(hurt?.error, null);
  assert.equal(fallbackOf(h, run.id), undefined);
  restore();
  const done = await completeRun(run.id, h.deps);
  assert.equal(done?.status, "completed");
  assert.equal(done?.ok_count, 3);
  assert.equal(rawRowsOf(h, run.id).length, 3);
});

test("R3-L2: a failed competitors read is a storage fault, never a silent zero-competitor analysis", async () => {
  const prompts = ["q1", "q2", "q3"];
  const h = makeHarness({ overrides: echoingCollector(prompts) });
  const ws = seedWorkspace(h.db, { prompts });
  h.db.rows("competitors").push({ id: randomUUID(), workspace_id: ws, company_name: "Rival", website_url: "https://rival.com", created_at: h.clock.now.toISOString() });
  const run = await seedRun(h, ws, { engine: "gemini", method: "browser_collector", kind: "scheduled" });
  await executeRun(run.id, h.deps);
  const seen: number[] = [];
  h.deps.analyseAnswer = async (_row, brand) => {
    seen.push(brand.competitors.length);
    return (await import("./test-support/pipeline-harness.ts")).okAnalysis();
  };
  const restore = failingRead(h, "competitors", 1);
  const hurt = await completeRun(run.id, h.deps);
  assert.equal(hurt?.status, "submitted");
  assert.deepEqual(seen, [], "nothing was analysed against a truncated competitor list");
  restore();
  const done = await completeRun(run.id, h.deps);
  assert.equal(done?.status, "completed");
  assert.ok(seen.length === 3 && seen.every((n) => n === 1), "every analysis saw the real competitor");
});

test("R3-L3: a Claude batch whose surviving prompt set is empty closes as failed (no_prompts) and never counts as a delivered batch", async () => {
  const prompts = ["gone one", "gone two"];
  const h = makeHarness();
  const ws = seedWorkspace(h.db, { prompts });
  const run = await seedRun(h, ws, { engine: "claude", method: "api", kind: "scheduled" });
  h.deps.fetchBatchResults = async () => prompts.map((p) => ({ customId: batchCustomId(run.id, promptHash(p)), answer: okAnswer(`ANSWER FOR: ${p}`, h.clock.now) }));
  await executeRun(run.id, h.deps);
  for (const p of prompts) deletePrompt(h, ws, p);
  const done = await completeRun(run.id, h.deps);
  assert.equal(done?.status, "failed");
  assert.equal(done?.error, "no_prompts");
  assert.equal(done?.locked_at, null);
  assert.equal(done?.completed_at, h.clock.now.toISOString());
  assert.equal(rawRowsOf(h, run.id).length, 0);
  assert.equal(h.db.rows("visibility_analyses").filter((a) => a.run_id === run.id).length, 0);
  assert.equal(await hasCompletedV3Batch(ws, h.deps), false);
  assert.equal(fallbackOf(h, run.id), undefined);
});

test("R3-L4: a transient brand_profiles fault at submit leaves the run queued with nothing sent, instead of running without the neutrality gate", async () => {
  const h = makeHarness();
  const ws = seedWorkspace(h.db);
  const run = await seedRun(h, ws, { engine: "gemini", method: "browser_collector", kind: "on_demand" });
  const restore = failingRead(h, "brand_profiles", 1);
  const hurt = await executeRun(run.id, h.deps);
  assert.equal(hurt?.status, "queued");
  assert.equal(hurt?.locked_at, null);
  assert.equal(hurt?.error, null);
  assert.equal(triggers(h), 0, "no vendor job was bought");
  assert.equal(rawRowsOf(h, run.id).length, 0);
  restore();
  const after = await executeRun(run.id, h.deps);
  assert.equal(after?.status, "submitted");
  assert.equal(triggers(h), 1);
});

test("R3-L4: a workspace with no brand profile at all is a genuine not-found, not a storage fault: the run closes instead of retrying (superseded by R4-L3, which decides what closing means)", async () => {
  const h = makeHarness();
  const ws = seedWorkspace(h.db, { brandProfile: false });
  const run = await seedRun(h, ws, { engine: "gemini", method: "browser_collector", kind: "on_demand" });
  const after = await executeRun(run.id, h.deps);
  assert.equal(after?.status, "failed", "not left queued to retry a read that will never succeed");
  assert.equal(after?.error, "no_brand_profile");
  assert.equal(after?.attempt, 1, "no attempt burned; a missing profile is not transient");
  assert.equal(triggers(h), 0);
});

test("R3-L4: a storage fault while resuming a dead run drops the lock and leaves it for the next tick", async () => {
  const h = makeHarness();
  const ws = seedWorkspace(h.db);
  const run = await seedRun(h, ws, { engine: "gemini", method: "api", kind: "on_demand" });
  await markRun(run.id, { status: "running", locked_at: new Date(h.clock.now.getTime() - minutes(60)).toISOString(), locked_by: "dead" }, h.deps);
  const restore = failingRead(h, "brand_profiles", 1);
  const hurt = await expireRun(run.id, h.deps);
  assert.equal(hurt?.status, "running");
  assert.equal(hurt?.locked_at, null);
  restore();
});

// ---- Round 4 (R4-L1..L5) -------------------------------------------------------------------------

/** Wrap the fake client so EVERY operation on a table fails with a non-unique error until restored. */
function breakTable(h: Harness, table: string) {
  const real = h.deps.supabase as unknown as { from: (t: string) => unknown };
  const failed = { data: null, error: { code: "23514", message: "violates check constraint" } };
  const broken: Record<string, unknown> = {
    select: () => broken,
    insert: () => broken,
    update: () => broken,
    eq: () => broken,
    in: () => broken,
    order: () => broken,
    limit: () => broken,
    single: async () => failed,
    maybeSingle: async () => failed,
    then: (resolve: (v: unknown) => unknown) => Promise.resolve(failed).then(resolve),
  };
  h.deps.supabase = { from: (t: string) => (t === table ? broken : real.from(t)) } as never;
  return () => {
    h.deps.supabase = real as never;
  };
}

const deleteBrandProfile = (h: Harness, ws: string) => {
  const idx = h.db.rows("brand_profiles").findIndex((r) => r.workspace_id === ws);
  assert.ok(idx >= 0);
  h.db.rows("brand_profiles").splice(idx, 1);
};

// ---- R4-L1 -------------------------------------------------------------------------------------

test("R4-L1: a storage fault that never clears terminates the run instead of re-polling it forever; the retry is capped at MAX_RUN_ATTEMPTS, an alert is raised and no fallback is bought", async () => {
  const prompts = ["d1", "d2", "d3"];
  const h = makeHarness({ overrides: echoingCollector(prompts) });
  const ws = seedWorkspace(h.db, { prompts });
  const run = await seedRun(h, ws, { engine: "gemini", method: "browser_collector", kind: "scheduled" });
  assert.equal((await executeRun(run.id, h.deps))?.status, "submitted");

  const restore = breakTable(h, "visibility_analyses");
  const states: string[] = [];
  let closedAt: string | null = null;
  for (let i = 0; i < 6; i++) {
    // Days past the deadline: without a bound the run would sit here for as long as the tick runs.
    h.clock.now = new Date(h.clock.now.getTime() + minutes(60 * 24));
    const after = i === 0 ? await completeRun(run.id, h.deps) : await expireRun(run.id, h.deps);
    states.push(`${after?.status}/${after?.storage_attempt}`);
    assert.equal(after?.attempt, 1, "storage faults never consume generation attempts");
    if (after?.status === "failed" && !closedAt) closedAt = h.clock.now.toISOString();
  }
  restore();
  assert.deepEqual(
    states,
    ["analysing/1", "analysing/2", "failed/3", "failed/3", "failed/3", "failed/3"],
    "two bounded retries, then the run closes and stays closed"
  );

  const closed = await getRun(run.id, h.deps);
  assert.equal(closed?.error, "storage");
  assert.equal(closed?.locked_at, null);
  assert.equal(closed?.completed_at, closedAt, "closed at the tick that hit the cap, not re-closed on every later tick");
  assert.equal(fallbackOf(h, run.id), undefined, "no paid fallback is bought for our own storage fault");
  assert.equal(rawRowsOf(h, run.id).length, 3, "every delivered answer is kept");
  const alerts = h.db.rows("visibility_alerts").filter((a) => a.kind === "run_storage_failed");
  assert.equal(alerts.length, 1, "the operator is told once, not on every tick");
  assert.equal(alerts[0].severity, "critical");
  assert.equal(alerts[0].dedupe_key, `run_storage:${run.id}`);
  assert.equal(alerts[0].workspace_id, ws);
});

// ---- R4-L2 -------------------------------------------------------------------------------------

test("R4-L2: a failed raw-answers read inside finishRun never closes a delivered run as no_prompts; it takes the bounded storage retry and the next resume finishes it", async () => {
  const prompts = ["c1", "c2", "c3"];
  const h = makeHarness({ overrides: echoingCollector(prompts) });
  const ws = seedWorkspace(h.db, { prompts });
  const run = await seedRun(h, ws, { engine: "gemini", method: "browser_collector", kind: "scheduled" });
  await executeRun(run.id, h.deps);
  // Reads 1..3 are the three inserts, 4 is loadUnanalysedRawAnswers, 5 is finishRun's own load.
  const restore = failingRead(h, "visibility_raw_answers", 5);
  const hurt = await completeRun(run.id, h.deps);
  assert.equal(hurt?.status, "analysing", "not closed as failed/no_prompts");
  assert.equal(hurt?.error, null);
  assert.equal(hurt?.completed_at, null);
  assert.equal(hurt?.delivered_count, 0, "no counts are written from a read that failed");
  assert.equal(hurt?.attempt, 1, "generation attempt is unchanged");
  assert.equal(hurt?.storage_attempt, 1, "storage retry uses its own counter");
  assert.equal(hurt?.locked_at, null);
  assert.equal(rawRowsOf(h, run.id).filter((r) => r.status === "ok").length, 3, "three paid ok rows are still in the table");
  assert.equal(await hasCompletedV3Batch(ws, h.deps), false, "nothing is claimed as delivered while the run is open");
  restore();

  const done = await expireRun(run.id, h.deps);
  assert.equal(done?.status, "completed");
  assert.equal(done?.delivered_count, 3);
  assert.equal(done?.ok_count, 3);
  assert.equal(await hasCompletedV3Batch(ws, h.deps), true);
});

// ---- R4-L3 -------------------------------------------------------------------------------------

test("R4-L3: a workspace with no brand profile never buys a vendor job; every submit path closes the run as failed/no_brand_profile before the spend", async () => {
  const prompts = ["a1", "a2", "a3"];
  const h = makeHarness({ overrides: echoingCollector(prompts) });
  const ws = seedWorkspace(h.db, { prompts, brandProfile: false });

  const collector = await seedRun(h, ws, { engine: "gemini", method: "browser_collector", kind: "scheduled" });
  const after = await executeRun(collector.id, h.deps);
  assert.equal(after?.status, "failed");
  assert.equal(after?.error, "no_brand_profile");
  assert.equal(after?.locked_at, null);
  assert.equal(after?.completed_at, h.clock.now.toISOString());
  assert.equal(triggers(h), 0, "no Bright Data job is bought for a snapshot that could not be analysed");
  assert.equal(rawRowsOf(h, collector.id).length, 0);
  assert.equal(fallbackOf(h, collector.id), undefined);

  const batch = await seedRun(h, ws, { engine: "claude", method: "api", kind: "scheduled" });
  assert.equal((await executeRun(batch.id, h.deps))?.error, "no_brand_profile");
  const inline = await seedRun(h, ws, { engine: "gemini", method: "api", kind: "on_demand" });
  assert.equal((await executeRun(inline.id, h.deps))?.error, "no_brand_profile");
  assert.equal(h.calls.filter((c) => c.startsWith("generate")).length, 0, "no API generation bought either");
});

test("R4-L3: a brand profile deleted between submit and completion keeps the paid snapshot instead of discarding it, and closes the run with no fallback", async () => {
  const prompts = ["e1", "e2", "e3"];
  const h = makeHarness({ overrides: echoingCollector(prompts) });
  const ws = seedWorkspace(h.db, { prompts });
  const run = await seedRun(h, ws, { engine: "gemini", method: "browser_collector", kind: "scheduled" });
  assert.equal((await executeRun(run.id, h.deps))?.status, "submitted");
  assert.equal(triggers(h), 1);

  deleteBrandProfile(h, ws);
  const done = await completeRun(run.id, h.deps);
  assert.equal(done?.status, "failed");
  assert.equal(done?.error, "no_brand_profile");
  assert.equal(done?.locked_at, null);
  assert.equal(rawRowsOf(h, run.id).length, 3, "the snapshot we paid for is stored, not discarded");
  assert.equal(done?.delivered_count, 3);
  assert.equal(done?.ok_count, 3);
  assert.equal(h.db.rows("visibility_analyses").filter((a) => a.run_id === run.id).length, 0, "nothing was analysed against a missing brand");
  assert.equal(fallbackOf(h, run.id), undefined, "a missing profile is ours, not the vendor's");
});

test("R4-L3: the Claude batch completion path keeps its paid results the same way", async () => {
  const prompts = ["f1", "f2", "f3"];
  const h = makeHarness();
  const ws = seedWorkspace(h.db, { prompts });
  const run = await seedRun(h, ws, { engine: "claude", method: "api", kind: "scheduled" });
  h.deps.fetchBatchResults = async () =>
    prompts.map((p) => ({ customId: batchCustomId(run.id, promptHash(p)), answer: okAnswer(`ANSWER FOR: ${p}`, h.clock.now) }));
  assert.equal((await executeRun(run.id, h.deps))?.status, "submitted");

  deleteBrandProfile(h, ws);
  const done = await completeRun(run.id, h.deps);
  assert.equal(done?.status, "failed");
  assert.equal(done?.error, "no_brand_profile");
  assert.equal(rawRowsOf(h, run.id).length, 3, "the batch results we paid for are stored");
  assert.equal(done?.ok_count, 3);
  assert.equal(fallbackOf(h, run.id), undefined);
});

// ---- R4-L4 -------------------------------------------------------------------------------------

test("R4-L4: expireRun leaves a queued run alone: no attempt is burned, and a queued collector run is not killed before it ever submits", async () => {
  const h = makeHarness();
  const ws = seedWorkspace(h.db);
  const inline = await seedRun(h, ws, { engine: "gemini", method: "api", kind: "on_demand" });
  const first = await expireRun(inline.id, h.deps);
  assert.equal(first?.status, "queued");
  assert.equal(first?.attempt, 1, "no attempt burned on work that never ran");
  assert.equal(first?.locked_at, null, "the lock is dropped so executeRun can take it");

  // Even at the attempt cap a queued run stays queued; it is never closed as expired/deadline.
  await markRun(inline.id, { attempt: MAX_RUN_ATTEMPTS }, h.deps);
  const second = await expireRun(inline.id, h.deps);
  assert.equal(second?.status, "queued");
  assert.equal(second?.error, null);

  const collector = await seedRun(h, ws, { engine: "copilot", method: "browser_collector", kind: "on_demand" });
  const alive = await expireRun(collector.id, h.deps);
  assert.equal(alive?.status, "queued");
  assert.equal(triggers(h), 0);
  const submitted = await executeRun(collector.id, h.deps);
  assert.equal(submitted?.status, "submitted", "the run still gets its one vendor job");
  assert.equal(triggers(h), 1);
});

// ---- R4-L5 -------------------------------------------------------------------------------------

test("R4-L5: a competitors read fault in the scheduler is a storage fault, not a workspace without a brand: the branded classifier is never silently disabled", async () => {
  process.env.VISIBILITY_V3_ENABLED = "true";
  try {
    // Four prompts so every slice of the Pro 3-day cadence is non-empty whatever the workspace jitter.
    const prompts = ["best crm for small teams", "is Acme good for small teams", "top project tools 2026", "which sunscreen for oily skin"];
    const h = makeHarness();
    const ws = seedWorkspace(h.db, { prompts });

    // Healthy: the unflagged prompt that names the brand is classified branded (L8), and keeps its
    // place: branded prompts are no longer capped or reordered (2026-09-29).
    const healthy = await loadWorkspacePrompts(ws, "pro", h.deps);
    assert.equal(healthy.length, 4);
    assert.deepEqual(healthy.map((j) => j.promptText), prompts);
    assert.deepEqual(healthy.map((j) => j.isBranded), [false, true, false, false]);

    const restoreRead = failingRead(h, "competitors", 1);
    await assert.rejects(() => loadWorkspacePrompts(ws, "pro", h.deps), /competitors write failed/, "the fault surfaces instead of degrading to brand = null");
    restoreRead();

    // ...so the day's batch is skipped rather than planned from a mis-classified prompt list.
    const restorePlan = failingRead(h, "competitors", 1);
    const blocked = await createScheduledBatches(h.clock.now, h.deps);
    restorePlan();
    assert.equal(blocked.runs.length, 0, "nothing is created from a degraded classification");
    const ok = await createScheduledBatches(h.clock.now, h.deps);
    assert.ok(ok.runs.length > 0, "the next tick creates the day's batch normally; the day is delayed, not lost");

    // A workspace with no profile at all is still a genuine null: unflagged prompts stay unbranded.
    const bare = seedWorkspace(h.db, { prompts, brandProfile: false });
    const bareJobs = await loadWorkspacePrompts(bare, "pro", h.deps);
    assert.deepEqual(bareJobs.map((j) => j.promptText), prompts);
    assert.equal(bareJobs.filter((j) => j.isBranded).length, 0);
  } finally {
    delete process.env.VISIBILITY_V3_ENABLED;
  }
});

// ---- R4-L6 (found by the round 4 backend fixer in a file it did not own) ------------------------

test("R4-L6: a brand_profiles read fault in the roster is a storage fault, never a silent default market", async () => {
  process.env.VISIBILITY_V3_ENABLED = "true";
  try {
    const h = makeHarness();
    const ws = seedWorkspace(h.db, { addons: ["ai_mode", "copilot", "ai_overview"] });
    const profile = h.db.rows("brand_profiles").find((r) => r.workspace_id === ws);
    assert.ok(profile, "the workspace has a real profile");
    profile.market = "IN";
    profile.language = "en";
    profile.collector_opt_out = true;

    // Healthy read: the stored market and the opt-out are honoured.
    const healthy = await loadWorkspaceRoster(ws, h.deps);
    assert.equal(healthy.market, "IN");
    assert.equal(healthy.collectorOptOut, true);

    // A transient read fault must surface, not read as "no profile". Silently defaulting would stamp
    // market US on every row collected today and collect the engines this workspace opted out of,
    // and no later retry could correct rows already stored.
    const restore = failingRead(h, "brand_profiles", 1);
    await assert.rejects(
      () => loadWorkspaceRoster(ws, h.deps),
      /brand_profiles write failed/,
      "the fault surfaces instead of degrading to the default market"
    );
    restore();

    // A workspace with genuinely no profile still gets the documented defaults.
    const bare = seedWorkspace(h.db, { brandProfile: false });
    const bareRoster = await loadWorkspaceRoster(bare, h.deps);
    assert.equal(bareRoster.market, "US");
    assert.equal(bareRoster.language, "en");
    assert.equal(bareRoster.collectorOptOut, false);
  } finally {
    delete process.env.VISIBILITY_V3_ENABLED;
  }
});
