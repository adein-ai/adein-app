// Daily scheduling: every prompt is refreshed once per cadence via stable rolling slices,
// and workspaces are staggered by a deterministic day offset so brands do not all hit day 0.
import { isV3EnabledForWorkspace } from "./config";
import type { EngineId } from "./constants";
import type { PipelineDeps } from "./deps";
import { promptHash, utcDay } from "./hash";
import { v3LimitsForPlan } from "./plans";
import { loadWorkspaceRoster, methodFor } from "./roster";
import { createBatch, StorageUnavailableError, vendorFor, type BatchEngine } from "./runs-store";
import { createShadowRuns } from "./shadow";
import type { PromptJob, RunRow } from "./types";
import { executeRun } from "./worker";

/**
 * Stable rolling slice: ids sorted, split into `cadenceDays` contiguous slices whose sizes differ
 * by at most one; slice `dayIndex mod cadenceDays` is due today. Adding a prompt shifts at most
 * its neighbours, never reshuffles the whole rotation.
 */
export function sliceForDay(promptIds: string[], cadenceDays: number, dayIndex: number): string[] {
  const cadence = Math.max(1, Math.floor(cadenceDays));
  const sorted = [...promptIds].sort();
  const n = sorted.length;
  const k = ((Math.floor(dayIndex) % cadence) + cadence) % cadence;
  const base = Math.floor(n / cadence);
  const remainder = n % cadence;
  const start = k * base + Math.min(k, remainder);
  const size = base + (k < remainder ? 1 : 0);
  return sorted.slice(start, start + size);
}

/** Deterministic per-workspace offset so a fleet of brands spreads across the cadence. */
export function workspaceJitter(workspaceId: string): number {
  let hash = 0;
  for (const ch of workspaceId) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return Math.abs(hash) % 1000;
}

/** Days since the epoch for a YYYY-MM-DD UTC day, plus the workspace jitter. */
export function dayIndexFor(workspaceId: string, day: string): number {
  const [y, m, d] = day.split("-").map((part) => Number.parseInt(part, 10));
  const epochDays = Math.floor(Date.UTC(y, (m || 1) - 1, d || 1) / 86_400_000);
  return epochDays + workspaceJitter(workspaceId);
}

export interface ScheduledBatchPlan {
  workspaceId: string;
  engines: BatchEngine[];
  promptJobs: PromptJob[];
  market: string;
  language: string;
  /** Slice index of the day (0..cadence-1), embedded in the run key. */
  slice: number;
}

interface PromptRow {
  id: string;
  prompt_text: string;
  is_branded: boolean | null;
}

/** Plan-capped prompt list: branded prompts first (capped), then the rest, total capped. */
export function applyPromptCaps(rows: PromptRow[], plan: string): PromptJob[] {
  const limits = v3LimitsForPlan(plan);
  const toJob = (row: PromptRow): PromptJob | null => {
    const text = String(row.prompt_text ?? "").trim();
    if (!text) return null;
    return { promptId: String(row.id), promptText: text, promptHash: promptHash(text), isBranded: Boolean(row.is_branded) };
  };
  const jobs = rows.map(toJob).filter((j): j is PromptJob => Boolean(j));
  const branded = jobs.filter((j) => j.isBranded).slice(0, limits.brandedPrompts);
  const unbranded = jobs.filter((j) => !j.isBranded);
  return [...branded, ...unbranded].slice(0, limits.prompts);
}

export async function loadWorkspacePrompts(workspaceId: string, plan: string, deps: PipelineDeps): Promise<PromptJob[]> {
  if (!deps.supabase) throw new StorageUnavailableError();
  const { data } = await deps.supabase
    .from("kb_prompts")
    .select("id, prompt_text, is_branded")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: true });
  return applyPromptCaps((data ?? []) as PromptRow[], plan);
}

