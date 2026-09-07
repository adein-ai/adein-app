// visibility_runs persistence: batch creation, claim lock, status patches, prompt reload.
// Run keys make every batch idempotent; the (workspace_id, run_key) unique index is the guard.
import { randomUUID } from "node:crypto";
import {
  CLAUDE_BATCH_DEADLINE_HOURS,
  COLLECTOR_ON_DEMAND_WINDOW_MINUTES,
  COLLECTOR_SCHEDULED_WINDOW_MINUTES,
  GENERATION_VERSION,
  OPEN_RUN_STATUSES,
  SCORE_VERSION_V3,
  STALE_LOCK_MINUTES,
  type CollectionMethod,
  type EngineId,
  type RunKind,
} from "./constants";
import type { PipelineDeps } from "./deps";
import { promptHash } from "./hash";
import type { PromptJob, RunRow } from "./types";

export const API_DEADLINE_MINUTES = 20;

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
}

export interface CreateBatchResult {
  batchId: string;
  runs: RunRow[];
  duplicates: number;
}

export class StorageUnavailableError extends Error {
  constructor() {
    super("Storage unavailable");
    this.name = "StorageUnavailableError";
  }
}

function requireDb(deps: PipelineDeps) {
  if (!deps.supabase) throw new StorageUnavailableError();
  return deps.supabase;
}

export function isUniqueViolation(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.code === "23505" || (error.message ?? "").toLowerCase().includes("duplicate");
}

export function vendorFor(engine: EngineId, method: CollectionMethod): string | null {
  if (method === "browser_collector") return "brightdata";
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

/** Deadline per collection method; a run past it is expired or falls back. */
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
  deadlineAt: string;
  attempt?: number;
  fallbackOf?: string | null;
  fallbackReason?: string | null;
}

export function buildRunRow(spec: NewRunSpec): RunInsert {
  return {
    workspace_id: spec.workspaceId,
    batch_id: spec.batchId,
    kind: spec.kind,
    engine: spec.engine,
    collection_method: spec.collectionMethod,
    market: spec.market,
    language: spec.language,
    status: "queued",
    run_key: spec.runKey,
    scheduled_for: spec.scheduledFor,
    vendor: spec.vendor,
    vendor_job_id: null,
    deadline_at: spec.deadlineAt,
    locked_at: null,
    locked_by: null,
    attempt: spec.attempt ?? 1,
    fallback_of: spec.fallbackOf ?? null,
    fallback_reason: spec.fallbackReason ?? null,
    prompt_ids: spec.promptIds,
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
    throw new Error(`visibility_runs insert failed (${error?.code ?? "unknown"})`);
  }
  return { run: data as RunRow, duplicate: false };
}

/** One row per engine; an engine whose run_key already exists is skipped and counted as a duplicate. */
export async function createBatch(input: CreateBatchInput, deps: PipelineDeps): Promise<CreateBatchResult> {
  const batchId = input.batchId ?? randomUUID();
  const now = deps.now();
  const promptIds = input.promptJobs.map((job) => job.promptId).filter((id): id is string => Boolean(id));
  const runs: RunRow[] = [];
  let duplicates = 0;

  for (const spec of input.engines) {
    const { run, duplicate } = await insertRun(
      buildRunRow({
        workspaceId: input.workspaceId,
        batchId,
        kind: input.kind,
        engine: spec.engine,
        collectionMethod: spec.collectionMethod,
        vendor: spec.vendor,
        market: input.market,
        language: input.language,
        scheduledFor: input.scheduledFor,
        runKey: runKeyFor(input.runKeyPrefix, spec.engine, spec.collectionMethod),
        promptIds,
        expectedCount: input.promptJobs.length,
        deadlineAt: deadlineFor(spec.engine, spec.collectionMethod, input.kind, now),
      }),
      deps
    );
    if (duplicate || !run) {
      duplicates += 1;
      continue;
    }
    runs.push(run);
  }
  return { batchId, runs, duplicates };
}

/**
 * Conditional claim: only an open run whose lock is empty or stale can be taken. Two passes
 * (unlocked, then stale) keep the predicate expressible without an OR filter; each pass is
 * a single conditional UPDATE so two runners can never both win.
 */
export async function claimRun(runId: string, runnerId: string, deps: PipelineDeps): Promise<boolean> {
  const supabase = requireDb(deps);
  const now = deps.now();
  const patch = { locked_at: now.toISOString(), locked_by: runnerId };

  const { data: fresh } = await supabase
    .from("visibility_runs")
    .update(patch)
    .eq("id", runId)
    .in("status", [...OPEN_RUN_STATUSES])
    .is("locked_at", null)
    .select("id");
  if (Array.isArray(fresh) && fresh.length > 0) return true;

  const staleBefore = new Date(now.getTime() - STALE_LOCK_MINUTES * 60_000).toISOString();
  const { data: stale } = await supabase
    .from("visibility_runs")
    .update(patch)
    .eq("id", runId)
    .in("status", [...OPEN_RUN_STATUSES])
    .lt("locked_at", staleBefore)
    .select("id");
  return Array.isArray(stale) && stale.length > 0;
}

export type RunPatch = Partial<Omit<RunRow, "id" | "workspace_id" | "created_at">>;

export async function markRun(runId: string, patch: RunPatch, deps: PipelineDeps): Promise<void> {
  const supabase = requireDb(deps);
  const { error } = await supabase.from("visibility_runs").update(patch).eq("id", runId);
  if (error) throw new Error(`visibility_runs update failed (${error.code ?? "unknown"})`);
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

export async function listBatchRuns(batchId: string, deps: PipelineDeps): Promise<RunRow[]> {
  const supabase = requireDb(deps);
  const { data } = await supabase
    .from("visibility_runs")
    .select("*")
    .eq("batch_id", batchId)
    .order("created_at", { ascending: true });
  return (data as RunRow[] | null) ?? [];
}

/** True when any workspace already has a scheduled batch for the UTC day. */
export async function hasScheduledBatchForDay(day: string, deps: PipelineDeps): Promise<boolean> {
  const supabase = requireDb(deps);
  const { data } = await supabase
    .from("visibility_runs")
    .select("id")
    .like("run_key", `sched:${day}:%`)
    .limit(1);
  return Array.isArray(data) && data.length > 0;
}

/** Prompt texts are re-read at execution time so an edited prompt is never run from a stale copy. */
export async function loadPromptJobs(workspaceId: string, promptIds: string[], deps: PipelineDeps): Promise<PromptJob[]> {
  if (promptIds.length === 0) return [];
  const supabase = requireDb(deps);
  const { data } = await supabase
    .from("kb_prompts")
    .select("id, prompt_text, is_branded")
    .eq("workspace_id", workspaceId)
    .in("id", promptIds);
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
  return promptIds.map((id) => byId.get(id)).filter((job): job is PromptJob => Boolean(job));
}
