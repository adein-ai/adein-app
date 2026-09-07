import { after, NextResponse } from "next/server";
import { rateLimitShared } from "@/lib/rate-limit";
import { handleBrightDataWebhook, type CompleteRunFn } from "@/lib/visibility/v3/collector/webhook-handler";
import { createSupabaseWebhookStore } from "@/lib/visibility/v3/collector/webhook-store";

export const maxDuration = 60;

// The worker module is loaded lazily so a missing or broken worker build degrades to "leave the run for the
// tick" (202) instead of failing the webhook route at import time.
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
    return await handleBrightDataWebhook(request, {
      store: createSupabaseWebhookStore(),
      loadCompleteRun,
      schedule: (task) => after(task),
      rateLimit: rateLimitShared,
    });
  } catch {
    // Never leak a stack or body fragment; the poller is the safety net.
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
