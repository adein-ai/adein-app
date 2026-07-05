import { NextResponse } from "next/server";
import { collectSamplesForAllWorkspaces } from "@/lib/visibility/collector";
import { cronSecret } from "@/lib/visibility/config";

export async function POST(request: Request) {
  const secret = cronSecret();
  if (!secret) {
    return NextResponse.json(
      { error: "VISIBILITY_CRON_SECRET is not configured" },
      { status: 503 }
    );
  }

  const auth = request.headers.get("authorization")?.trim() ?? "";
  if (auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await collectSamplesForAllWorkspaces();
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Collection failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
