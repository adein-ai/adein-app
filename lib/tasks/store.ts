import type { OpportunityRow } from "@/lib/opportunities/store";
import { getWorkspacePlan } from "@/lib/plan";
import { getTrackedPlatforms } from "@/lib/platforms";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { captureBaseline } from "./attribution";

// Dual status model (Workflow_and_Visibility_Trend_PRD_Update): task execution
// and measurement are independent. A shipped task stays shipped even when the
// later result is low-confidence or unmeasurable. Scope, baseline and the
// day-28/60 due dates are frozen at ship time and never move afterwards.

export type TaskStatus = "pending" | "in_progress" | "shipped" | "archived";
export type MeasurementStatus =
  | "not_started"
  | "baseline_ready"
  | "waiting_day_28"
  | "early_signal_ready"
  | "waiting_day_60"
  | "measured"
  | "low_confidence"
  | "unmeasurable";
export type TaskAction = "start" | "ship" | "unship" | "archive";
export type OverlapStatus = "none" | "partial_overlap" | "superseded";

export const UNSHIP_WINDOW_HOURS = 24;
export const DEFAULT_DEADLINE_DAYS = 30;
export const EXPIRY_WARN_DAYS = 83;
export const STALE_DAYS = 90;
export const ARCHIVE_DAYS = 97;
export const RETENTION_EXTENSION_DAYS = 30;
export const DAY_28 = 28;
export const DAY_60 = 60;

export interface TaskRow {
  id: string;
  workspaceId: string;
  opportunityId: string | null;
  recType: string;
  title: string;
  /** QuickTask origin chip: {section, label, signature}; null for opportunity tasks. */
  origin: { section: string; label: string; signature: string } | null;
  taskStatus: TaskStatus;
  measurementStatus: MeasurementStatus;
  affectedPromptsAtShip: string[];
  trackedPlatformsAtShip: string[];
  planAtShip: string | null;
  collectionCadenceAtShip: number | null;
  localeAtShip: string | null;
  opportunitySnapshot: Record<string, unknown>;
  impactAtCreation: number | null;
  suggestedOwner: string | null;
  deadlineAt: string | null;
  notes: string;
  overlapStatus: OverlapStatus;
  measurementReason: string | null;
  attributionNote: string | null;
  result: Record<string, unknown> | null;
  supplementalResult: Record<string, unknown> | null;
  recheckAt: string | null;
  createdAt: string;
  startedAt: string | null;
  shippedAt: string | null;
  measuredAt: string | null;
  archivedAt: string | null;
  lastUserActivityAt: string;
  staleAt: string | null;
  expiresAt: string | null;
  day28DueAt: string | null;
  day60DueAt: string | null;
  technicalAttempts: number;
}

export interface TaskDerived {
  canUnship: boolean;
  unshipExpiresAt: string | null;
  expiryState: "ok" | "expiring_soon" | "stale" | "archived";
}

export interface TaskSummary {
  pending: number;
  inProgress: number;
  waitingMeasurement: number;
  measured: number;
  expiringSoon: number;
}

export interface MeasurementSummary {
  trendingUp: number;
  noMeasurableChange: number;
  trendingDown: number;
  lowConfidence: number;
}

// ── Pure state machine ─────────────────────────────────────────────

const LEGAL_TRANSITIONS: Record<TaskAction, TaskStatus[]> = {
  start: ["pending"],
  ship: ["pending", "in_progress"],
  unship: ["shipped"],
  archive: ["pending", "in_progress", "shipped"],
};

export function canTransition(
  task: Pick<TaskRow, "taskStatus" | "shippedAt" | "measurementStatus">,
  action: TaskAction,
  now: Date = new Date()
): { ok: boolean; error?: string } {
  if (task.taskStatus === "archived") {
    return { ok: false, error: "Archived tasks are immutable" };
  }
  if (!LEGAL_TRANSITIONS[action].includes(task.taskStatus)) {
    return { ok: false, error: `Cannot ${action} a ${task.taskStatus} task` };
  }
  if (action === "unship") {
    if (!withinUnshipWindow(task.shippedAt, now)) {
      return { ok: false, error: "Un-ship window is 24 hours" };
    }
  }
  if (action === "archive" && task.taskStatus === "shipped") {
    // Shipped tasks archive only after a final/unmeasurable result or by
    // explicit user action (which this call is) — allowed.
    return { ok: true };
  }
  return { ok: true };
}

