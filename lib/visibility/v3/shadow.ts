// Shadow sample: 10% of every scheduled ChatGPT collector batch is re-asked through the API as a
// separate kind "shadow" run, so API-vs-collector drift is measurable per brand and per day.
// Shadow rows are never read by dashboards (the read model filters by kind).
import { SHADOW_SAMPLE_RATIO } from "./constants";
import type { PipelineDeps } from "./deps";
import { sha256, utcDay } from "./hash";
import { buildRunRow, deadlineFor, insertRun, StorageUnavailableError, vendorFor } from "./runs-store";
import type { RunRow } from "./types";

export const SHADOW_ENGINE = "chatgpt" as const;

export type ShadowSourceRun = Pick<
  RunRow,
  "id" | "workspace_id" | "batch_id" | "kind" | "engine" | "collection_method" | "market" | "language" | "prompt_ids"
>;

export interface ShadowRunPlan {
  workspaceId: string;
  /** Same batch as the collector run it shadows, so the pair joins on batch_id. */
  batchId: string;
  sourceRunId: string;
  market: string;
  language: string;
  scheduledFor: string;
  promptIds: string[];
  runKey: string;
}

/** ceil(n * 10%), never below one prompt for a non-empty batch. */
export function shadowSampleSize(promptCount: number): number {
  if (promptCount <= 0) return 0;
  return Math.max(1, Math.ceil(promptCount * SHADOW_SAMPLE_RATIO));
}

/** Stable per day: prompts ranked by sha256(day:id), so a re-run picks the same subset. */
export function pickShadowPrompts(day: string, promptIds: string[]): string[] {
  const unique = [...new Set(promptIds)];
  const size = shadowSampleSize(unique.length);
  return unique
    .map((id) => ({ id, rank: sha256(`${day}:${id}`) }))
    .sort((a, b) => (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0))
    .slice(0, size)
    .map((entry) => entry.id);
}

/** Market is part of the key: a multi-market Pro brand has one collector run per market. */
export function shadowRunKey(day: string, workspaceId: string, market: string): string {
  return `shadow:${day}:${workspaceId}:${market}`;
}

export function isShadowSource(run: ShadowSourceRun): boolean {
  return run.kind === "scheduled" && run.engine === SHADOW_ENGINE && run.collection_method === "browser_collector";
}

export function planShadowRuns(now: Date, scheduledRuns: ShadowSourceRun[]): ShadowRunPlan[] {
  const day = utcDay(now);
  const plans: ShadowRunPlan[] = [];
  for (const run of scheduledRuns) {
    if (!isShadowSource(run)) continue;
    const promptIds = pickShadowPrompts(day, run.prompt_ids ?? []);
    if (promptIds.length === 0) continue;
    plans.push({
      workspaceId: run.workspace_id,
      batchId: run.batch_id,
      sourceRunId: run.id,
      market: run.market,
      language: run.language,
      scheduledFor: day,
      promptIds,
      runKey: shadowRunKey(day, run.workspace_id, run.market),
    });
  }
  return plans;
}

/** Insert one queued API run per plan; a day already shadowed (same run key) is skipped. */
export async function createShadowRuns(now: Date, scheduledRuns: ShadowSourceRun[], deps: PipelineDeps): Promise<RunRow[]> {
  if (!deps.supabase) throw new StorageUnavailableError();
  if (!deps.isApiEngineConfigured(SHADOW_ENGINE)) return [];
  const runs: RunRow[] = [];
  for (const plan of planShadowRuns(now, scheduledRuns)) {
    const { run, duplicate } = await insertRun(
      buildRunRow({
        workspaceId: plan.workspaceId,
        batchId: plan.batchId,
        kind: "shadow",
        engine: SHADOW_ENGINE,
        collectionMethod: "api",
        vendor: vendorFor(SHADOW_ENGINE, "api"),
        market: plan.market,
        language: plan.language,
        scheduledFor: plan.scheduledFor,
        runKey: plan.runKey,
        promptIds: plan.promptIds,
        expectedCount: plan.promptIds.length,
        deadlineAt: deadlineFor(SHADOW_ENGINE, "api", "shadow", now),
      }),
      deps
    );
    if (run && !duplicate) runs.push(run);
  }
  return runs;
}
