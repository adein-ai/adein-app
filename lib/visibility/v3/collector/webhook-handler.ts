// Bright Data notify webhook. The payload is a WAKE-UP only: we never read records from the body. We extract
// a snapshot id, dedupe it in visibility_webhook_events, find the run that owns it and hand completion to the
// worker, which fetches the snapshot server-side with our own token. Framework-free so it unit-tests directly.
import { timingSafeEqual } from "node:crypto";
import { rateLimit } from "@/lib/rate-limit";
import { WEBHOOK_MAX_BODY_BYTES } from "../constants";
import { getBrightDataWebhookSecret, hasBrightDataWebhookSecret } from "../config";
import { isValidSnapshotId } from "./client";

/** One completion attempt per snapshot per window (R2-S4): a replayed wake-up cannot fan out vendor GETs. */
export const WEBHOOK_RATE_LIMIT_WINDOW_MS = 60_000;
export type RateLimitFn = (key: string, limit: number, windowMs: number) => Promise<boolean> | boolean;

export const WEBHOOK_VENDOR = "brightdata";

export type CompleteRunFn = (runId: string) => Promise<unknown>;

export interface WebhookStore {
  /** Insert the event; `duplicate` is true on the (vendor, event_key) unique violation. */
  insertEvent(input: { vendor: string; eventKey: string; payloadBytes: number }): Promise<
    { eventId: string; duplicate: false } | { eventId: null; duplicate: true }
  >;
  findRunByVendorJob(vendor: string, vendorJobId: string): Promise<{ id: string; status: string } | null>;
  markEvent(
    eventId: string,
    patch: { status: "processed" | "ignored" | "error"; runId?: string | null; error?: string | null }
  ): Promise<void>;
}

export interface BrightDataWebhookDeps {
  store: WebhookStore;
  /** Resolves the worker's completeRun, or null when the worker module cannot be loaded (run left for the tick). */
  loadCompleteRun: () => Promise<CompleteRunFn | null>;
  /** Runs completion after the response is sent (route wires next/server `after`). */
  schedule?: (task: () => Promise<void>) => void;
  hasSecret?: () => boolean;
  secret?: () => string;
  /** Route wires the shared (database-backed) limiter; default is the per-instance one. */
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

/** Accepts only `authorization: Bearer <secret>`, exactly what we hand the vendor as auth_header on trigger (S10). */
export function isAuthorized(request: Request, secret: string): boolean {
  const bearer = request.headers.get("authorization")?.trim() ?? "";
  return Boolean(bearer) && safeEqual(`Bearer ${secret}`, bearer);
}

/** Snapshot id from `?snapshot_id=` first, else a top-level `snapshot_id` in a JSON object body (or its first array element). */
export function extractSnapshotId(url: string, body: string): string | null {
  try {
    const fromQuery = new URL(url).searchParams.get("snapshot_id");
    if (fromQuery) return fromQuery.trim();
  } catch {
    // fall through to the body
  }
  if (!body.trim()) return null;
  try {
    const parsed: unknown = JSON.parse(body);
    const candidate = Array.isArray(parsed) ? parsed[0] : parsed;
    if (candidate && typeof candidate === "object") {
      const value = (candidate as Record<string, unknown>).snapshot_id;
      if (typeof value === "string") return value.trim();
    }
  } catch {
    // body was not JSON; the id must come from the query string
  }
  return null;
}

export async function handleBrightDataWebhook(request: Request, deps: BrightDataWebhookDeps): Promise<Response> {
  const hasSecret = deps.hasSecret ?? hasBrightDataWebhookSecret;
  if (!hasSecret()) return json({ error: "Webhook not configured" }, 503);
  const secret = (deps.secret ?? getBrightDataWebhookSecret)();
  if (!isAuthorized(request, secret)) return json({ error: "Unauthorized" }, 401);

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

  const snapshotId = extractSnapshotId(request.url, body);
  if (!snapshotId) return json({ error: "snapshot_id missing" }, 400);
  if (!isValidSnapshotId(snapshotId)) return json({ error: "snapshot_id invalid" }, 400);

  const run = await deps.store.findRunByVendorJob(WEBHOOK_VENDOR, snapshotId);
  if (!run) {
    // A well-formed id we never issued: nothing to wake and nothing to record (R2-S4), so an attacker
    // holding the secret cannot fill visibility_webhook_events with ignored rows.
    return json({ ok: true, ignored: true });
  }

  // One completion attempt per snapshot per window (R2-S4); the tick is the safety net for anything throttled.
  const limiter = deps.rateLimit ?? rateLimit;
  if (!(await limiter(`bd-webhook:${snapshotId}`, 1, WEBHOOK_RATE_LIMIT_WINDOW_MS))) {
    return json({ ok: true, runId: run.id, throttled: true }, 429);
  }

  let event: Awaited<ReturnType<WebhookStore["insertEvent"]>>;
  try {
    event = await deps.store.insertEvent({ vendor: WEBHOOK_VENDOR, eventKey: snapshotId, payloadBytes });
  } catch {
    // Store unavailable: 503 so the vendor retries; the poller catches the run regardless.
    return json({ error: "Store unavailable" }, 503);
  }

  const schedule = deps.schedule ?? ((task) => void task());

  if (event.duplicate) {
    // A vendor retry after a completion that failed (L20): the event row already exists, but the run
    // is still waiting, so poll it again. completeRun is idempotent behind the claim lock.
    if (run.status === "submitted") {
      const completeRun = await deps.loadCompleteRun();
      if (completeRun) {
        schedule(async () => {
          try {
            await completeRun(run.id);
          } catch {
            // the tick is the safety net; nothing to record on an already-logged event
          }
        });
        return json({ ok: true, duplicate: true, runId: run.id, scheduled: true });
      }
    }
    return json({ ok: true, duplicate: true });
  }

  // The run stays `submitted` until completeRun claims it (L1 / S1): the worker's state machine is the
  // only writer of run status, so the webhook is a wake-up and nothing more.
  const completeRun = await deps.loadCompleteRun();
  if (!completeRun) {
    // Worker not loadable in this build: the run stays 'submitted' for the cron tick to complete.
    await deps.store.markEvent(event.eventId, { status: "processed", runId: run.id, error: "deferred to tick" });
    return json({ ok: true, runId: run.id, deferred: true }, 202);
  }

  const eventId = event.eventId;
  schedule(async () => {
    try {
      await completeRun(run.id);
      await deps.store.markEvent(eventId, { status: "processed", runId: run.id });
    } catch (err) {
      const name = err instanceof Error ? err.name : "Error";
      // Only the error class name: never a message that could echo prompt or answer text.
      await deps.store.markEvent(eventId, { status: "error", runId: run.id, error: `completeRun failed: ${name}` }).catch(() => undefined);
    }
  });
  return json({ ok: true, runId: run.id, scheduled: true });
}
