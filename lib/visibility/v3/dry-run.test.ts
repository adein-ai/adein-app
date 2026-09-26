// Dry-run schedule: every prompt on Days 2-12 (even) after the onboarding scan; normal plans untouched.
process.env.VISIBILITY_V3_ENABLED = "true";

import assert from "node:assert/strict";
import test from "node:test";
import { dayOffset, isDryRunReason, isDryRunScanDay } from "./dry-run.ts";
import { planScheduledBatches } from "./scheduler.ts";
import { makeHarness, seedWorkspace } from "./test-support/pipeline-harness.ts";

const SIX_PROMPTS = ["p one", "p two", "p three", "p four", "p five", "p six"];

function setup(reason: string | null, onboardingDay: string | null) {
  const h = makeHarness({ overrides: { getWorkspacePlan: async () => "standard" } });
  const ws = seedWorkspace(h.db, { prompts: SIX_PROMPTS });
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
    if (due) assert.equal(plans[0].promptJobs.length, SIX_PROMPTS.length, `${day} carries all prompts`);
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

test("a dry-run brand runs at most 20 prompts; a normal Standard workspace keeps its 30", async () => {
  const { loadWorkspacePrompts } = await import("./scheduler.ts");
  const texts = Array.from({ length: 25 }, (_, i) => `distinct prompt number ${i + 1}`);
  const h = makeHarness({ overrides: { getWorkspacePlan: async () => "standard" } });
  const dry = seedWorkspace(h.db, { prompts: texts });
  const normal = seedWorkspace(h.db, { prompts: texts });
  h.db.rows("entitlements").find((r) => r.workspace_id === dry)!.grant_reason = "dry-run brand 04";
  assert.equal((await loadWorkspacePrompts(dry, "standard", h.deps)).length, 20);
  assert.equal((await loadWorkspacePrompts(normal, "standard", h.deps)).length, 25);
});
