import { getRequestUser } from "@/lib/auth-server";
import { suggestBrandProfile } from "@/lib/onboarding-suggestions";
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
    };
    const brandName = String(body.brandName ?? "").trim();
    const websiteUrl = String(body.websiteUrl ?? "").trim();

    if (!brandName || !websiteUrl) {
      return NextResponse.json(
        { error: "Brand name and website URL are required" },
        { status: 400 }
      );
    }
    if (brandName.length > 200 || websiteUrl.length > 2_048) {
      return NextResponse.json({ error: "Input is too long" }, { status: 400 });
    }
    const refusal = await onboardingAiRefusal(user.id);
    if (refusal) {
      return NextResponse.json(refusal, { status: 402 });
    }
    if (!(await rateLimitShared(`onboarding:brand:${user.id}`, 10, HOUR_MS)) ||
        !(await rateLimitShared("onboarding:brand:global", 200, HOUR_MS))) {
      return NextResponse.json({ error: "Suggestion limit reached. Try again later." }, { status: 429 });
    }

    const profile = await suggestBrandProfile(brandName, websiteUrl);
    return NextResponse.json(profile);
  } catch (err) {
    // Fixed sentence for the client: a raw exception can carry provider or request details.
    console.error(JSON.stringify({ event: "suggest_brand_profile_error", name: err instanceof Error ? err.name : "Error" }));
    return NextResponse.json(
      { error: "analyze_failed", message: "Our AI couldn't analyze your site just now." },
      { status: 500 }
    );
  }
}
