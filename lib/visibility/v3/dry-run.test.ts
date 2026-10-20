// Dry-run schedule: every prompt on Days 2-12 (even) after the onboarding scan; normal plans untouched.
process.env.VISIBILITY_V3_ENABLED = "true";

import assert from "node:assert/strict";
import test from "node:test";
import { dayOffset, isDryRunReason, isDryRunScanDay } from "./dry-run.ts";
import { planScheduledBatches } from "./scheduler.ts";
import { makeHarness, seedWorkspace } from "./test-support/pipeline-harness.ts";

const SIX_PROMPTS = ["p one", "p two", "p three", "p four", "p five", "p six"];
const TWENTY_PROMPTS = Array.from({ length: 20 }, (_, i) => `distinct dry run prompt ${i + 1}`);

function setup(reason: string | null, onboardingDay: string | null, prompts: string[] = reason?.startsWith("dry-run") ? TWENTY_PROMPTS : SIX_PROMPTS) {
  const h = makeHarness({ overrides: { getWorkspacePlan: async () => "standard" } });
  const ws = seedWorkspace(h.db, { prompts });
  const ent = h.db.rows("entitlements").find((r) => r.workspace_id === ws)!;
  ent.plan = "standard";
  ent.grant_reason = reason;
  if (onboardingDay) {
    h.db.rows("visibility_runs").push({ id: "onb-1", workspace_id: ws, kind: "onboarding", created_at: `${onboardingDay}T14:30:00.000Z` });
  }
  return { h, ws };
}

async function planFor(h: ReturnType<typeof makeHarness>, ws: string, iso: string) {
  h.clock.now = new Date(iso);
  return (await planScheduledBatches(h.clock.now, h.deps)).filter((p) => p.workspaceId === ws);
}

test("dry-run reason and day helpers", () => {
  assert.equal(isDryRunReason("dry-run brand 01"), true);
  assert.equal(isDryRunReason("Dry-Run 2026-09"), true);
  assert.equal(isDryRunReason("archived Dot & Key pilot, kept as reference (was: dry-run ...)"), false);
  assert.equal(isDryRunReason(null), false);
  assert.equal(dayOffset("2026-09-28", "2026-09-30"), 2);
  assert.equal(dayOffset("2026-09-28", "2026-10-10"), 12);
  assert.deepEqual([0, 1, 2, 3, 4, 12, 13, 14].map(isDryRunScanDay), [false, false, true, false, true, true, false, false]);
});

test("a dry-run brand gets every prompt on even days 2-12 and nothing on the other days", async () => {
  const { h, ws } = setup("dry-run brand 01", "2026-09-28");
  for (const [day, due] of [
    ["2026-09-28", false], ["2026-09-29", false], ["2026-09-30", true], ["2026-10-01", false],
    ["2026-10-02", true], ["2026-10-10", true], ["2026-10-11", false], ["2026-10-12", false],
  ] as const) {
    const plans = await planFor(h, ws, `${day}T06:05:00.000Z`);
    assert.equal(plans.length, due ? 1 : 0, day);
    if (due) assert.equal(plans[0].promptJobs.length, 20, `${day} carries all 20 prompts`);
  }
});

test("a dry-run brand with no onboarding scan yet is not scheduled", async () => {
  const { h, ws } = setup("dry-run brand 02", null);
  assert.equal((await planFor(h, ws, "2026-09-30T06:05:00.000Z")).length, 0);
});

test("a normal workspace keeps its rolling slice, and the archived pilot is not a dry-run brand", async () => {
  for (const reason of [null, "archived Dot & Key pilot, kept as reference (was: dry-run ...)"]) {
    const { h, ws } = setup(reason, "2026-09-28");
    let total = 0;
    for (let d = 0; d < 7; d++) {
      const day = new Date(Date.UTC(2026, 8, 30 + d)).toISOString().slice(0, 10);
      const plans = await planFor(h, ws, `${day}T06:05:00.000Z`);
      assert.ok(plans.every((p) => p.promptJobs.length < SIX_PROMPTS.length), `${reason} ${day} is a slice`);
      total += plans.reduce((n, p) => n + p.promptJobs.length, 0);
    }
    assert.equal(total, SIX_PROMPTS.length, "each prompt once across the 7-day cadence");
  }
});

test("an unreadable grant skips the brand for the tick instead of scheduling a normal slice", async () => {
  const { h, ws } = setup("dry-run brand 03", "2026-09-28");
  const real = h.deps.supabase!;
  h.deps.supabase = {
    ...real,
    from(table: string) {
      if (table !== "entitlements") return real.from(table);
      const q: Record<string, unknown> = {};
      Object.assign(q, { select: () => q, eq: () => q, maybeSingle: async () => ({ data: null, error: { code: "57P01" } }) });
      return q as unknown as ReturnType<typeof real.from>;
    },
  } as typeof real;
  assert.equal((await planFor(h, ws, "2026-09-29T06:05:00.000Z")).length, 0);
});

