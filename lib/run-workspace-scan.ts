import { getWorkspacePromptQuota } from "@/lib/plan";
import { promptTopicLabel } from "@/lib/prompts";
import { executeScanWithPrompts } from "@/lib/scan";
import { persistScanResult } from "@/lib/scan-store";
import { clearScanLiveEvents, emitScanLiveEvent } from "@/lib/scan-live";
import {
  getWorkspaceScanContextById,
  type WorkspaceScanContext,
} from "@/lib/workspace-scan-context";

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

  let scanId: string;
  try {
    ({ scanId } = await persistScanResult({
      workspaceId: context.workspaceId,
      source: input.source,
      model: scan.model,
      brandWebsiteUrl: context.websiteUrl,
      result: scan,
    }));
  } finally {
    // Stored or crashed, the transient feed has served its purpose — a failed
    // scan must not replay its answers as live on the next attempt.
    await clearScanLiveEvents(context.workspaceId);
  }

  return { scanId, brandName: context.brandName };
}
