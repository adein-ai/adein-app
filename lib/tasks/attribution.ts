import { getTrackedPlatforms } from "@/lib/platforms";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { aggregateVisibility } from "@/lib/visibility/aggregator";
import { SCORE_VERSION_V2 } from "@/lib/visibility/constants";
import { loadVisibilitySamples } from "@/lib/visibility/sample-store";
import type { VisibilitySampleInput } from "@/lib/visibility/types";
import { isV3EnabledForWorkspace } from "@/lib/visibility/v3/config";
import { SCORE_VERSION_V3 } from "@/lib/visibility/v3/constants";
import { loadV3Samples } from "@/lib/visibility/v3/read-model";

// "Visibility Trend Since You Shipped", leading-indicator measurement, never
// causal attribution. Baseline is captured at ship time (7-day window ending
// before shipped_at); day-28 is an interim early signal; day-60 is final.
// Display is percentage points: |change| < 5 pp → "no measurable change".

export const MIN_SAMPLES_PER_PROMPT = 5;
export const COMPLETENESS_LOW_CONFIDENCE = 0.7;
export const NO_CHANGE_THRESHOLD_PP = 5;
export const MINIMUM_PROMPT_WEIGHT = 5;
export const MAX_TECHNICAL_ATTEMPTS = 3;
export const MEASUREMENT_VERSION = "v1";
export const CONTEXT_PROMPT_KEY = "__other_tracked_prompts__";

export const METHODOLOGY_COPY =
  "This compares the 7-day visibility window before shipping with the 7-day window ending 60 days after shipping. It shows movement over time, not proven causation.";
export const NO_CHANGE_COPY =
  "No measurable movement yet. Visibility changed by less than 5 percentage points during the measurement window.";
export const DECLINE_COPY =
  "Visibility declined during this period. Model updates, competitor activity, changing source coverage and the shipped work may all influence the result.";
export const OVERLAP_COPY =
  "Another shipped task affected this prompt during the measurement period.";

export interface PromptSnapshot {
  promptText: string;
  visibilityScore: number | null;
  sampleCount: number;
  expectedSampleCount: number;
  completeness: number;
  /** Pipeline the figure was computed on. Only set on snapshots read back from storage. */
  aggregatorVersion?: string | null;
}

export interface PromptDelta {
  prompt: string;
  before: number;
  after: number;
  deltaPp: number;
  weight: number;
}

export interface TrendResult {
  kind: "interim" | "final" | "recheck";
  beforePct: number;
  afterPct: number;
  aggregatePp: number;
  relativePct: number | null;
  display: "up" | "down" | "no_change";
  confidence: "high" | "low";
  perPrompt: Array<Omit<PromptDelta, "weight">>;
  contextComparison: string | null;
  notes: string[];
  measuredAt: string;
}

// ── Pure measurement math (fixture-tested) ─────────────────────────

/** Weighted pp delta: Σ(delta × weight) / Σ(weight), weight = max(pre, floor). */
export function weightedTrend(
  pairs: Array<{ prompt: string; before: number; after: number }>
): { deltas: PromptDelta[]; beforePct: number; afterPct: number; aggregatePp: number; relativePct: number | null } {
  const deltas: PromptDelta[] = pairs.map((p) => ({
    prompt: p.prompt,
    before: round1(p.before),
    after: round1(p.after),
    deltaPp: round1(p.after - p.before),
    weight: Math.max(p.before, MINIMUM_PROMPT_WEIGHT),
  }));
  const totalWeight = deltas.reduce((sum, d) => sum + d.weight, 0);
  const aggregatePp =
    totalWeight > 0
      ? round1(deltas.reduce((sum, d) => sum + d.deltaPp * d.weight, 0) / totalWeight)
      : 0;
  const beforePct = round1(avg(deltas.map((d) => d.before)));
  const afterPct = round1(avg(deltas.map((d) => d.after)));
  const relativePct = beforePct > 0 ? round1((aggregatePp / beforePct) * 100) : null;
  return { deltas, beforePct, afterPct, aggregatePp, relativePct };
}