export function withinUnshipWindow(
  shippedAt: string | null,
  now: Date = new Date()
): boolean {
  if (!shippedAt) return false;
  const shipped = new Date(shippedAt).getTime();
  if (Number.isNaN(shipped)) return false;
  return now.getTime() - shipped < UNSHIP_WINDOW_HOURS * 3600 * 1000;
}

export function deriveTaskFields(
  task: Pick<
    TaskRow,
    "taskStatus" | "shippedAt" | "measurementStatus" | "createdAt" | "staleAt" | "expiresAt" | "lastUserActivityAt"
  >,
  now: Date = new Date()
): TaskDerived {
  const canUnship =
    task.taskStatus === "shipped" && withinUnshipWindow(task.shippedAt, now);
  const unshipExpiresAt =
    task.taskStatus === "shipped" && task.shippedAt
      ? new Date(
          new Date(task.shippedAt).getTime() + UNSHIP_WINDOW_HOURS * 3600 * 1000
        ).toISOString()
      : null;

  let expiryState: TaskDerived["expiryState"] = "ok";
  if (task.taskStatus === "archived") {
    expiryState = "archived";
  } else if (task.taskStatus === "pending" || task.taskStatus === "in_progress") {
    // Shipped tasks awaiting day-28/60 are exempt from inactivity expiry.
    const activity = new Date(task.lastUserActivityAt).getTime();
    const ageDays = (now.getTime() - activity) / 86_400_000;
    if (task.staleAt || ageDays >= STALE_DAYS) expiryState = "stale";
    else if (ageDays >= EXPIRY_WARN_DAYS) expiryState = "expiring_soon";
  }
  return { canUnship, unshipExpiresAt, expiryState };
}

export function measurementDueDates(shippedAt: Date): {
  day28DueAt: string;
  day60DueAt: string;
} {
  return {
    day28DueAt: new Date(shippedAt.getTime() + DAY_28 * 86_400_000).toISOString(),
    day60DueAt: new Date(shippedAt.getTime() + DAY_60 * 86_400_000).toISOString(),
  };
}

export function summarizeTasks(
  tasks: TaskRow[],
  now: Date = new Date()
): { tasks: TaskSummary; measurements: MeasurementSummary } {
  const summary: TaskSummary = {
    pending: 0,
    inProgress: 0,
    waitingMeasurement: 0,
    measured: 0,
    expiringSoon: 0,
  };
  const measurements: MeasurementSummary = {
    trendingUp: 0,
    noMeasurableChange: 0,
    trendingDown: 0,
    lowConfidence: 0,
  };
  for (const task of tasks) {
    if (task.taskStatus === "pending") summary.pending++;
    if (task.taskStatus === "in_progress") summary.inProgress++;
    if (
      task.taskStatus === "shipped" &&
      ["baseline_ready", "waiting_day_28", "early_signal_ready", "waiting_day_60"].includes(
        task.measurementStatus
      )
    ) {
      summary.waitingMeasurement++;
    }
    if (["measured", "low_confidence"].includes(task.measurementStatus)) {
      summary.measured++;
    }
    if (deriveTaskFields(task, now).expiryState === "expiring_soon") {
      summary.expiringSoon++;
    }
    const final = task.result as { kind?: string; display?: string; aggregatePp?: number | null } | null;
    if (final && final.kind === "final") {
      if (task.measurementStatus === "low_confidence") measurements.lowConfidence++;
      else if (final.display === "no_change") measurements.noMeasurableChange++;
      else if ((final.aggregatePp ?? 0) > 0) measurements.trendingUp++;
      else if ((final.aggregatePp ?? 0) < 0) measurements.trendingDown++;
    }
  }
  return { tasks: summary, measurements };
}

// ── DB layer ───────────────────────────────────────────────────────

