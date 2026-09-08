import assert from "node:assert/strict";
import test from "node:test";
import { groupScheduledBatches, verificationDueAt } from "./publish-job.ts";

function run(overrides: Record<string, string> = {}) {
  return {
    workspace_id: "ws1",
    batch_id: "batch-1",
    kind: "scheduled",
    status: "done",
    created_at: "2026-09-08T06:00:00Z",
    ...overrides,
  } as Parameters<typeof groupScheduledBatches>[0][number];
}

test("a batch is complete only when every run in it is terminal", () => {
  const complete = groupScheduledBatches([run(), run({ status: "no_surface" }), run({ status: "failed" })]);
  assert.equal(complete[0].complete, true);

  const partial = groupScheduledBatches([run(), run({ status: "running" })]);
  assert.equal(partial[0].complete, false, "one open run holds the whole batch back");
});

test("a single open run anywhere in the batch blocks publication, whatever the order", () => {
  const openFirst = groupScheduledBatches([run({ status: "queued" }), run({ status: "done" })]);
  const openLast = groupScheduledBatches([run({ status: "done" }), run({ status: "queued" })]);
  assert.equal(openFirst[0].complete, false);
  assert.equal(openLast[0].complete, false);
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
  const groups = groupScheduledBatches([
    run({ batch_id: "a" }),
    run({ batch_id: "b", status: "running" }),
  ]);
  assert.equal(groups.length, 2);
  assert.equal(groups.find((g) => g.batchId === "a")?.complete, true);
  assert.equal(groups.find((g) => g.batchId === "b")?.complete, false);
});

test("a verification hold is due within one reporting cycle", () => {
  const now = new Date("2026-09-08T06:00:00Z");
  assert.equal(verificationDueAt(now, 7).toISOString(), "2026-09-15T06:00:00.000Z");
  assert.equal(verificationDueAt(now, 3).toISOString(), "2026-09-11T06:00:00.000Z");
  // A nonsensical cadence still produces a deadline rather than an immediate or infinite one.
  assert.equal(verificationDueAt(now, 0).toISOString(), "2026-09-09T06:00:00.000Z");
});
