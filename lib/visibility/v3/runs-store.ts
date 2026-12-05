// visibility_runs persistence: batch creation, claim lock, status patches, prompt reload.
// Run keys make every batch idempotent; the (workspace_id, run_key) unique index is the guard.
import { randomUUID } from "node:crypto";
import {
  ANALYSIS_VERSION,
  feedsPublishedHeadline,
  CLAUDE_BATCH_DEADLINE_HOURS,
  COLLECTOR_ON_DEMAND_WINDOW_MINUTES,
  COLLECTOR_SCHEDULED_WINDOW_MINUTES,
  GENERATION_VERSION,
  OPEN_RUN_STATUSES,
  SCORE_VERSION_V3,
  STALE_LOCK_MINUTES,
  TRIAL_RECHECK_AFTER_DAYS,
  TRIAL_RECHECK_RUN_KEY_PREFIX,
  type CollectionMethod,
  type EngineId,
  type RunKind,
} from "./constants";
import { collectorVendorFor } from "./config";
import type { PipelineDeps } from "./deps";
import { promptHash } from "./hash";
import { isBrandedPrompt } from "./prompt-classifier";
import type { BrandContext, PromptJob, RunRow } from "./types";

export const API_DEADLINE_MINUTES = 20;
/** PostgREST returns at most 1000 rows per request; every unbounded read pages by id keyset (L18). */
export const PAGE_SIZE = 1000;

export interface BatchEngine {
  engine: EngineId;
  collectionMethod: CollectionMethod;
  vendor: string | null;
}

export interface CreateBatchInput {
  workspaceId: string;
  kind: RunKind;
  engines: BatchEngine[];
  market: string;
  language: string;
  /** YYYY-MM-DD UTC */
  scheduledFor: string;
  promptJobs: PromptJob[];
  runKeyPrefix: string;
  /** Provided when the prefix embeds the batch id (on-demand). */
  batchId?: string;
  /**
   * Stop at the first run_key collision instead of skipping it (R2-S1): when the prefix is a quota
   * slot, the first engine's insert is the claim on that slot and the loser must not go on to insert
   * the engines the winner has not reached yet.
   */
  abortOnDuplicate?: boolean;
}

export interface CreateBatchResult {
  batchId: string;
  runs: RunRow[];
  duplicates: number;
}

export class StorageUnavailableError extends Error {
  /** Duck-typed by the worker: a retryable failure leaves the run open for the next tick instead of closing it. */
  readonly retryable = true;
  constructor(message = "Storage unavailable") {
    super(message);
    this.name = "StorageUnavailableError";
  }
}

/**
 * A write the database rejected for a reason other than a unique violation (connection dropped,
 * statement timeout, failover). Retryable (R2-L5): a paid run is never closed as failed because a
 * single insert or update hit a transient fault; the stored rows survive and the next tick resumes.
 */
export class StorageWriteError extends StorageUnavailableError {
  constructor(table: string, code: string | undefined) {
    super(`${table} write failed (${code ?? "unknown"})`);
    this.name = "StorageWriteError";
  }
}

/**
 * StorageUnavailableError and its subclass StorageWriteError, by class and by name (a duplicate copy
 * of this module still matches). One predicate for every caller that has to tell "our storage is
 * unhappy, retry" apart from "this run is genuinely broken, close it".
 */
export function isStorageError(err: unknown): boolean {
  if (err instanceof StorageUnavailableError) return true;
  if (!(err instanceof Error)) return false;
  return err.name === "StorageUnavailableError" || err.name === "StorageWriteError";
}

function requireDb(deps: PipelineDeps) {
  if (!deps.supabase) throw new StorageUnavailableError();
  return deps.supabase;
}

export function isUniqueViolation(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.code === "23505" || (error.message ?? "").toLowerCase().includes("duplicate");
}

