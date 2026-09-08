// L1 / S1: the Bright Data webhook must drive the REAL completeRun to a finished run. No stubbing of
// completeRun, no network, no Supabase: the production webhook store runs over the in-memory client.
// Collector routing asks whether the serving vendor is credentialed. Without both vendors present
// every collector engine falls back to the API and these tests stop testing the collector.
process.env.BRIGHT_DATA_API_TOKEN = process.env.BRIGHT_DATA_API_TOKEN || "test-bd-token";
process.env.BRIGHT_DATA_SERP_ZONE = process.env.BRIGHT_DATA_SERP_ZONE || "test-zone";
process.env.OXYLABS_USERNAME = process.env.OXYLABS_USERNAME || "test-user";
process.env.OXYLABS_PASSWORD = process.env.OXYLABS_PASSWORD || "test-pass";

import assert from "node:assert/strict";
import test from "node:test";
import { handleBrightDataWebhook } from "./collector/webhook-handler.ts";
import { createSupabaseWebhookStore } from "./collector/webhook-store.ts";
import { promptHash } from "./hash.ts";
import { createBatch } from "./runs-store.ts";
import { makeHarness, seedWorkspace, type Harness } from "./test-support/pipeline-harness.ts";
import { completeRun, executeRun } from "./worker.ts";

const SECRET = "whsec_test_secret_0123456789";
const SNAPSHOT = "sd_testjob0001"; // what the harness's triggerCollectorJob returns
const URL_BASE = "https://app.example.com/api/webhooks/brightdata";

function webhookRequest(snapshotId: string): Request {
  return new Request(`${URL_BASE}?snapshot_id=${snapshotId}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${SECRET}` },
    // The body is a wake-up only; records in it must never be trusted or read.
    body: JSON.stringify([{ snapshot_id: snapshotId, answer_text: "never trusted" }]),
  });
}

async function submittedCollectorRun(h: Harness, workspaceId: string) {
  const created = await createBatch(
    {
      workspaceId,
      kind: "scheduled",
      engines: [{ engine: "gemini", collectionMethod: "browser_collector", vendor: "brightdata" }],
      market: "IN",
      language: "en",
      scheduledFor: "2026-09-07",
      promptJobs: h.db
        .rows("kb_prompts")
        .filter((r) => r.workspace_id === workspaceId)
        .map((r) => ({ promptId: String(r.id), promptText: String(r.prompt_text), promptHash: promptHash(String(r.prompt_text)), isBranded: false })),
      runKeyPrefix: "sched:2026-09-07:0:IN",
    },
    h.deps
  );
  const run = created.runs[0];
  const submitted = await executeRun(run.id, h.deps);
  assert.equal(submitted?.status, "submitted");
  assert.equal(submitted?.vendor_job_id, SNAPSHOT);
  return run;
}

