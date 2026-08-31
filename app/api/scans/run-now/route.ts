import { getRequestUser } from "@/lib/auth-server";
import { requireEntitlement } from "@/lib/billing/entitlements";
import { LlmRequestError } from "@/lib/llm/errors";
import { loadDashboardPayload } from "@/lib/scan-store";
import { runWorkspaceScan } from "@/lib/run-workspace-scan";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getWorkspaceScanContextBySlug } from "@/lib/workspace-scan-context";
import { NextResponse } from "next/server";
import { rateLimitSharedStrict } from "@/lib/rate-limit";

interface RunNowBody {
  workspaceSlug?: unknown;
}

// Vercel Hobby caps serverless functions at 60s and fails the build above it.
// Raise this back to 300 (run-now) / 120 (refresh) on Pro.
export const maxDuration = 60;

/** A 'running' claim older than this is a dead function, not a live scan. */
const CLAIM_STALE_MS = 10 * 60 * 1000;

/**
 * A workspace's very first scan is free — it is the onboarding demo. Every
 * scan after it is gated as usual. Failed rows do not count: a scan that died
 * gave the workspace nothing, so it must not burn the free run. Unknown
 * history (no storage, read error) gates rather than gives the scan away.
 *
 * The freebie is a CLAIM, not a read: claimFirstScan inserts a 'running' row
 * before any LLM call, then verifies it is the earliest live claim. Two
 * concurrent requests both see the other's row and at most one wins — the
 * plain count-then-run version handed every parallel request a free scan.
 */
async function claimFirstScan(
  workspaceId: string,
  brandName: string
): Promise<{ claimed: false } | { claimed: true; claimId: string }> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { claimed: false };

  const staleBefore = new Date(Date.now() - CLAIM_STALE_MS).toISOString();

  const { count: settledCount, error: settledError } = await supabase
    .from("scans")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", workspaceId)
    .not("status", "in", "(failed,running)");
  if (settledError || (settledCount ?? 0) > 0) return { claimed: false };

  const { count: liveClaims, error: liveError } = await supabase
    .from("scans")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", workspaceId)
    .eq("status", "running")
    .gte("created_at", staleBefore);
  if (liveError || (liveClaims ?? 0) > 0) return { claimed: false };

  const now = new Date().toISOString();
  const { data: claimRow, error: claimError } = await supabase
    .from("scans")
    .insert({
      workspace_id: workspaceId,
      source: "run_now",
      status: "running",
      model: "unknown",
      brand_name: brandName,
      category: "",
      score: 0,
      mention_rate: 0,
      avg_position: null,
      sentiment: "not mentioned",
      prompt_count: 0,
      started_at: now,
      completed_at: now,
      metadata: { first_scan_claim: true },
    })
    .select("id")
    .single();
  if (claimError || !claimRow) return { claimed: false };
  const claimId = String(claimRow.id);

  // Optimistic lock: if another live claim landed first, back out of ours.
  const { data: contenders } = await supabase
    .from("scans")
    .select("id, created_at")
    .eq("workspace_id", workspaceId)
    .eq("status", "running")
    .gte("created_at", staleBefore)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true })
    .limit(1);
  if (!contenders || String(contenders[0]?.id) !== claimId) {
    await supabase.from("scans").delete().eq("id", claimId);
    return { claimed: false };
  }

  return { claimed: true, claimId };
}

async function releaseClaim(claimId: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;
  await supabase
    .from("scans")
    .delete()
    .eq("id", claimId)
    .eq("status", "running");
}

export async function POST(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as RunNowBody;
    const workspaceSlug =
      typeof body.workspaceSlug === "string" ? body.workspaceSlug.trim() : "";
    if (!workspaceSlug) {
      return NextResponse.json(
        { error: "workspaceSlug is required" },
        { status: 400 }
      );
    }

    const context = await getWorkspaceScanContextBySlug(workspaceSlug, user.id);
    if (!context) {
      return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
    }

    // Prevent double-clicks and parallel tabs from starting duplicate paid work.
    if (!(await rateLimitSharedStrict(`run-scan:${context.workspaceId}`, 1, 60_000))) {
      return NextResponse.json(
        { error: "A scan was just started. Please wait before trying again." },
        { status: 429 }
      );
    }

    const claim = await claimFirstScan(context.workspaceId, context.brandName);
    if (!claim.claimed) {
      const entitlementError = await requireEntitlement(context.workspaceId, "run_scan");
      if (entitlementError) {
        return NextResponse.json(entitlementError, { status: 402 });
      }
    }

    try {
      await runWorkspaceScan({
        workspaceId: context.workspaceId,
        source: "run_now",
        context,
      });
    } finally {
      // The scan's own row (completed or failed) now records the outcome; a
      // surviving claim would block the retry a failed freebie is entitled to.
      if (claim.claimed) await releaseClaim(claim.claimId);
    }

    const dashboard = await loadDashboardPayload(workspaceSlug, user.id);
    return NextResponse.json({ ok: true, dashboard });
  } catch (err) {
    if (err instanceof LlmRequestError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }

    const message = err instanceof Error ? err.message : "Failed to run scan";
    let status = 500;
    if (message.includes("API key")) {
      status = message.includes("not configured") ? 503 : 401;
    }
    console.error(JSON.stringify({ event: "run_now_error", message }));
    // Log the detail server-side; never echo raw internal errors to the client.
    const clientMessage =
      status === 503
        ? "Scan service is not configured"
        : status === 401
          ? "Scan service authorization failed"
          : "Failed to run scan";
    return NextResponse.json({ error: clientMessage }, { status });
  }
}
