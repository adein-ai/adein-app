// Run Now + onboarding first scan: insert the batch rows and return at once. The caller kicks
// execution (after() in the route, or the tick picks the queued rows up within five minutes).
import { randomUUID } from "node:crypto";
import { isPurchasingPaused } from "./admin-controls";
import { DryRunPromptCountError } from "./dry-run";
import { canRunOnDemand, globalSpendGuard } from "./budgets";
import { COLLECTOR_ONLY_ENGINES, MAX_RUN_ATTEMPTS, TRIAL_RECHECK_RUN_KEY_PREFIX } from "./constants";
import type { PipelineDeps } from "./deps";
import { utcDay } from "./hash";
import { loadWorkspaceRoster, methodFor } from "./roster";
import { createBatch, hasCompletedV3Batch, onboardingState, StorageUnavailableError, trialRecheckState, vendorFor, type BatchEngine } from "./runs-store";
import { loadWorkspacePrompts } from "./scheduler";

export interface EnqueueInput {
  workspaceId: string;
  kind: "on_demand" | "onboarding";
  requestedBy: string;
  /**
   * The free day-7 trial re-check (kind "on_demand"): skips the paid Run Now quota, uses its own
   * run-key prefix and the same retry rule as the onboarding scan. Only the run-now route sets it,
   * and only for an unpaid workspace whose re-check is open.
   */
  freeRecheck?: boolean;
}

export type EnqueueResult =
  | { ok: true; batchId: string; runs: number; kind: "on_demand" | "onboarding" }
  | {
      ok: false;
      reason: "quota" | "no_engines" | "duplicate" | "unavailable" | "no_prompts" | "spend_guard";
      message: string;
    };

/**
 * Onboarding run keys carry the attempt number (L9): a failed or expired first scan can be retried,
 * while a delivered one (or one still in flight) blocks a second paid onboarding batch.
 */
export const ONBOARDING_RUN_KEY_PREFIX = "onboarding:v3";
export function onboardingRunKeyPrefix(attempt: number): string {
  return `${ONBOARDING_RUN_KEY_PREFIX}:a${attempt}`;
}

/** Run Now keys are day-scoped quota slots (R2-S1): `ondemand:<UTC day>:<slot>`; slot n is the n-th batch of the day. */
export function onDemandRunKeyPrefix(day: string, slot: number): string {
  return `ondemand:${day}:${slot}`;
}

/** Free day-7 re-check keys carry the attempt number, like onboarding keys (a failed one is retryable). */
export function trialRecheckRunKeyPrefix(attempt: number): string {
  return `${TRIAL_RECHECK_RUN_KEY_PREFIX}:a${attempt}`;
}

/**
 * Which kind a Run Now click is (L9 / R2-L8): onboarding while nothing has delivered AND fewer than
 * MAX_RUN_ATTEMPTS onboarding batches have been bought; otherwise on_demand, behind the plan quota
 * and the daily cap. Storage errors propagate so the caller fails closed.
 */
export async function resolveRunNowKind(workspaceId: string, deps: PipelineDeps): Promise<"onboarding" | "on_demand"> {
  if (await hasCompletedV3Batch(workspaceId, deps)) return "on_demand";
  const state = await onboardingState(workspaceId, deps);
  if (state.completed || state.attempts >= MAX_RUN_ATTEMPTS) return "on_demand";
  return "onboarding";
}

