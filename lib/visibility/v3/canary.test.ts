// chatgpt collects through Oxylabs, so its readiness gate needs these credentials.
process.env.OXYLABS_USERNAME = process.env.OXYLABS_USERNAME || "test-user";
process.env.OXYLABS_PASSWORD = process.env.OXYLABS_PASSWORD || "test-pass";
process.env.BRIGHT_DATA_API_TOKEN = process.env.BRIGHT_DATA_API_TOKEN || "test-bd-token";

import assert from "node:assert/strict";
import test from "node:test";
import { raiseAlert } from "./alerts.ts";
import {
  assessCanary,
  canaryTickJobs,
  daysBefore,
  ensureCanaryPrompts,
  evaluateCanary,
  jaccard,
  meanOf,
  normaliseBrandName,
  runDailyCanary,
} from "./canary.ts";
import { CANARY_PROMPTS } from "./constants.ts";
import { promptHash } from "./hash.ts";
import { makeHarness, okAnswer, seedWorkspace, type Harness } from "./test-support/pipeline-harness.ts";
import { runTick } from "./tick.ts";
import { completeRun } from "./worker.ts";

const DAY = "2026-09-07";

function withCanaryWorkspace<T>(workspaceId: string | null, fn: () => Promise<T>): Promise<T> {
  const previous = process.env.VISIBILITY_CANARY_WORKSPACE_ID;
  if (workspaceId) process.env.VISIBILITY_CANARY_WORKSPACE_ID = workspaceId;
  else delete process.env.VISIBILITY_CANARY_WORKSPACE_ID;
  return fn().finally(() => {
    if (previous === undefined) delete process.env.VISIBILITY_CANARY_WORKSPACE_ID;
    else process.env.VISIBILITY_CANARY_WORKSPACE_ID = previous;
  });
}

function canaryRuns(h: Harness) {
  return h.db.rows("visibility_runs").filter((r) => r.kind === "canary");
}

function seedTrailing(h: Harness, day: string, overlap: number, pageBuildId: string) {
  for (const method of ["api", "browser_collector"]) {
    for (const text of CANARY_PROMPTS) {
      h.db.rows("visibility_canary_daily").push({
        id: `${day}-${method}-${promptHash(text)}`,
        canary_date: day,
        engine: "chatgpt",
        collection_method: method,
        prompt_hash: promptHash(text),
        brands: [],
        brand_overlap: overlap,
        page_build_id: method === "browser_collector" ? pageBuildId : null,
        model: "m",
        status: "ok",
      });
    }
  }
}

// ---- pure maths ------------------------------------------------------------------------------

test("jaccard overlap: shared over union, null when both sides are empty", () => {
  assert.equal(jaccard(["a", "b", "c"], ["b", "c", "d"]), 0.5);
  assert.equal(jaccard(["a"], ["a"]), 1);
  assert.equal(jaccard(["a"], ["b"]), 0);
  assert.equal(jaccard([], ["b"]), 0);
  assert.equal(jaccard([], []), null);
  assert.equal(jaccard(["a", "a", "b"], ["b"]), 0.5);
  assert.equal(normaliseBrandName("  Dot   &  Key "), "dot & key");
  assert.equal(meanOf([0.5, null, 1]), 0.75);
  assert.equal(meanOf([null, undefined]), null);
  assert.equal(daysBefore("2026-09-07", 14), "2026-08-24");
  assert.equal(daysBefore("2026-01-01", 1), "2025-12-31");
});

test("assessCanary raises drift only when today's overlap is more than 0.2 below the trailing mean", () => {
  const trailing = { api: 0.9, browser_collector: 0.9 };
  const base = { pageBuildId: null, previousPageBuildId: null };
  assert.equal(assessCanary({ ...base, overlapToday: 0.69, trailingMean: trailing }).drift, true);
  assert.equal(assessCanary({ ...base, overlapToday: 0.7, trailingMean: trailing }).drift, false);
  assert.equal(assessCanary({ ...base, overlapToday: 0.71, trailingMean: trailing }).drift, false);
  // No history or no comparable prompt today: nothing to compare against.
  assert.equal(assessCanary({ ...base, overlapToday: 0.1, trailingMean: { api: null, browser_collector: null } }).drift, false);
  assert.equal(assessCanary({ ...base, overlapToday: null, trailingMean: trailing }).drift, false);
  // Both methods pooled: 0.9 and 0.7 average to 0.8, so 0.59 drifts and 0.6 does not.
  const mixed = { api: 0.9, browser_collector: 0.7 };
  assert.equal(assessCanary({ ...base, overlapToday: 0.59, trailingMean: mixed }).drift, true);
  assert.equal(assessCanary({ ...base, overlapToday: 0.6, trailingMean: mixed }).drift, false);
});

