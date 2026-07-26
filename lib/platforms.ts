import { getAnthropicApiKey, getOpenAIApiKey } from "@/lib/config";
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
  try {
    if (platform === "chatgpt") {
      getOpenAIApiKey();
      return true;
    }
    if (platform === "claude") {
      getAnthropicApiKey();
      return true;
    }
    // Perplexity, Gemini, Copilot integrations pending API wiring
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

export function getAllPlatformLabels(): string[] {
  return SCAN_PLATFORM_ORDER.map((platform) => SCAN_PLATFORM_LABELS[platform]);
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
