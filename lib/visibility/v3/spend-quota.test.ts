// Spend and quota fixes from review round 1: L4 / S6 (monthly spend is exact past 1000 rows, the global
// spend guard is enforced and fails closed), L13 / S5 (on-demand quota counts every batch plus a daily cap),
// L9 / S17 (onboarding kind decided by hasCompletedV3Batch, quota exempt, retryable). All in memory.
// Collector routing asks whether the serving vendor is credentialed. Without both vendors present
// every collector engine falls back to the API and these tests stop testing the collector.
process.env.BRIGHT_DATA_API_TOKEN = process.env.BRIGHT_DATA_API_TOKEN || "test-bd-token";
process.env.BRIGHT_DATA_SERP_ZONE = process.env.BRIGHT_DATA_SERP_ZONE || "test-zone";
process.env.OXYLABS_USERNAME = process.env.OXYLABS_USERNAME || "test-user";
process.env.OXYLABS_PASSWORD = process.env.OXYLABS_PASSWORD || "test-pass";

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { canRunOnDemand, globalSpendGuard, onDemandRunsUsedToday } from "./budgets.ts";
import { ON_DEMAND_RUNS_PER_DAY } from "./constants.ts";
import { promptHash } from "./hash.ts";
import { enqueueOnDemandBatch } from "./on-demand.ts";
import { createBatch, getRun, hasCompletedV3Batch, markRun } from "./runs-store.ts";
import { createScheduledBatches } from "./scheduler.ts";
import { monthlySpend, SPEND_PAGE_SIZE } from "./spend.ts";
import { FakeDb, fakeSupabase } from "./test-support/fake-supabase.ts";
import { makeHarness, seedWorkspace, type Harness } from "./test-support/pipeline-harness.ts";
import { executeRun } from "./worker.ts";

const minutes = (n: number) => n * 60_000;

function jobsFor(h: Harness, workspaceId: string) {
  return h.db
    .rows("kb_prompts")
    .filter((r) => r.workspace_id === workspaceId)
    .map((r) => ({ promptId: String(r.id), promptText: String(r.prompt_text), promptHash: promptHash(String(r.prompt_text)), isBranded: false }));
}

// ---- L4: exact aggregation ---------------------------------------------------------------------

test("L4: monthlySpend sums every page of the month, not just the first 1000 rows, and stays exact by method", async () => {
  const now = new Date("2026-09-07T09:00:00.000Z");
  const db = new FakeDb(() => now);
  const total = SPEND_PAGE_SIZE + 537;
  let expected = 0;
  let expectedFallback = 0;
  for (let i = 0; i < total; i++) {
    const cost = 0.01;
    const method = i % 3 === 0 ? "api_fallback" : "api";
    expected += cost;
    if (method === "api_fallback") expectedFallback += cost;
    db.rows("llm_spend_events").push({
      id: randomUUID(),
      workspace_id: "ws-a",
      feature: "visibility_v3",
      stage: "generation",
      engine: "chatgpt",
      collection_method: method,
      cost_estimate: cost,
      created_at: now.toISOString(),
    });
  }
  // Rows outside the month and outside the feature never count.
  db.rows("llm_spend_events").push({ id: randomUUID(), workspace_id: "ws-a", feature: "visibility_v3", cost_estimate: 99, collection_method: "api", created_at: "2026-08-31T23:59:59.000Z" });
  db.rows("llm_spend_events").push({ id: randomUUID(), workspace_id: "ws-a", feature: "legacy", cost_estimate: 99, collection_method: "api", created_at: now.toISOString() });

  const summary = await monthlySpend(undefined, now, fakeSupabase(db));
  assert.ok(summary);
  assert.equal(summary?.events, total);
  assert.ok(Math.abs((summary?.totalUsd ?? 0) - expected) < 1e-6);
  assert.ok(Math.abs((summary?.byMethod.api_fallback ?? 0) - expectedFallback) < 1e-6);
  const scoped = await monthlySpend("ws-b", now, fakeSupabase(db));
  assert.equal(scoped?.events, 0);
  assert.equal(await monthlySpend("ws-a", now, null), null, "no client = fail closed");
});