export function classifyTrend(aggregatePp: number): "up" | "down" | "no_change" {
  if (Math.abs(aggregatePp) < NO_CHANGE_THRESHOLD_PP) return "no_change";
  return aggregatePp > 0 ? "up" : "down";
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function avg(values: number[]): number {
  return values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
}

function normalizePrompt(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Per-prompt 7-day rolling visibility snapshot, same math as the dashboard. */
export function snapshotFromSamples(
  samples: VisibilitySampleInput[],
  promptText: string,
  windowEnd: Date,
  expectedSampleCount: number
): PromptSnapshot {
  const key = normalizePrompt(promptText);
  const promptSamples = samples.filter((s) => normalizePrompt(s.prompt) === key);
  const windowStart = new Date(windowEnd.getTime() - 7 * 86_400_000);
  const inWindow = promptSamples.filter((s) => {
    const ts = new Date(s.sampledAt).getTime();
    return !Number.isNaN(ts) && ts >= windowStart.getTime() && ts <= windowEnd.getTime();
  });
  const eligible = inWindow.filter((s) => !s.indeterminate);
  const aggregate = aggregateVisibility(inWindow, {
    windowDays: 7,
    now: windowEnd,
    trackedPlatforms: getTrackedPlatforms(),
  });
  return {
    promptText,
    visibilityScore: aggregate.score ?? null,
    sampleCount: eligible.length,
    expectedSampleCount,
    completeness:
      expectedSampleCount > 0
        ? Math.round((eligible.length / expectedSampleCount) * 100) / 100
        : 0,
  };
}

// ── Snapshot persistence ───────────────────────────────────────────

interface TaskLike {
  id: string;
  workspaceId: string;
  affectedPromptsAtShip: string[];
  trackedPlatformsAtShip: string[];
  planAtShip: string | null;
  collectionCadenceAtShip: number | null;
  shippedAt: string | null;
  day28DueAt: string | null;
  day60DueAt: string | null;
}

function expectedCountFor(task: TaskLike): number {
  const cadence = task.collectionCadenceAtShip ?? 1;
  const platforms = Math.max(task.trackedPlatformsAtShip.length, 1);
  return cadence * platforms * 7;
}

/**
 * Which pipeline this workspace is measured on. v3 writes visibility_raw_answers /
 * visibility_analyses; visibility_samples has had no writer since the v3 swap, so a v3 workspace
 * read through the legacy loader always saw zero samples and every shipped task was filed
 * "unmeasurable". The value is also stamped on each snapshot so a baseline can never be silently
 * compared against a different measurement basis.
 */
export function aggregatorVersionFor(workspaceId: string): string {
  const pipeline = isV3EnabledForWorkspace(workspaceId) ? SCORE_VERSION_V3 : SCORE_VERSION_V2;
  // The suffix marks the visibility formula. Baselines taken while the aggregator returned the
  // 0.5/0.3/0.2 composite carry no suffix, so they read as a different basis and are voided
  // instead of being differenced against mention-rate numbers (formula change 2026-09-14).
  return `${pipeline}+${VISIBILITY_FORMULA_BASIS}`;
}

const VISIBILITY_FORMULA_BASIS = "mention_rate";

async function loadWindowSamples(
  workspaceId: string,
  windowEnd: Date,
  now: Date
): Promise<VisibilitySampleInput[]> {
  // Load enough history to cover a 7-day window ending at windowEnd even when
  // the cron runs late; loader always measures back from "now".
  const daysBack = Math.ceil((now.getTime() - windowEnd.getTime()) / 86_400_000) + 8;
  const windowDays = Math.min(Math.max(daysBack, 8), 45);
  if (isV3EnabledForWorkspace(workspaceId)) {
    const supabase = getSupabaseAdmin();
    if (!supabase) return [];
    // Same read model the dashboard uses, so a task's "before/after" is computed from exactly the
    // rows the customer sees on the Visibility page.
    const loaded = await loadV3Samples(workspaceId, windowDays, {
      supabase,
      now: () => now,
    });
    return loaded.samples;
  }
  return loadVisibilitySamples({
    workspaceId,
    windowDays,
    scoreVersion: SCORE_VERSION_V2,
  });
}

async function persistSnapshots(
  taskId: string,
  snapshotType: "pre_ship" | "day_28" | "day_60" | "recheck",
  snapshots: PromptSnapshot[],
  windowEnd: Date,
  planAtSnapshot: string | null,
  aggregatorVersion: string
): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase || snapshots.length === 0) return;
  const windowStart = new Date(windowEnd.getTime() - 7 * 86_400_000);
  await supabase.from("attribution_snapshots").upsert(
    snapshots.map((s) => ({
      task_id: taskId,
      snapshot_type: snapshotType,
      prompt_text: s.promptText,
      visibility_score: s.visibilityScore,
      sample_count: s.sampleCount,
      expected_sample_count: s.expectedSampleCount,
      completeness: s.completeness,
      window_start: windowStart.toISOString(),
      window_end: windowEnd.toISOString(),
      aggregator_version: aggregatorVersion,
      measurement_version: MEASUREMENT_VERSION,
      plan_at_snapshot: planAtSnapshot,
    })),
    { onConflict: "task_id,snapshot_type,prompt_text", ignoreDuplicates: false }
  );
}

