import assert from "node:assert/strict";
import test from "node:test";
import { RUN_STATUSES, type RunStatus } from "./constants.ts";
import {
  groupScheduledBatches,
  newestPublishableBatchPerWorkspace,
  publishedThisCycle,
  verificationDueAt,
} from "./publish-job.ts";

type RunLite = Parameters<typeof groupScheduledBatches>[0][number];

function run(overrides: Partial<Record<keyof RunLite, string>> = {}): RunLite {
  return {
    workspace_id: "ws1",
    batch_id: "batch-1",
    kind: "scheduled",
    status: "completed",
    created_at: "2026-09-08T06:00:00Z",
    ...overrides,
  } as RunLite;
}

// The first version of this module used invented statuses ("done", "no_surface"), so no batch
// ever settled and nothing was ever published. Pin the vocabulary to the real one.
test("the statuses this module reasons about are real run statuses", () => {
  const used: RunStatus[] = ["completed", "partial", "failed", "cancelled", "expired", "queued", "running"];
  for (const status of used) {
    assert.ok(RUN_STATUSES.includes(status), `${status} must be a real run status`);
  }
});

test("a batch settles only when no run is still in flight", () => {
  const settled = groupScheduledBatches([run(), run({ status: "partial" }), run({ status: "failed" })]);
  assert.equal(settled[0].settled, true);

  for (const open of ["queued", "submitted", "running", "analysing"]) {
    const inFlight = groupScheduledBatches([run(), run({ status: open })]);
    assert.equal(inFlight[0].settled, false, `${open} must hold the batch back`);
  }
});

test("settling is independent of the order the runs arrive in", () => {
  const openFirst = groupScheduledBatches([run({ status: "queued" }), run({ status: "completed" })]);
  const openLast = groupScheduledBatches([run({ status: "completed" }), run({ status: "queued" })]);
  assert.equal(openFirst[0].settled, false);
  assert.equal(openLast[0].settled, false);
});

test("completeness counts only runs that delivered everything", () => {
  const group = groupScheduledBatches([
    run({ status: "completed" }),
    run({ status: "completed" }),
    run({ status: "partial" }),
    run({ status: "failed" }),
  ])[0];
  assert.equal(group.totalRuns, 4);
  assert.equal(group.completedRuns, 2, "partial and failed did not deliver everything");
});

test("non-scheduled runs are not batches to publish", () => {
  const groups = groupScheduledBatches([
    run({ kind: "on_demand", batch_id: "fresh-1" }),
    run({ kind: "onboarding", batch_id: "onb-1" }),
    run({ kind: "canary", batch_id: "can-1" }),
    run({ kind: "shadow", batch_id: "sh-1" }),
  ]);
  assert.equal(groups.length, 0);
});

test("batches are kept apart from each other", () => {
  const groups = groupScheduledBatches([run({ batch_id: "a" }), run({ batch_id: "b", status: "running" })]);
  assert.equal(groups.length, 2);
  assert.equal(groups.find((g) => g.batchId === "a")?.settled, true);
  assert.equal(groups.find((g) => g.batchId === "b")?.settled, false);
});

test("only the newest settled batch per workspace is a candidate", () => {
  const groups = groupScheduledBatches([
    run({ batch_id: "old", created_at: "2026-09-06T06:00:00Z" }),
    run({ batch_id: "new", created_at: "2026-09-08T06:00:00Z" }),
    run({ batch_id: "other-ws", workspace_id: "ws2" }),
  ]);
  const candidates = newestPublishableBatchPerWorkspace(groups);
  assert.equal(candidates.length, 2, "one per workspace");
  assert.equal(candidates.find((c) => c.workspaceId === "ws1")?.batchId, "new");
});

test("a batch that delivered nothing is never a candidate", () => {
  const groups = groupScheduledBatches([run({ status: "failed" }), run({ status: "expired" })]);
  assert.equal(groups[0].settled, true);
  assert.equal(newestPublishableBatchPerWorkspace(groups).length, 0);
});

test("an in-flight batch is never a candidate, however new it is", () => {
  const groups = groupScheduledBatches([run({ batch_id: "new", status: "running" })]);
  assert.equal(newestPublishableBatchPerWorkspace(groups).length, 0);
});

test("the headline publishes once per reporting interval, not once per daily batch", () => {
  const now = new Date("2026-09-08T06:00:00Z");
  // Standard: 7-day cadence. Yesterday's publication means today's batch does not republish.
  assert.equal(publishedThisCycle("2026-09-07T06:00:00Z", now, 7), true);
  assert.equal(publishedThisCycle("2026-09-01T05:00:00Z", now, 7), false, "a full cycle has passed");
  // Pro: 3-day cadence.
  assert.equal(publishedThisCycle("2026-09-06T06:00:00Z", now, 3), true);
  assert.equal(publishedThisCycle("2026-09-04T05:00:00Z", now, 3), false);
  // Nothing published yet always publishes.
  assert.equal(publishedThisCycle(null, now, 7), false);
});