test("a dry-run brand scans exactly 20 prompts; 19 or 25 are refused, a normal workspace keeps its caps", async () => {
  const { loadWorkspacePrompts } = await import("./scheduler.ts");
  const { DryRunPromptCountError } = await import("./dry-run.ts");
  const texts = (n: number) => Array.from({ length: n }, (_, i) => `distinct prompt number ${i + 1}`);
  const h = makeHarness({ overrides: { getWorkspacePlan: async () => "standard" } });
  const make = (n: number, dryRun: boolean) => {
    const ws = seedWorkspace(h.db, { prompts: texts(n) });
    if (dryRun) h.db.rows("entitlements").find((r) => r.workspace_id === ws)!.grant_reason = "dry-run brand 04";
    return ws;
  };
  assert.equal((await loadWorkspacePrompts(make(20, true), "standard", h.deps)).length, 20);
  for (const n of [19, 25]) {
    await assert.rejects(loadWorkspacePrompts(make(n, true), "standard", h.deps), (err: unknown) => err instanceof DryRunPromptCountError && err.count === n);
  }
  assert.equal((await loadWorkspacePrompts(make(25, false), "standard", h.deps)).length, 25);
});

test("Run Now on a dry-run brand without exactly 20 prompts is refused with the count", async () => {
  const { enqueueOnDemandBatch } = await import("./on-demand.ts");
  const { h, ws } = setup("dry-run brand 05", null, SIX_PROMPTS);
  const result = await enqueueOnDemandBatch({ workspaceId: ws, kind: "onboarding", requestedBy: "u1" }, h.deps);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.reason, "no_prompts");
    assert.match(result.message, /has 6 scannable prompts; it needs exactly 20/);
  }
  assert.equal(h.db.rows("visibility_runs").length, 0);
});

test("the onboarding scan refuses when the grant cannot be read; a normal Run Now read error does not block", async () => {
  const { loadWorkspacePrompts } = await import("./scheduler.ts");
  const { h, ws } = setup("dry-run brand 06", null);
  const real = h.deps.supabase!;
  h.deps.supabase = {
    ...real,
    from(table: string) {
      if (table !== "entitlements") return real.from(table);
      const q: Record<string, unknown> = {};
      Object.assign(q, { select: () => q, eq: () => q, maybeSingle: async () => ({ data: null, error: { code: "57P01" } }) });
      return q as unknown as ReturnType<typeof real.from>;
    },
  } as typeof real;
  await assert.rejects(loadWorkspacePrompts(ws, "standard", h.deps, { strictDryRun: true }), /entitlement unreadable/);
  assert.equal((await loadWorkspacePrompts(ws, "standard", h.deps)).length, 20);
});

test("a manual-only trial is never scheduled, on any day after its onboarding scan", async () => {
  const { h, ws } = setup("dry-run manual-only allowlist trial@example.com", "2026-09-28");
  for (let d = 0; d <= 12; d++) {
    const day = new Date(Date.UTC(2026, 8, 28 + d)).toISOString().slice(0, 10);
    assert.equal((await planFor(h, ws, `${day}T06:05:00.000Z`)).length, 0, `nothing planned on ${day}`);
  }
});

test("a manual-only trial scans 1 to 20 prompts; 0 or 21 are refused", async () => {
  const { loadWorkspacePrompts } = await import("./scheduler.ts");
  const { DryRunPromptCountError, isManualOnlyReason } = await import("./dry-run.ts");
  assert.equal(isManualOnlyReason("dry-run manual-only allowlist a@b.c"), true);
  assert.equal(isManualOnlyReason("dry-run allowlist a@b.c"), false);
  assert.equal(isDryRunReason("dry-run manual-only allowlist a@b.c"), true);
  const texts = (n: number) => Array.from({ length: n }, (_, i) => `distinct prompt number ${i + 1}`);
  const h = makeHarness({ overrides: { getWorkspacePlan: async () => "standard" } });
  const make = (n: number) => {
    const ws = seedWorkspace(h.db, { prompts: texts(n) });
    h.db.rows("entitlements").find((r) => r.workspace_id === ws)!.grant_reason = "dry-run manual-only allowlist t@e.st";
    return ws;
  };
  for (const n of [1, 15, 20]) assert.equal((await loadWorkspacePrompts(make(n), "standard", h.deps)).length, n);
  await assert.rejects(loadWorkspacePrompts(make(21), "standard", h.deps), (err: unknown) => err instanceof DryRunPromptCountError && /between 1 and 20/.test(err.message));
});

test("Run Now on a manual-only trial with 15 prompts is accepted", async () => {
  const { enqueueOnDemandBatch } = await import("./on-demand.ts");
  const fifteen = Array.from({ length: 15 }, (_, i) => `manual trial prompt ${i + 1}`);
  const { h, ws } = setup("dry-run manual-only allowlist t@e.st", null, fifteen);
  const result = await enqueueOnDemandBatch({ workspaceId: ws, kind: "onboarding", requestedBy: "u1" }, h.deps);
  assert.equal(result.ok, true);
});
