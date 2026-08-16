import { getRequestUser } from "@/lib/auth-server";
import { suggestCompetitors } from "@/lib/onboarding-suggestions";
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

    const competitors = await suggestCompetitors({
      brandName,
      websiteUrl,
      description: String(body.description ?? "").trim(),
      industry: String(body.industry ?? "").trim(),
      market: String(body.market ?? "").trim() || undefined,
      exclude: Array.isArray(body.exclude)
        ? body.exclude.map((item) => String(item))
        : [],
    });

    return NextResponse.json({ competitors });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to suggest competitors";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
