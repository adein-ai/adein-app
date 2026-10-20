// Daily scheduling: every prompt is refreshed once per cadence via stable rolling slices,
// and workspaces are staggered by a deterministic day offset so brands do not all hit day 0.
import { isCampaignPaused, loadWorkspaceControls } from "./admin-controls";
import { loadBrandContext } from "./brand-context";
import { globalSpendGuard } from "./budgets";
import { isV3EnabledForWorkspace } from "./config";
import { dayOffset, DryRunPromptCountError, dryRunGrant, dryRunPromptCountAllowed, dryRunStartDay, isDryRunScanDay } from "./dry-run";
import type { EngineId } from "./constants";
import type { PipelineDeps } from "./deps";
import { promptHash, utcDay } from "./hash";
import { v3LimitsForPlan } from "./plans";
import { loadWorkspaceRoster, methodFor } from "./roster";
import {
  classifyJobs,
  createBatch,
  dedupeJobs,
  fetchAllByIdKeyset,
  isStorageError,
  StorageUnavailableError,
  vendorFor,
  workspacesScheduledForDay,
  type BatchEngine,
} from "./runs-store";
import { createShadowRuns } from "./shadow";
import type { BrandContext, PromptJob, RunRow } from "./types";
import { executeRun } from "./worker";

/**
 * Stable rolling slice: ids sorted, split into `cadenceDays` contiguous slices whose sizes differ
 * by at most one; slice `dayIndex mod cadenceDays` is due today.
 *
 * Known trade-off (L17, accepted): the slices are contiguous ranges over the SORTED id list, so
 * adding or removing a prompt shifts every later slice boundary by one. Within the cadence in
 * which the change happens, prompts at the moved boundaries can be asked twice or skipped once;
 * from the next cadence on the rotation is stable again. Coverage counts observed rows, so a
 * skipped prompt shows as a gap for that window rather than as a fake sample.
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

/**
 * Plan-capped prompt list: every prompt, branded or not, up to the plan total. Duplicate
 * normalised text collapses to one job (L10); an unflagged prompt that names the brand is
 * classified branded when the brand context is given (L8).
 */
export function applyPromptCaps(
  rows: PromptRow[],
  plan: string,
  brand: Pick<BrandContext, "brandName" | "aliases" | "competitors"> | null = null
): PromptJob[] {
  const limits = v3LimitsForPlan(plan);
  const toJob = (row: PromptRow): PromptJob | null => {
    const text = String(row.prompt_text ?? "").trim();
    if (!text) return null;
    return { promptId: String(row.id), promptText: text, promptHash: promptHash(text), isBranded: Boolean(row.is_branded) };
  };
  const jobs = classifyJobs(dedupeJobs(rows.map(toJob).filter((j): j is PromptJob => Boolean(j))), brand);
  return jobs.slice(0, limits.prompts);
}

export async function loadWorkspacePrompts(
  workspaceId: string,
  plan: string,
  deps: PipelineDeps,
  options: { strictDryRun?: boolean } = {}
): Promise<PromptJob[]> {
  if (!deps.supabase) throw new StorageUnavailableError();
  const { data } = await deps.supabase
    .from("kb_prompts")
    .select("id, prompt_text, is_branded")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: true });
  let brand: BrandContext | null = null;
  try {
    brand = await loadBrandContext(workspaceId, deps);
  } catch (err) {
    // Only a genuine "profile not found" is a workspace with no brand context (R4-L5). A storage fault
    // (brand_profiles or competitors) must not silently degrade the classifier: applyPromptCaps would
    // then see the stored is_branded flag alone and send an unflagged branded prompt as unbranded, which
    // the neutrality gate stores as an error row. Rethrow so the workspace is skipped this tick
    // and picked up by the next one instead.
    if (isStorageError(err)) throw err;
    brand = null;
  }
  const jobs = applyPromptCaps((data ?? []) as PromptRow[], plan, brand);
  // Dry-run brands run exactly 20 prompts after the plan caps (founder call 2026-09-27), or refuse:
  // the scheduler skips the brand (the status email then reports the missing scan) and Run Now
  // shows the count. strictDryRun (the onboarding scan, which fixes Day 0) turns an unreadable grant
  // into a refusal instead of a normal-plan run; elsewhere a transient read error must not block
  // normal customers, and the scheduler's dry-run branch reads strictly on its own.
  // Manual-only trials (2026-10-21) accept 1 to 20 prompts instead of exactly 20.
  const grant = await dryRunGrant(deps.supabase, workspaceId, { strict: options.strictDryRun });
  if (grant.dryRun && !dryRunPromptCountAllowed(jobs.length, grant.manualOnly)) {
    throw new DryRunPromptCountError(jobs.length, grant.manualOnly);
  }
  return jobs;
}