export function vendorFor(engine: EngineId, method: CollectionMethod, market?: string): string | null {
  // Must agree with what submitCollector stamps at submission time (worker.ts), or a run is
  // created under one vendor and completed under another.
  if (method === "browser_collector") return collectorVendorFor(engine, market);
  switch (engine) {
    case "chatgpt":
      return "openai";
    case "gemini":
      return "google";
    case "perplexity":
      return "perplexity";
    case "claude":
      return "anthropic";
    default:
      return null;
  }
}

/**
 * Deadline per collection method, measured from the moment the run STARTS (L2): a queued run has no
 * deadline and is never expired before it ran. The worker stamps this when it marks the run running
 * or submitted.
 */
export function deadlineFor(engine: EngineId, method: CollectionMethod, kind: RunKind, now: Date): string {
  const minutes = (() => {
    if (method === "browser_collector") {
      return kind === "scheduled" ? COLLECTOR_SCHEDULED_WINDOW_MINUTES : COLLECTOR_ON_DEMAND_WINDOW_MINUTES;
    }
    // Scheduled Claude goes through the Anthropic batch API, which promises 24 h.
    if (method === "api" && engine === "claude" && kind === "scheduled") return CLAUDE_BATCH_DEADLINE_HOURS * 60;
    return API_DEADLINE_MINUTES;
  })();
  return new Date(now.getTime() + minutes * 60_000).toISOString();
}

export function runKeyFor(prefix: string, engine: EngineId, method: CollectionMethod): string {
  return `${prefix}:${engine}:${method}`;
}

export type RunInsert = Omit<RunRow, "id" | "created_at" | "updated_at">;

export interface NewRunSpec {
  workspaceId: string;
  batchId: string;
  kind: RunKind;
  engine: EngineId;
  collectionMethod: CollectionMethod;
  vendor: string | null;
  market: string;
  language: string;
  scheduledFor: string;
  runKey: string;
  promptIds: string[];
  expectedCount: number;
  /** Normally null at creation; the worker sets it at start. */
  deadlineAt?: string | null;
  attempt?: number;
  fallbackOf?: string | null;
  fallbackReason?: string | null;
}

export function buildRunRow(spec: NewRunSpec): RunInsert {
  return {
    workspace_id: spec.workspaceId,
    batch_id: spec.batchId,
    kind: spec.kind,
    // Recorded at queue time so headline aggregation can filter in SQL and a later change to
    // the run kind cannot retroactively pull a fresh check into a published period.
    excluded_from_headline: !feedsPublishedHeadline(spec.kind),
    engine: spec.engine,
    collection_method: spec.collectionMethod,
    market: spec.market,
    language: spec.language,
    status: "queued",
    run_key: spec.runKey,
    scheduled_for: spec.scheduledFor,
    vendor: spec.vendor,
    vendor_job_id: null,
    vendor_job_ids: [],
    deadline_at: spec.deadlineAt ?? null,
    locked_at: null,
    locked_by: null,
    attempt: spec.attempt ?? 1,
    storage_attempt: 0,
    recovery_attempt: 0,
    recovery_after: null,
    submission_uncertain: false,
    fallback_of: spec.fallbackOf ?? null,
    fallback_reason: spec.fallbackReason ?? null,
    prompt_ids: spec.promptIds,
    submitted_jobs: null,
    expected_count: spec.expectedCount,
    delivered_count: 0,
    ok_count: 0,
    no_surface_count: 0,
    error_count: 0,
    generation_version: GENERATION_VERSION,
    analysis_version: null,
    score_version: SCORE_VERSION_V3,
    cost_usd: 0,
    error: null,
    started_at: null,
    completed_at: null,
  };
}

/** Insert one run; a run_key collision is reported as duplicate, every other failure throws. */
export async function insertRun(row: RunInsert, deps: PipelineDeps): Promise<{ run: RunRow | null; duplicate: boolean }> {
  const supabase = requireDb(deps);
  const { data, error } = await supabase.from("visibility_runs").insert(row).select("*").single();
  if (error || !data) {
    if (isUniqueViolation(error)) return { run: null, duplicate: true };
    throw new StorageWriteError("visibility_runs", error?.code);
  }
  return { run: data as RunRow, duplicate: false };
}

