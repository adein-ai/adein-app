// Operational alerts: one row in visibility_alerts (deduped by key) plus a best-effort webhook.
// Never throws: an alert failure must not fail the run that raised it.
import { alertWebhookUrl } from "./config";
import type { PipelineDeps } from "./deps";
import { isUniqueViolation } from "./runs-store";

export type AlertSeverity = "info" | "warning" | "critical";

export interface AlertInput {
  workspaceId?: string | null;
  kind: string;
  severity: AlertSeverity;
  message: string;
  context?: Record<string, unknown>;
  /** Same key twice = one row and one webhook post. */
  dedupeKey?: string | null;
}

const WEBHOOK_TIMEOUT_MS = 5_000;

export async function raiseAlert(input: AlertInput, deps: PipelineDeps): Promise<boolean> {
  const context = input.context ?? {};
  let inserted = false;
  try {
    if (deps.supabase) {
      const { error } = await deps.supabase.from("visibility_alerts").insert({
        workspace_id: input.workspaceId ?? null,
        kind: input.kind,
        severity: input.severity,
        message: input.message,
        context,
        dedupe_key: input.dedupeKey ?? null,
      });
      if (error && isUniqueViolation(error)) return false;
      inserted = !error;
    }
  } catch {
    inserted = false;
  }

  const url = alertWebhookUrl();
  const fetchImpl = deps.fetchImpl;
  if (url && fetchImpl) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), WEBHOOK_TIMEOUT_MS);
    try {
      await fetchImpl(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: `[${input.severity}] ${input.kind}: ${input.message}`, context }),
        signal: controller.signal,
      });
    } catch {
      // best effort only
    } finally {
      clearTimeout(timer);
    }
  }
  return inserted;
}
