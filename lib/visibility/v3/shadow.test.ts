import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { SHADOW_SAMPLE_RATIO } from "./constants.ts";
import { createBatch } from "./runs-store.ts";
import { runScheduledBatches } from "./scheduler.ts";
import { createShadowRuns, pickShadowPrompts, planShadowRuns, shadowRunKey, shadowSampleSize } from "./shadow.ts";
import { makeHarness, seedWorkspace, type Harness } from "./test-support/pipeline-harness.ts";
import type { RunRow } from "./types.ts";

test("shadowSampleSize is 10% rounded up with a floor of one", () => {
  assert.equal(SHADOW_SAMPLE_RATIO, 0.1);
  assert.equal(shadowSampleSize(0), 0);
  assert.equal(shadowSampleSize(1), 1);
  assert.equal(shadowSampleSize(5), 1);
  assert.equal(shadowSampleSize(10), 1);
  assert.equal(shadowSampleSize(11), 2);
  assert.equal(shadowSampleSize(20), 2);
  assert.equal(shadowSampleSize(21), 3);
  assert.equal(shadowSampleSize(100), 10);
});

test("pickShadowPrompts is stable within a day, a subset of the batch, and changes with the day", () => {
  const ids = Array.from({ length: 40 }, () => randomUUID());
  const today = pickShadowPrompts("2026-09-07", ids);
  assert.equal(today.length, 4);
  assert.deepEqual(pickShadowPrompts("2026-09-07", [...ids].reverse()), today);
  assert.ok(today.every((id) => ids.includes(id)));
  assert.equal(new Set(today).size, 4);
  const other = pickShadowPrompts("2026-09-08", ids);
  assert.notDeepEqual(other, today);
  assert.deepEqual(pickShadowPrompts("2026-09-07", []), []);
  assert.equal(pickShadowPrompts("2026-09-07", [ids[0], ids[0]]).length, 1);
});

function sourceRun(overrides: Partial<RunRow> = {}): RunRow {
  return {
    id: randomUUID(),
    workspace_id: "ws-1",
    batch_id: "batch-1",
    kind: "scheduled",
    engine: "chatgpt",
    collection_method: "browser_collector",
    market: "IN",
    language: "en",
    status: "queued",
    run_key: "sched:2026-09-07:0:IN:chatgpt:browser_collector",
    scheduled_for: "2026-09-07",
    vendor: "brightdata",
    vendor_job_id: null,
    deadline_at: null,
    locked_at: null,
    locked_by: null,
    attempt: 1,
    fallback_of: null,
    fallback_reason: null,
    prompt_ids: Array.from({ length: 12 }, () => randomUUID()),
    expected_count: 12,
    delivered_count: 0,
    ok_count: 0,
    no_surface_count: 0,
    error_count: 0,
    generation_version: "gen",
    analysis_version: null,
    score_version: "v3",
    cost_usd: 0,
    error: null,
    started_at: null,
    completed_at: null,
    created_at: "2026-09-07T06:00:00.000Z",
    updated_at: "2026-09-07T06:00:00.000Z",
    ...overrides,
  };
}

test("planShadowRuns only shadows scheduled ChatGPT collector runs and keys them per day, workspace and market", () => {
  const now = new Date("2026-09-07T06:00:00.000Z");
  const chatgpt = sourceRun();
  const plans = planShadowRuns(now, [
    chatgpt,
    sourceRun({ engine: "gemini" }),
    sourceRun({ collection_method: "api" }),
    sourceRun({ kind: "on_demand" }),
    sourceRun({ prompt_ids: [] }),
    sourceRun({ market: "US", workspace_id: "ws-1" }),
  ]);
  assert.equal(plans.length, 2);
  assert.equal(plans[0].sourceRunId, chatgpt.id);
  assert.equal(plans[0].promptIds.length, 2);
  assert.equal(plans[0].batchId, "batch-1");
  assert.equal(plans[0].runKey, shadowRunKey("2026-09-07", "ws-1", "IN"));
  assert.equal(plans[1].runKey, "shadow:2026-09-07:ws-1:US");
});

