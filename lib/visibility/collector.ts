import { getWorkspacePromptQuota } from "@/lib/plan";
import { runMultiPlatformScan } from "@/lib/llm/run-platform-scan";
import type { ScanPlatformId } from "@/lib/llm/types";
import { promptTopicLabel } from "@/lib/prompts";
import { getEnabledScanPlatforms, getTrackedPlatforms } from "@/lib/platforms";
import { getWorkspaceScanContextById } from "@/lib/workspace-scan-context";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { mergePlatformSamples } from "./adapters";
import { buildAliasList } from "./parser";
import {
  countMonthlySamples,
  loadBrandAliases,
  logSampleFailure,
  persistVisibilitySamples,
  sampleInputToPersistRow,
} from "./sample-store";
import {
  SAMPLES_PER_DAY_DEFAULT,
  SAMPLES_WARMUP_COUNT,
  SAMPLES_WARMUP_DAYS,
  type SampleSlot,
} from "./constants";
import { monthlyCallBudget } from "./config";

function utcDateString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function currentSampleSlot(date: Date): SampleSlot {
  const hour = date.getUTCHours();
  return hour < 12 ? "morning" : "evening";
}

function samplesNeededForPrompt(promptCreatedAt: Date, now: Date): number {
  const ageDays = Math.floor(
    (now.getTime() - promptCreatedAt.getTime()) / (24 * 60 * 60 * 1000)
  );
  if (ageDays < SAMPLES_WARMUP_DAYS) return SAMPLES_WARMUP_COUNT;
  return SAMPLES_PER_DAY_DEFAULT;
}

function runsForPromptInSlot(totalDailySamples: number, slot: SampleSlot): number {
  if (totalDailySamples <= SAMPLES_PER_DAY_DEFAULT) return 1;
  // Warm-up 3/day split: 2 in morning, 1 in evening
  return slot === "morning" ? 2 : 1;
}

export async function collectSamplesForWorkspace(
  workspaceId: string,
  slotOverride?: SampleSlot
): Promise<{ samplesWritten: number; failures: number }> {
  const context = await getWorkspaceScanContextById(workspaceId);
  if (!context) {
    throw new Error("Workspace is not configured for sample collection");
  }

  const monthlyCount = await countMonthlySamples(workspaceId);
  if (monthlyCount >= monthlyCallBudget()) {
    return { samplesWritten: 0, failures: 0 };
  }

  const now = new Date();
  const sampleDate = utcDateString(now);
  const sampleSlot = slotOverride ?? currentSampleSlot(now);

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    throw new Error("Supabase service is not configured");
  }

  const { data: promptRows } = await supabase
    .from("kb_prompts")
    .select("prompt_text, created_at")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: true });

  const createdAtByPrompt = new Map<string, string>();
  for (const row of promptRows ?? []) {
    const promptText = String(row.prompt_text ?? "").trim();
    if (!promptText) continue;
    const key = promptText.toLowerCase();
    if (!createdAtByPrompt.has(key)) {
      createdAtByPrompt.set(key, String(row.created_at ?? now.toISOString()));
    }
  }

  const promptQuota = await getWorkspacePromptQuota(workspaceId);
  const prompts = context.promptTexts
    .slice(0, promptQuota)
    .map((promptText) => ({
      topic: promptTopicLabel(promptText),
      prompt: promptText,
      createdAt:
        createdAtByPrompt.get(promptText.trim().toLowerCase()) ??
        now.toISOString(),
    }));

  if (prompts.length === 0) {
    return { samplesWritten: 0, failures: 0 };
  }

  const configuredPlatforms = getEnabledScanPlatforms();
  const trackedPlatforms = getTrackedPlatforms();
  const extraAliases = await loadBrandAliases(workspaceId);
  const aliases = buildAliasList(context.brandName, extraAliases);

  let failures = 0;
  const persistRows = [];

  for (const platform of trackedPlatforms) {
    if (!configuredPlatforms.includes(platform as ScanPlatformId)) {
      continue;
    }

    for (const prompt of prompts) {
      const totalDailySamples = samplesNeededForPrompt(
        new Date(prompt.createdAt),
        now
      );
      const runsThisSlot = runsForPromptInSlot(totalDailySamples, sampleSlot);

      for (let runIndex = 1; runIndex <= runsThisSlot; runIndex += 1) {
        try {
          const platformResults = await runMultiPlatformScan({
            platforms: [platform as ScanPlatformId],
            brandName: context.brandName,
            category: context.industry,
            prompts: [{ topic: prompt.topic, prompt: prompt.prompt }],
          });

          const samples = mergePlatformSamples(
            platformResults,
            now.toISOString(),
            aliases
          );

          for (const sample of samples) {
            persistRows.push(
              sampleInputToPersistRow(
                workspaceId,
                sample,
                sampleDate,
                sampleSlot,
                runIndex
              )
            );
          }
        } catch (error) {
          failures += 1;
          const message =
            error instanceof Error ? error.message : "Unknown collection error";
          await logSampleFailure({
            workspaceId,
            platform,
            promptText: prompt.prompt,
            sampleDate,
            sampleSlot,
            errorCode: "collection_failed",
            errorMessage: message,
          });
        }
      }
    }
  }

  if (persistRows.length === 0) {
    return { samplesWritten: 0, failures };
  }

  const { inserted } = await persistVisibilitySamples(persistRows);
  return { samplesWritten: inserted, failures };
}

export async function collectSamplesForAllWorkspaces(): Promise<{
  workspaces: number;
  samplesWritten: number;
  failures: number;
}> {
  const { getSupabaseAdmin } = await import("@/lib/supabase/server");
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    throw new Error("Supabase service is not configured");
  }

  const { data: workspaces } = await supabase
    .from("workspaces")
    .select("id")
    .eq("status", "active");

  let samplesWritten = 0;
  let failures = 0;

  const { getWorkspaceAccess } = await import("@/lib/billing/entitlements");

  for (const row of workspaces ?? []) {
    try {
      // Cost protection: skip unentitled workspaces (billing enforcement).
      const access = await getWorkspaceAccess(String(row.id));
      if (!access.active) continue;
      const result = await collectSamplesForWorkspace(String(row.id));
      samplesWritten += result.samplesWritten;
      failures += result.failures;
    } catch {
      failures += 1;
    }
  }

  return {
    workspaces: workspaces?.length ?? 0,
    samplesWritten,
    failures,
  };
}

// exported for tests
export { samplesNeededForPrompt, currentSampleSlot, runsForPromptInSlot };
