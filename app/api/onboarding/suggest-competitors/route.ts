import { getRequestUser } from "@/lib/auth-server";
import { suggestCompetitors } from "@/lib/onboarding-suggestions";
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
      websiteUrl?: string;
      description?: string;
      industry?: string;
      market?: string;
      exclude?: string[];
    };
    const brandName = String(body.brandName ?? "").trim();
    const websiteUrl = String(body.websiteUrl ?? "").trim();

    if (!brandName || !websiteUrl) {
      return NextResponse.json(
        { error: "Brand name and website URL are required" },
        { status: 400 }
      );
    }
    const description = String(body.description ?? "").trim();
    const industry = String(body.industry ?? "").trim();
    const market = String(body.market ?? "").trim();
    if (brandName.length > 200 || websiteUrl.length > 2_048 || description.length > 1_000 || industry.length > 200 || market.length > 200) {
      return NextResponse.json({ error: "Input is too long" }, { status: 400 });
    }
    const refusal = await onboardingAiRefusal(user.id);
    if (refusal) {
      return NextResponse.json(refusal, { status: 402 });
    }
    if (!(await rateLimitShared(`onboarding:competitors:${user.id}`, 10, HOUR_MS)) ||
        !(await rateLimitShared("onboarding:competitors:global", 200, HOUR_MS))) {
      return NextResponse.json({ error: "Suggestion limit reached. Try again later." }, { status: 429 });
    }

    const competitors = await suggestCompetitors({
      brandName,
      websiteUrl,
      description,
      industry,
      market: market || undefined,
      exclude: Array.isArray(body.exclude)
        ? body.exclude.slice(0, 20).map((item) => String(item).slice(0, 200))
        : [],
    });

    return NextResponse.json({ competitors });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to suggest competitors";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