/** One row per engine; an engine whose run_key already exists is skipped and counted as a duplicate. */
export async function createBatch(input: CreateBatchInput, deps: PipelineDeps): Promise<CreateBatchResult> {
  const batchId = input.batchId ?? randomUUID();
  // Duplicate normalised prompt text collapses to one job (L10): expected_count must equal the number
  // of rows the (run_id, prompt_hash) index can hold, or delivery ratios fire spurious fallbacks.
  const promptJobs = dedupeJobs(input.promptJobs);
  const promptIds = promptJobs.map((job) => job.promptId).filter((id): id is string => Boolean(id));
  const rows = input.engines.map(spec => buildRunRow({
    workspaceId: input.workspaceId, batchId, kind: input.kind, engine: spec.engine,
    collectionMethod: spec.collectionMethod, vendor: spec.vendor, market: input.market,
    language: input.language, scheduledFor: input.scheduledFor,
    runKey: runKeyFor(input.runKeyPrefix, spec.engine, spec.collectionMethod),
    promptIds, expectedCount: promptJobs.length,
  }));
  if (!rows.length) return { batchId, runs: [], duplicates: 0 };
  // A single Postgres INSERT is atomic: a fault/collision cannot leave a partial paid batch.
  const { data, error } = await requireDb(deps).from("visibility_runs").insert(rows).select("*");
  if (error) {
    if (isUniqueViolation(error)) return { batchId, runs: [], duplicates: rows.length };
    throw new StorageWriteError("visibility_runs", error.code);
  }
  if (!data || data.length !== rows.length) throw new StorageWriteError("visibility_runs", "incomplete_batch");
  return { batchId, runs: data as RunRow[], duplicates: 0 };
}

/**
 * Conditional claim: only an open run whose lock is empty or stale can be taken. Two passes
 * (unlocked, then stale) keep the predicate expressible without an OR filter; each pass is
 * a single conditional UPDATE so two runners can never both win.
 */
export async function claimRun(runId: string, runnerId: string, deps: PipelineDeps, statuses: readonly string[] = OPEN_RUN_STATUSES): Promise<boolean> {
  const supabase = requireDb(deps);
  const now = deps.now();
  const patch = { locked_at: now.toISOString(), locked_by: runnerId };

  const { data: fresh } = await supabase
    .from("visibility_runs")
    .update(patch)
    .eq("id", runId)
    .in("status", [...statuses])
    .is("locked_at", null)
    .select("id");
  if (Array.isArray(fresh) && fresh.length > 0) return true;

  const staleBefore = new Date(now.getTime() - STALE_LOCK_MINUTES * 60_000).toISOString();
  const { data: stale } = await supabase
    .from("visibility_runs")
    .update(patch)
    .eq("id", runId)
    .in("status", [...statuses])
    .lt("locked_at", staleBefore)
    .select("id");
  return Array.isArray(stale) && stale.length > 0;
}

export type RunPatch = Partial<Omit<RunRow, "id" | "workspace_id" | "created_at">>;

export async function markRun(runId: string, patch: RunPatch, deps: PipelineDeps): Promise<void> {
  const supabase = requireDb(deps);
  const { error } = await supabase.from("visibility_runs").update(patch).eq("id", runId);
  if (error) throw new StorageWriteError("visibility_runs", error.code);
}

/** Apply a final patch and drop the lock in one update. */
export async function releaseRun(runId: string, patch: RunPatch, deps: PipelineDeps): Promise<void> {
  await markRun(runId, { ...patch, locked_at: null, locked_by: null }, deps);
}

export async function getRun(runId: string, deps: PipelineDeps): Promise<RunRow | null> {
  const supabase = requireDb(deps);
  const { data } = await supabase.from("visibility_runs").select("*").eq("id", runId).maybeSingle();
  return (data as RunRow | null) ?? null;
}

