// Workspace-facing view of visibility_alerts. Global alerts (workspace_id null) describe fleet
// health and are only shown to operators (VISIBILITY_OPERATOR_USER_IDS, resolved by the route),
// never to a workspace role; every member sees their own workspace's rows.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AlertSeverity } from "./alerts";
import { TENANT_CONTEXT_KEYS } from "./alerts";

export const ALERTS_LIST_LIMIT = 50;

export interface AlertRow {
  id: string;
  workspace_id: string | null;
  kind: string;
  severity: AlertSeverity;
  message: string;
  context: Record<string, unknown>;
  created_at: string;
  acknowledged_at: string | null;
}

export interface AlertScope {
  workspaceId: string;
  /** Operators (allowlisted user ids) also see and acknowledge global (workspace_id null) alerts. */
  includeGlobal: boolean;
}

/** Comma-separated user ids from VISIBILITY_OPERATOR_USER_IDS; blanks dropped, order irrelevant. */
export function parseOperatorUserIds(raw: string | undefined | null): Set<string> {
  return new Set(
    String(raw ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter((id) => id.length > 0)
  );
}

/** Operator gate: a user id is an operator only when it is on the allowlist. Never a workspace role. */
export function isOperatorUser(userId: unknown, allowlist: ReadonlySet<string>): boolean {
  return typeof userId === "string" && userId.length > 0 && allowlist.has(userId);
}

/** Fleet alerts describe the pipeline, not a customer: strip anything that identifies a tenant. */
export function sanitizeGlobalContext(context: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(context)) {
    if (TENANT_CONTEXT_KEYS.has(key)) continue;
    out[key] = value;
  }
  return out;
}

const COLUMNS = "id, workspace_id, kind, severity, message, context, created_at, acknowledged_at";

function asAlertRow(row: Record<string, unknown>): AlertRow {
  const isGlobal = row.workspace_id == null;
  const context = row.context && typeof row.context === "object" ? (row.context as Record<string, unknown>) : {};
  return {
    id: String(row.id),
    workspace_id: isGlobal ? null : String(row.workspace_id),
    kind: String(row.kind ?? ""),
    severity: (["info", "warning", "critical"].includes(String(row.severity)) ? String(row.severity) : "warning") as AlertSeverity,
    message: String(row.message ?? ""),
    context: isGlobal ? sanitizeGlobalContext(context) : context,
    created_at: String(row.created_at ?? ""),
    acknowledged_at: row.acknowledged_at == null ? null : String(row.acknowledged_at),
  };
}

/** Open alerts newest first, capped at ALERTS_LIST_LIMIT across workspace and global rows. */
export async function listOpenAlerts(scope: AlertScope, supabase: SupabaseClient): Promise<AlertRow[]> {
  const own = await supabase
    .from("visibility_alerts")
    .select(COLUMNS)
    .eq("workspace_id", scope.workspaceId)
    .is("acknowledged_at", null)
    .order("created_at", { ascending: false })
    .limit(ALERTS_LIST_LIMIT);
  if (own.error) throw new Error(`visibility_alerts select failed (${own.error.code ?? "unknown"})`);
  const rows = ((own.data ?? []) as Array<Record<string, unknown>>).map(asAlertRow);

  if (scope.includeGlobal) {
    const global = await supabase
      .from("visibility_alerts")
      .select(COLUMNS)
      .is("workspace_id", null)
      .is("acknowledged_at", null)
      .order("created_at", { ascending: false })
      .limit(ALERTS_LIST_LIMIT);
    if (global.error) throw new Error(`visibility_alerts select failed (${global.error.code ?? "unknown"})`);
    rows.push(...((global.data ?? []) as Array<Record<string, unknown>>).map(asAlertRow));
  }

  return rows
    .sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0))
    .slice(0, ALERTS_LIST_LIMIT);
}

export type AcknowledgeResult = "acknowledged" | "already_acknowledged" | "not_found" | "forbidden";

/** Acknowledge one alert the caller may see; a global alert needs the operator scope. */
export async function acknowledgeAlert(
  input: { alertId: string } & AlertScope,
  now: Date,
  supabase: SupabaseClient
): Promise<AcknowledgeResult> {
  const { data, error } = await supabase
    .from("visibility_alerts")
    .select("id, workspace_id, acknowledged_at")
    .eq("id", input.alertId)
    .maybeSingle();
  if (error) throw new Error(`visibility_alerts select failed (${error.code ?? "unknown"})`);
  if (!data) return "not_found";
  const row = data as { id: string; workspace_id: string | null; acknowledged_at: string | null };
  const isOwn = row.workspace_id === input.workspaceId;
  const isGlobal = row.workspace_id == null;
  if (!isOwn && !(isGlobal && input.includeGlobal)) return "forbidden";
  if (row.acknowledged_at) return "already_acknowledged";

  const update = await supabase
    .from("visibility_alerts")
    .update({ acknowledged_at: now.toISOString() })
    .eq("id", input.alertId)
    .is("acknowledged_at", null)
    .select("id");
  if (update.error) throw new Error(`visibility_alerts update failed (${update.error.code ?? "unknown"})`);
  return Array.isArray(update.data) && update.data.length > 0 ? "acknowledged" : "already_acknowledged";
}