async function collectorBatch(h: Harness, ws: string, market = "IN") {
  const promptJobs = h.db
    .rows("kb_prompts")
    .filter((r) => r.workspace_id === ws)
    .map((r) => ({ promptId: String(r.id), promptText: String(r.prompt_text), promptHash: String(r.id), isBranded: false }));
  return createBatch(
    {
      workspaceId: ws,
      kind: "scheduled",
      engines: [{ engine: "chatgpt", collectionMethod: "browser_collector", vendor: "brightdata" }],
      market,
      language: "en",
      scheduledFor: "2026-09-07",
      promptJobs,
      runKeyPrefix: `sched:2026-09-07:0:${market}`,
    },
    h.deps
  );
}

test("createShadowRuns inserts a queued kind shadow API run once per day and skips when the API is unconfigured", async () => {
  const h = makeHarness();
  const ws = seedWorkspace(h.db, { prompts: Array.from({ length: 25 }, (_, i) => `prompt ${i}`) });
  const batch = await collectorBatch(h, ws);
  const shadow = await createShadowRuns(h.clock.now, batch.runs, h.deps);
  assert.equal(shadow.length, 1);
  assert.equal(shadow[0].kind, "shadow");
  assert.equal(shadow[0].collection_method, "api");
  assert.equal(shadow[0].engine, "chatgpt");
  assert.equal(shadow[0].vendor, "openai");
  assert.equal(shadow[0].status, "queued");
  assert.equal(shadow[0].batch_id, batch.batchId);
  assert.equal(shadow[0].prompt_ids.length, 3);
  assert.equal(shadow[0].expected_count, 3);
  assert.equal(shadow[0].run_key, `shadow:2026-09-07:${ws}:IN`);

  const again = await createShadowRuns(h.clock.now, batch.runs, h.deps);
  assert.equal(again.length, 0);
  assert.equal(h.db.rows("visibility_runs").filter((r) => r.kind === "shadow").length, 1);

  const off = makeHarness({ overrides: { isApiEngineConfigured: () => false } });
  const ws2 = seedWorkspace(off.db);
  const batch2 = await collectorBatch(off, ws2);
  assert.deepEqual(await createShadowRuns(off.clock.now, batch2.runs, off.deps), []);
});

test("runScheduledBatches creates and executes the shadow run next to the collector ChatGPT batch", async () => {
  process.env.VISIBILITY_V3_ENABLED = "true";
  process.env.BRIGHT_DATA_API_TOKEN = "test-token-not-real";
  try {
    const h = makeHarness();
    const ws = seedWorkspace(h.db, { prompts: Array.from({ length: 12 }, (_, i) => `prompt ${i}`) });
    const result = await runScheduledBatches(h.clock.now, h.deps, 10);
    assert.equal(result.shadowRuns, 1);
    const shadow = h.db.rows("visibility_runs").find((r) => r.kind === "shadow");
    assert.ok(shadow);
    assert.equal(shadow?.workspace_id, ws);
    assert.equal(shadow?.collection_method, "api");
    assert.equal(shadow?.status, "completed");
    const collector = h.db.rows("visibility_runs").find((r) => r.kind === "scheduled" && r.engine === "chatgpt");
    assert.equal(collector?.collection_method, "browser_collector");
    // The day's slice of the 12 prompts is what the collector got; the shadow is 10% of that slice.
    const sliceSize = (collector?.prompt_ids as string[]).length;
    assert.ok(sliceSize > 0);
    assert.equal(shadow?.ok_count, shadowSampleSize(sliceSize));
    assert.equal(shadow?.expected_count, shadowSampleSize(sliceSize));
    assert.equal(shadow?.batch_id, collector?.batch_id);
    assert.ok((shadow?.prompt_ids as string[]).every((id) => (collector?.prompt_ids as string[]).includes(id)));
    assert.ok(h.spend.some((s) => s.stage === "shadow" && s.engine === "chatgpt"));
    assert.ok(h.db.rows("visibility_raw_answers").filter((r) => r.run_id === shadow?.id).every((r) => r.collection_method === "api"));

    const again = await runScheduledBatches(h.clock.now, h.deps, 10);
    assert.equal(again.shadowRuns, 0);
    assert.equal(h.db.rows("visibility_runs").filter((r) => r.kind === "shadow").length, 1);
  } finally {
    delete process.env.VISIBILITY_V3_ENABLED;
    delete process.env.BRIGHT_DATA_API_TOKEN;
  }
});
