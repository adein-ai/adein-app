// Workspace-facing view of visibility_alerts. Global alerts (workspace_id null) describe fleet
// health and are only shown to owners and admins; every member sees their own workspace's rows.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AlertSeverity } from "./alerts";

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
  /** Owners and admins also see global (workspace_id null) alerts. */
  includeGlobal: boolean;
}

const COLUMNS = "id, workspace_id, kind, severity, message, context, created_at, acknowledged_at";

function asAlertRow(row: Record<string, unknown>): AlertRow {
  return {
    id: String(row.id),
    workspace_id: row.workspace_id == null ? null : String(row.workspace_id),
    kind: String(row.kind ?? ""),
    severity: (["info", "warning", "critical"].includes(String(row.severity)) ? String(row.severity) : "warning") as AlertSeverity,
    message: String(row.message ?? ""),
    context: row.context && typeof row.context === "object" ? (row.context as Record<string, unknown>) : {},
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

/** Acknowledge one alert the caller may see; a global alert needs the admin scope. */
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