test("webhook -> real completeRun: the run completes with collector rows stored and no fallback (L1 / S1)", async () => {
  const h = makeHarness();
  const ws = seedWorkspace(h.db);
  const run = await submittedCollectorRun(h, ws);
  const store = createSupabaseWebhookStore(h.deps.supabase);
  const scheduled: Array<() => Promise<void>> = [];

  const res = await handleBrightDataWebhook(webhookRequest(SNAPSHOT), {
    store,
    hasSecret: () => true,
    secret: () => SECRET,
    loadCompleteRun: async () => (runId: string) => completeRun(runId, h.deps),
    rateLimit: async () => true,
    schedule: (task) => {
      scheduled.push(task);
    },
  });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, runId: run.id, scheduled: true });

  // Between the response and the scheduled work the run is still `submitted`: the webhook wrote nothing to it.
  const beforeWork = h.db.rows("visibility_runs").find((r) => r.id === run.id);
  assert.equal(beforeWork?.status, "submitted");
  assert.equal(beforeWork?.locked_at, null);

  assert.equal(scheduled.length, 1);
  await scheduled[0]();

  const after = h.db.rows("visibility_runs").find((r) => r.id === run.id);
  assert.equal(after?.status, "completed");
  assert.equal(after?.ok_count, 3);
  assert.equal(after?.locked_at, null);
  const raw = h.db.rows("visibility_raw_answers").filter((r) => r.run_id === run.id);
  assert.equal(raw.length, 3);
  assert.ok(raw.every((r) => r.collection_method === "browser_collector" && r.status === "ok"));
  assert.equal(h.db.rows("visibility_analyses").filter((a) => a.run_id === run.id).length, 3);
  // No fallback run, no API generation, exactly one run row.
  assert.equal(h.db.rows("visibility_runs").length, 1);
  assert.equal(h.calls.filter((c) => c.startsWith("generate")).length, 0);
  // The event row records the outcome.
  const events = h.db.rows("visibility_webhook_events");
  assert.equal(events.length, 1);
  assert.equal(events[0].status, "processed");
  assert.equal(events[0].run_id, run.id);
  assert.equal(events[0].event_key, SNAPSHOT);
});

test("webhook -> real completeRun: a second wake-up for a finished run is a no-op behind the claim lock", async () => {
  const h = makeHarness();
  const ws = seedWorkspace(h.db);
  const run = await submittedCollectorRun(h, ws);
  const store = createSupabaseWebhookStore(h.deps.supabase);
  const deps = {
    store,
    hasSecret: () => true,
    secret: () => SECRET,
    loadCompleteRun: async () => (runId: string) => completeRun(runId, h.deps),
    rateLimit: async () => true,
    schedule: (task: () => Promise<void>) => void task(),
  };
  await handleBrightDataWebhook(webhookRequest(SNAPSHOT), deps);
  await new Promise((r) => setImmediate(r));
  assert.equal(h.db.rows("visibility_runs").find((r) => r.id === run.id)?.status, "completed");
  const rowsAfterFirst = h.db.rows("visibility_raw_answers").length;

  // The in-memory client has no unique index on webhook events, so this exercises the completed-run path.
  await handleBrightDataWebhook(webhookRequest(SNAPSHOT), deps);
  await new Promise((r) => setImmediate(r));
  assert.equal(h.db.rows("visibility_raw_answers").length, rowsAfterFirst);
  assert.equal(h.db.rows("visibility_runs").length, 1);
  assert.equal(h.db.rows("visibility_runs")[0].status, "completed");
});

test("webhook -> real completeRun: a still-writing snapshot (202) leaves the run submitted for the next poll (L3)", async () => {
  let snapshotReady = false;
  const h = makeHarness({
    overrides: {
      fetchCollectorSnapshot: async () => (snapshotReady ? [1, 2, 3].map((index) => ({ index, raw: {} })) : null),
    },
  });
  const ws = seedWorkspace(h.db);
  const run = await submittedCollectorRun(h, ws);
  const store = createSupabaseWebhookStore(h.deps.supabase);
  const deps = {
    store,
    hasSecret: () => true,
    secret: () => SECRET,
    loadCompleteRun: async () => (runId: string) => completeRun(runId, h.deps),
    rateLimit: async () => true,
    schedule: (task: () => Promise<void>) => void task(),
  };
  await handleBrightDataWebhook(webhookRequest(SNAPSHOT), deps);
  await new Promise((r) => setImmediate(r));
  const pending = h.db.rows("visibility_runs").find((r) => r.id === run.id);
  assert.equal(pending?.status, "submitted");
  assert.equal(pending?.locked_at, null);
  assert.equal(h.db.rows("visibility_runs").length, 1, "no fallback for a 202");
  assert.equal(h.db.rows("visibility_raw_answers").length, 0);

  snapshotReady = true;
  const done = await completeRun(run.id, h.deps);
  assert.equal(done?.status, "completed");
  assert.equal(done?.ok_count, 3);
});
