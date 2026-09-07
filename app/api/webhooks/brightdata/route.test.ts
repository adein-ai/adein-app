import assert from "node:assert/strict";
import test from "node:test";
import { WEBHOOK_MAX_BODY_BYTES } from "../../../../lib/visibility/v3/constants.ts";
import {
  extractSnapshotId,
  handleBrightDataWebhook,
  type BrightDataWebhookDeps,
  type WebhookStore,
} from "../../../../lib/visibility/v3/collector/webhook-handler.ts";

const SECRET = "whsec_test_secret_0123456789";
const SNAPSHOT = "sd_abc123def456";
const URL_BASE = "https://app.example.com/api/webhooks/brightdata";

interface FakeStoreState {
  inserted: Array<{ eventKey: string; payloadBytes: number }>;
  marked: Array<{ eventId: string; status: string; runId?: string | null; error?: string | null }>;
  runningRuns: string[];
  runs: Record<string, { id: string; status: string }>;
  existingKeys: Set<string>;
}

function fakeStore(overrides: Partial<FakeStoreState> = {}): { store: WebhookStore; state: FakeStoreState } {
  const state: FakeStoreState = { inserted: [], marked: [], runningRuns: [], runs: {}, existingKeys: new Set(), ...overrides };
  const store: WebhookStore = {
    async insertEvent({ eventKey, payloadBytes }) {
      if (state.existingKeys.has(eventKey)) return { eventId: null, duplicate: true };
      state.existingKeys.add(eventKey);
      state.inserted.push({ eventKey, payloadBytes });
      return { eventId: `evt_${state.inserted.length}`, duplicate: false };
    },
    async findRunByVendorJob(_vendor, vendorJobId) {
      return state.runs[vendorJobId] ?? null;
    },
    async markEvent(eventId, patch) {
      state.marked.push({ eventId, ...patch });
    },
    async markRunRunning(runId) {
      state.runningRuns.push(runId);
    },
  };
  return { store, state };
}