// ---- L4 / S6: the guard is enforced -------------------------------------------------------------

test("L4 / S6: globalSpendGuard fails closed on an unreadable ledger and blocks executeRun, on-demand and scheduled creation", async () => {
  process.env.VISIBILITY_V3_ENABLED = "true";
  try {
    const h = makeHarness({ overrides: { monthlySpend: async () => null } });
    const ws = seedWorkspace(h.db);
    assert.equal((await globalSpendGuard(h.deps)).allowed, false);

    const created = await createBatch(
      {
        workspaceId: ws,
        kind: "on_demand",
        engines: [{ engine: "chatgpt", collectionMethod: "api", vendor: "openai" }],
        market: "IN",
        language: "en",
        scheduledFor: "2026-09-07",
        promptJobs: jobsFor(h, ws),
        runKeyPrefix: `ondemand:${randomUUID()}`,
      },
      h.deps
    );
    const blocked = await executeRun(created.runs[0].id, h.deps);
    assert.equal(blocked?.status, "failed");
    assert.equal(blocked?.error, "spend_guard");
    assert.equal(blocked?.locked_at, null);
    assert.equal(h.calls.filter((c) => c.startsWith("generate")).length, 0, "no paid call behind a closed guard");
    const alert = h.db.rows("visibility_alerts").find((a) => a.kind === "spend_guard_blocked");
    assert.ok(alert);
    assert.equal(alert?.workspace_id, null);

    const onDemand = await enqueueOnDemandBatch({ workspaceId: ws, kind: "on_demand", requestedBy: "u1" }, h.deps);
    assert.equal(onDemand.ok, false);
    if (!onDemand.ok) assert.equal(onDemand.reason, "spend_guard");

    const scheduled = await createScheduledBatches(new Date("2026-09-08T06:00:00.000Z"), h.deps);
    assert.equal(scheduled.spendGuardBlocked, true);
    assert.equal(scheduled.runs.length, 0);
  } finally {
    delete process.env.VISIBILITY_V3_ENABLED;
  }
});

test("L4 / S6: globalSpendGuard blocks at the configured monthly ceiling and allows below it", async () => {
  const over = makeHarness({ overrides: { monthlySpend: async () => ({ totalUsd: 1600, byMethod: {}, byEngine: {}, events: 10 }) } });
  assert.equal((await globalSpendGuard(over.deps)).allowed, false);
  const ws = seedWorkspace(over.db);
  const created = await createBatch(
    {
      workspaceId: ws,
      kind: "on_demand",
      engines: [{ engine: "gemini", collectionMethod: "api", vendor: "google" }],
      market: "IN",
      language: "en",
      scheduledFor: "2026-09-07",
      promptJobs: jobsFor(over, ws),
      runKeyPrefix: `ondemand:${randomUUID()}`,
    },
    over.deps
  );
  assert.equal((await executeRun(created.runs[0].id, over.deps))?.error, "spend_guard");

  const under = makeHarness({ overrides: { monthlySpend: async () => ({ totalUsd: 1200, byMethod: {}, byEngine: {}, events: 10 }) } });
  const guard = await globalSpendGuard(under.deps);
  assert.equal(guard.allowed, true);
  assert.ok(guard.ratio > 0.79 && guard.ratio < 0.81);
});

// ---- L13 / S5: quota ---------------------------------------------------------------------------