async function loadActiveSnapshots(
  taskId: string,
  snapshotType: string
): Promise<PromptSnapshot[]> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return [];
  const { data } = await supabase
    .from("attribution_snapshots")
    .select("prompt_text, visibility_score, sample_count, expected_sample_count, completeness, aggregator_version")
    .eq("task_id", taskId)
    .eq("snapshot_type", snapshotType)
    .is("invalidated_at", null);
  return (data ?? []).map((row) => ({
    promptText: String(row.prompt_text),
    visibilityScore:
      row.visibility_score === null ? null : Number(row.visibility_score),
    sampleCount: Number(row.sample_count ?? 0),
    expectedSampleCount: Number(row.expected_sample_count ?? 0),
    completeness: Number(row.completeness ?? 0),
    aggregatorVersion:
      row.aggregator_version === null || row.aggregator_version === undefined
        ? null
        : String(row.aggregator_version),
  }));
}

/**
 * True when the baseline was computed on a different pipeline than the one measuring now. Two
 * pipelines do not produce the same number for the same week, so differencing across the swap
 * would invent movement that never happened. Snapshots written before this field existed carry
 * null and are treated as "same pipeline" rather than voided.
 */
function baselinePipelineMismatch(
  snapshots: PromptSnapshot[],
  currentVersion: string
): boolean {
  return snapshots.some(
    (s) => typeof s.aggregatorVersion === "string" && s.aggregatorVersion !== currentVersion
  );
}

/**
 * Capture the pre-ship baseline at ship time (7-day window ending at
 * shipped_at). ≥5 valid samples required per prompt; also snapshots the
 * "other tracked prompts" context aggregate for the final comparison.
 */
export async function captureBaseline(task: TaskLike, now: Date): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;
  try {
    const prompts = task.affectedPromptsAtShip;
    if (prompts.length === 0) {
      await supabase
        .from("tasks")
        .update({
          measurement_status: "unmeasurable",
          measurement_reason: "baseline_missing",
          attribution_note: "This recommendation has no affected prompts to measure.",
        })
        .eq("id", task.id);
      return;
    }

    const samples = await loadWindowSamples(task.workspaceId, now, now);
    const expected = expectedCountFor(task);
    const snapshots = prompts.map((p) => snapshotFromSamples(samples, p, now, expected));

    const insufficient = snapshots.filter(
      (s) => s.sampleCount < MIN_SAMPLES_PER_PROMPT || s.visibilityScore === null
    );
    if (insufficient.length === snapshots.length) {
      await supabase
        .from("tasks")
        .update({
          measurement_status: "unmeasurable",
          measurement_reason: "baseline_missing",
          attribution_note:
            "Not enough recent samples existed when this task shipped, so a fair baseline could not be captured.",
        })
        .eq("id", task.id);
      return;
    }

    // Context baseline: everything except the affected prompts.
    const affectedKeys = new Set(prompts.map(normalizePrompt));
    const otherSamples = samples.filter((s) => !affectedKeys.has(normalizePrompt(s.prompt)));
    const contextAggregate = aggregateVisibility(otherSamples, {
      windowDays: 7,
      now,
      trackedPlatforms: getTrackedPlatforms(),
    });
    const contextSnapshot: PromptSnapshot = {
      promptText: CONTEXT_PROMPT_KEY,
      visibilityScore: contextAggregate.score ?? null,
      sampleCount: otherSamples.filter((s) => !s.indeterminate).length,
      expectedSampleCount: 0,
      completeness: 1,
    };

    const usable = snapshots.filter(
      (s) => s.sampleCount >= MIN_SAMPLES_PER_PROMPT && s.visibilityScore !== null
    );
    await persistSnapshots(
      task.id,
      "pre_ship",
      [...usable, contextSnapshot],
      now,
      task.planAtShip,
      aggregatorVersionFor(task.workspaceId)
    );

    const notes: string[] = [];
    if (insufficient.length > 0) {
      notes.push(
        `${insufficient.length} of ${snapshots.length} affected prompts lacked enough samples at ship time and were excluded from measurement.`
      );
    }
    await supabase
      .from("tasks")
      .update({
        measurement_status: "waiting_day_28",
        measurement_reason: null,
        attribution_note: notes.length > 0 ? notes.join(" ") : null,
      })
      .eq("id", task.id);
  } catch {
    // best-effort, pre-migration or storage failure never blocks shipping
  }
}

