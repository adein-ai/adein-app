import { isApiEngineConfigured } from "@/lib/visibility/v3/engines";
import type { ScanPlatformId } from "@/lib/llm/types";
import { TRACKED_PLATFORMS, type TrackedPlatformId } from "@/lib/visibility/constants";

export const SCAN_PLATFORM_ORDER: ScanPlatformId[] = [
  "chatgpt",
  "claude",
  "perplexity",
  "gemini",
  "copilot",
];

export const SCAN_PLATFORM_LABELS: Record<ScanPlatformId, string> = {
  chatgpt: "ChatGPT",
  claude: "Claude",
  perplexity: "Perplexity",
  gemini: "Gemini",
  copilot: "Copilot",
};

export function isScanPlatformConfigured(platform: ScanPlatformId): boolean {
  // The legacy generators are gone; "configured" now means the v3 API engine
  // for this platform has a key. Copilot has no API engine and reads false.
  return isApiEngineConfigured(platform);
}

export function getEnabledScanPlatforms(): ScanPlatformId[] {
  const enabled = SCAN_PLATFORM_ORDER.filter(isScanPlatformConfigured);
  if (enabled.length === 0) {
    throw new Error("No LLM API keys are configured on the server");
  }
  return enabled;
}

export function getTrackedPlatforms(): TrackedPlatformId[] {
  // Track only platforms that are actually enabled (API key configured):
  // scoring a brand's "LLM coverage" against engines we never scan silently
  // deflates every visibility score (UI_Fixes B3). Falls back to the full
  // roster when no keys are configured (tests / client bundles).
  try {
    return getEnabledScanPlatforms() as TrackedPlatformId[];
  } catch {
    return [...TRACKED_PLATFORMS];
  }
}

export function getActivePlatformLabels(): string[] {
  return getEnabledScanPlatforms().map(
    (platform) => SCAN_PLATFORM_LABELS[platform]
  );
}

export function scanPlatformIdFromFilter(
  filter: string
): ScanPlatformId | null {
  if (
    filter === "chatgpt" ||
    filter === "claude" ||
    filter === "perplexity" ||
    filter === "gemini" ||
    filter === "copilot"
  ) {
    return filter;
  }
  return null;
}

export function isPlatformDegraded(platform: ScanPlatformId): boolean {
  return !isScanPlatformConfigured(platform);
}
