import { getRequestUser } from "@/lib/auth-server";
import { queueOnboardingRun, runQueuedDiscoveryForWorkspace } from "@/lib/discovery/runner";
import { getWorkspaceAccess } from "@/lib/billing/entitlements";
import { getUserPrimaryWorkspace, persistOnboarding } from "@/lib/onboarding";
import type { OnboardingInput } from "@/lib/types";
import { after, NextResponse } from "next/server";

// Discovery now runs right after the response (after()), so the function needs headroom.
export const maxDuration = 300;

export async function POST(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // After setup, re-saving onboarding rewrites the brand, competitors and prompts; for an unpaid
    // workspace that would get around the add_prompt gate and change what the free day-7 scan
    // measures. Paid (and dry-run) workspaces keep the old behaviour. Unreadable access refuses.
    const existing = await getUserPrimaryWorkspace(user.id);
    if (existing?.onboardingCompleted) {
      const access = await getWorkspaceAccess(existing.workspaceId);
      if (!access.active && !access.isDryRun) {
        return NextResponse.json(
          {
            error: "subscription_required",
            message: "Your setup is already saved. Changing it after setup needs a subscription.",
            upgradeUrl: "/app?section=workspace&tab=billing",
          },
          { status: 402 }
        );
      }
    }

    const body = (await request.json()) as Partial<OnboardingInput>;

    const goals = Array.isArray(body.goals)
      ? body.goals.map((item) => String(item ?? "").trim()).filter(Boolean)
      : undefined;
    const goal =
      (goals && goals.length > 0 ? goals.join(", ") : "") ||
      String(body.goal ?? "").trim() ||
      undefined;

    const payload: OnboardingInput = {
      workspaceName: String(body.workspaceName ?? "").trim(),
      brandName: String(body.brandName ?? "").trim(),
      websiteUrl: String(body.websiteUrl ?? "").trim(),
      primaryIndustry: String(body.primaryIndustry ?? "").trim(),
      subdomainUrl: String(body.subdomainUrl ?? "").trim() || undefined,
      goal,
      goals,
      market: String(body.market ?? "").trim() || undefined,
      marketCode: String(body.marketCode ?? "").trim() || undefined,
      language: String(body.language ?? "").trim() || undefined,
      description: String(body.description ?? "").trim() || undefined,
      brandAliases: Array.isArray(body.brandAliases)
        ? body.brandAliases.map((item) => String(item))
        : [],
      includeSubdomains: body.includeSubdomains !== false,
      domainVariations: Array.isArray(body.domainVariations)
        ? body.domainVariations.map((item) => String(item))
        : [],
      socials: Array.isArray(body.socials) ? body.socials : [],
      competitors: Array.isArray(body.competitors) ? body.competitors : [],
      prompts: Array.isArray(body.prompts)
        ? body.prompts.map((item) => ({
            topic: String(item?.topic ?? "").trim() || "General",
            text: String(item?.text ?? "").trim(),
          }))
        : [],
    };

    if (
      !payload.workspaceName ||
      !payload.brandName ||
      !payload.websiteUrl ||
      !payload.primaryIndustry
    ) {
      return NextResponse.json(
        { error: "Missing required onboarding fields" },
        { status: 400 }
      );
    }

    const saved = await persistOnboarding(payload, user.id);

    // No GEO audit is seeded here: the audit fails closed until the domain is
    // verified, and onboarding never verifies one. The user runs it from Site
    // Health after verifying.

    // Prompt discovery: queue a run row — the next cron executes it (durable,
    // unlike fire-and-forget in serverless).
    await queueOnboardingRun(saved.workspaceId);
    // Run it now instead of waiting for the daily cron; the queued row is the fallback.
    after(async () => {
      try {
        await runQueuedDiscoveryForWorkspace(saved.workspaceId);
      } catch {
        // stays queued; the daily cron retries
      }
    });

    return NextResponse.json({ ok: true, ...saved });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to complete onboarding";
    const status =
      /prompt (mix )?limit/i.test(message) || message.includes("required")
        ? 400
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
