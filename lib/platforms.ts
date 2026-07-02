import { getAnthropicApiKey, getOpenAIApiKey } from "@/lib/config";
import type { ScanPlatformId } from "@/lib/llm/types";

export const SCAN_PLATFORM_ORDER: ScanPlatformId[] = ["chatgpt", "claude"];

export const SCAN_PLATFORM_LABELS: Record<ScanPlatformId, string> = {
  chatgpt: "ChatGPT",
  claude: "Claude",
};

export function isScanPlatformConfigured(platform: ScanPlatformId): boolean {
  try {
    if (platform === "chatgpt") {
      getOpenAIApiKey();
      return true;
    }
    if (platform === "claude") {
      getAnthropicApiKey();
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function getEnabledScanPlatforms(): ScanPlatformId[] {
  const enabled = SCAN_PLATFORM_ORDER.filter(isScanPlatformConfigured);
  if (enabled.length === 0) {
    throw new Error("No LLM API keys are configured on the server");
  }
  return enabled;
}

export function getActivePlatformLabels(): string[] {
  return getEnabledScanPlatforms().map(
    (platform) => SCAN_PLATFORM_LABELS[platform]
  );
}

export function scanPlatformIdFromFilter(
  filter: string
): ScanPlatformId | null {
  if (filter === "chatgpt" || filter === "claude") return filter;
  return null;
}
