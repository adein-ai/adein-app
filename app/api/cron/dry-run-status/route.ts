import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { cronSecrets } from "@/lib/visibility/v3/config";
import { loadDryRunStatus, renderStatusEmail, sendStatusEmail } from "@/lib/visibility/v3/dry-run-status";

// Daily dry-run status email (12:00 UTC, vercel.json: after Claude batch results normally land). Read-only; sending is best-effort.
export const maxDuration = 60;

function authorized(request: Request, secrets: string[]): boolean {
  const provided = Buffer.from(request.headers.get("authorization")?.trim() ?? "");
  return secrets
    .map((value) => Buffer.from(`Bearer ${value}`))
    .some((expected) => expected.length === provided.length && timingSafeEqual(expected, provided));
}

export async function POST(request: Request) {
  const secrets = cronSecrets();
  if (secrets.length === 0) return NextResponse.json({ error: "Cron secret is not configured" }, { status: 503 });
  if (!authorized(request, secrets)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ error: "Storage unavailable" }, { status: 503 });
  try {
    const { day, brands } = await loadDryRunStatus(supabase, new Date());
    if (brands.length === 0) return NextResponse.json({ ok: true, day, brands: 0, sent: false });
    const message = renderStatusEmail(day, brands);
    const sent = await sendStatusEmail(message);
    return NextResponse.json({ ok: true, day, brands: brands.length, sent, subject: message.subject });
  } catch (error) {
    // A report that cannot be built must still reach the founder: silence would read as "all fine".
    const message = error instanceof Error ? error.message : "Status failed";
    const day = new Date().toISOString().slice(0, 10);
    const sent = await sendStatusEmail({
      subject: `Dry run ${day}: ATTENTION, the status report could not be built`,
      text: `The daily dry-run check failed before it could read the scans.\n\nError: ${message}\n\nCheck the admin panel or ask Claude to look at it.`,
    });
    return NextResponse.json({ error: message, sent }, { status: 500 });
  }
}

export const GET = POST;
