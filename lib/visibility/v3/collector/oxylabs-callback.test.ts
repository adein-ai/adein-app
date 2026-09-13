// Oxylabs callbacks: a verified, idempotent wake-up that finishes a run the moment its last answer is
// ready, with the tick's polling left in place as the fallback.
process.env.OXYLABS_USERNAME = process.env.OXYLABS_USERNAME || "test-user";
process.env.OXYLABS_PASSWORD = process.env.OXYLABS_PASSWORD || "test-pass";
process.env.BRIGHT_DATA_API_TOKEN = process.env.BRIGHT_DATA_API_TOKEN || "test-bd-token";
process.env.BRIGHT_DATA_SERP_ZONE = process.env.BRIGHT_DATA_SERP_ZONE || "test-zone";

import assert from "node:assert/strict";
import test from "node:test";
import { extractOxylabsJobId, handleOxylabsWebhook, type OxylabsRunRef, type OxylabsWebhookDeps, type OxylabsWebhookStore } from "./oxylabs-callback.ts";
import { buildOxylabsCallbackUrl, oxylabsCallbackToken } from "./oxylabs-callback-url.ts";
import { createSupabaseOxylabsWebhookStore } from "./webhook-store.ts";
import { mapSnapshotToJobs } from "./ingest.ts";
import { makeHarness, seedWorkspace, type Harness } from "../test-support/pipeline-harness.ts";
import { createBatch, getRun, vendorFor } from "../runs-store.ts";
import { completeRun, executeRun } from "../worker.ts";
import { promptHash } from "../hash.ts";

const SECRET = "oxy_callback_secret_0123456789";
const RUN = "11111111-2222-4333-8444-555555555555";
const JOB = "7503206470301794305";
const OTHER_JOB = "7503206470301794306";
const BASE = "https://app.example.com";

