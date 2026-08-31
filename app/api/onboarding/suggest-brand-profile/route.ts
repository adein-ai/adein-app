import { getRequestUser } from "@/lib/auth-server";
import { suggestBrandProfile } from "@/lib/onboarding-suggestions";
import { NextResponse } from "next/server";
import { rateLimitSharedStrict } from "@/lib/rate-limit";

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
    if (!(await rateLimitSharedStrict(`onboarding:brand:${user.id}`, 10, HOUR_MS)) ||
        !(await rateLimitSharedStrict("onboarding:brand:global", 200, HOUR_MS))) {
      return NextResponse.json({ error: "Suggestion limit reached. Try again later." }, { status: 429 });
    }

    const profile = await suggestBrandProfile(brandName, websiteUrl);
    return NextResponse.json(profile);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to analyze brand";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