export async function planScheduledBatches(now: Date, deps: PipelineDeps): Promise<ScheduledBatchPlan[]> {
  if (!deps.supabase) throw new StorageUnavailableError();
  const day = utcDay(now);
  const { data: workspaces } = await deps.supabase.from("workspaces").select("id").eq("status", "active");
  const plans: ScheduledBatchPlan[] = [];

  for (const row of (workspaces ?? []) as Array<{ id: string }>) {
    const workspaceId = String(row.id);
    if (!isV3EnabledForWorkspace(workspaceId)) continue;
    try {
      const access = await deps.getWorkspaceAccess(workspaceId);
      if (!access.active) continue;
      const roster = await loadWorkspaceRoster(workspaceId, deps);
      if (roster.entitledEngines.length === 0) continue;
      const limits = v3LimitsForPlan(roster.plan);
      const prompts = await loadWorkspacePrompts(workspaceId, roster.plan, deps);
      if (prompts.length === 0) continue;

      const dayIndex = dayIndexFor(workspaceId, day);
      const dueIds = new Set(sliceForDay(prompts.map((p) => p.promptId ?? p.promptHash), limits.cadenceDays, dayIndex));
      const promptJobs = prompts.filter((p) => dueIds.has(p.promptId ?? p.promptHash));
      if (promptJobs.length === 0) continue;

      const engines: BatchEngine[] = roster.entitledEngines.map((engine: EngineId) => {
        const collectionMethod = methodFor(engine, "scheduled", roster);
        return { engine, collectionMethod, vendor: vendorFor(engine, collectionMethod) };
      });
      const markets = roster.plan === "pro" ? roster.markets.slice(0, limits.markets) : [roster.market];
      for (const market of markets) {
        plans.push({
          workspaceId,
          engines,
          promptJobs,
          market,
          language: roster.language,
          slice: ((dayIndex % limits.cadenceDays) + limits.cadenceDays) % limits.cadenceDays,
        });
      }
    } catch {
      // one broken workspace must not stop the fleet; the tick alerts on stuck work separately
    }
  }
  return plans;
}

export interface ScheduledBatchesResult {
  batches: number;
  runs: RunRow[];
  duplicates: number;
}

/** Create today's batches for every planned workspace. Execution is the worker's job. */
export async function createScheduledBatches(now: Date, deps: PipelineDeps): Promise<ScheduledBatchesResult> {
  const day = utcDay(now);
  const plans = await planScheduledBatches(now, deps);
  const result: ScheduledBatchesResult = { batches: 0, runs: [], duplicates: 0 };
  for (const plan of plans) {
    try {
      // Market is part of the prefix so a multi-market Pro brand gets one run per engine per market.
      const created = await createBatch(
        {
          workspaceId: plan.workspaceId,
          kind: "scheduled",
          engines: plan.engines,
          market: plan.market,
          language: plan.language,
          scheduledFor: day,
          promptJobs: plan.promptJobs,
          runKeyPrefix: `sched:${day}:${plan.slice}:${plan.market}`,
        },
        deps
      );
      result.batches += created.runs.length > 0 ? 1 : 0;
      result.runs.push(...created.runs);
      result.duplicates += created.duplicates;
    } catch {
      // storage failure on one workspace; the rest still get their day
    }
  }
  return result;
}

export interface RunScheduledResult extends ScheduledBatchesResult {
  executed: number;
  queued: number;
  /** Shadow (API re-ask) runs created alongside the collector ChatGPT batches. */
  shadowRuns: number;
}

/**
 * Create today's batches, then start them: asynchronous submissions (collector, Claude batch) are
 * cheap and all go out now; inline API runs are bounded by `maxRuns` and the rest wait for the tick.
 */
export async function runScheduledBatches(now: Date, deps: PipelineDeps, maxRuns = 10): Promise<RunScheduledResult> {
  const created = await createScheduledBatches(now, deps);
  // Shadow runs are best-effort: a failure here must never cost a customer its day.
  let shadow: RunRow[] = [];
  try {
    shadow = await createShadowRuns(now, created.runs, deps);
  } catch {
    shadow = [];
  }
  const isSubmission = (run: RunRow) =>
    (run.collection_method === "browser_collector" && run.engine !== "ai_overview") ||
    (run.collection_method === "api" && run.engine === "claude");
  let executed = 0;
  let inline = 0;
  for (const run of [...created.runs, ...shadow]) {
    const submission = isSubmission(run);
    if (!submission && inline >= maxRuns) continue;
    try {
      await executeRun(run.id, deps);
      executed += 1;
      if (!submission) inline += 1;
    } catch {
      // the run row records its own failure; keep the rest of the fleet moving
    }
  }
  return { ...created, executed, queued: created.runs.length + shadow.length - executed, shadowRuns: shadow.length };
}