/**
 * In-flight runs (submitted / running / analysing), soonest deadline first so a 24 h Claude batch
 * never crowds out a collector job due in minutes (L2).
 */
export async function listInFlightRuns(deps: PipelineDeps, limit = 25): Promise<RunRow[]> {
  const supabase = requireDb(deps);
  const { data } = await supabase
    .from("visibility_runs")
    .select("*")
    .in("status", ["submitted", "running", "analysing"])
    .order("deadline_at", { ascending: true })
    .limit(limit);
  return (data as RunRow[] | null) ?? [];
}

/** Queued runs, oldest first, read separately from the in-flight set so they cannot be starved (L2). */
export async function listQueuedRuns(deps: PipelineDeps, limit = 50): Promise<RunRow[]> {
  const supabase = requireDb(deps);
  const { data } = await supabase
    .from("visibility_runs")
    .select("*")
    .eq("status", "queued")
    .order("created_at", { ascending: true })
    .limit(limit);
  return (data as RunRow[] | null) ?? [];
}

/** Kept for callers that want every open run in one list; the tick uses the two split readers. */
export async function listOpenRuns(deps: PipelineDeps, limit = 25): Promise<RunRow[]> {
  const supabase = requireDb(deps);
  const { data } = await supabase
    .from("visibility_runs")
    .select("*")
    .in("status", [...OPEN_RUN_STATUSES])
    .order("created_at", { ascending: true })
    .limit(limit);
  return (data as RunRow[] | null) ?? [];
}

/**
 * Page through an arbitrary filtered query by id keyset. `build` must return a fresh builder with the
 * caller's filters applied and no order or limit; ids are uuids, so ordering by id is total and stable.
 */
export async function fetchAllByIdKeyset<T extends { id: string }>(
  build: () => {
    gt: (column: string, value: string) => unknown;
  },
  pageSize = PAGE_SIZE
): Promise<T[]> {
  const out: T[] = [];
  let lastId = "";
  for (;;) {
    // The Supabase builder is fluent; the cast keeps this helper free of the client's generic types.
    let query = build() as unknown as {
      gt: (c: string, v: string) => unknown;
      order: (c: string, o: { ascending: boolean }) => unknown;
      limit: (n: number) => PromiseLike<{ data: unknown; error: unknown }>;
    };
    if (lastId) query = query.gt("id", lastId) as typeof query;
    const ordered = query.order("id", { ascending: true }) as typeof query;
    const { data, error } = await ordered.limit(pageSize);
    if (error) throw new Error("paged read failed");
    const rows = (data as T[] | null) ?? [];
    out.push(...rows);
    if (rows.length < pageSize) break;
    lastId = rows[rows.length - 1].id;
  }
  return out;
}

export async function listBatchRuns(batchId: string, deps: PipelineDeps): Promise<RunRow[]> {
  const supabase = requireDb(deps);
  const { data } = await supabase
    .from("visibility_runs")
    .select("*")
    .eq("batch_id", batchId)
    .order("created_at", { ascending: true });
  return (data as RunRow[] | null) ?? [];
}

/**
 * Workspaces that already have a scheduled batch for the UTC day (L11: per workspace, not fleet-wide,
 * so a crash mid-fleet or a late cron never skips the rest). Uses the indexed scheduled_for column
 * instead of a LIKE on run_key (L19).
 */
export async function workspacesScheduledForDay(day: string, deps: PipelineDeps): Promise<Set<string>> {
  const supabase = requireDb(deps);
  const rows = await fetchAllByIdKeyset<{ id: string; workspace_id: string }>(() =>
    supabase.from("visibility_runs").select("id, workspace_id").eq("kind", "scheduled").eq("scheduled_for", day)
  );
  return new Set(rows.map((r) => String(r.workspace_id)));
}