function rowToTask(row: Record<string, unknown>): TaskRow {
  const str = (v: unknown): string | null =>
    v === null || v === undefined ? null : String(v);
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    opportunityId: row.opportunity_id === null ? null : String(row.opportunity_id),
    recType: String(row.rec_type),
    title: String(row.title),
    origin:
      row.origin && typeof row.origin === "object"
        ? {
            section: String((row.origin as Record<string, unknown>).section ?? ""),
            label: String((row.origin as Record<string, unknown>).label ?? ""),
            signature: String((row.origin as Record<string, unknown>).signature ?? ""),
          }
        : null,
    taskStatus: String(row.task_status) as TaskStatus,
    measurementStatus: String(row.measurement_status) as MeasurementStatus,
    affectedPromptsAtShip: Array.isArray(row.affected_prompts_at_ship)
      ? row.affected_prompts_at_ship.map(String)
      : [],
    trackedPlatformsAtShip: Array.isArray(row.tracked_platforms_at_ship)
      ? row.tracked_platforms_at_ship.map(String)
      : [],
    planAtShip: str(row.plan_at_ship),
    collectionCadenceAtShip:
      row.collection_cadence_at_ship === null || row.collection_cadence_at_ship === undefined
        ? null
        : Number(row.collection_cadence_at_ship),
    localeAtShip: str(row.locale_at_ship),
    opportunitySnapshot: (row.opportunity_snapshot ?? {}) as Record<string, unknown>,
    impactAtCreation:
      row.impact_at_creation === null || row.impact_at_creation === undefined
        ? null
        : Number(row.impact_at_creation),
    suggestedOwner: str(row.suggested_owner),
    deadlineAt: str(row.deadline_at),
    notes: String(row.notes ?? ""),
    overlapStatus: String(row.overlap_status ?? "none") as OverlapStatus,
    measurementReason: str(row.measurement_reason),
    attributionNote: str(row.attribution_note),
    result: (row.result ?? null) as Record<string, unknown> | null,
    supplementalResult: (row.supplemental_result ?? null) as Record<string, unknown> | null,
    recheckAt: str(row.recheck_at),
    createdAt: String(row.created_at),
    startedAt: str(row.started_at),
    shippedAt: str(row.shipped_at),
    measuredAt: str(row.measured_at),
    archivedAt: str(row.archived_at),
    lastUserActivityAt: String(row.last_user_activity_at ?? row.created_at),
    staleAt: str(row.stale_at),
    expiresAt: str(row.expires_at),
    day28DueAt: str(row.day_28_due_at),
    day60DueAt: str(row.day_60_due_at),
    technicalAttempts: Number(row.technical_attempts ?? 0),
  };
}

const TASK_COLUMNS = "*";

export async function logTaskEvent(
  taskId: string,
  eventType: string,
  previousStatus: string | null,
  newStatus: string | null,
  metadata: Record<string, unknown> = {}
): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;
  await supabase.from("task_events").insert({
    task_id: taskId,
    event_type: eventType,
    previous_status: previousStatus,
    new_status: newStatus,
    metadata,
  });
}

/**
 * Create a task from an opportunity. `ship: true` is the scorecard "Fixed"
 * path — the task is created directly as shipped: scope frozen, baseline
 * captured immediately, due dates set once. Idempotent on opportunity_id.
 * Best-effort: returns null (never throws) so the scorecard flow can't break.
 */
export interface QuickTaskInput {
  title: string;
  /** Where the button lived: "competitors" | "mentions" | "visibility" | "sources" */
  originSection: string;
  /** Human chip label, e.g. `⚔ Competitors · "vitamin C serum"` body text */
  originLabel: string;
  /** Stable dedupe signature, e.g. `competitors:they_win:<prompt>:<competitor>` */
  originSignature: string;
  /** Prompts this task aims to improve — feeds attribution at ship time. */
  affectedPrompts?: string[];
  note?: string | null;
}

/** QuickTask: a task born from a data point (no opportunity row).
    Dedupes on origin signature — returns the existing open task instead. */
function capSignature(signature: string): string {
  if (signature.length <= 200) return signature;
  // djb2 keeps long prompt-based signatures unique without unbounded index rows.
  let hash = 5381;
  for (let i = 0; i < signature.length; i++) {
    hash = ((hash << 5) + hash + signature.charCodeAt(i)) | 0;
  }
  return `${signature.slice(0, 160)}#${(hash >>> 0).toString(36)}`;
}

