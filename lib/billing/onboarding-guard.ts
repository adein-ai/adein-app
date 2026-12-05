// Paid AI calls made from the onboarding endpoints are part of free scan 1 (setup). Once a workspace
// has finished onboarding, an unpaid workspace may not call them again: otherwise each endpoint is
// a free, uncapped AI call on the brand outside the two free scans (founder instruction 2026-12-05).
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { getWorkspaceAccess } from "./entitlements";

export interface OnboardingAiRefusal {
  error: "subscription_required";
  message: string;
  upgradeUrl: string;
}

/**
 * Null when the caller may use onboarding AI: no workspace yet, onboarding not finished, or an
 * active plan. Fails OPEN on read errors, because these endpoints sit on the signup path and are
 * already capped per user and globally by their rate limits; blocking signup on a transient read
 * would strand a new user, which is the bug this work removes.
 */
export async function onboardingAiRefusal(userId: string): Promise<OnboardingAiRefusal | null> {
  try {
    const workspace = await getUserPrimaryWorkspace(userId);
    if (!workspace || !workspace.onboardingCompleted) return null;
    const access = await getWorkspaceAccess(workspace.workspaceId);
    if (access.active || !access.enforcementAvailable) return null;
    return {
      error: "subscription_required",
      message: "Your setup is already saved. AI suggestions after setup need a subscription.",
      upgradeUrl: "/app?section=workspace&tab=billing",
    };
  } catch {
    return null;
  }
}
