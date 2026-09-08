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