test("assessCanary flags a collector build change only when both ids are known and differ", () => {
  const trailing = { api: null, browser_collector: null };
  const at = (pageBuildId: string | null, previousPageBuildId: string | null) =>
    assessCanary({ overlapToday: null, trailingMean: trailing, pageBuildId, previousPageBuildId }).buildChanged;
  assert.equal(at("b2", "b1"), true);
  assert.equal(at("b1", "b1"), false);
  assert.equal(at("b1", null), false);
  assert.equal(at(null, "b1"), false);
  assert.equal(at(null, null), false);
});

// ---- trigger ---------------------------------------------------------------------------------

test("runDailyCanary is skipped with a reason when no canary workspace is configured", async () => {
  const h = makeHarness();
  const report = await withCanaryWorkspace(null, () => runDailyCanary(h.clock.now, h.deps));
  assert.equal(report.skipped, true);
  assert.equal(report.reason, "no_canary_workspace");
  assert.equal(canaryRuns(h).length, 0);
  assert.equal(h.calls.length, 0);
});

test("runDailyCanary is skipped when the system workspace has no brand profile or a path is unconfigured", async () => {
  const bare = makeHarness();
  const ws = seedWorkspace(bare.db, { brandProfile: false, prompts: [] });
  const missing = await withCanaryWorkspace(ws, () => runDailyCanary(bare.clock.now, bare.deps));
  assert.equal(missing.reason, "canary_workspace_missing_brand_profile");

  const noCollector = makeHarness({ overrides: { isCollectorEngineConfigured: () => false } });
  const ws2 = seedWorkspace(noCollector.db, { prompts: [] });
  const unconfigured = await withCanaryWorkspace(ws2, () => runDailyCanary(noCollector.clock.now, noCollector.deps));
  assert.equal(unconfigured.reason, "api_or_collector_not_configured");
});

test("ensureCanaryPrompts creates the five prompts once under a Canary node and reuses them after", async () => {
  const h = makeHarness();
  const ws = seedWorkspace(h.db, { prompts: [CANARY_PROMPTS[0]] });
  const first = await ensureCanaryPrompts(ws, h.deps);
  assert.equal(first.length, CANARY_PROMPTS.length);
  assert.ok(first.every((job) => job.promptId && !job.isBranded));
  assert.equal(h.db.rows("kb_prompts").filter((r) => r.workspace_id === ws).length, CANARY_PROMPTS.length);
  assert.equal(h.db.rows("kb_nodes").length, 1);
  const again = await ensureCanaryPrompts(ws, h.deps);
  assert.deepEqual(again.map((j) => j.promptId), first.map((j) => j.promptId));
  assert.equal(h.db.rows("kb_prompts").filter((r) => r.workspace_id === ws).length, CANARY_PROMPTS.length);
});

test("runDailyCanary creates one API and one collector run of kind canary, executes them, and is idempotent per day", async () => {
  const h = makeHarness();
  const ws = seedWorkspace(h.db, { prompts: [] });
  await withCanaryWorkspace(ws, async () => {
    const report = await runDailyCanary(h.clock.now, h.deps);
    assert.equal(report.skipped, false);
    assert.equal(report.runs, 2);
    assert.equal(report.executed, 2);
    const runs = canaryRuns(h);
    assert.deepEqual(runs.map((r) => r.collection_method).sort(), ["api", "browser_collector"]);
    assert.ok(runs.every((r) => r.kind === "canary" && r.engine === "chatgpt" && r.expected_count === 5));
    assert.ok(runs.every((r) => String(r.run_key).startsWith(`canary:${DAY}:`)));
    const api = runs.find((r) => r.collection_method === "api");
    const collector = runs.find((r) => r.collection_method === "browser_collector");
    assert.equal(api?.status, "completed");
    assert.equal(collector?.status, "submitted");
    assert.ok(h.spend.some((s) => s.stage === "canary" && s.engine === "chatgpt"));

    const again = await runDailyCanary(h.clock.now, h.deps);
    assert.equal(again.skipped, true);
    assert.equal(again.reason, "already_created");
    assert.equal(canaryRuns(h).length, 2);
  });
});

