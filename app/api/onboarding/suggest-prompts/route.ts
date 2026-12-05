import { getRequestUser } from "@/lib/auth-server";
import { suggestPrompts } from "@/lib/onboarding-suggestions";
import { PLAN_PROMPT_QUOTA } from "@/lib/plan";
import { NextResponse } from "next/server";
import { onboardingAiRefusal } from "@/lib/billing/onboarding-guard";
import { rateLimitShared } from "@/lib/rate-limit";

export const maxDuration = 60;
const HOUR_MS = 60 * 60 * 1000;

export async function POST(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as {
      brandName?: string;
      description?: string;
      industry?: string;
      market?: string;
      competitors?: Array<{ name?: string }>;
      maxPrompts?: number;
    };
    const brandName = String(body.brandName ?? "").trim();

    if (!brandName) {
      return NextResponse.json(
        { error: "Brand name is required" },
        { status: 400 }
      );
    }
    const description = String(body.description ?? "").trim();
    const industry = String(body.industry ?? "").trim();
    const market = String(body.market ?? "").trim();
    if (brandName.length > 200 || description.length > 1_000 || industry.length > 200 || market.length > 200) {
      return NextResponse.json({ error: "Input is too long" }, { status: 400 });
    }
    const refusal = await onboardingAiRefusal(user.id);
    if (refusal) {
      return NextResponse.json(refusal, { status: 402 });
    }
    if (!(await rateLimitShared(`onboarding:prompts:${user.id}`, 10, HOUR_MS)) ||
        !(await rateLimitShared("onboarding:prompts:global", 200, HOUR_MS))) {
      return NextResponse.json({ error: "Suggestion limit reached. Try again later." }, { status: 429 });
    }

    const maxPrompts = Math.min(
      Math.max(Number(body.maxPrompts) || PLAN_PROMPT_QUOTA.standard, 5),
      PLAN_PROMPT_QUOTA.pro
    );

    const result = await suggestPrompts({
      brandName,
      description,
      industry,
      market: market || undefined,
      competitors: Array.isArray(body.competitors)
        ? body.competitors.slice(0, 20).map((item) => ({ name: String(item?.name ?? "").slice(0, 200) }))
        : [],
      maxPrompts,
    });

    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to suggest prompts";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