// ── Cron measurement ───────────────────────────────────────────────

interface DbTaskRow {
  id: string;
  workspace_id: string;
  task_status: string;
  measurement_status: string;
  affected_prompts_at_ship: string[] | null;
  tracked_platforms_at_ship: string[] | null;
  plan_at_ship: string | null;
  collection_cadence_at_ship: number | null;
  shipped_at: string | null;
  day_28_due_at: string | null;
  day_60_due_at: string | null;
  technical_attempts: number | null;
  overlap_status: string | null;
  result: Record<string, unknown> | null;
}

function toTaskLike(row: DbTaskRow): TaskLike {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    affectedPromptsAtShip: (row.affected_prompts_at_ship ?? []).map(String),
    trackedPlatformsAtShip: (row.tracked_platforms_at_ship ?? []).map(String),
    planAtShip: row.plan_at_ship,
    collectionCadenceAtShip: row.collection_cadence_at_ship,
    shippedAt: row.shipped_at,
    day28DueAt: row.day_28_due_at,
    day60DueAt: row.day_60_due_at,
  };
}

/**
 * Measure all due tasks (day-28 interim + day-60 final). Atomic per-task
 * claim prevents duplicate snapshots when crons overlap. Technical failures
 * retry (max 3); missing data classifies without consuming attempts.
 */
export async function measureDueTasks(
  now: Date = new Date(),
  runnerId = `cron-${now.getTime()}`
): Promise<{ measured: number; failed: number }> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { measured: 0, failed: 0 };
  let measured = 0;
  let failed = 0;
  try {
    const nowIso = now.toISOString();
    const { data: due, error } = await supabase
      .from("tasks")
      .select(
        "id, workspace_id, task_status, measurement_status, affected_prompts_at_ship, tracked_platforms_at_ship, plan_at_ship, collection_cadence_at_ship, shipped_at, day_28_due_at, day_60_due_at, technical_attempts, overlap_status, result"
      )
      .eq("task_status", "shipped")
      .or(
        `and(measurement_status.eq.waiting_day_28,day_28_due_at.lte.${nowIso}),and(measurement_status.eq.early_signal_ready,day_60_due_at.lte.${nowIso})`
      );
    if (error || !due) return { measured, failed };

    for (const row of due as unknown as DbTaskRow[]) {
      // Atomic claim: only one runner may measure a task at a time.
      const { data: claimed } = await supabase
        .from("tasks")
        .update({
          measurement_locked_at: nowIso,
          measurement_locked_by: runnerId,
          last_measure_attempt_at: nowIso,
        })
        .eq("id", row.id)
        .is("measurement_locked_at", null)
        .select("id")
        .maybeSingle();
      if (!claimed) continue;

      const phase = row.measurement_status === "waiting_day_28" ? "day_28" : "day_60";
      try {
        await measureTask(row, phase, now);
        measured++;
      } catch (err) {
        failed++;
        const attempts = (row.technical_attempts ?? 0) + 1;
        const message = err instanceof Error ? err.message : "measurement failed";
        const terminal = attempts >= MAX_TECHNICAL_ATTEMPTS;
        await supabase
          .from("tasks")
          .update({
            technical_attempts: attempts,
            last_measure_error: message,
            ...(terminal
              ? {
                  measurement_status: "unmeasurable",
                  measurement_reason: "technical_failure",
                  attribution_note:
                    "Measurement failed repeatedly for technical reasons. Our team has been notified.",
                }
              : {}),
          })
          .eq("id", row.id);
        await supabase.from("task_events").insert({
          task_id: row.id,
          event_type: "measurement_failed",
          previous_status: row.measurement_status,
          new_status: terminal ? "unmeasurable" : row.measurement_status,
          metadata: { error: message, attempts },
        });
      } finally {
        await supabase
          .from("tasks")
          .update({ measurement_locked_at: null, measurement_locked_by: null })
          .eq("id", row.id);
      }
    }
  } catch {
    // tables missing pre-migration, silently skip
  }
  return { measured, failed };
}

