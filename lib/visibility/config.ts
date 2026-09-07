import { getTrackedPlatforms } from "@/lib/platforms";
import {
  INDETERMINATE_MIN_LENGTH,
  INDETERMINATE_PHRASES,
  SCORE_VERSION_V2,
  type TrackedPlatformId,
} from "./constants";

export function isVisibilityV2Enabled(): boolean {
  const flag = process.env.VISIBILITY_V2_ENABLED?.trim().toLowerCase();
  if (flag === "false" || flag === "0") return false;
  return true;
}

export function visibilityV2CutoffDate(): string | null {
  const raw = process.env.VISIBILITY_V2_CUTOFF_DATE?.trim();
  return raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;
}

export function monthlyCallBudget(): number {
  const parsed = Number.parseInt(
    process.env.VISIBILITY_MONTHLY_CALL_BUDGET ?? "4500",
    10
  );
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 4500;
}

export function cronSecret(): string {
  return process.env.VISIBILITY_CRON_SECRET?.trim() ?? "";
}

export function activeScoreVersion(): string {
  return isVisibilityV2Enabled() ? SCORE_VERSION_V2 : "v1_legacy";
}

export function resolveTrackedPlatforms(
  configured?: Array<TrackedPlatformId | string>
): Array<TrackedPlatformId | string> {
  if (configured && configured.length > 0) return configured;
  // Never fall back to the raw roster: an omitted option would score coverage
  // against engines we never scan (only ChatGPT + Claude are wired), which
  // silently deflates every visibility score.
  return getTrackedPlatforms();
}