export async function createQuickTask(
  workspaceId: string,
  input: QuickTaskInput,
  ownerUserId?: string | null
): Promise<{ task: TaskRow; existed: boolean } | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;
  const signature = capSignature(input.originSignature);
  try {
    // Dedupe against OPEN tasks only — a shipped/measured task shouldn't block
    // re-raising the same problem if it recurs later.
    const { data: existing } = await supabase
      .from("tasks")
      .select(TASK_COLUMNS)
      .eq("workspace_id", workspaceId)
      .eq("origin->>signature", signature)
      .in("task_status", ["pending", "in_progress"])
      .maybeSingle();
    if (existing) {
      return { task: rowToTask(existing as Record<string, unknown>), existed: true };
    }

    const now = new Date();
    const insert: Record<string, unknown> = {
      workspace_id: workspaceId,
      opportunity_id: null,
      rec_type: "quick_fix",
      title: input.title.slice(0, 300),
      task_status: "pending",
      measurement_status: "not_started",
      opportunity_snapshot: {
        recommendation: input.title.slice(0, 300),
        whyThisExists: input.originLabel,
        note: input.note ?? null,
        affectedPrompts: input.affectedPrompts ?? [],
      },
      origin: {
        section: input.originSection,
        label: input.originLabel.slice(0, 120),
        signature,
      },
      recommendation_version: "quick_v1",
      detector_version: "user",
      impact_at_creation: null,
      owner_user_id: ownerUserId ?? null,
      suggested_owner: "Content",
      deadline_at: new Date(
        now.getTime() + DEFAULT_DEADLINE_DAYS * 86_400_000
      ).toISOString(),
      last_user_activity_at: now.toISOString(),
    };

    const { data: created, error } = await supabase
      .from("tasks")
      .insert(insert)
      .select(TASK_COLUMNS)
      .single();
    if (error || !created) {
      // Unique-index race: another click won — fetch the winner.
      const { data: raced } = await supabase
        .from("tasks")
        .select(TASK_COLUMNS)
        .eq("workspace_id", workspaceId)
        .eq("origin->>signature", signature)
        .in("task_status", ["pending", "in_progress"])
        .maybeSingle();
      if (raced) return { task: rowToTask(raced as Record<string, unknown>), existed: true };
      if (error) console.error("createQuickTask insert failed:", error.message);
      return null;
    }
    const task = rowToTask(created as Record<string, unknown>);
    await logTaskEvent(task.id, "created", null, task.taskStatus, { via: "quick_task" });
    return { task, existed: false };
  } catch {
    return null;
  }
}

export async function createTaskFromOpportunity(
  workspaceId: string,
  opportunity: OpportunityRow,
  options: { ship: boolean; ownerUserId?: string | null } = { ship: true }
): Promise<TaskRow | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;
  try {
    const { data: existing } = await supabase
      .from("tasks")
      .select(TASK_COLUMNS)
      .eq("opportunity_id", opportunity.id)
      .maybeSingle();
    if (existing) return rowToTask(existing as Record<string, unknown>);

    const now = new Date();
    const plan = await getWorkspacePlan(workspaceId);
    const platforms = getTrackedPlatforms();
    const affectedPrompts = (opportunity.affectedPrompts ?? []).map(String);
    const ship = options.ship;

    const insert: Record<string, unknown> = {
      workspace_id: workspaceId,
      opportunity_id: opportunity.id,
      rec_type: opportunity.recType,
      title: opportunity.title,
      task_status: ship ? "shipped" : "pending",
      measurement_status: "not_started",
      opportunity_snapshot: {
        recommendation: opportunity.recommendation,
        whyThisExists: opportunity.whyThisExists,
        expectedOutcome: opportunity.expectedOutcome,
        impactBreakdown: opportunity.impactBreakdown,
        affectedPrompts,
        status: opportunity.status,
      },
      recommendation_version: "v1",
      detector_version: "v1",
      impact_at_creation: opportunity.impact,
      owner_user_id: options.ownerUserId ?? null,
      suggested_owner: opportunity.recommendedOwner ?? "Content",
      deadline_at: new Date(
        now.getTime() + DEFAULT_DEADLINE_DAYS * 86_400_000
      ).toISOString(),
      last_user_activity_at: now.toISOString(),
    };

    if (ship) {
      insert.shipped_at = now.toISOString();
      insert.affected_prompts_at_ship = affectedPrompts;
      insert.tracked_platforms_at_ship = platforms;
      insert.plan_at_ship = plan;
      insert.collection_cadence_at_ship = plan === "pro" ? 2 : 1;
      insert.locale_at_ship = "US-EN";
      const due = measurementDueDates(now);
      insert.day_28_due_at = due.day28DueAt;
      insert.day_60_due_at = due.day60DueAt;
    }

    const { data: created, error } = await supabase
      .from("tasks")
      .insert(insert)
      .select(TASK_COLUMNS)
      .single();
    if (error || !created) return null;
    const task = rowToTask(created as Record<string, unknown>);

    await logTaskEvent(task.id, "created", null, task.taskStatus, {
      via: ship ? "scorecard_fixed" : "create_task",
    });

    if (ship) {
      // Baseline captured at ship time — never later in cron.
      await captureBaseline(task, now);
      await logTaskEvent(task.id, "shipped", "pending", "shipped", {});
      const { data: fresh } = await supabase
        .from("tasks")
        .select(TASK_COLUMNS)
        .eq("id", task.id)
        .maybeSingle();
      return fresh ? rowToTask(fresh as Record<string, unknown>) : task;
    }
    return task;
  } catch {
    return null;
  }
}

