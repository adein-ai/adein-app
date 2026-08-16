import { getWorkspacePromptQuota } from "@/lib/plan";
import { promptTopicLabel } from "@/lib/prompts";
import { executeScanWithPrompts } from "@/lib/scan";
import { PersistedScanFailureError, persistScanResult } from "@/lib/scan-store";
import { clearScanLiveEvents, emitScanLiveEvent } from "@/lib/scan-live";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import {
  getWorkspaceScanContextById,
  type WorkspaceScanContext,
} from "@/lib/workspace-scan-context";

/**
 * A scan that dies must leave a trace, otherwise the only evidence is a log
 * line nobody reads. Every dashboard read filters status = 'completed', so a
 * failed row is invisible to the product and visible to support. score and
 * mention_rate are NOT NULL placeholders on a row that carries no numbers —
 * nothing renders them.
 */
async function recordFailedScan(input: {
  source: "run_now" | "scheduled" | "onboarding";
  context: WorkspaceScanContext;
  promptCount: number;
  message: string;
}): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;

  const now = new Date().toISOString();
  const { error } = await supabase.from("scans").insert({
    workspace_id: input.context.workspaceId,
    source: input.source,
    status: "failed",
    model: "unknown",
    brand_name: input.context.brandName,
    category: input.context.industry,
    score: 0,
    mention_rate: 0,
    avg_position: null,
    sentiment: "not mentioned",
    prompt_count: input.promptCount,
    started_at: now,
    completed_at: now,
    metadata: { last_error: input.message.slice(0, 500) },
  });
  if (error) {
    console.error(
      JSON.stringify({ event: "scan_failure_not_recorded", message: error.message })
    );
  }
}

export async function runWorkspaceScan(input: {
  workspaceId: string;
  source: "run_now" | "scheduled" | "onboarding";
  context?: WorkspaceScanContext;
}): Promise<{ scanId: string; brandName: string }> {
  const context =
    input.context ?? (await getWorkspaceScanContextById(input.workspaceId));
  if (!context) {
    throw new Error("Workspace is not configured for scans");
  }

  const quota = await getWorkspacePromptQuota(context.workspaceId);
  const prompts = context.promptTexts
    .slice(0, quota)
    .map((promptText) => ({
      topic: promptTopicLabel(promptText),
      prompt: promptText,
    }));

  if (prompts.length === 0) {
    throw new Error("No prompts configured for this workspace");
  }

  // Clear stale live events, then emit one per answer as it lands so the
  // dashboard's first-scan feed shows real results during the wait.
  await clearScanLiveEvents(context.workspaceId);

  let scanId: string;
  try {
    const scan = await executeScanWithPrompts({
      brandInput: context.websiteUrl,
      brandName: context.brandName,
      category: context.industry,
      prompts,
      onResult: (platform, result) =>
        emitScanLiveEvent(context.workspaceId, {
          platform,
          prompt: result.prompt,
          mentioned: result.mentioned,
          position: result.position,
          summary: result.answerSummary,
        }),
    });

    ({ scanId } = await persistScanResult({
      workspaceId: context.workspaceId,
      source: input.source,
      model: scan.model,
      brandWebsiteUrl: context.websiteUrl,
      result: scan,
    }));
  } catch (err) {
    // persistScanResult already flipped its own row to 'failed' — recording
    // again here would leave two failed rows for one scan.
    if (err instanceof PersistedScanFailureError) throw err;
    // A dead scan wrote nothing at all before this — leave the row behind.
    await recordFailedScan({
      source: input.source,
      context,
      promptCount: prompts.length,
      message: err instanceof Error ? err.message : "Scan failed",
    });
    throw err;
  } finally {
    // Stored or crashed, the transient feed has served its purpose, a failed
    // scan must not replay its answers as live on the next attempt.
    await clearScanLiveEvents(context.workspaceId);
  }

  return { scanId, brandName: context.brandName };
}
