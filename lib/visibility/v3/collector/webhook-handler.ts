// Bright Data notify webhook. The payload is a WAKE-UP only: we never read records from the body. We extract
// a snapshot id, dedupe it in visibility_webhook_events, find the run that owns it and hand completion to the
// worker, which fetches the snapshot server-side with our own token. Framework-free so it unit-tests directly.
import { timingSafeEqual } from "node:crypto";
import { WEBHOOK_MAX_BODY_BYTES } from "../constants";
import { getBrightDataWebhookSecret, hasBrightDataWebhookSecret } from "../config";
import { isValidSnapshotId } from "./client";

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
  /** Conditional update: submitted -> running. No-op for any other status. */
  markRunRunning(runId: string): Promise<void>;
}

export interface BrightDataWebhookDeps {
  store: WebhookStore;
  /** Resolves the worker's completeRun, or null when the worker module cannot be loaded (run left for the tick). */
  loadCompleteRun: () => Promise<CompleteRunFn | null>;
  /** Runs completion after the response is sent (route wires next/server `after`). */
  schedule?: (task: () => Promise<void>) => void;
  hasSecret?: () => boolean;
  secret?: () => string;
}

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function safeEqual(expected: string, provided: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Accepts `authorization: Bearer <secret>` (what we pass as auth_header on trigger) or `x-webhook-secret: <secret>`. */
export function isAuthorized(request: Request, secret: string): boolean {
  const bearer = request.headers.get("authorization")?.trim() ?? "";
  if (bearer && safeEqual(`Bearer ${secret}`, bearer)) return true;
  const direct = request.headers.get("x-webhook-secret")?.trim() ?? "";
  return Boolean(direct) && safeEqual(secret, direct);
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

  let event: Awaited<ReturnType<WebhookStore["insertEvent"]>>;
  try {
    event = await deps.store.insertEvent({ vendor: WEBHOOK_VENDOR, eventKey: snapshotId, payloadBytes });
  } catch {
    // Store unavailable: 503 so the vendor retries; the poller catches the run regardless.
    return json({ error: "Store unavailable" }, 503);
  }
  if (event.duplicate) return json({ ok: true, duplicate: true });

  const run = await deps.store.findRunByVendorJob(WEBHOOK_VENDOR, snapshotId);
  if (!run) {
    await deps.store.markEvent(event.eventId, { status: "ignored", error: "no run for snapshot" });
    return json({ ok: true, ignored: true });
  }
  if (run.status === "submitted") await deps.store.markRunRunning(run.id);

  const completeRun = await deps.loadCompleteRun();
  if (!completeRun) {
    // Worker not loadable in this build: the run stays 'running' for the cron tick to complete.
    await deps.store.markEvent(event.eventId, { status: "processed", runId: run.id, error: "deferred to tick" });
    return json({ ok: true, runId: run.id, deferred: true }, 202);
  }

  const eventId = event.eventId;
  const schedule = deps.schedule ?? ((task) => void task());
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
