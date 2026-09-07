// Run Now + onboarding first scan: insert the batch rows and return at once. The caller kicks
// execution (after() in the route, or the tick picks the queued rows up within five minutes).
import { randomUUID } from "node:crypto";
import { canRunOnDemand } from "./budgets";
import { COLLECTOR_ONLY_ENGINES } from "./constants";
import type { PipelineDeps } from "./deps";
import { utcDay } from "./hash";
import { loadWorkspaceRoster, methodFor } from "./roster";
import { createBatch, StorageUnavailableError, vendorFor, type BatchEngine } from "./runs-store";
import { loadWorkspacePrompts } from "./scheduler";

export interface EnqueueInput {
  workspaceId: string;
  kind: "on_demand" | "onboarding";
  requestedBy: string;
}

export type EnqueueResult =
  | { ok: true; batchId: string; runs: number }
  | { ok: false; reason: "quota" | "no_engines" | "duplicate" | "unavailable" | "no_prompts"; message: string };

export const ONBOARDING_RUN_KEY_PREFIX = "onboarding:v3";

export async function enqueueOnDemandBatch(input: EnqueueInput, deps: PipelineDeps): Promise<EnqueueResult> {
  if (!deps.supabase) return { ok: false, reason: "unavailable", message: "Storage unavailable" };
  try {
    const roster = await loadWorkspaceRoster(input.workspaceId, deps);
    if (roster.entitledEngines.length === 0) {
      return { ok: false, reason: "no_engines", message: "No engines are available for this workspace yet." };
    }
    if (input.kind === "on_demand") {
      const quota = await canRunOnDemand(input.workspaceId, roster.plan, deps);
      if (!quota.allowed) {
        return {
          ok: false,
          reason: "quota",
          message: `You've used all ${quota.limit} Run Now scans on your plan this month. The counter resets on the 1st.`,
        };
      }
    }

    const promptJobs = await loadWorkspacePrompts(input.workspaceId, roster.plan, deps);
    if (promptJobs.length === 0) {
      return { ok: false, reason: "no_prompts", message: "Add at least one prompt before running a scan." };
    }

    // API engines answer through their APIs; collector-only engines queue to the collector with
    // the on-demand window because they have no API at all.
    const engines: BatchEngine[] = roster.entitledEngines.map((engine) => {
      const collectionMethod = COLLECTOR_ONLY_ENGINES.includes(engine) ? "browser_collector" : methodFor(engine, input.kind, roster);
      return { engine, collectionMethod, vendor: vendorFor(engine, collectionMethod) };
    });

    const batchId = randomUUID();
    const created = await createBatch(
      {
        workspaceId: input.workspaceId,
        kind: input.kind,
        engines,
        market: roster.market,
        language: roster.language,
        scheduledFor: utcDay(deps.now()),
        promptJobs,
        runKeyPrefix: input.kind === "onboarding" ? ONBOARDING_RUN_KEY_PREFIX : `ondemand:${batchId}`,
        batchId,
      },
      deps
    );
    if (created.runs.length === 0) {
      return { ok: false, reason: "duplicate", message: "This scan already exists." };
    }
    return { ok: true, batchId: created.batchId, runs: created.runs.length };
  } catch (err) {
    if (err instanceof StorageUnavailableError) {
      return { ok: false, reason: "unavailable", message: "Storage unavailable" };
    }
    return { ok: false, reason: "unavailable", message: "Could not queue the scan." };
  }
}