function callback(runId: string, token: string, body: string): Request {
  return new Request(`${BASE}/api/webhooks/oxylabs?run=${runId}&token=${token}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
  });
}
const validToken = oxylabsCallbackToken(RUN, SECRET);
const jobBody = (id = JOB) => JSON.stringify({ id, status: "done", answer: "never trusted" });

function fakeStore(run: OxylabsRunRef | null) {
  const events: string[] = [];
  const marks: Array<{ id: string; status: string; error?: string | null }> = [];
  let lookups = 0;
  const store: OxylabsWebhookStore = {
    async insertEvent({ eventKey }) {
      if (events.includes(eventKey)) return { eventId: null, duplicate: true };
      events.push(eventKey);
      return { eventId: `ev${events.length}`, duplicate: false };
    },
    async findRunByVendorJob() {
      return null;
    },
    async markEvent(id, patch) {
      marks.push({ id, status: patch.status, error: patch.error });
    },
    async getRun(id) {
      lookups += 1;
      return run && run.id === id ? run : null;
    },
  };
  return { store, events, marks, lookups: () => lookups };
}

function deps(store: OxylabsWebhookStore, opts: { pending?: number; allow?: boolean; secret?: string | null; progressThrows?: boolean } = {}) {
  const completed: string[] = [];
  const tasks: Array<() => Promise<void>> = [];
  const d: OxylabsWebhookDeps = {
    store,
    loadCompleteRun: async () => async (id: string) => {
      completed.push(id);
    },
    fetchProgress: async () => {
      if (opts.progressThrows) throw new Error("network");
      return { pending: opts.pending ?? 0 };
    },
    schedule: (task) => {
      tasks.push(task);
    },
    secret: () => (opts.secret === undefined ? SECRET : opts.secret),
    rateLimit: async () => opts.allow ?? true,
  };
  return { d, completed, drain: () => Promise.all(tasks.splice(0).map((t) => t())) };
}

const submittedRun: OxylabsRunRef = { id: RUN, status: "submitted", vendor: "oxylabs", vendor_job_ids: [JOB, OTHER_JOB] };

// --- the callback URL -----------------------------------------------------------------------

test("the callback URL carries the run and an HMAC of it, never the secret", () => {
  const url = buildOxylabsCallbackUrl(BASE, RUN, SECRET);
  assert.ok(url);
  const parsed = new URL(url);
  assert.equal(parsed.pathname, "/api/webhooks/oxylabs");
  assert.equal(parsed.searchParams.get("run"), RUN);
  assert.equal(parsed.searchParams.get("token"), validToken);
  assert.equal(url.includes(SECRET), false);
  assert.notEqual(oxylabsCallbackToken("11111111-2222-4333-8444-555555555556", SECRET), validToken, "one token per run");
});

test("no callback URL without a secret or a public https base (Oxylabs cannot reach localhost)", () => {
  assert.equal(buildOxylabsCallbackUrl(BASE, RUN, null), null);
  assert.equal(buildOxylabsCallbackUrl(null, RUN, SECRET), null);
  assert.equal(buildOxylabsCallbackUrl("http://localhost:3000", RUN, SECRET), null);
});

test("a numeric job id beyond JavaScript's safe integers is read exactly", () => {
  assert.equal(extractOxylabsJobId(`{"id": 7503206470301794305, "status": "done"}`), JOB);
  assert.equal(extractOxylabsJobId(jobBody()), JOB);
  assert.equal(extractOxylabsJobId(""), null);
  assert.equal(extractOxylabsJobId("not json"), null);
});

// --- accepted callbacks ----------------------------------------------------------------------

test("the last job's callback completes the run", async () => {
  const s = fakeStore(submittedRun);
  const { d, completed, drain } = deps(s.store, { pending: 0 });
  const res = await handleOxylabsWebhook(callback(RUN, validToken, jobBody()), d);
  assert.equal(res.status, 200);
  await drain();
  assert.deepEqual(completed, [RUN]);
  assert.equal(s.marks[0]?.status, "processed");
});

test("a callback while other jobs are still running records the event but does not complete", async () => {
  const s = fakeStore(submittedRun);
  const { d, completed, drain } = deps(s.store, { pending: 3 });
  await handleOxylabsWebhook(callback(RUN, validToken, jobBody()), d);
  await drain();
  assert.deepEqual(completed, [], "completing now would only release the lock again");
  assert.equal(s.events.length, 1);
});

test("a duplicate callback records nothing new and only re-checks the still-waiting run", async () => {
  const s = fakeStore(submittedRun);
  const { d, completed, drain } = deps(s.store, { pending: 0 });
  await handleOxylabsWebhook(callback(RUN, validToken, jobBody()), d);
  const second = await handleOxylabsWebhook(callback(RUN, validToken, jobBody()), d);
  assert.equal(((await second.json()) as { duplicate?: boolean }).duplicate, true);
  await drain();
  assert.equal(s.events.length, 1, "one event row per job");
  // completeRun is idempotent behind the claim lock, so a second wake-up is safe.
  assert.deepEqual(completed, [RUN, RUN]);
});

test("a failed wake-up is recorded as an error and never throws", async () => {
  const s = fakeStore(submittedRun);
  const { d, completed, drain } = deps(s.store, { progressThrows: true });
  await handleOxylabsWebhook(callback(RUN, validToken, jobBody()), d);
  await drain();
  assert.deepEqual(completed, []);
  assert.equal(s.marks[0]?.status, "error");
  assert.match(s.marks[0]?.error ?? "", /^wake failed: Error$/);
});

// --- rejected callbacks ----------------------------------------------------------------------

test("without a configured secret the endpoint refuses everything", async () => {
  const s = fakeStore(submittedRun);
  const { d } = deps(s.store, { secret: null });
  assert.equal((await handleOxylabsWebhook(callback(RUN, validToken, jobBody()), d)).status, 503);
});

test("a wrong, missing or other-run token is rejected before any lookup", async () => {
  const s = fakeStore(submittedRun);
  const { d } = deps(s.store);
  const otherRunToken = oxylabsCallbackToken("11111111-2222-4333-8444-555555555556", SECRET);
  assert.equal((await handleOxylabsWebhook(callback(RUN, otherRunToken, jobBody()), d)).status, 401);
  assert.equal((await handleOxylabsWebhook(callback(RUN, "0".repeat(64), jobBody()), d)).status, 401);
  assert.equal((await handleOxylabsWebhook(callback(RUN, "", jobBody()), d)).status, 401);
  assert.equal((await handleOxylabsWebhook(callback("not-a-uuid", validToken, jobBody()), d)).status, 401);
  assert.equal(s.lookups(), 0);
});

test("a missing or malformed job id is rejected", async () => {
  const s = fakeStore(submittedRun);
  const { d } = deps(s.store);
  assert.equal((await handleOxylabsWebhook(callback(RUN, validToken, "{}"), d)).status, 400);
  assert.equal((await handleOxylabsWebhook(callback(RUN, validToken, jobBody("../../secrets")), d)).status, 400);
  assert.equal(s.lookups(), 0);
});

test("an oversized body is rejected", async () => {
  const s = fakeStore(submittedRun);
  const { d } = deps(s.store);
  const big = JSON.stringify({ id: JOB, pad: "x".repeat(600 * 1024) });
  assert.equal((await handleOxylabsWebhook(callback(RUN, validToken, big), d)).status, 413);
});

test("unknown runs, other vendors' runs and jobs the run never bought are ignored without a trace", async () => {
  for (const run of [
    null,
    { ...submittedRun, vendor: "brightdata" },
    { ...submittedRun, vendor_job_ids: [OTHER_JOB] },
  ]) {
    const s = fakeStore(run);
    const { d, completed, drain } = deps(s.store);
    const res = await handleOxylabsWebhook(callback(RUN, validToken, jobBody()), d);
    assert.equal(res.status, 200);
    assert.equal(((await res.json()) as { ignored?: boolean }).ignored, true);
    await drain();
    assert.deepEqual(completed, []);
    assert.equal(s.events.length, 0);
  }
});

test("a callback for a run that is no longer waiting is stale and wakes nothing", async () => {
  const s = fakeStore({ ...submittedRun, status: "completed" });
  const { d, completed, drain } = deps(s.store);
  const res = await handleOxylabsWebhook(callback(RUN, validToken, jobBody()), d);
  assert.equal(((await res.json()) as { stale?: boolean }).stale, true);
  await drain();
  assert.deepEqual(completed, []);
  assert.equal(s.events.length, 0);
});

test("a throttled callback is refused before anything is recorded", async () => {
  const s = fakeStore(submittedRun);
  const { d, completed, drain } = deps(s.store, { allow: false });
  assert.equal((await handleOxylabsWebhook(callback(RUN, validToken, jobBody()), d)).status, 429);
  await drain();
  assert.deepEqual(completed, []);
  assert.equal(s.events.length, 0);
});

// --- against the real worker ------------------------------------------------------------------

const PROMPTS = ["best project tools", "best team software", "best note taking app"];

async function oxylabsRun(h: Harness) {
  const ws = seedWorkspace(h.db, { prompts: PROMPTS });
  const jobs = h.db
    .rows("kb_prompts")
    .map((row) => ({ promptId: String(row.id), promptText: String(row.prompt_text), promptHash: promptHash(String(row.prompt_text)), isBranded: false }));
  const batch = await createBatch(
    {
      workspaceId: ws,
      kind: "scheduled",
      engines: [{ engine: "chatgpt", collectionMethod: "browser_collector", vendor: vendorFor("chatgpt", "browser_collector", "IN") }],
      market: "IN",
      language: "en",
      scheduledFor: "2026-09-14",
      promptJobs: jobs,
      runKeyPrefix: "oxy-callback",
    },
    h.deps
  );
  return { run: batch.runs[0], jobs };
}

function wireOxylabs(h: Harness, jobs: Array<{ promptText: string }>) {
  const urls: Array<string | undefined> = [];
  let n = 0;
  h.deps.submitOxylabsJobs = async (_jobs, _market, callbackUrl) => {
    urls.push(callbackUrl);
    n += 1;
    return { jobIds: [`900000000000000${n}`], submittedAt: h.clock.now.toISOString() };
  };
  // Every answer names its own prompt, so a misrouted answer is visible in the stored rows. The
  // harness stubs the record mapping with fixed text; the real one is what pairs index to prompt.
  h.deps.mapSnapshotToJobs = mapSnapshotToJobs;
  h.deps.fetchOxylabsRecords = async (ids) =>
    ids.map((id, i) => ({
      index: i + 1,
      raw: { answer_text: `Answer about ${jobs[i].promptText}. Some brand is good.`, country: "IN", web_search_triggered: true, citations: [], shopping: [], oxylabs_job_id: id },
    }));
  return urls;
}

function withCallbackEnv<T>(fn: () => Promise<T>): Promise<T> {
  const saved = { secret: process.env.OXYLABS_CALLBACK_SECRET, base: process.env.NEXT_PUBLIC_APP_URL };
  process.env.OXYLABS_CALLBACK_SECRET = SECRET;
  process.env.NEXT_PUBLIC_APP_URL = BASE;
  return fn().finally(() => {
    if (saved.secret === undefined) delete process.env.OXYLABS_CALLBACK_SECRET;
    else process.env.OXYLABS_CALLBACK_SECRET = saved.secret;
    if (saved.base === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = saved.base;
  });
}

test("every Oxylabs submission carries this run's callback URL, one prompt at a time", async () => {
  await withCallbackEnv(async () => {
    const h = makeHarness();
    const { run, jobs } = await oxylabsRun(h);
    const urls = wireOxylabs(h, jobs);
    await executeRun(run.id, h.deps);
    assert.equal(urls.length, PROMPTS.length);
    for (const url of urls) assert.equal(url, buildOxylabsCallbackUrl(BASE, run.id, SECRET));
    assert.equal((await getRun(run.id, h.deps))?.status, "submitted");
  });
});

test("without the secret no callback URL is sent and the run still submits", async () => {
  const h = makeHarness();
  const { run, jobs } = await oxylabsRun(h);
  const urls = wireOxylabs(h, jobs);
  await executeRun(run.id, h.deps);
  assert.deepEqual(urls, PROMPTS.map(() => undefined));
  assert.equal((await getRun(run.id, h.deps))?.status, "submitted");
});

test("callback -> real completeRun: the run completes and each answer is stored against its own prompt", async () => {
  await withCallbackEnv(async () => {
    const h = makeHarness();
    const { run, jobs } = await oxylabsRun(h);
    wireOxylabs(h, jobs);
    await executeRun(run.id, h.deps);
    const submitted = await getRun(run.id, h.deps);
    const lastJob = submitted?.vendor_job_ids[submitted.vendor_job_ids.length - 1] ?? "";

    const tasks: Array<() => Promise<void>> = [];
    const handlerDeps: OxylabsWebhookDeps = {
      store: createSupabaseOxylabsWebhookStore(h.deps.supabase),
      loadCompleteRun: async () => (id: string) => completeRun(id, h.deps),
      fetchProgress: async () => ({ pending: 0 }),
      schedule: (task) => {
        tasks.push(task);
      },
      secret: () => SECRET,
      rateLimit: async () => true,
    };
    const token = oxylabsCallbackToken(run.id, SECRET);
    const res = await handleOxylabsWebhook(callback(run.id, token, jobBody(lastJob)), handlerDeps);
    assert.equal(res.status, 200);
    await Promise.all(tasks.splice(0).map((t) => t()));

    const done = await getRun(run.id, h.deps);
    assert.notEqual(done?.status, "submitted", "the callback finished the run without waiting for the tick");
    const rows = h.db.rows("visibility_raw_answers").filter((row) => row.run_id === run.id);
    assert.equal(rows.length, PROMPTS.length);
    for (const job of jobs) {
      const row = rows.find((r) => r.prompt_hash === job.promptHash);
      assert.ok(row, `a row for "${job.promptText}"`);
      assert.match(String(row.answer_text), new RegExp(job.promptText), "the answer is stored against its own prompt");
    }
    assert.equal(h.db.rows("visibility_runs").some((r) => r.fallback_of === run.id), false, "no fallback bought");

    // A late duplicate after completion is stale: nothing re-runs.
    const late = await handleOxylabsWebhook(callback(run.id, token, jobBody(lastJob)), handlerDeps);
    assert.equal(((await late.json()) as { stale?: boolean }).stale, true);
  });
});

test("polling fallback: with callbacks configured but none arriving, the tick's completeRun still finishes the run", async () => {
  await withCallbackEnv(async () => {
    const h = makeHarness();
    const { run, jobs } = await oxylabsRun(h);
    wireOxylabs(h, jobs);
    await executeRun(run.id, h.deps);
    await completeRun(run.id, h.deps);
    assert.notEqual((await getRun(run.id, h.deps))?.status, "submitted");
    assert.equal(h.db.rows("visibility_raw_answers").filter((row) => row.run_id === run.id).length, PROMPTS.length);
  });
});