// ---- evaluation ------------------------------------------------------------------------------

async function completedCanaryDay(h: Harness, ws: string) {
  await withCanaryWorkspace(ws, () => runDailyCanary(h.clock.now, h.deps));
  const collector = canaryRuns(h).find((r) => r.collection_method === "browser_collector");
  await completeRun(String(collector?.id), h.deps);
  assert.equal(canaryRuns(h).every((r) => r.status === "completed" || r.status === "partial"), true);
}

test("evaluateCanary writes one row per prompt per method with Jaccard overlap and no alert without history", async () => {
  const h = makeHarness();
  const ws = seedWorkspace(h.db, { prompts: [] });
  const pending = await evaluateCanary(DAY, h.deps);
  assert.equal(pending.status, "skipped");
  assert.equal(pending.reason, "no_canary_runs");

  await withCanaryWorkspace(ws, () => runDailyCanary(h.clock.now, h.deps));
  const open = await evaluateCanary(DAY, h.deps);
  assert.equal(open.reason, "runs_open");

  const collector = canaryRuns(h).find((r) => r.collection_method === "browser_collector");
  await completeRun(String(collector?.id), h.deps);
  const done = await evaluateCanary(DAY, h.deps);
  assert.equal(done.status, "evaluated");
  assert.equal(done.rowsWritten, 10);
  assert.equal(done.overlapToday, 0.5);
  assert.equal(done.pageBuildId, "build-a");
  assert.equal(done.previousPageBuildId, null);
  assert.deepEqual(done.trailingMean, { api: null, browser_collector: null });
  assert.deepEqual(done.alerts, []);

  const rows = h.db.rows("visibility_canary_daily");
  assert.equal(rows.length, 10);
  assert.ok(rows.every((r) => r.canary_date === DAY && r.engine === "chatgpt" && r.status === "ok" && r.brand_overlap === 0.5));
  const apiRow = rows.find((r) => r.collection_method === "api");
  const collectorRow = rows.find((r) => r.collection_method === "browser_collector");
  assert.deepEqual(apiRow?.brands, ["alpha", "beta", "gamma"]);
  assert.deepEqual(collectorRow?.brands, ["beta", "gamma", "delta"]);
  assert.equal(collectorRow?.page_build_id, "build-a");
  assert.equal(apiRow?.page_build_id, null);
  assert.ok(rows.every((r) => r.raw_answer_id));
  assert.equal(h.calls.filter((c) => c === "extract").length, 10);
  assert.equal(h.spend.filter((s) => s.stage === "canary" && s.engine === "analysis").length, 10);
  assert.equal(h.db.rows("visibility_alerts").length, 0);

  const twice = await evaluateCanary(DAY, h.deps);
  assert.equal(twice.reason, "already_evaluated");
  assert.equal(h.calls.filter((c) => c === "extract").length, 10);
});

test("evaluateCanary raises canary_drift when overlap drops more than 0.2 below the 14-day mean, once per day", async () => {
  const h = makeHarness();
  const ws = seedWorkspace(h.db, { prompts: [] });
  seedTrailing(h, daysBefore(DAY, 1), 0.9, "build-a");
  seedTrailing(h, daysBefore(DAY, 3), 0.7, "build-a");
  // Outside the window: must not pull the mean down.
  seedTrailing(h, daysBefore(DAY, 15), 0.1, "build-a");
  await completedCanaryDay(h, ws);

  const done = await evaluateCanary(DAY, h.deps);
  assert.equal(done.status, "evaluated");
  assert.deepEqual(done.trailingMean, { api: 0.8, browser_collector: 0.8 });
  assert.deepEqual(done.alerts, ["canary_drift"]);
  const alerts = h.db.rows("visibility_alerts");
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].kind, "canary_drift");
  assert.equal(alerts[0].severity, "warning");
  assert.equal(alerts[0].workspace_id, null);
  assert.equal(alerts[0].dedupe_key, `canary_drift:${DAY}`);

  // Same day, same key: a second raise is swallowed by the unique index.
  const again = await raiseAlert(
    { kind: "canary_drift", severity: "warning", message: "repeat", dedupeKey: `canary_drift:${DAY}` },
    h.deps
  );
  assert.equal(again, false);
  assert.equal(h.db.rows("visibility_alerts").length, 1);
});