export async function listTasks(
  workspaceId: string,
  statusFilter?: TaskStatus | "all"
): Promise<{ tasks: TaskRow[]; degraded: boolean }> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { tasks: [], degraded: true };
  let query = supabase
    .from("tasks")
    .select(TASK_COLUMNS)
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false });
  if (statusFilter && statusFilter !== "all") {
    query = query.eq("task_status", statusFilter);
  }
  const { data, error } = await query;
  if (error) return { tasks: [], degraded: true };
  return {
    tasks: (data ?? []).map((r) => rowToTask(r as Record<string, unknown>)),
    degraded: false,
  };
}

export async function getTask(
  workspaceId: string,
  taskId: string
): Promise<TaskRow | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;
  const { data } = await supabase
    .from("tasks")
    .select(TASK_COLUMNS)
    .eq("workspace_id", workspaceId)
    .eq("id", taskId)
    .maybeSingle();
  return data ? rowToTask(data as Record<string, unknown>) : null;
}

export async function transitionTask(
  workspaceId: string,
  taskId: string,
  action: TaskAction,
  now: Date = new Date()
): Promise<{ ok: boolean; error?: string; task?: TaskRow }> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { ok: false, error: "Storage unavailable" };
  const task = await getTask(workspaceId, taskId);
  if (!task) return { ok: false, error: "Task not found" };

  const legal = canTransition(task, action, now);
  if (!legal.ok) return legal;

  const nowIso = now.toISOString();
  const updates: Record<string, unknown> = {
    last_user_activity_at: nowIso,
  };
  let eventType = "";

  if (action === "start") {
    updates.task_status = "in_progress";
    updates.started_at = nowIso;
    eventType = "started";
  } else if (action === "ship") {
    const plan = await getWorkspacePlan(workspaceId);
    const affected = (
      (task.opportunitySnapshot.affectedPrompts as string[] | undefined) ?? []
    ).map(String);
    // Prefer prompts frozen from the opportunity at creation; fall back to
    // re-reading the opportunity if the snapshot lacks them.
    let prompts = affected;
    if (prompts.length === 0) {
      const { data: opp } = await supabase
        .from("opportunities")
        .select("affected_prompts")
        .eq("id", task.opportunityId)
        .maybeSingle();
      prompts = Array.isArray(opp?.affected_prompts)
        ? opp.affected_prompts.map(String)
        : [];
    }
    updates.task_status = "shipped";
    updates.shipped_at = nowIso;
    updates.affected_prompts_at_ship = prompts;
    updates.tracked_platforms_at_ship = getTrackedPlatforms();
    updates.plan_at_ship = plan;
    updates.collection_cadence_at_ship = plan === "pro" ? 2 : 1;
    updates.locale_at_ship = "US-EN";
    const due = measurementDueDates(now);
    updates.day_28_due_at = due.day28DueAt;
    updates.day_60_due_at = due.day60DueAt;
    eventType = "shipped";
  } else if (action === "unship") {
    // Invalidate (never delete) baseline snapshots; preserve event history.
    await supabase
      .from("attribution_snapshots")
      .update({ invalidated_at: nowIso })
      .eq("task_id", taskId)
      .is("invalidated_at", null);
    updates.task_status = "pending";
    updates.measurement_status = "not_started";
    updates.shipped_at = null;
    updates.day_28_due_at = null;
    updates.day_60_due_at = null;
    updates.measurement_reason = null;
    updates.attribution_note = null;
    eventType = "unshipped";
  } else if (action === "archive") {
    updates.task_status = "archived";
    updates.archived_at = nowIso;
    eventType = "archived";
  }

  const { data: updated, error } = await supabase
    .from("tasks")
    .update(updates)
    .eq("workspace_id", workspaceId)
    .eq("id", taskId)
    .select(TASK_COLUMNS)
    .single();
  if (error || !updated) return { ok: false, error: "Update failed" };

  const result = rowToTask(updated as Record<string, unknown>);
  await logTaskEvent(taskId, eventType, task.taskStatus, result.taskStatus, {});

  if (action === "ship") {
    await captureBaseline(result, now);
    const fresh = await getTask(workspaceId, taskId);
    return { ok: true, task: fresh ?? result };
  }
  return { ok: true, task: result };
}

