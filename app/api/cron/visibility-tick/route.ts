import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { cronSecrets } from "@/lib/visibility/v3/config";
import { defaultDeps } from "@/lib/visibility/v3/deps";
import { runTick } from "@/lib/visibility/v3/tick";
import { recordDryRunSnapshots } from "@/lib/visibility/v3/dry-run-snapshots";

// The tick is bounded to ~40 s of new work but a long inline run may overrun; keep headroom.
export const maxDuration = 300;

function authorized(request: Request, secrets: string[]): boolean {
  const auth = request.headers.get("authorization")?.trim() ?? "";
  const provided = Buffer.from(auth);
  // Vercel's scheduler authenticates with CRON_SECRET; manual callers use VISIBILITY_CRON_SECRET.
  // Both are read through config.ts (S15), never from process.env here.
  const accepted = secrets.map((value) => Buffer.from(`Bearer ${value}`));
  return accepted.some((expected) => expected.length === provided.length && timingSafeEqual(expected, provided));
}

export async function POST(request: Request) {
  const secrets = cronSecrets();
  if (secrets.length === 0) {
    return NextResponse.json({ error: "Cron secret is not configured" }, { status: 503 });
  }
  if (!authorized(request, secrets)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const report = await runTick(new Date(), defaultDeps());
    // Dry-run scan record: separate from the tick and never allowed to fail it.
    let dryRunSnapshots: number | string = 0;
    try {
      dryRunSnapshots = await recordDryRunSnapshots();
    } catch (error) {
      dryRunSnapshots = error instanceof Error ? error.message : "snapshot failed";
    }
    return NextResponse.json({ ok: true, ...report, dryRunSnapshots });
  } catch (error) {
    const message = error instanceof Error ? error.name : "Tick failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// Vercel's cron scheduler invokes the path with GET; same handler, same auth.
export const GET = POST;