export async function planScheduledBatches(now: Date, deps: PipelineDeps): Promise<ScheduledBatchPlan[]> {
  if (!deps.supabase) throw new StorageUnavailableError();
  const day = utcDay(now);
  const supabase = deps.supabase;
  // Paged (L18) and skipped per workspace (L11): a workspace that already has today's batch is done,
  // every other one still gets its day even if an earlier tick crashed halfway through the fleet.
  const workspaces = await fetchAllByIdKeyset<{ id: string }>(() => supabase.from("workspaces").select("id").eq("status", "active"));
  const alreadyScheduled = await workspacesScheduledForDay(day, deps);
  const plans: ScheduledBatchPlan[] = [];
  // Operator pause (admin panel): nothing new is planned while the campaign is paused.
  if (await isCampaignPaused(supabase)) return plans;

  for (const row of workspaces) {
    const workspaceId = String(row.id);
    if (!isV3EnabledForWorkspace(workspaceId)) continue;
    if (alreadyScheduled.has(workspaceId)) continue;
    try {
      if ((await loadWorkspaceControls(workspaceId, supabase)).paused) continue;
      const access = await deps.getWorkspaceAccess(workspaceId);
      if (!access.active) continue;
      const roster = await loadWorkspaceRoster(workspaceId, deps);
      if (roster.entitledEngines.length === 0) continue;
      const limits = v3LimitsForPlan(roster.plan);
      const prompts = await loadWorkspacePrompts(workspaceId, roster.plan, deps);
      if (prompts.length === 0) continue;

      // Dry-run brands (founder call 2026-09-27): every prompt, only on Days 2-12 (even) after Day 0.
      let promptJobs: PromptJob[];
      let slice: number;
      const grant = await dryRunGrant(supabase, workspaceId, { strict: true });
      if (grant.dryRun) {
        // Manual-only trials never scan on a schedule: onboarding and Run Now only.
        if (grant.manualOnly) continue;
        const startDay = await dryRunStartDay(supabase, workspaceId);
        if (!startDay) continue;
        const offset = dayOffset(startDay, day);
        if (!isDryRunScanDay(offset)) continue;
        promptJobs = prompts;
        slice = offset;
      } else {
        const dayIndex = dayIndexFor(workspaceId, day);
        const dueIds = new Set(sliceForDay(prompts.map((p) => p.promptId ?? p.promptHash), limits.cadenceDays, dayIndex));
        promptJobs = prompts.filter((p) => dueIds.has(p.promptId ?? p.promptHash));
        slice = ((dayIndex % limits.cadenceDays) + limits.cadenceDays) % limits.cadenceDays;
      }
      if (promptJobs.length === 0) continue;

      const engines: BatchEngine[] = roster.entitledEngines.map((engine: EngineId) => {
        const collectionMethod = methodFor(engine, "scheduled", roster);
        return { engine, collectionMethod, vendor: vendorFor(engine, collectionMethod, roster.market) };
      });
      const markets = roster.plan === "pro" ? roster.markets.slice(0, limits.markets) : [roster.market];
      for (const market of markets) {
        plans.push({
          workspaceId,
          engines,
          promptJobs,
          market,
          language: roster.language,
          slice,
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
  /** True when the fleet-wide monthly spend guard stopped creation (nothing was created). */
  spendGuardBlocked: boolean;
}

/** Create today's batches for every planned workspace. Execution is the worker's job. */
export async function createScheduledBatches(now: Date, deps: PipelineDeps): Promise<ScheduledBatchesResult> {
  const day = utcDay(now);
  const result: ScheduledBatchesResult = { batches: 0, runs: [], duplicates: 0, spendGuardBlocked: false };
  // Fail closed (L4 / S6): no ledger, no new paid work.
  const guard = await globalSpendGuard(deps);
  if (!guard.allowed) {
    result.spendGuardBlocked = true;
    return result;
  }
  const plans = await planScheduledBatches(now, deps);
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
 * cheap and all go out now; inline API runs are bounded by `maxRuns` and by `deadlineMs` (an epoch
 * millisecond budget, L5) and the rest wait for the tick, which picks queued rows up regardless.
 */
export async function runScheduledBatches(
  now: Date,
  deps: PipelineDeps,
  maxRuns = 10,
  deadlineMs: number = Number.POSITIVE_INFINITY
): Promise<RunScheduledResult> {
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
    if (Date.now() > deadlineMs) break;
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
