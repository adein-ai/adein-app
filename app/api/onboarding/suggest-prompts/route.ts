import { getRequestUser } from "@/lib/auth-server";
import { suggestPrompts } from "@/lib/onboarding-suggestions";
import { PLAN_PROMPT_QUOTA } from "@/lib/plan";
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

    const maxPrompts = Math.min(
      Math.max(Number(body.maxPrompts) || PLAN_PROMPT_QUOTA.standard, 5),
      PLAN_PROMPT_QUOTA.pro
    );

    const result = await suggestPrompts({
      brandName,
      description: String(body.description ?? "").trim(),
      industry: String(body.industry ?? "").trim(),
      market: String(body.market ?? "").trim() || undefined,
      competitors: Array.isArray(body.competitors)
        ? body.competitors.map((item) => ({ name: String(item?.name ?? "") }))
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