test("a verification hold is due within one reporting cycle", () => {
  const now = new Date("2026-09-08T06:00:00Z");
  assert.equal(verificationDueAt(now, 7).toISOString(), "2026-09-15T06:00:00.000Z");
  assert.equal(verificationDueAt(now, 3).toISOString(), "2026-09-11T06:00:00.000Z");
  assert.equal(verificationDueAt(now, 0).toISOString(), "2026-09-09T06:00:00.000Z");
});

test("delayed verification uses candidate dates and rejects mismatched candidate evidence", async () => {
  const { FakeDb, fakeSupabase } = await import("./test-support/fake-supabase.ts");
  const { openVerification, loadCurrentHeadline } = await import("./headline-store.ts");
  const { resolveOpenVerifications } = await import("./publish-job.ts");
  const { ANALYSIS_VERSION, METHODOLOGY_VERSION, SCORE_VERSION_V3 } = await import("./constants.ts");
  const end = new Date("2026-09-09T12:00:00Z");
  const db = new FakeDb(() => end);
  const deps = { supabase: fakeSupabase(db) } as Parameters<typeof resolveOpenVerifications>[1];
  for (const workspace_id of ["valid", "invalid", "mixed"]) {
    db.rows("visibility_runs").push({ id: workspace_id, workspace_id, batch_id: workspace_id, kind: "scheduled", status: "completed", score_version: SCORE_VERSION_V3, created_at: end.toISOString() });
    for (let i = 0; i < 3; i++) {
      const id = `${workspace_id}-${i}`;
      db.rows("visibility_raw_answers").push({ id, workspace_id, run_id: workspace_id, status: "ok", engine: "chatgpt", collection_method: "api", is_branded: false, prompt_text: "Which tools?", generated_at: end.toISOString(), answer_text: i === 0 ? "Acme makes tools." : "Another brand", citations: [] });
      db.rows("visibility_analyses").push({ id, workspace_id, raw_answer_id: id, analysis_version: ANALYSIS_VERSION, status: "ok", indeterminate: false, brand_mentioned: i === 0, brand_position: i === 0 ? 1 : null, mention_spans: i === 0 ? [{ evidence: "unambiguous" }] : [], competitor_names: [] });
    }
    if (workspace_id === "mixed") {
      const source = db.rows("visibility_raw_answers").find((r) => r.workspace_id === workspace_id)!;
      db.rows("visibility_raw_answers").push({ ...source, id: "mixed-secondary", collection_method: "api_fallback" });
      const analysis = db.rows("visibility_analyses").find((r) => r.workspace_id === workspace_id)!;
      db.rows("visibility_analyses").push({ ...analysis, id: "mixed-secondary", raw_answer_id: "mixed-secondary" });
    }
    await openVerification({
      candidate: { workspaceId: workspace_id, batchKey: workspace_id, periodStart: "2026-08-12T12:00:00Z", periodEnd: end.toISOString(), observedAt: end.toISOString(), visibility: 33.333, mentionedAnswers: workspace_id !== "invalid" ? 1 : 100, analysedAnswers: workspace_id !== "invalid" ? 3 : 300, prominence: 33.333, methodologyVersion: METHODOLOGY_VERSION, batchComplete: true },
      deltaPoints: 20, positionUnavailable: 0, completeness: { totalRuns: 1, completedRuns: 1 }, retainedHeadlineId: null, dueAt: end,
    }, deps);
  }
  // No brand profile/plan is needed: changed plans cannot replace the frozen interval.
  const result = await resolveOpenVerifications(new Date("2026-11-01T12:00:00Z"), deps);
  assert.deepEqual(result, { published: 1, explained: 2 });
  assert.equal((await loadCurrentHeadline("valid", deps))?.analysedAnswers, 3);
  assert.equal(await loadCurrentHeadline("invalid", deps), null);
  assert.equal(await loadCurrentHeadline("mixed", deps), null);
  const mixedHold = db.rows("visibility_headline_verifications").find((r) => r.workspace_id === "mixed")!;
  assert.ok((mixedHold.checks as { failed: Array<{ check: string }> }).failed.some((f) => f.check === "collection_method"));
});

test("publication waits for remaining current-window reanalysis", async () => {
  const { makeHarness, seedWorkspace } = await import("./test-support/pipeline-harness.ts");
  const { publishCompletedBatches } = await import("./publish-job.ts");
  const h = makeHarness();
  const workspace_id = seedWorkspace(h.db);
  const at = h.clock.now.toISOString();
  h.db.rows("visibility_analyses").push({ id: "old", workspace_id, raw_answer_id: "raw", analysis_version: "old", status: "ok", created_at: at });
  h.db.rows("visibility_raw_answers").push({ id: "raw", workspace_id, generated_at: at });
  const result = await publishCompletedBatches([run({ workspace_id, created_at: at })], h.clock.now, h.deps);
  assert.equal(result.held, 1);
  assert.equal(h.db.rows("visibility_published_headlines").length, 0);
});