async function measureTask(
  row: DbTaskRow,
  phase: "day_28" | "day_60",
  now: Date
): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;
  const task = toTaskLike(row);
  const dueAt = phase === "day_28" ? task.day28DueAt : task.day60DueAt;
  const windowEnd = dueAt ? new Date(dueAt) : now;

  const aggregatorVersion = aggregatorVersionFor(task.workspaceId);
  const pre = await loadActiveSnapshots(task.id, "pre_ship");
  const prePrompts = pre.filter((s) => s.promptText !== CONTEXT_PROMPT_KEY);
  const preContext = pre.find((s) => s.promptText === CONTEXT_PROMPT_KEY) ?? null;
  if (baselinePipelineMismatch(prePrompts, aggregatorVersion)) {
    // The baseline was measured on the other pipeline. Showing a delta across that boundary would
    // report a measurement change as a visibility change, so we report nothing instead.
    await supabase
      .from("tasks")
      .update({
        measurement_status: "unmeasurable",
        measurement_reason: "baseline_missing",
        attribution_note:
          "The measurement pipeline changed after this task shipped, so the pre-ship baseline is not comparable to today's numbers.",
      })
      .eq("id", row.id);
    return;
  }
  if (prePrompts.length === 0) {
    await supabase
      .from("tasks")
      .update({
        measurement_status: "unmeasurable",
        measurement_reason: "baseline_missing",
        attribution_note: "The pre-ship baseline is missing, so movement cannot be compared.",
      })
      .eq("id", row.id);
    return;
  }

  // Prompt-removal rule: historical samples stay usable, continue when the
  // required post-window samples exist; unmeasurable only when they don't.
  const samples = await loadWindowSamples(task.workspaceId, windowEnd, now);
  const expected = expectedCountFor(task);
  const post = prePrompts.map((p) =>
    snapshotFromSamples(samples, p.promptText, windowEnd, expected)
  );

  const pairs: Array<{ prompt: string; before: number; after: number; completeness: number }> = [];
  let missingPost = 0;
  for (const preSnap of prePrompts) {
    const postSnap = post.find((s) => s.promptText === preSnap.promptText);
    if (
      !postSnap ||
      postSnap.sampleCount < MIN_SAMPLES_PER_PROMPT ||
      postSnap.visibilityScore === null ||
      preSnap.visibilityScore === null
    ) {
      missingPost++;
      continue;
    }
    pairs.push({
      prompt: preSnap.promptText,
      before: preSnap.visibilityScore,
      after: postSnap.visibilityScore,
      completeness: Math.min(preSnap.completeness, postSnap.completeness),
    });
  }

  if (pairs.length === 0) {
    await supabase
      .from("tasks")
      .update({
        measurement_status: "unmeasurable",
        measurement_reason: "post_samples_missing",
        attribution_note:
          "Not enough samples were collected during the measurement window to compare against the baseline.",
      })
      .eq("id", row.id);
    return;
  }

  await persistSnapshots(
    task.id,
    phase,
    post.filter((s) => s.visibilityScore !== null),
    windowEnd,
    task.planAtShip,
    aggregatorVersion
  );

  // Overlap detection vs other shipped tasks touching the same prompts.
  const overlap = await detectOverlap(row, now);

  const trend = weightedTrend(pairs);
  const display = classifyTrend(trend.aggregatePp);
  const lowCompleteness = pairs.some((p) => p.completeness < COMPLETENESS_LOW_CONFIDENCE);
  const lowConfidence = lowCompleteness || overlap === "partial_overlap";

  const notes: string[] = [];
  if (missingPost > 0) {
    notes.push(`${missingPost} affected prompt(s) lacked enough post-window samples and were excluded.`);
  }
  if (lowCompleteness) notes.push("Sampling completeness fell below 70% during the window.");
  if (overlap === "partial_overlap") notes.push(OVERLAP_COPY);
  if (display === "down") notes.push(DECLINE_COPY);
  if (display === "no_change") notes.push(NO_CHANGE_COPY);

  // Context comparison, relative movement only, never causation.
  let contextComparison: string | null = null;
  if (preContext?.visibilityScore !== null && preContext !== null) {
    const affectedKeys = new Set(prePrompts.map((p) => normalizePrompt(p.promptText)));
    const otherSamples = samples.filter((s) => !affectedKeys.has(normalizePrompt(s.prompt)));
    const otherNow = aggregateVisibility(otherSamples, {
      windowDays: 7,
      now: windowEnd,
      trackedPlatforms: getTrackedPlatforms(),
    });
    if (otherNow.score !== null && otherNow.score !== undefined) {
      const otherDelta = Math.round((otherNow.score - preContext.visibilityScore) * 10) / 10;
      const gap = Math.round((trend.aggregatePp - otherDelta) * 10) / 10;
      if (Math.abs(gap) >= 1) {
        contextComparison = `Affected prompts ${gap > 0 ? "improved" : "moved"} ${Math.abs(gap)} points ${gap > 0 ? "more" : "less"} than other tracked prompts during the same period.`;
      }
    }
  }

  const result: TrendResult = {
    kind: phase === "day_28" ? "interim" : "final",
    beforePct: trend.beforePct,
    afterPct: trend.afterPct,
    aggregatePp: trend.aggregatePp,
    relativePct: trend.relativePct,
    display,
    confidence: lowConfidence ? "low" : "high",
    perPrompt: trend.deltas.map(({ prompt, before, after, deltaPp }) => ({
      prompt,
      before,
      after,
      deltaPp,
    })),
    contextComparison: phase === "day_60" ? contextComparison : null,
    notes,
    measuredAt: now.toISOString(),
  };

  const updates: Record<string, unknown> = { overlap_status: overlap };
  if (phase === "day_28") {
    // Early signal only, explicitly non-final.
    updates.measurement_status = "early_signal_ready";
    updates.result = { ...row.result, interim: result };
  } else {
    updates.measurement_status = lowConfidence ? "low_confidence" : "measured";
    updates.measured_at = now.toISOString();
    updates.result = { ...(row.result ?? {}), ...result, kind: "final", interim: (row.result as { interim?: unknown } | null)?.interim ?? null };
    if (overlap === "partial_overlap") updates.measurement_reason = "overlapping_task";
  }
  await supabase.from("tasks").update(updates).eq("id", row.id);
  await supabase.from("task_events").insert({
    task_id: row.id,
    event_type: phase === "day_28" ? "early_signal_measured" : "final_measured",
    previous_status: row.measurement_status,
    new_status: String(updates.measurement_status),
    metadata: { aggregatePp: trend.aggregatePp, display, confidence: result.confidence },
  });
}