/** True when any workspace already has a scheduled batch for the UTC day (kept for callers that only need the fleet answer). */
export async function hasScheduledBatchForDay(day: string, deps: PipelineDeps): Promise<boolean> {
  const supabase = requireDb(deps);
  const { data } = await supabase
    .from("visibility_runs")
    .select("id")
    .eq("kind", "scheduled")
    .eq("scheduled_for", day)
    .limit(1);
  return Array.isArray(data) && data.length > 0;
}

/** True once the workspace has any v3 batch that delivered (completed or partial); drives the onboarding kind (L9). */
export async function hasCompletedV3Batch(workspaceId: string, deps: PipelineDeps): Promise<boolean> {
  const supabase = requireDb(deps);
  const { data, error } = await supabase.from("visibility_runs").select("id")
    .eq("workspace_id", workspaceId).in("kind", ["scheduled", "on_demand", "onboarding"]).in("status", ["completed", "partial"]);
  if (error) throw new StorageWriteError("visibility_runs", error.code);
  return hasUsableAnswers((data ?? []).map(r => String(r.id)), deps);

}

export interface OnboardingState {
  /** An onboarding run already delivered: no further onboarding batch is ever created. */
  completed: boolean;
  /** An onboarding run is still open: wait for it rather than paying twice. */
  inFlight: boolean;
  /** Onboarding batches created so far (failed or expired ones included); the next attempt number is this + 1. */
  attempts: number;
}

export async function onboardingState(workspaceId: string, deps: PipelineDeps): Promise<OnboardingState> {
  const supabase = requireDb(deps);
  const rows = await fetchAllByIdKeyset<{ id: string; batch_id: string; status: string }>(() =>
    supabase.from("visibility_runs").select("id, batch_id, status").eq("workspace_id", workspaceId).eq("kind", "onboarding")
  );
  const batches = new Set(rows.map((r) => String(r.batch_id)));
  const completed = await hasUsableAnswers(rows.filter(r => !(OPEN_RUN_STATUSES as readonly string[]).includes(r.status)).map(r => r.id), deps);
  return {
    completed,
    inFlight: rows.some((r) => (OPEN_RUN_STATUSES as readonly string[]).includes(r.status)),
    attempts: batches.size,
  };
}

export interface TrialRecheckState extends OnboardingState {
  /** created_at of the first onboarding batch (day 0 of the free trial); null before any first scan. */
  firstScanAt: string | null;
  /** firstScanAt + TRIAL_RECHECK_AFTER_DAYS; null while there is no day 0. */
  availableAt: string | null;
}

/**
 * The day-7 free re-check, read from visibility_runs alone (no migration): day 0 is the first onboarding
 * batch ever created, so re-saving onboarding can never move the date earlier. Same retry rule as the
 * onboarding scan: a delivered or in-flight re-check blocks another; a failed one can be retried until
 * MAX_RUN_ATTEMPTS batches exist. Storage errors throw so callers fail closed.
 */
export async function trialRecheckState(workspaceId: string, deps: PipelineDeps): Promise<TrialRecheckState> {
  const supabase = requireDb(deps);
  const { data: first, error: firstError } = await supabase
    .from("visibility_runs")
    .select("created_at")
    .eq("workspace_id", workspaceId)
    .eq("kind", "onboarding")
    .order("created_at", { ascending: true })
    .limit(1);
  if (firstError) throw new StorageWriteError("visibility_runs", firstError.code);
  const firstScanAt = first && first.length > 0 ? String((first[0] as { created_at: string }).created_at) : null;
  const availableAt = firstScanAt
    ? new Date(Date.parse(firstScanAt) + TRIAL_RECHECK_AFTER_DAYS * 86_400_000).toISOString()
    : null;

  const rows = await fetchAllByIdKeyset<{ id: string; batch_id: string; status: string }>(() =>
    supabase
      .from("visibility_runs")
      .select("id, batch_id, status")
      .eq("workspace_id", workspaceId)
      .eq("kind", "on_demand")
      .like("run_key", `${TRIAL_RECHECK_RUN_KEY_PREFIX}:%`)
  );
  const open = OPEN_RUN_STATUSES as readonly string[];
  const completed = await hasUsableAnswers(rows.filter((r) => !open.includes(r.status)).map((r) => r.id), deps);
  return {
    firstScanAt,
    availableAt,
    completed,
    inFlight: rows.some((r) => open.includes(r.status)),
    attempts: new Set(rows.map((r) => String(r.batch_id))).size,
  };
}

