import { getRequestUser } from "@/lib/auth-server";
import { queueOnboardingRun } from "@/lib/discovery/runner";
import { runGeoAudit } from "@/lib/geo-audit/runner";
import { persistOnboarding } from "@/lib/onboarding";
import type { OnboardingInput } from "@/lib/types";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as Partial<OnboardingInput>;

    const payload: OnboardingInput = {
      workspaceName: String(body.workspaceName ?? "").trim(),
      brandName: String(body.brandName ?? "").trim(),
      websiteUrl: String(body.websiteUrl ?? "").trim(),
      primaryIndustry: String(body.primaryIndustry ?? "").trim(),
      subdomainUrl: String(body.subdomainUrl ?? "").trim() || undefined,
      goal: String(body.goal ?? "").trim() || undefined,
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

    // Deep-dive 13.1: seed the first GEO audit (sitemap-only at this point).
    // Best-effort fire-and-forget — serverless may cut it short; the user can
    // always press Run Audit on the Site Health page.
    void runGeoAudit(saved.workspaceId).catch(() => {});

    // Prompt discovery: queue a run row — the next cron executes it (durable,
    // unlike fire-and-forget in serverless).
    await queueOnboardingRun(saved.workspaceId);

    return NextResponse.json({ ok: true, ...saved });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to complete onboarding";
    const status =
      message.includes("Prompt limit") || message.includes("required")
        ? 400
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
