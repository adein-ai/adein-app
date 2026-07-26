/**
 * Tasks + Visibility Trend — fixture suite (Workflow_and_Visibility_Trend PRD).
 * Covers: dual-status transition matrix, 24h un-ship boundary, derived fields,
 * due dates, summaries, weighted pp trend math, threshold + weight floor,
 * per-prompt snapshot math.
 */
import {
  canTransition,
  deriveTaskFields,
  measurementDueDates,
  summarizeTasks,
  withinUnshipWindow,
  type TaskRow,
  type TaskStatus,
} from "@/lib/tasks/store";
import {
  classifyTrend,
  snapshotFromSamples,
  weightedTrend,
} from "@/lib/tasks/attribution";
import type { VisibilitySampleInput } from "@/lib/visibility/types";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, detail = "") {
  if (cond) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name} ${detail}`); }
}

const NOW = new Date("2026-07-19T12:00:00Z");
function taskWith(over: Partial<TaskRow>): TaskRow {
  return {
    id: "t1", workspaceId: "ws1", opportunityId: "o1", recType: "schema_fix", origin: null,
    title: "Add schema", taskStatus: "pending", measurementStatus: "not_started",
    affectedPromptsAtShip: [], trackedPlatformsAtShip: [], planAtShip: null,
    collectionCadenceAtShip: null, localeAtShip: null, opportunitySnapshot: {},
    impactAtCreation: 80, suggestedOwner: "Engineering", deadlineAt: null,
    notes: "", overlapStatus: "none", measurementReason: null, attributionNote: null,
    result: null, supplementalResult: null, recheckAt: null,
    createdAt: NOW.toISOString(), startedAt: null, shippedAt: null, measuredAt: null,
    archivedAt: null, lastUserActivityAt: NOW.toISOString(), staleAt: null,
    expiresAt: null, day28DueAt: null, day60DueAt: null, technicalAttempts: 0,
    ...over,
  };
}

// ── 1. Transition matrix ───────────────────────────────────────────
console.log("1. Dual-status transition matrix");
{
  const cases: Array<[TaskStatus, string, boolean]> = [
    ["pending", "start", true],
    ["pending", "ship", true],       // Fixed → shipped direct path
    ["pending", "unship", false],
    ["pending", "archive", true],
    ["in_progress", "start", false],
    ["in_progress", "ship", true],
    ["in_progress", "archive", true],
    ["shipped", "start", false],
    ["shipped", "ship", false],
    ["archived", "start", false],
    ["archived", "ship", false],
    ["archived", "archive", false],  // archived immutable
    ["archived", "unship", false],
  ];
  for (const [status, action, expected] of cases) {
    const shippedAt = status === "shipped" ? NOW.toISOString() : null;
    const res = canTransition(taskWith({ taskStatus: status, shippedAt }),
      action as "start" | "ship" | "unship" | "archive", NOW);
    check(`${status} → ${action} ${expected ? "allowed" : "rejected"}`, res.ok === expected, res.error ?? "");
  }
}

// ── 2. 24h un-ship boundary ────────────────────────────────────────
console.log("2. Un-ship window — 23:59 vs 24:01");
{
  const at2359 = new Date(NOW.getTime() - (23 * 60 + 59) * 60000).toISOString();
  const at2401 = new Date(NOW.getTime() - (24 * 60 + 1) * 60000).toISOString();
  check("23h59m since ship → allowed", withinUnshipWindow(at2359, NOW));
  check("24h01m since ship → rejected", !withinUnshipWindow(at2401, NOW));
  const ok = canTransition(taskWith({ taskStatus: "shipped", shippedAt: at2359 }), "unship", NOW);
  const late = canTransition(taskWith({ taskStatus: "shipped", shippedAt: at2401 }), "unship", NOW);
  check("transition honors window", ok.ok && !late.ok && late.error === "Un-ship window is 24 hours");
}

// ── 3. Derived fields ──────────────────────────────────────────────
console.log("3. Derived fields (canUnship, unshipExpiresAt, expiryState)");
{
  const shipped = taskWith({ taskStatus: "shipped", shippedAt: NOW.toISOString() });
  const d = deriveTaskFields(shipped, new Date(NOW.getTime() + 3600_000));
  check("canUnship true at +1h", d.canUnship);
  check("unshipExpiresAt = ship+24h",
    d.unshipExpiresAt === new Date(NOW.getTime() + 24 * 3600_000).toISOString());
  const old = taskWith({ lastUserActivityAt: new Date(NOW.getTime() - 85 * 86400_000).toISOString() });
  check("85d inactive pending → expiring_soon", deriveTaskFields(old, NOW).expiryState === "expiring_soon");
  const stale = taskWith({ lastUserActivityAt: new Date(NOW.getTime() - 91 * 86400_000).toISOString() });
  check("91d inactive → stale", deriveTaskFields(stale, NOW).expiryState === "stale");
  const shippedOld = taskWith({
    taskStatus: "shipped",
    shippedAt: new Date(NOW.getTime() - 91 * 86400_000).toISOString(),
    lastUserActivityAt: new Date(NOW.getTime() - 91 * 86400_000).toISOString(),
  });
  check("shipped task exempt from inactivity expiry",
    deriveTaskFields(shippedOld, NOW).expiryState === "ok");
}

// ── 4. Due dates frozen from shipped_at ────────────────────────────
console.log("4. Measurement due dates");
{
  const due = measurementDueDates(NOW);
  check("day28 = ship+28d", due.day28DueAt === new Date(NOW.getTime() + 28 * 86400_000).toISOString());
  check("day60 = ship+60d", due.day60DueAt === new Date(NOW.getTime() + 60 * 86400_000).toISOString());
}

// ── 5. Weighted pp trend — deep-dive worked example (in pp terms) ──
console.log("5. Weighted pp delta math");
{
  // Worked example prompts: pre 42.5/58.2/51.8 → post 58.9/61.4/47.2
  const t = weightedTrend([
    { prompt: "p1", before: 42.5, after: 58.9 },
    { prompt: "p2", before: 58.2, after: 61.4 },
    { prompt: "p3", before: 51.8, after: 47.2 },
  ]);
  // deltas: +16.4, +3.2, -4.6; weights = pre values (all > floor)
  // aggregate = (16.4*42.5 + 3.2*58.2 - 4.6*51.8) / 152.5 = 4.2 pp
  check("aggregate +4.2 pp", t.aggregatePp === 4.2, `got ${t.aggregatePp}`);
  check("before avg 50.8", t.beforePct === 50.8, `got ${t.beforePct}`);
  check("after avg 55.8", t.afterPct === 55.8, `got ${t.afterPct}`);
  check("relative +8.3%", t.relativePct === 8.3, `got ${t.relativePct}`);
  check("per-prompt deltas exact",
    t.deltas[0].deltaPp === 16.4 && t.deltas[1].deltaPp === 3.2 && t.deltas[2].deltaPp === -4.6);
  check("negative prompt visible in breakdown", t.deltas.some((d) => d.deltaPp < 0));
  // < 5 pp → no measurable change (PRD threshold on ABSOLUTE pp movement)
  check("4.2 pp classifies no_change", classifyTrend(t.aggregatePp) === "no_change");
}

// ── 6. Threshold boundaries + weight floor ─────────────────────────
console.log("6. Threshold + weight floor");
{
  check("+4.9 pp → no_change", classifyTrend(4.9) === "no_change");
  check("+5.0 pp → up", classifyTrend(5) === "up");
  check("-5.0 pp → down", classifyTrend(-5) === "down");
  // Zero-baseline prompt stays meaningful via max(pre, 5) floor
  const t = weightedTrend([
    { prompt: "zero", before: 0, after: 20 },
    { prompt: "big", before: 50, after: 50 },
  ]);
  check("zero-pre prompt weight = 5 (floor)", t.deltas[0].weight === 5);
  // aggregate = (20*5 + 0*50) / 55 = 1.8
  check("floored aggregate 1.8 pp", t.aggregatePp === 1.8, `got ${t.aggregatePp}`);
  const up = weightedTrend([
    { prompt: "a", before: 30, after: 42 },
    { prompt: "b", before: 60, after: 66 },
  ]);
  // (12*30 + 6*60)/90 = 8 pp → up, relative = 8/45 = 17.8%
  check("clear up: +8 pp, up", up.aggregatePp === 8 && classifyTrend(8) === "up");
}

// ── 7. Snapshot math (7-day window, min samples, completeness) ─────
console.log("7. Per-prompt snapshot from samples");
{
  const mk = (daysAgo: number, mentioned: boolean, prompt = "best gentle face wash"): VisibilitySampleInput =>
    ({
      prompt, topic: "Cleansers", platform: "chatgpt",
      sampledAt: new Date(NOW.getTime() - daysAgo * 86400_000).toISOString(),
      brandMentioned: mentioned, position: mentioned ? 1 : null,
      indeterminate: false, citedUrls: [], competitorNames: [],
    }) as VisibilitySampleInput;
  const samples = [
    mk(1, true), mk(2, true), mk(3, false), mk(4, true), mk(5, false), mk(6, true),
    mk(9, true),                 // outside 7d window
    mk(1, true, "other prompt"), // different prompt
  ];
  const snap = snapshotFromSamples(samples, "Best Gentle  Face Wash", NOW, 7);
  check("prompt matching is case/space-insensitive, window-filtered", snap.sampleCount === 6, `got ${snap.sampleCount}`);
  check("completeness 6/7 ≈ 0.86", snap.completeness === 0.86, `got ${snap.completeness}`);
  check("visibility score computed", snap.visibilityScore !== null && snap.visibilityScore > 0);
}

// ── 8. Summaries ───────────────────────────────────────────────────
console.log("8. Task + measurement summaries");
{
  const tasks: TaskRow[] = [
    taskWith({ id: "a", taskStatus: "pending" }),
    taskWith({ id: "b", taskStatus: "in_progress" }),
    taskWith({ id: "c", taskStatus: "shipped", measurementStatus: "waiting_day_28", shippedAt: NOW.toISOString() }),
    taskWith({ id: "d", taskStatus: "shipped", measurementStatus: "measured",
      result: { kind: "final", display: "up", aggregatePp: 8 } as Record<string, unknown> }),
    taskWith({ id: "e", taskStatus: "shipped", measurementStatus: "measured",
      result: { kind: "final", display: "no_change", aggregatePp: 1 } as Record<string, unknown> }),
    taskWith({ id: "f", taskStatus: "shipped", measurementStatus: "low_confidence",
      result: { kind: "final", display: "down", aggregatePp: -7 } as Record<string, unknown> }),
  ];
  const s = summarizeTasks(tasks, NOW);
  check("pending 1 / inProgress 1", s.tasks.pending === 1 && s.tasks.inProgress === 1);
  check("waitingMeasurement 1", s.tasks.waitingMeasurement === 1, `got ${s.tasks.waitingMeasurement}`);
  check("measured 3 (incl. low-confidence)", s.tasks.measured === 3, `got ${s.tasks.measured}`);
  check("measurement summary 1 up / 1 no-change / 1 low-conf",
    s.measurements.trendingUp === 1 && s.measurements.noMeasurableChange === 1 &&
    s.measurements.lowConfidence === 1 && s.measurements.trendingDown === 0,
    JSON.stringify(s.measurements));
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
