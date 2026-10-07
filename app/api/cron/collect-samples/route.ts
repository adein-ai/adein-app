import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { refreshOpportunities } from "@/lib/opportunities/refresh";
import { refreshAllPageChecks } from "@/lib/page-check-job";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { runScheduledDiscovery } from "@/lib/discovery/runner";
import { measureDueTasks } from "@/lib/tasks/attribution";
import { sweepLifecycle } from "@/lib/tasks/store";
import { cronSecret } from "@/lib/visibility/config";

// Opportunities, discovery and page checks run back to back; page checks alone can take ~16 s per
// workspace (8 fetches, 4 at a time, 8 s timeout), so the default function limit is too short.
export const maxDuration = 300;

async function refreshAllOpportunities(): Promise<number> {
  // Best-effort: opportunity detection piggybacks the sampling cron so
  // scorecards stay fresh without their own scheduler.
  const supabase = getSupabaseAdmin();
  if (!supabase) return 0;
  const { data } = await supabase
    .from("workspaces")
    .select("id")
    .eq("status", "active");
  let refreshed = 0;
  // Grounding fetches site pages; after 150 s of this 300 s function it uses cached
  // inventories only, so page checks and discovery still get their time.
  const networkDeadline = Date.now() + 150_000;
  for (const row of data ?? []) {
    try {
      await refreshOpportunities(String(row.id), { networkDeadline });
      refreshed += 1;
    } catch {
      // never fail the cron because of one workspace
    }
  }
  return refreshed;
}

export async function POST(request: Request) {
  const secret = cronSecret();
  if (!secret) {
    return NextResponse.json(
      { error: "VISIBILITY_CRON_SECRET is not configured" },
      { status: 503 }
    );
  }

  const auth = request.headers.get("authorization")?.trim() ?? "";
  const provided = Buffer.from(auth);
  // Vercel's scheduler authenticates with CRON_SECRET; manual/external callers
  // use VISIBILITY_CRON_SECRET. Either secret admits the request.
  const accepted = [secret, process.env.CRON_SECRET?.trim() ?? ""]
    .filter(Boolean)
    .map((value) => Buffer.from(`Bearer ${value}`));
  const authorized = accepted.some(
    (expected) =>
      expected.length === provided.length && timingSafeEqual(expected, provided)
  );
  if (!authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    // The legacy daily sampler is gone; v3 collection runs from /api/cron/visibility-tick.
    let opportunitiesRefreshed = 0;
    try {
      opportunitiesRefreshed = await refreshAllOpportunities();
    } catch {
      // best-effort only
    }
    // Tasks: day-28/60 trend measurement (atomic per-task claim) + lifecycle sweep.
    let tasksMeasured = 0;
    try {
      const measurement = await measureDueTasks();
      tasksMeasured = measurement.measured;
      await sweepLifecycle();
    } catch {
      // best-effort only — tables may predate the tasks migration
    }
    // Prompt discovery: queued onboarding runs + weekly jittered runs.
    let discoveryRuns = 0;
    try {
      discoveryRuns = await runScheduledDiscovery();
    } catch {
      // best-effort only
    }
    // "Pages that mention you": fill the cache the Sources page reads (it never fetches itself).
    let pageChecksRefreshed = 0;
    try {
      pageChecksRefreshed = await refreshAllPageChecks();
    } catch {
      // best-effort only
    }
    return NextResponse.json({
      ok: true,
      opportunitiesRefreshed,
      tasksMeasured,
      discoveryRuns,
      pageChecksRefreshed,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Cron failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// Vercel's cron scheduler invokes the path with GET; same handler, same auth.
export const GET = POST;