test("L13 / S5: the daily cap blocks a third Run Now the same UTC day even with monthly quota left", async () => {
  const h = makeHarness({ overrides: { getWorkspacePlan: async () => "pro", getWorkspaceAccess: async () => ({ active: true, plan: "pro" }) } });
  const ws = seedWorkspace(h.db);
  for (let i = 0; i < ON_DEMAND_RUNS_PER_DAY; i++) {
    const result = await enqueueOnDemandBatch({ workspaceId: ws, kind: "on_demand", requestedBy: "u1" }, h.deps);
    assert.equal(result.ok, true);
  }
  assert.equal(await onDemandRunsUsedToday(ws, h.clock.now, h.deps), ON_DEMAND_RUNS_PER_DAY);
  const quota = await canRunOnDemand(ws, "pro", h.deps);
  assert.equal(quota.allowed, false);
  assert.equal(quota.reason, "daily");
  assert.equal(quota.used, ON_DEMAND_RUNS_PER_DAY);
  assert.equal(quota.limit, 8);
  const third = await enqueueOnDemandBatch({ workspaceId: ws, kind: "on_demand", requestedBy: "u1" }, h.deps);
  assert.equal(third.ok, false);
  if (!third.ok) {
    assert.equal(third.reason, "quota");
    assert.match(third.message, /today/);
  }
  // Tomorrow the daily counter is empty and the monthly one still remembers.
  h.clock.now = new Date(h.clock.now.getTime() + minutes(60 * 24));
  const tomorrow = await canRunOnDemand(ws, "pro", h.deps);
  assert.equal(tomorrow.allowed, true);
  assert.equal(tomorrow.usedToday, 0);
  assert.equal(tomorrow.used, ON_DEMAND_RUNS_PER_DAY);
});

test("L13 / S5: an unreadable quota counter fails closed", async () => {
  const h = makeHarness();
  const broken = {
    ...h.deps,
    supabase: { from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ gte: () => ({ order: () => ({ limit: async () => ({ data: null, error: { code: "x" } }) }) }) }) }) }) }) } as never,
  };
  const quota = await canRunOnDemand("ws", "standard", broken);
  assert.equal(quota.allowed, false);
  assert.equal(quota.reason, "monthly");
});

// ---- L9 / S17: onboarding kind ------------------------------------------------------------------

test("L9 / S17: hasCompletedV3Batch is false until a batch delivers, so the first Run Now is onboarding and quota exempt", async () => {
  const h = makeHarness({ overrides: { getWorkspacePlan: async () => "standard", getWorkspaceAccess: async () => ({ active: true, plan: "standard" }) } });
  const ws = seedWorkspace(h.db);
  assert.equal(await hasCompletedV3Batch(ws, h.deps), false);

  // Route logic: no delivered batch -> onboarding. Exempt from both caps, keyed by attempt.
  const first = await enqueueOnDemandBatch({ workspaceId: ws, kind: "onboarding", requestedBy: "u1" }, h.deps);
  assert.equal(first.ok, true);
  if (!first.ok) return;
  assert.equal(first.kind, "onboarding");
  assert.equal((await canRunOnDemand(ws, "standard", h.deps)).used, 0);
  // Still onboarding while nothing delivered: an expired attempt is retried under a new key.
  for (const row of h.db.rows("visibility_runs").filter((r) => r.batch_id === first.batchId)) {
    await markRun(String(row.id), { status: "expired", error: "deadline" }, h.deps);
  }
  assert.equal(await hasCompletedV3Batch(ws, h.deps), false);
  const retry = await enqueueOnDemandBatch({ workspaceId: ws, kind: "onboarding", requestedBy: "u1" }, h.deps);
  assert.equal(retry.ok, true);
  if (!retry.ok) return;
  assert.notEqual(retry.batchId, first.batchId);
  // An API-engine run delivers inline; ChatGPT's collector run would only submit here.
  const retryRun = h.db.rows("visibility_runs").find((r) => r.batch_id === retry.batchId && r.collection_method === "api");
  assert.ok(String(retryRun?.run_key).startsWith("onboarding:v3:a2:"));

  // Once it delivers, the workspace is past onboarding: Run Now is on-demand and counted.
  const done = await executeRun(String(retryRun?.id), h.deps);
  assert.equal(done?.status, "completed");
  assert.equal(await hasCompletedV3Batch(ws, h.deps), true);
  assert.equal((await getRun(String(retryRun?.id), h.deps))?.kind, "onboarding");
  const later = await enqueueOnDemandBatch({ workspaceId: ws, kind: "on_demand", requestedBy: "u1" }, h.deps);
  assert.equal(later.ok, true);
  assert.equal((await canRunOnDemand(ws, "standard", h.deps)).used, 1);
});
