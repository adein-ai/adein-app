/**
 * Rollout controls for visibility V2
 *
 * Canary: set VISIBILITY_V2_ENABLED=true for internal workspaces first
 * Rollback: set VISIBILITY_V2_ENABLED=false to restore legacy scan read path
 * Cutoff: VISIBILITY_V2_CUTOFF_DATE isolates trend lines by score_version
 */

import { isVisibilityV2Enabled, visibilityV2CutoffDate } from "./config";
import { SCORE_VERSION_V1, SCORE_VERSION_V2 } from "./constants";

export function shouldUseV2Trends(snapshotDate: string): boolean {
  if (!isVisibilityV2Enabled()) return false;
  const cutoff = visibilityV2CutoffDate();
  if (!cutoff) return true;
  return snapshotDate >= cutoff;
}

export function resolveTrendScoreVersion(): string {
  return isVisibilityV2Enabled() ? SCORE_VERSION_V2 : SCORE_VERSION_V1;
}

export interface RolloutStatus {
  v2Enabled: boolean;
  cutoffDate: string | null;
  activeScoreVersion: string;
}

export function getRolloutStatus(): RolloutStatus {
  return {
    v2Enabled: isVisibilityV2Enabled(),
    cutoffDate: visibilityV2CutoffDate(),
    activeScoreVersion: resolveTrendScoreVersion(),
  };
}
