import { getRequestUser } from "@/lib/auth-server";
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
      socials: Array.isArray(body.socials) ? body.socials : [],
      competitors: Array.isArray(body.competitors) ? body.competitors : [],
      prompts: Array.isArray(body.prompts) ? body.prompts : [],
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
    return NextResponse.json({ ok: true, ...saved });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to complete onboarding";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