/**
 * Overlap: another task shipped for a shared prompt before this task's day-28
 * → this task is superseded; between day-28 and day-60 → partial_overlap
 * (final result kept but low-confidence).
 */
async function detectOverlap(
  row: DbTaskRow,
  now: Date
): Promise<"none" | "partial_overlap" | "superseded"> {
  const supabase = getSupabaseAdmin();
  if (!supabase || !row.shipped_at) return "none";
  const { data: others } = await supabase
    .from("tasks")
    .select("id, shipped_at, affected_prompts_at_ship")
    .eq("workspace_id", row.workspace_id)
    .eq("task_status", "shipped")
    .neq("id", row.id)
    .gt("shipped_at", row.shipped_at);
  if (!others || others.length === 0) return "none";

  const myPrompts = new Set((row.affected_prompts_at_ship ?? []).map(normalizePrompt));
  const day28 = row.day_28_due_at ? new Date(row.day_28_due_at).getTime() : Infinity;
  let overlap: "none" | "partial_overlap" | "superseded" = "none";
  for (const other of others) {
    const shared = ((other.affected_prompts_at_ship as string[] | null) ?? []).some((p) =>
      myPrompts.has(normalizePrompt(String(p)))
    );
    if (!shared) continue;
    const otherShipped = new Date(String(other.shipped_at)).getTime();
    if (otherShipped < day28) return "superseded";
    overlap = "partial_overlap";
  }
  return overlap;
}

