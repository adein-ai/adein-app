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

/**
 * Context keys that identify or describe a single tenant; never allowed on a fleet-scoped alert (S2).
 * The one list for both the write path (here) and the read path (alerts-admin.ts), so the two can
 * never drift apart again (R2-S6).
 */
export const TENANT_CONTEXT_KEYS: ReadonlySet<string> = new Set([
  "workspaceId",
  "workspace_id",
  "workspaceUsd",
  "workspaceSlug",
  "workspace_slug",
  "workspaceName",
  "brandName",
]);

/** A global alert (no workspace) carries counts, ratios and run ids only, never another tenant's id or spend. */
export function scrubGlobalContext(workspaceId: string | null | undefined, context: Record<string, unknown>): Record<string, unknown> {
  if (workspaceId) return context;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(context)) {
    if (TENANT_CONTEXT_KEYS.has(key)) continue;
    out[key] = value;
  }
  return out;
}

export async function raiseAlert(input: AlertInput, deps: PipelineDeps): Promise<boolean> {
  const context = scrubGlobalContext(input.workspaceId, input.context ?? {});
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
