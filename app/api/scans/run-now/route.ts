import { getRequestUser } from "@/lib/auth-server";
import { getWorkspaceAccess, requireEntitlement } from "@/lib/billing/entitlements";
import { freeScanRefusal, getFreeScanSummary, isOnFreeTrial } from "@/lib/billing/free-scans";
import { LlmRequestError } from "@/lib/llm/errors";
import { getWorkspaceScanContextBySlug } from "@/lib/workspace-scan-context";
import { isV3EnabledForWorkspace } from "@/lib/visibility/v3/config";
import { defaultDeps } from "@/lib/visibility/v3/deps";
import { enqueueOnDemandBatch, resolveRunNowKind } from "@/lib/visibility/v3/on-demand";
import { executeBatchRuns } from "@/lib/visibility/v3/worker";
import { after, NextResponse } from "next/server";
import { rateLimitSharedStrict } from "@/lib/rate-limit";

interface RunNowBody {
  workspaceSlug?: unknown;
}

// 300s so a fresh check finishes in the request that started it. At 60s, runs were cut off
// mid-analysis and their paid operations stranded (2026-09-12). The tick route has deployed at
// 300s on this Hobby project since 2026-09-10, so the plan accepts it; if a build ever rejects
// it, the deploy fails and production stays on the previous build.
export const maxDuration = 300;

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

    // v3: queue the neutral two-stage batch and return at once; execution continues after the
    // response and the tick picks up anything the function lifetime cuts short.
    if (isV3EnabledForWorkspace(context.workspaceId)) {
      const deps = defaultDeps();
      // A workspace with no delivered v3 batch yet gets its first scan as kind "onboarding" (L9 / S17):
      // quota exempt, never counted as a Run Now, retryable while no onboarding run has delivered and
      // fewer than MAX_RUN_ATTEMPTS onboarding batches exist (R2-L8). Every later click is an on-demand
      // run behind the monthly and daily caps.
      const onboarding = (await resolveRunNowKind(context.workspaceId, deps)) === "onboarding";
      let freeRecheck = false;
      // The onboarding scan is free trial scan 1 for every workspace, paid or not (founder
      // instruction 2026-12-05). Its own guards still apply in enqueueOnDemandBatch: one delivered
      // scan, at most MAX_RUN_ATTEMPTS batches, the fleet spend guard and the operator pause.
      if (!onboarding) {
        const access = await getWorkspaceAccess(context.workspaceId);
        if (!access.enforcementAvailable) {
          // Entitlement storage unreadable: never start paid work on a guess.
          return NextResponse.json(
            { error: "billing_unavailable", message: "We couldn't check your plan just now. Please try again shortly." },
            { status: 503 }
          );
        }
        if (isOnFreeTrial(access)) {
          // Unpaid: only the free day-7 re-check may run.
          const summary = await getFreeScanSummary(context.workspaceId, access, deps);
          if (summary.next !== "recheck") {
            return NextResponse.json(
              {
                error: "subscription_required",
                message: freeScanRefusal(summary),
                accessState: access.accessState,
                graceEndsAt: access.graceEndsAt,
                upgradeUrl: "/app?section=workspace&tab=billing",
                freeScans: summary,
              },
              { status: 402 }
            );
          }
          freeRecheck = true;
        } else {
          // Paid: monthly Run Now cap enforced here, server-side.
          const entitlementError = await requireEntitlement(context.workspaceId, "run_on_demand");
          if (entitlementError) {
            return NextResponse.json(entitlementError, { status: 402 });
          }
        }
      }
      const queued = await enqueueOnDemandBatch(
        {
          workspaceId: context.workspaceId,
          kind: onboarding ? "onboarding" : "on_demand",
          requestedBy: user.id,
          freeRecheck,
        },
        deps
      );
      if (!queued.ok) {
        const status =
          queued.reason === "quota"
            ? 402
            : queued.reason === "unavailable" || queued.reason === "spend_guard"
              ? 503
              : 409;
        return NextResponse.json({ error: queued.reason, message: queued.message, reason: queued.reason }, { status });
      }
      const batchId = queued.batchId;
      after(async () => {
        try {
          await executeBatchRuns(batchId, deps);
        } catch {
          // every run row records its own outcome; the tick resumes whatever is still queued
        }
      });
      return NextResponse.json(
        { ok: true, batchId, queued: true, runs: queued.runs, kind: queued.kind },
        { status: 202 }
      );
    }

    // The primed legacy scan path was deleted; a workspace that is not yet on
    // v3 cannot scan until it is migrated.
    return NextResponse.json(
      {
        error: "scan_pipeline_disabled",
        message: "Scanning is being upgraded for this workspace. Please try again later.",
      },
      { status: 503 }
    );
  } catch (err) {
    if (err instanceof LlmRequestError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }

    // Fixed codes only (S14): an error message can carry a request body fragment (JSON parse
    // failures echo the input), so neither the log nor the client ever sees it.
    const name = err instanceof Error ? err.name : "Error";
    const status = err instanceof SyntaxError ? 400 : name === "StorageUnavailableError" ? 503 : 500;
    console.error(JSON.stringify({ event: "run_now_error", name, status }));
    const clientMessage =
      status === 400 ? "Request body must be JSON" : status === 503 ? "Scan service is not available" : "Failed to run scan";
    return NextResponse.json({ error: clientMessage }, { status });
  }
}