/**
 * Manual "Recheck Trend", low-confidence results only, requires new samples
 * since the last measurement and a 7-day cooldown. Produces a supplemental
 * result; never overwrites the day-28/60 measurements.
 */
export async function recheckTrend(
  workspaceId: string,
  taskId: string,
  now: Date = new Date()
): Promise<{ ok: boolean; error?: string }> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { ok: false, error: "Storage unavailable" };
  const { data: row } = await supabase
    .from("tasks")
    .select(
      "id, workspace_id, task_status, measurement_status, affected_prompts_at_ship, tracked_platforms_at_ship, plan_at_ship, collection_cadence_at_ship, shipped_at, day_28_due_at, day_60_due_at, technical_attempts, overlap_status, result, measured_at, recheck_at"
    )
    .eq("workspace_id", workspaceId)
    .eq("id", taskId)
    .maybeSingle();
  if (!row) return { ok: false, error: "Task not found" };
  if (row.measurement_status !== "low_confidence") {
    return { ok: false, error: "Recheck is available for low-confidence results only" };
  }
  const lastCheck = row.recheck_at ?? row.measured_at;
  if (lastCheck && now.getTime() - new Date(String(lastCheck)).getTime() < 7 * 86_400_000) {
    return { ok: false, error: "Recheck available once per 7 days" };
  }

  const task = toTaskLike(row as unknown as DbTaskRow);
  const pre = (await loadActiveSnapshots(taskId, "pre_ship")).filter(
    (s) => s.promptText !== CONTEXT_PROMPT_KEY
  );
  if (pre.length === 0) return { ok: false, error: "Baseline missing" };
  if (baselinePipelineMismatch(pre, aggregatorVersionFor(workspaceId))) {
    return {
      ok: false,
      error:
        "The measurement pipeline changed after this task shipped, so the baseline is not comparable",
    };
  }

  const samples = await loadWindowSamples(workspaceId, now, now);
  if (samples.length === 0) return { ok: false, error: "No new samples yet" };
  const expected = expectedCountFor(task);
  const pairs: Array<{ prompt: string; before: number; after: number }> = [];
  for (const preSnap of pre) {
    const postSnap = snapshotFromSamples(samples, preSnap.promptText, now, expected);
    if (
      postSnap.sampleCount >= MIN_SAMPLES_PER_PROMPT &&
      postSnap.visibilityScore !== null &&
      preSnap.visibilityScore !== null
    ) {
      pairs.push({
        prompt: preSnap.promptText,
        before: preSnap.visibilityScore,
        after: postSnap.visibilityScore,
      });
    }
  }
  if (pairs.length === 0) return { ok: false, error: "No new samples yet" };

  const trend = weightedTrend(pairs);
  const supplemental: TrendResult = {
    kind: "recheck",
    beforePct: trend.beforePct,
    afterPct: trend.afterPct,
    aggregatePp: trend.aggregatePp,
    relativePct: trend.relativePct,
    display: classifyTrend(trend.aggregatePp),
    confidence: "low",
    perPrompt: trend.deltas.map(({ prompt, before, after, deltaPp }) => ({
      prompt,
      before,
      after,
      deltaPp,
    })),
    contextComparison: null,
    notes: ["Supplemental recheck, the day-28 and day-60 measurements are unchanged."],
    measuredAt: now.toISOString(),
  };
  await supabase
    .from("tasks")
    .update({ supplemental_result: supplemental, recheck_at: now.toISOString() })
    .eq("id", taskId);
  return { ok: true };
}