function request(opts: { url?: string; body?: string; headers?: Record<string, string> } = {}): Request {
  return new Request(opts.url ?? URL_BASE, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${SECRET}`, ...(opts.headers ?? {}) },
    body: opts.body ?? JSON.stringify({ snapshot_id: SNAPSHOT }),
  });
}

function deps(store: WebhookStore, extra: Partial<BrightDataWebhookDeps> = {}): BrightDataWebhookDeps {
  const scheduled: Array<() => Promise<void>> = [];
  return {
    store,
    hasSecret: () => true,
    secret: () => SECRET,
    loadCompleteRun: async () => async () => undefined,
    // Tests run scheduled work inline so assertions can see the follow-up store writes.
    schedule: (task) => {
      scheduled.push(task);
      void task();
    },
    ...extra,
  };
}

test("extractSnapshotId prefers the query string and falls back to the JSON body", () => {
  assert.equal(extractSnapshotId(`${URL_BASE}?snapshot_id=${SNAPSHOT}`, ""), SNAPSHOT);
  assert.equal(extractSnapshotId(URL_BASE, JSON.stringify({ snapshot_id: SNAPSHOT })), SNAPSHOT);
  assert.equal(extractSnapshotId(URL_BASE, JSON.stringify([{ snapshot_id: SNAPSHOT, answer_text: "ignored" }])), SNAPSHOT);
  assert.equal(extractSnapshotId(URL_BASE, "not json"), null);
  assert.equal(extractSnapshotId(URL_BASE, JSON.stringify({ status: "ready" })), null);
});

test("webhook: 503 when no secret is configured", async () => {
  const { store } = fakeStore();
  const res = await handleBrightDataWebhook(request(), deps(store, { hasSecret: () => false }));
  assert.equal(res.status, 503);
});

test("webhook: 401 on a missing or wrong secret, both header forms accepted", async () => {
  const { store, state } = fakeStore({ runs: { [SNAPSHOT]: { id: "run_1", status: "submitted" } } });
  const missing = await handleBrightDataWebhook(request({ headers: { authorization: "" } }), deps(store));
  assert.equal(missing.status, 401);
  const wrong = await handleBrightDataWebhook(request({ headers: { authorization: `Bearer ${SECRET}x` } }), deps(store));
  assert.equal(wrong.status, 401);
  const shortWrong = await handleBrightDataWebhook(request({ headers: { authorization: "Bearer a" } }), deps(store));
  assert.equal(shortWrong.status, 401);
  assert.equal(state.inserted.length, 0);
  const direct = await handleBrightDataWebhook(request({ headers: { authorization: "", "x-webhook-secret": SECRET } }), deps(store));
  assert.equal(direct.status, 200);
});

test("webhook: 413 on an oversized body, read through request.text()", async () => {
  const { store, state } = fakeStore();
  const body = JSON.stringify({ snapshot_id: SNAPSHOT, padding: "p".repeat(WEBHOOK_MAX_BODY_BYTES + 1) });
  const res = await handleBrightDataWebhook(request({ body }), deps(store));
  assert.equal(res.status, 413);
  const declared = await handleBrightDataWebhook(request({ headers: { "content-length": String(WEBHOOK_MAX_BODY_BYTES + 1) } }), deps(store));
  assert.equal(declared.status, 413);
  assert.equal(state.inserted.length, 0);
});

test("webhook: 400 on a missing or malformed snapshot id", async () => {
  const { store, state } = fakeStore();
  const missing = await handleBrightDataWebhook(request({ body: JSON.stringify({ status: "ready" }) }), deps(store));
  assert.equal(missing.status, 400);
  const malformed = await handleBrightDataWebhook(request({ body: JSON.stringify({ snapshot_id: "../etc/passwd" }) }), deps(store));
  assert.equal(malformed.status, 400);
  const upper = await handleBrightDataWebhook(request({ url: `${URL_BASE}?snapshot_id=SD_ABC123DEF456`, body: "" }), deps(store));
  assert.equal(upper.status, 400);
  assert.equal(state.inserted.length, 0);
});

test("webhook: duplicate event returns 200 duplicate without touching the run", async () => {
  const { store, state } = fakeStore({ existingKeys: new Set([SNAPSHOT]), runs: { [SNAPSHOT]: { id: "run_1", status: "submitted" } } });
  const res = await handleBrightDataWebhook(request(), deps(store));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, duplicate: true });
  assert.equal(state.runningRuns.length, 0);
  assert.equal(state.marked.length, 0);
});

test("webhook: unknown snapshot is recorded as ignored", async () => {
  const { store, state } = fakeStore();
  const res = await handleBrightDataWebhook(request(), deps(store));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, ignored: true });
  assert.equal(state.marked[0].status, "ignored");
  assert.equal(state.runningRuns.length, 0);
});

test("webhook: happy path moves the run to running, schedules completion and marks the event processed", async () => {
  const { store, state } = fakeStore({ runs: { [SNAPSHOT]: { id: "run_1", status: "submitted" } } });
  const completed: string[] = [];
  const res = await handleBrightDataWebhook(
    request({ url: `${URL_BASE}?snapshot_id=${SNAPSHOT}`, body: JSON.stringify([{ answer_text: "never trusted" }]) }),
    deps(store, { loadCompleteRun: async () => async (runId: string) => void completed.push(runId) })
  );
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, runId: "run_1", scheduled: true });
  assert.deepEqual(state.runningRuns, ["run_1"]);
  assert.deepEqual(state.inserted.map((e) => e.eventKey), [SNAPSHOT]);
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(completed, ["run_1"]);
  assert.deepEqual(state.marked, [{ eventId: "evt_1", status: "processed", runId: "run_1" }]);
});

test("webhook: an already-running run is not moved back and a failing completion marks the event error", async () => {
  const { store, state } = fakeStore({ runs: { [SNAPSHOT]: { id: "run_2", status: "running" } } });
  const res = await handleBrightDataWebhook(
    request(),
    deps(store, {
      loadCompleteRun: async () => async () => {
        throw new Error("secret prompt text must not leak");
      },
    })
  );
  assert.equal(res.status, 200);
  assert.equal(state.runningRuns.length, 0);
  await new Promise((r) => setImmediate(r));
  assert.equal(state.marked[0].status, "error");
  assert.equal(state.marked[0].error, "completeRun failed: Error");
});

test("webhook: 202 deferred when the worker module cannot be loaded", async () => {
  const { store, state } = fakeStore({ runs: { [SNAPSHOT]: { id: "run_3", status: "submitted" } } });
  const res = await handleBrightDataWebhook(request(), deps(store, { loadCompleteRun: async () => null }));
  assert.equal(res.status, 202);
  assert.deepEqual(await res.json(), { ok: true, runId: "run_3", deferred: true });
  assert.deepEqual(state.runningRuns, ["run_3"]);
  assert.equal(state.marked[0].status, "processed");
});

test("webhook: 503 when the store is unavailable", async () => {
  const { store } = fakeStore();
  const broken: WebhookStore = {
    ...store,
    insertEvent: async () => {
      throw new Error("no supabase");
    },
  };
  const res = await handleBrightDataWebhook(request(), deps(broken));
  assert.equal(res.status, 503);
});
