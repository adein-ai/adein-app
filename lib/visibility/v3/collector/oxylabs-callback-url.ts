// Callback URL for Oxylabs jobs. Oxylabs cannot send a custom auth header, so the URL itself carries
// the run id and an HMAC of it. The secret never leaves the server; a leaked URL can only wake the one
// run it names, and a wake-up never trusts the posted body (see oxylabs-callback.ts).
import { createHmac } from "node:crypto";

export const OXYLABS_WEBHOOK_PATH = "/api/webhooks/oxylabs";

export function oxylabsCallbackToken(runId: string, secret: string): string {
  return createHmac("sha256", secret).update(`oxylabs-callback:v1:${runId}`).digest("hex");
}

/** Null unless the base is https: Oxylabs can only reach a public URL. */
export function buildOxylabsCallbackUrl(base: string | null, runId: string, secret: string | null): string | null {
  if (!base || !secret || !base.startsWith("https://")) return null;
  const url = new URL(OXYLABS_WEBHOOK_PATH, base);
  url.searchParams.set("run", runId);
  url.searchParams.set("token", oxylabsCallbackToken(runId, secret));
  return url.toString();
}
