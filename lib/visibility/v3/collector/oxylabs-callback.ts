// Oxylabs job callback. Like the Bright Data webhook, the POST is a WAKE-UP only: nothing in its body is
// trusted or stored. A verified callback for a job that belongs to a still-submitted run checks that run's
// job statuses and, once none is pending, hands the run to the worker's completeRun, which fetches every
// answer with our own credentials and maps each one by its submission index. Oxylabs sends one callback
// per prompt, so the dedupe and throttle keys are the job id, never the run: throttling per run would
// swallow the last callback, which is the one that finishes the run. The tick keeps polling as the
// fallback for any callback that never arrives. Framework-free so it unit-tests directly.
import { timingSafeEqual } from "node:crypto";
import { rateLimit } from "@/lib/rate-limit";
import { getOxylabsCallbackSecret } from "../config";
import { WEBHOOK_MAX_BODY_BYTES } from "../constants";
import { isValidOxylabsJobId } from "./oxylabs";
import { oxylabsCallbackToken } from "./oxylabs-callback-url";
import type { CompleteRunFn, RateLimitFn, WebhookStore } from "./webhook-handler";

export const OXYLABS_WEBHOOK_VENDOR = "oxylabs";
/** One wake-up per job per window; a replayed callback cannot fan out vendor reads. */
export const OXYLABS_WEBHOOK_RATE_LIMIT_WINDOW_MS = 60_000;

const RUN_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN_PATTERN = /^[0-9a-f]{64}$/;

export interface OxylabsRunRef {
  id: string;
  status: string;
  vendor: string | null;
  vendor_job_ids: string[];
}

export interface OxylabsWebhookStore extends WebhookStore {
  getRun(runId: string): Promise<OxylabsRunRef | null>;
}

export interface OxylabsWebhookDeps {
  store: OxylabsWebhookStore;
  /** Resolves the worker's completeRun, or null when it cannot be loaded (run left for the tick). */
  loadCompleteRun: () => Promise<CompleteRunFn | null>;
  /** Job statuses only (no result downloads), so a callback for job 3 of 16 costs 16 cheap reads. */
  fetchProgress: (jobIds: string[]) => Promise<{ pending: number }>;
  /** Runs the wake-up after the response is sent (route wires next/server `after`). */
  schedule?: (task: () => Promise<void>) => void;
  secret?: () => string | null;
  rateLimit?: RateLimitFn;
}

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function safeEqual(expected: string, provided: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * The job id from the posted job object. Oxylabs ids exceed JavaScript's safe integer range, so a
 * numeric id is read from the raw text rather than through JSON.parse, which would round it.
 */
export function extractOxylabsJobId(body: string): string | null {
  if (!body.trim()) return null;
  try {
    const parsed: unknown = JSON.parse(body);
    const candidate = Array.isArray(parsed) ? parsed[0] : parsed;
    const id = candidate && typeof candidate === "object" ? (candidate as Record<string, unknown>).id : undefined;
    if (typeof id === "string") return id.trim();
  } catch {
    return null;
  }
  const numeric = /"id"\s*:\s*(\d{6,32})\b/.exec(body);
  return numeric ? numeric[1] : null;
}

export async function handleOxylabsWebhook(request: Request, deps: OxylabsWebhookDeps): Promise<Response> {
  const secret = (deps.secret ?? getOxylabsCallbackSecret)();
  if (!secret) return json({ error: "Webhook not configured" }, 503);

  let params: URLSearchParams;
  try {
    params = new URL(request.url).searchParams;
  } catch {
    return json({ error: "Unauthorized" }, 401);
  }
  const runId = params.get("run") ?? "";
  const token = params.get("token") ?? "";
  if (!RUN_ID_PATTERN.test(runId) || !TOKEN_PATTERN.test(token)) return json({ error: "Unauthorized" }, 401);
  if (!safeEqual(oxylabsCallbackToken(runId, secret), token)) return json({ error: "Unauthorized" }, 401);

  const declared = Number.parseInt(request.headers.get("content-length") ?? "", 10);
  if (Number.isFinite(declared) && declared > WEBHOOK_MAX_BODY_BYTES) return json({ error: "Payload too large" }, 413);
  let body: string;
  try {
    body = await request.text();
  } catch {
    return json({ error: "Unreadable body" }, 400);
  }
  const payloadBytes = Buffer.byteLength(body, "utf8");
  if (payloadBytes > WEBHOOK_MAX_BODY_BYTES) return json({ error: "Payload too large" }, 413);

  const jobId = extractOxylabsJobId(body);
  if (!jobId || !isValidOxylabsJobId(jobId)) return json({ error: "job id missing or invalid" }, 400);

  // Unknown run, another vendor's run, a job this run never bought, or a run that is no longer waiting:
  // nothing to wake and nothing recorded, so a valid token cannot fill the events table.
  const run = await deps.store.getRun(runId);
  if (!run || run.vendor !== OXYLABS_WEBHOOK_VENDOR || !run.vendor_job_ids.includes(jobId)) {
    return json({ ok: true, ignored: true });
  }
  if (run.status !== "submitted") return json({ ok: true, ignored: true, stale: true });

  const limiter = deps.rateLimit ?? rateLimit;
  if (!(await limiter(`oxy-webhook:${jobId}`, 1, OXYLABS_WEBHOOK_RATE_LIMIT_WINDOW_MS))) {
    return json({ ok: true, runId: run.id, throttled: true }, 429);
  }

  let event: Awaited<ReturnType<WebhookStore["insertEvent"]>>;
  try {
    event = await deps.store.insertEvent({ vendor: OXYLABS_WEBHOOK_VENDOR, eventKey: jobId, payloadBytes });
  } catch {
    // 503 so Oxylabs retries; the tick completes the run regardless.
    return json({ error: "Store unavailable" }, 503);
  }

  const eventId = event.duplicate ? null : event.eventId;
  const mark = async (patch: Parameters<WebhookStore["markEvent"]>[1]) => {
    if (eventId) await deps.store.markEvent(eventId, patch).catch(() => undefined);
  };
  const wake = async () => {
    try {
      // Completing reads every job; until the last one is done it would only release the lock again.
      const progress = await deps.fetchProgress(run.vendor_job_ids);
      if (progress.pending > 0) return await mark({ status: "processed", runId: run.id, error: null });
      const completeRun = await deps.loadCompleteRun();
      if (!completeRun) return await mark({ status: "processed", runId: run.id, error: "deferred to tick" });
      // Idempotent behind the claim lock: a second wake-up for the same run is a no-op.
      await completeRun(run.id);
      await mark({ status: "processed", runId: run.id });
    } catch (err) {
      // Only the error class name: never a message that could echo prompt or answer text.
      await mark({ status: "error", runId: run.id, error: `wake failed: ${err instanceof Error ? err.name : "Error"}` });
    }
  };

  // A duplicate is a retry after a wake-up that may have failed: the run is still submitted (checked
  // above), so check it again. Nothing new is recorded for it.
  (deps.schedule ?? ((task) => void task()))(wake);
  return json({ ok: true, runId: run.id, scheduled: true, ...(event.duplicate ? { duplicate: true } : {}) });
}
