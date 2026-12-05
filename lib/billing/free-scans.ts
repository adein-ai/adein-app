// Free trial scans: the onboarding scan (day 0) and one re-check on day 7, for an unpaid workspace.
// Nothing here grants access to paid features; it only answers "may this unpaid workspace run its
// next free scan, and when". The run-now route is the only caller that acts on it.
import type { WorkspaceAccess } from "./entitlements";
import { MAX_RUN_ATTEMPTS } from "@/lib/visibility/v3/constants";
import type { PipelineDeps } from "@/lib/visibility/v3/deps";
import { onboardingState, trialRecheckState, type OnboardingState, type TrialRecheckState } from "@/lib/visibility/v3/runs-store";

export const FREE_SCANS_TOTAL = 2;

export type FreeScanStepState =
  /** Can be started now. */
  | "available"
  /** Not open yet (the re-check before day 7, or before the first scan exists). */
  | "waiting"
  | "running"
  | "done"
  /** Every allowed attempt was used and none delivered. */
  | "exhausted";

export interface FreeScanSummary {
  /** True only for an unpaid workspace on the free trial; paid and dry-run workspaces are not. */
  eligible: boolean;
  total: number;
  /** Free scans that delivered answers. */
  used: number;
  first: { state: FreeScanStepState };
  recheck: { state: FreeScanStepState; availableAt: string | null };
  /** Which free scan a Run Now click would start right now, if any. */
  next: "first" | "recheck" | null;
}

function stepState(state: OnboardingState): FreeScanStepState {
  if (state.completed) return "done";
  if (state.inFlight) return "running";
  if (state.attempts >= MAX_RUN_ATTEMPTS) return "exhausted";
  return "available";
}

/** Pure: the summary from the two run-state reads. */
export function summarizeFreeScans(
  eligible: boolean,
  first: OnboardingState,
  recheck: TrialRecheckState,
  now: Date = new Date()
): FreeScanSummary {
  const firstState = stepState(first);
  let recheckState = stepState(recheck);
  // The re-check opens on day 7 after the first onboarding batch. It needs a day 0, and it never
  // runs alongside a first scan that is still open (a delivered or exhausted first scan is fine:
  // the trial clock started at day 0 either way).
  if (recheckState === "available") {
    const opensAt = recheck.availableAt ? Date.parse(recheck.availableAt) : NaN;
    if (!Number.isFinite(opensAt) || now.getTime() < opensAt || firstState === "running" || firstState === "available") {
      recheckState = "waiting";
    }
  }
  const used = (firstState === "done" ? 1 : 0) + (recheckState === "done" ? 1 : 0);
  const next = !eligible
    ? null
    : firstState === "available"
      ? "first"
      : recheckState === "available"
        ? "recheck"
        : null;
  return {
    eligible,
    total: FREE_SCANS_TOTAL,
    used,
    first: { state: firstState },
    recheck: { state: recheckState, availableAt: recheck.availableAt },
    next,
  };
}

/**
 * A workspace that never paid is on the free trial: no entitlement at all, or only an abandoned
 * checkout (a provider row with no confirmed payment). Paid, grace, cancel-at-period-end, dry-run,
 * manual pilots and lapsed subscribers are not: a lapsed customer resubscribes rather than
 * collecting a trial scan.
 */
export function isOnFreeTrial(
  access: Pick<WorkspaceAccess, "active" | "isDryRun" | "enforcementAvailable" | "source"> & { everPaid?: boolean }
): boolean {
  if (!access.enforcementAvailable || access.active || access.isDryRun) return false;
  if (access.source === "none") return true;
  return (access.source === "stripe" || access.source === "razorpay") && access.everPaid === false;
}

/** Reads both run states; throws on storage errors so callers fail closed. Needs only storage and the clock. */
export async function getFreeScanSummary(
  workspaceId: string,
  access: Pick<WorkspaceAccess, "active" | "isDryRun" | "enforcementAvailable" | "source"> & { everPaid?: boolean },
  storage: Pick<PipelineDeps, "supabase" | "now">
): Promise<FreeScanSummary> {
  // The run-state readers touch only deps.supabase (requireDb), so a storage-only deps is enough.
  const deps = storage as PipelineDeps;
  const [first, recheck] = await Promise.all([
    onboardingState(workspaceId, deps),
    trialRecheckState(workspaceId, deps),
  ]);
  return summarizeFreeScans(isOnFreeTrial(access), first, recheck, deps.now());
}

/** The customer-facing sentence for a refused free scan; never a machine code. */
export function freeScanRefusal(summary: FreeScanSummary): string {
  if (summary.recheck.state === "waiting" && summary.recheck.availableAt) {
    // Server-side: the viewer's zone is unknown, so the exact moment is stated in UTC (the dashboard
    // card shows it in local time).
    const at = new Date(summary.recheck.availableAt);
    const day = at.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
    const time = at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" });
    return `Your next free scan opens on ${day} at ${time} UTC. Subscribe to run scans whenever you need them.`;
  }
  if (summary.first.state === "running" || summary.recheck.state === "running") {
    return "Your free scan is still running. Results appear here as they arrive.";
  }
  return "You've used both free scans. Subscribe to keep tracking your AI visibility.";
}
