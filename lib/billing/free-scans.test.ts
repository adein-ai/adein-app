import assert from "node:assert/strict";
import { test } from "node:test";
import { freeScanRefusal, isOnFreeTrial, summarizeFreeScans } from "./free-scans";

const DAY0 = "2026-12-01T10:00:00.000Z";
const DAY7 = "2026-12-08T10:00:00.000Z";
const none = { completed: false, inFlight: false, attempts: 0 };
const recheck = (over: Partial<{ completed: boolean; inFlight: boolean; attempts: number }> = {}, firstScanAt: string | null = DAY0) => ({
  ...none,
  ...over,
  firstScanAt,
  availableAt: firstScanAt ? DAY7 : null,
});

test("a brand-new workspace may run its first free scan; the re-check waits", () => {
  const s = summarizeFreeScans(true, none, recheck({}, null), new Date(DAY0));
  assert.equal(s.next, "first");
  assert.equal(s.first.state, "available");
  assert.equal(s.recheck.state, "waiting");
  assert.equal(s.recheck.availableAt, null);
  assert.equal(s.used, 0);
  assert.equal(s.total, 2);
});

test("first scan running: nothing else may start", () => {
  const s = summarizeFreeScans(true, { ...none, inFlight: true, attempts: 1 }, recheck(), new Date(DAY0));
  assert.equal(s.first.state, "running");
  assert.equal(s.next, null);
});

test("first scan done, before day 7: the re-check waits and says when", () => {
  const s = summarizeFreeScans(true, { ...none, completed: true, attempts: 1 }, recheck(), new Date("2026-12-08T09:59:59.000Z"));
  assert.equal(s.recheck.state, "waiting");
  assert.equal(s.next, null);
  assert.equal(s.used, 1);
  assert.match(freeScanRefusal(s), /opens on 8 Dec 2026 at 10:00 UTC/);
});

test("day 7 exactly: the re-check opens", () => {
  const s = summarizeFreeScans(true, { ...none, completed: true, attempts: 1 }, recheck(), new Date(DAY7));
  assert.equal(s.recheck.state, "available");
  assert.equal(s.next, "recheck");
});

test("first scan failed every attempt: the re-check still opens on day 7", () => {
  const s = summarizeFreeScans(true, { ...none, attempts: 3 }, recheck(), new Date(DAY7));
  assert.equal(s.first.state, "exhausted");
  assert.equal(s.next, "recheck");
  assert.equal(s.used, 0);
});

test("both free scans delivered: nothing is free any more", () => {
  const s = summarizeFreeScans(
    true,
    { ...none, completed: true, attempts: 1 },
    recheck({ completed: true, attempts: 1 }),
    new Date("2026-12-20T00:00:00.000Z")
  );
  assert.equal(s.used, 2);
  assert.equal(s.next, null);
  assert.match(freeScanRefusal(s), /used both free scans/);
});

test("a failed re-check is retryable until the attempt cap", () => {
  const later = new Date("2026-12-09T00:00:00.000Z");
  const first = { ...none, completed: true, attempts: 1 };
  assert.equal(summarizeFreeScans(true, first, recheck({ attempts: 2 }), later).next, "recheck");
  assert.equal(summarizeFreeScans(true, first, recheck({ attempts: 3 }), later).recheck.state, "exhausted");
});

test("paid workspaces are never offered a free scan", () => {
  const s = summarizeFreeScans(false, none, recheck({}, null), new Date(DAY0));
  assert.equal(s.eligible, false);
  assert.equal(s.next, null);
});

test("only a workspace with no entitlement history is on the free trial", () => {
  const base = { active: false, isDryRun: false, enforcementAvailable: true, source: "none" as const };
  assert.equal(isOnFreeTrial(base), true);
  assert.equal(isOnFreeTrial({ ...base, active: true }), false);
  assert.equal(isOnFreeTrial({ ...base, isDryRun: true }), false);
  assert.equal(isOnFreeTrial({ ...base, enforcementAvailable: false }), false);
  assert.equal(isOnFreeTrial({ ...base, source: "stripe", everPaid: true }), false);
  assert.equal(isOnFreeTrial({ ...base, source: "razorpay", everPaid: true }), false);
  // An abandoned checkout leaves a provider row with no payment: still on the trial.
  assert.equal(isOnFreeTrial({ ...base, source: "stripe", everPaid: false }), true);
  assert.equal(isOnFreeTrial({ ...base, source: "razorpay", everPaid: false }), true);
  // Unknown history (older caller without the flag) is not treated as a trial.
  assert.equal(isOnFreeTrial({ ...base, source: "stripe" }), false);
  assert.equal(isOnFreeTrial({ ...base, source: "manual" }), false);
});
