import { getRequestUser } from "@/lib/auth-server";
import { suggestBrandProfile } from "@/lib/onboarding-suggestions";
import { NextResponse } from "next/server";

export const maxDuration = 60;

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

    const profile = await suggestBrandProfile(brandName, websiteUrl);
    return NextResponse.json(profile);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to analyze brand";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