/** One job per prompt hash, first occurrence wins (L10). */
export function dedupeJobs(jobs: PromptJob[]): PromptJob[] {
  const seen = new Set<string>();
  const out: PromptJob[] = [];
  for (const job of jobs) {
    if (seen.has(job.promptHash)) continue;
    seen.add(job.promptHash);
    out.push(job);
  }
  return out;
}

/**
 * Stored flag OR classifier (L8): a pre-v3 prompt that names the brand was never flagged at write time
 * and would otherwise be a permanent neutrality_violation error row. The classifier only widens the flag.
 */
export function classifyJobs(jobs: PromptJob[], brand: Pick<BrandContext, "brandName" | "aliases" | "competitors"> | null): PromptJob[] {
  if (!brand || !brand.brandName) return jobs;
  const context = { brandName: brand.brandName, aliases: brand.aliases, competitorNames: brand.competitors.map((c) => c.name) };
  return jobs.map((job) => (job.isBranded ? job : { ...job, isBranded: isBrandedPrompt(job.promptText, context) }));
}

/**
 * Prompt texts are re-read at execution time so an edited prompt is never run from a stale copy.
 * Pass the brand context so unflagged branded prompts are classified (L8); duplicates collapse (L10).
 */
export async function loadPromptJobs(
  workspaceId: string,
  promptIds: string[],
  deps: PipelineDeps,
  brand: Pick<BrandContext, "brandName" | "aliases" | "competitors"> | null = null
): Promise<PromptJob[]> {
  if (promptIds.length === 0) return [];
  const supabase = requireDb(deps);
  const { data, error } = await supabase
    .from("kb_prompts")
    .select("id, prompt_text, is_branded")
    .eq("workspace_id", workspaceId)
    .in("id", promptIds);
  if (error) throw new StorageWriteError("kb_prompts", error.code);
  const byId = new Map<string, PromptJob>();
  for (const row of (data ?? []) as Array<{ id: string; prompt_text: string; is_branded: boolean | null }>) {
    const text = String(row.prompt_text ?? "").trim();
    if (!text) continue;
    byId.set(String(row.id), {
      promptId: String(row.id),
      promptText: text,
      promptHash: promptHash(text),
      isBranded: Boolean(row.is_branded),
    });
  }
  // Keep the run's own order; prompts deleted since queueing simply drop out.
  const ordered = promptIds.map((id) => byId.get(id)).filter((job): job is PromptJob => Boolean(job));
  return classifyJobs(dedupeJobs(ordered), brand);
}

/** Delivery requires a usable observation, not merely paid but unanalysed text. */
async function hasUsableAnswers(runIds: string[], deps: PipelineDeps): Promise<boolean> {
  const db = requireDb(deps);
  for (let i = 0; i < runIds.length; i += 100) {
    const raw = await fetchAllByIdKeyset<{ id: string; status: string }>(() => db.from("visibility_raw_answers")
      .select("id, status").in("run_id", runIds.slice(i, i + 100)).in("status", ["ok", "no_surface"]));
    if (raw.some(r => r.status === "no_surface")) return true;
    for (let j = 0; j < raw.length; j += 100) {
      const { data, error } = await db.from("visibility_analyses").select("id")
        .in("raw_answer_id", raw.slice(j, j + 100).map(r => r.id))
        .eq("analysis_version", ANALYSIS_VERSION).eq("status", "ok").is("error", null).limit(1);
      if (error) throw new StorageWriteError("visibility_analyses", error.code);
      if (data?.length) return true;
    }
  }
  return false;
}