/**
 * Update notes/deadline. Extends retention by 30 days only — never touches
 * shipped_at, the baseline window, or the day-28/60 due dates.
 */
export async function updateTask(
  workspaceId: string,
  taskId: string,
  input: { notes?: string; deadlineAt?: string | null },
  now: Date = new Date()
): Promise<{ ok: boolean; error?: string; task?: TaskRow }> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { ok: false, error: "Storage unavailable" };
  const task = await getTask(workspaceId, taskId);
  if (!task) return { ok: false, error: "Task not found" };
  if (task.taskStatus === "archived") {
    return { ok: false, error: "Archived tasks are immutable" };
  }

  const updates: Record<string, unknown> = {
    last_user_activity_at: now.toISOString(),
    stale_at: null,
    grace_notified_at: null,
  };
  const events: Array<[string, Record<string, unknown>]> = [];

  if (input.notes !== undefined) {
    updates.notes = String(input.notes);
    events.push(["notes_updated", {}]);
  }
  if (input.deadlineAt !== undefined) {
    if (input.deadlineAt !== null) {
      const deadline = new Date(input.deadlineAt);
      if (Number.isNaN(deadline.getTime())) {
        return { ok: false, error: "Invalid deadline" };
      }
      if (deadline.getTime() < new Date(task.createdAt).getTime()) {
        return { ok: false, error: "Deadline must be after task creation" };
      }
    }
    updates.deadline_at = input.deadlineAt;
    events.push(["deadline_updated", { deadlineAt: input.deadlineAt }]);
  }

  const { data: updated, error } = await supabase
    .from("tasks")
    .update(updates)
    .eq("workspace_id", workspaceId)
    .eq("id", taskId)
    .select(TASK_COLUMNS)
    .single();
  if (error || !updated) return { ok: false, error: "Update failed" };
  for (const [eventType, metadata] of events) {
    await logTaskEvent(taskId, eventType, task.taskStatus, task.taskStatus, metadata);
  }
  return { ok: true, task: rowToTask(updated as Record<string, unknown>) };
}

/**
 * Nightly lifecycle sweep: day-83 warning flag, day-90 stale, day-97 archive —
 * pending/in-progress only. Shipped tasks awaiting measurement are exempt.
 */
export async function sweepLifecycle(now: Date = new Date()): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;
  try {
    const warnBefore = new Date(now.getTime() - EXPIRY_WARN_DAYS * 86_400_000).toISOString();
    const staleBefore = new Date(now.getTime() - STALE_DAYS * 86_400_000).toISOString();
    const archiveBefore = new Date(now.getTime() - ARCHIVE_DAYS * 86_400_000).toISOString();

    await supabase
      .from("tasks")
      .update({ grace_notified_at: now.toISOString() })
      .in("task_status", ["pending", "in_progress"])
      .lt("last_user_activity_at", warnBefore)
      .is("grace_notified_at", null);

    await supabase
      .from("tasks")
      .update({ stale_at: now.toISOString() })
      .in("task_status", ["pending", "in_progress"])
      .lt("last_user_activity_at", staleBefore)
      .is("stale_at", null);

    const { data: toArchive } = await supabase
      .from("tasks")
      .select("id, task_status")
      .in("task_status", ["pending", "in_progress"])
      .lt("last_user_activity_at", archiveBefore);
    for (const row of toArchive ?? []) {
      await supabase
        .from("tasks")
        .update({ task_status: "archived", archived_at: now.toISOString() })
        .eq("id", row.id);
      await logTaskEvent(String(row.id), "archived", String(row.task_status), "archived", {
        reason: "inactivity_97_days",
      });
    }
  } catch {
    // best-effort — tables may not exist pre-migration
  }
}