export async function enqueueOnDemandBatch(input: EnqueueInput, deps: PipelineDeps): Promise<EnqueueResult> {
  if (!deps.supabase) return { ok: false, reason: "unavailable", message: "Storage unavailable" };
  try {
    const roster = await loadWorkspaceRoster(input.workspaceId, deps);
    if (roster.entitledEngines.length === 0) {
      return { ok: false, reason: "no_engines", message: "No engines are available for this workspace yet." };
    }
    let onboardingAttempt = 1;
    let recheckAttempt = 1;
    let slot = 0;
    if (input.kind === "on_demand" && input.freeRecheck) {
      const state = await trialRecheckState(input.workspaceId, deps);
      if (state.completed) return { ok: false, reason: "quota", message: "Your free day-7 scan has already run." };
      if (state.inFlight) return { ok: false, reason: "duplicate", message: "Your free scan is still running." };
      if (state.attempts >= MAX_RUN_ATTEMPTS) {
        return { ok: false, reason: "quota", message: "Your free day-7 scan could not be completed. Subscribe to run scans." };
      }
      if (!state.availableAt || deps.now().getTime() < Date.parse(state.availableAt)) {
        return { ok: false, reason: "quota", message: "Your next free scan is not open yet." };
      }
      recheckAttempt = state.attempts + 1;
    } else if (input.kind === "on_demand") {
      const quota = await canRunOnDemand(input.workspaceId, roster.plan, deps);
      if (!quota.allowed) {
        return {
          ok: false,
          reason: "quota",
          message:
            quota.reason === "daily"
              ? `You've started ${quota.usedToday} Run Now scans today, the daily limit is ${quota.dailyLimit}. Try again tomorrow.`
              : `You've used all ${quota.limit} Run Now scans on your plan this month. The counter resets on the 1st.`,
        };
      }
      slot = quota.usedToday + 1;
    } else {
      const state = await onboardingState(input.workspaceId, deps);
      if (state.completed) return { ok: false, reason: "duplicate", message: "The first scan has already run for this workspace." };
      if (state.inFlight) return { ok: false, reason: "duplicate", message: "The first scan is still running." };
      if (state.attempts >= MAX_RUN_ATTEMPTS) {
        // Onboarding is capped (R2-L8): further clicks are Run Now scans behind the quota, never free retries.
        return { ok: false, reason: "quota", message: `The first scan was attempted ${state.attempts} times. Further scans count as Run Now.` };
      }
      onboardingAttempt = state.attempts + 1;
    }

    // Fleet-wide monthly spend guard (L4 / S6): fails closed when the ledger is unreadable.
    const guard = await globalSpendGuard(deps);
    if (!guard.allowed) {
      return { ok: false, reason: "spend_guard", message: "Scanning is paused for now. Please try again later." };
    }
    // Operator pause (admin panel), same customer-facing wording.
    if (await isPurchasingPaused(input.workspaceId, deps.supabase)) {
      return { ok: false, reason: "spend_guard", message: "Scanning is paused for now. Please try again later." };
    }

    const promptJobs = await loadWorkspacePrompts(input.workspaceId, roster.plan, deps, { strictDryRun: input.kind === "onboarding" });
    if (promptJobs.length === 0) {
      return { ok: false, reason: "no_prompts", message: "Add at least one prompt before running a scan." };
    }

    // API engines answer through their APIs; collector-only engines queue to the collector with
    // the on-demand window because they have no API at all. An opted-out workspace has no
    // collector-only engines in `entitledEngines` (U2), so nothing is queued for them here.
    const engines: BatchEngine[] = roster.entitledEngines.map((engine) => {
      const collectionMethod = COLLECTOR_ONLY_ENGINES.includes(engine) ? "browser_collector" : methodFor(engine, input.kind, roster);
      return { engine, collectionMethod, vendor: vendorFor(engine, collectionMethod, roster.market) };
    });

    const batchId = randomUUID();
    const day = utcDay(deps.now());
    // The Run Now key is a day-scoped quota slot (R2-S1): two requests that both passed the
    // check-then-insert window compete for the same slot and the unique index rejects the loser.
    const created = await createBatch(
      {
        workspaceId: input.workspaceId,
        kind: input.kind,
        engines,
        market: roster.market,
        language: roster.language,
        scheduledFor: day,
        promptJobs,
        runKeyPrefix:
          input.kind === "onboarding"
            ? onboardingRunKeyPrefix(onboardingAttempt)
            : input.freeRecheck
              ? trialRecheckRunKeyPrefix(recheckAttempt)
              : onDemandRunKeyPrefix(day, slot),
        batchId,
        abortOnDuplicate: input.kind === "on_demand",
      },
      deps
    );
    if (created.runs.length === 0) {
      if (input.kind === "on_demand" && !input.freeRecheck && created.duplicates > 0) {
        return { ok: false, reason: "quota", message: "Another Run Now scan was started at the same moment. Check the dashboard before trying again." };
      }
      return { ok: false, reason: "duplicate", message: "This scan already exists." };
    }
    return { ok: true, batchId: created.batchId, runs: created.runs.length, kind: input.kind };
  } catch (err) {
    if (err instanceof StorageUnavailableError) {
      return { ok: false, reason: "unavailable", message: "Storage unavailable" };
    }
    if (err instanceof DryRunPromptCountError) return { ok: false, reason: "no_prompts", message: err.message };
    return { ok: false, reason: "unavailable", message: "Could not queue the scan." };
  }
}
