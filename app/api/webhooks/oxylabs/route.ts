import { after, NextResponse } from "next/server";
import { rateLimitShared } from "@/lib/rate-limit";
import { fetchOxylabsProgress } from "@/lib/visibility/v3/collector/oxylabs";
import { handleOxylabsWebhook } from "@/lib/visibility/v3/collector/oxylabs-callback";
import type { CompleteRunFn } from "@/lib/visibility/v3/collector/webhook-handler";
import { createSupabaseOxylabsWebhookStore } from "@/lib/visibility/v3/collector/webhook-store";

// The wake-up can finish a whole run (fetch 16 answers, store, analyse), so it gets the tick's budget.
export const maxDuration = 300;

// Loaded lazily so a broken worker build degrades to "leave the run for the tick" instead of failing
// the route at import time.
async function loadCompleteRun(): Promise<CompleteRunFn | null> {
  try {
    const mod = (await import("@/lib/visibility/v3/worker")) as { completeRun?: CompleteRunFn };
    return typeof mod.completeRun === "function" ? mod.completeRun : null;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  try {
    return await handleOxylabsWebhook(request, {
      store: createSupabaseOxylabsWebhookStore(),
      loadCompleteRun,
      fetchProgress: (jobIds) => fetchOxylabsProgress(jobIds),
      schedule: (task) => after(task),
      rateLimit: rateLimitShared,
    });
  } catch {
    // Never leak a stack or body fragment; the tick is the safety net.
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