test("evaluateCanary stays quiet when overlap is within 0.2 of the mean", async () => {
  const h = makeHarness();
  const ws = seedWorkspace(h.db, { prompts: [] });
  seedTrailing(h, daysBefore(DAY, 1), 0.7, "build-a");
  await completedCanaryDay(h, ws);
  const done = await evaluateCanary(DAY, h.deps);
  assert.equal(done.overlapToday, 0.5);
  assert.deepEqual(done.alerts, []);
  assert.equal(h.db.rows("visibility_alerts").length, 0);
});

test("evaluateCanary raises collector_build_changed when the page build id differs from the previous day", async () => {
  const h = makeHarness({ collectorPageBuildId: "build-b" });
  const ws = seedWorkspace(h.db, { prompts: [] });
  seedTrailing(h, daysBefore(DAY, 2), 0.5, "build-old");
  seedTrailing(h, daysBefore(DAY, 1), 0.5, "build-a");
  await completedCanaryDay(h, ws);
  const done = await evaluateCanary(DAY, h.deps);
  assert.equal(done.pageBuildId, "build-b");
  assert.equal(done.previousPageBuildId, "build-a");
  assert.deepEqual(done.alerts, ["collector_build_changed"]);
  const alert = h.db.rows("visibility_alerts").find((a) => a.kind === "collector_build_changed");
  assert.ok(alert);
  assert.equal(alert?.dedupe_key, `collector_build_changed:${DAY}`);
  assert.equal((alert?.context as { previousPageBuildId: string }).previousPageBuildId, "build-a");
});

test("prompts one path failed on carry no overlap and do not drag the mean", async () => {
  let generated = 0;
  const h = makeHarness({
    overrides: {
      generateAnswer: async () => {
        generated += 1;
        // Second API answer fails; the other four keep the day comparable.
        if (generated === 2) return okAnswer("", new Date(), { status: "error", answerText: null, error: "server" });
        return okAnswer("Brands: Alpha, Beta, Gamma", new Date());
      },
    },
  });
  const ws = seedWorkspace(h.db, { prompts: [] });
  await completedCanaryDay(h, ws);
  const done = await evaluateCanary(DAY, h.deps);
  assert.equal(done.status, "evaluated");
  assert.equal(done.rowsWritten, 10);
  assert.equal(done.overlapToday, 0.5);
  const rows = h.db.rows("visibility_canary_daily");
  assert.equal(rows.filter((r) => r.brand_overlap === null).length, 2);
  assert.equal(rows.filter((r) => r.status === "error").length, 1);
});

// ---- tick wiring -----------------------------------------------------------------------------

test("canaryTickJobs create the batch on the 06:00 tick only and evaluate once the runs are closed", async () => {
  const h = makeHarness();
  const ws = seedWorkspace(h.db, { prompts: [] });
  h.deps.extraTickJobs = canaryTickJobs(h.deps);
  await withCanaryWorkspace(ws, async () => {
    h.clock.now = new Date("2026-09-07T05:55:00.000Z");
    let report = await runTick(h.clock.now, h.deps);
    assert.equal(report.extraJobs, 2);
    assert.equal(canaryRuns(h).length, 0);

    h.clock.now = new Date("2026-09-07T06:05:00.000Z");
    report = await runTick(h.clock.now, h.deps);
    assert.equal(report.errors, 0);
    assert.equal(canaryRuns(h).length, 2);
    assert.equal(h.db.rows("visibility_canary_daily").length, 0);

    h.clock.now = new Date("2026-09-07T06:10:00.000Z");
    report = await runTick(h.clock.now, h.deps);
    assert.equal(report.polled, 1);
    assert.equal(canaryRuns(h).every((r) => r.status === "completed"), true);
    assert.equal(h.db.rows("visibility_canary_daily").length, 10);

    h.clock.now = new Date("2026-09-07T06:15:00.000Z");
    const extracts = h.calls.filter((c) => c === "extract").length;
    await runTick(h.clock.now, h.deps);
    assert.equal(canaryRuns(h).length, 2);
    assert.equal(h.calls.filter((c) => c === "extract").length, extracts);
  });
});

test("canaryTickJobs do nothing without a canary workspace", async () => {
  const h = makeHarness();
  seedWorkspace(h.db, { prompts: [] });
  h.deps.extraTickJobs = canaryTickJobs(h.deps);
  h.clock.now = new Date("2026-09-07T06:05:00.000Z");
  const report = await withCanaryWorkspace(null, () => runTick(h.clock.now, h.deps));
  assert.equal(report.extraJobs, 2);
  assert.equal(report.errors, 0);
  assert.equal(canaryRuns(h).length, 0);
});
