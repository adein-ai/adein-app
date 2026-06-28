import { MAX_PROMPTS_PER_SCAN } from "@/lib/config";
import { promptTopicLabel } from "@/lib/prompts";
import { executeScanWithPrompts } from "@/lib/scan";
import { persistScanResult } from "@/lib/scan-store";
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

  const prompts = context.promptTexts
    .slice(0, MAX_PROMPTS_PER_SCAN)
    .map((promptText) => ({
      topic: promptTopicLabel(promptText),
      prompt: promptText,
    }));

  if (prompts.length === 0) {
    throw new Error("No prompts configured for this workspace");
  }

  const scan = await executeScanWithPrompts({
    brandInput: context.websiteUrl,
    brandName: context.brandName,
    category: context.industry,
    prompts,
  });

  const { scanId } = await persistScanResult({
    workspaceId: context.workspaceId,
    source: input.source,
    model: scan.model,
    brandWebsiteUrl: context.websiteUrl,
    result: scan,
  });

  return { scanId, brandName: context.brandName };
}
