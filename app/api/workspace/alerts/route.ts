import { getRequestUser } from "@/lib/auth-server";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { acknowledgeAlert, isOperatorUser, listOpenAlerts } from "@/lib/visibility/v3/alerts-admin";
import { getOperatorUserIds, isV3EnabledForWorkspace } from "@/lib/visibility/v3/config";
import { NextResponse } from "next/server";

/* Operational alerts for the workspace hub. Members see their workspace's open alerts.
   Fleet-level (global) alerts describe the pipeline across every tenant, so they are shown
   and acknowledgeable ONLY by operators on the VISIBILITY_OPERATOR_USER_IDS allowlist,
   never by a workspace role: every paying customer is an owner of their own workspace. */

/** VISIBILITY_OPERATOR_USER_IDS via the config getter; the only env read stays in config.ts. */
function operatorUserIds(): Set<string> {
  return new Set(getOperatorUserIds());
}

async function resolveScope(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  const workspace = await getUserPrimaryWorkspace(user.id);
  if (!workspace) return { error: NextResponse.json({ error: "Workspace not found" }, { status: 404 }) };
  const supabase = getSupabaseAdmin();
  if (!supabase) return { error: NextResponse.json({ error: "Service not configured" }, { status: 503 }) };
  const includeGlobal = isOperatorUser(user.id, operatorUserIds());
  // visibility_alerts ships with the v3 migration, so a workspace that is not on v3 has no alert
  // rows to read and the table may not exist at all. Gate the same way the other v3 consumers do
  // (lib/scan-store.ts loadDashboardPayload, lib/workspace-data.ts) instead of letting the select
  // throw into the bare catch below, which turns a missing table into a 500 for every member.
  const v3Enabled = isV3EnabledForWorkspace(workspace.workspaceId);
  return { scope: { workspaceId: workspace.workspaceId, includeGlobal }, supabase, v3Enabled };
}

export async function GET(request: Request) {
  try {
    const resolved = await resolveScope(request);
    if ("error" in resolved) return resolved.error;
    // No v3, no alert pipeline: an empty list is the honest answer, not an error and not a stub row.
    if (!resolved.v3Enabled) return NextResponse.json({ alerts: [], includesGlobal: false });
    const alerts = await listOpenAlerts(resolved.scope, resolved.supabase);
    return NextResponse.json({ alerts, includesGlobal: resolved.scope.includeGlobal });
  } catch {
    // Alert rows can carry ids and counts only, but the error path stays generic regardless.
    return NextResponse.json({ error: "Failed to load alerts" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const resolved = await resolveScope(request);
    if ("error" in resolved) return resolved.error;
    const body = (await request.json().catch(() => null)) as { alertId?: unknown } | null;
    const alertId = typeof body?.alertId === "string" ? body.alertId.trim() : "";
    if (!alertId || alertId.length > 64) {
      return NextResponse.json({ error: "alertId is required" }, { status: 400 });
    }
    // Without v3 there are no alert rows, so every id is genuinely not found. This never widens
    // access: it only replaces a 500 from a missing table with the same answer the query would give.
    if (!resolved.v3Enabled) return NextResponse.json({ error: "Alert not found" }, { status: 404 });
    // acknowledgeAlert refuses a global row unless includeGlobal is set, so a non-operator
    // can never acknowledge a fleet alert even by guessing its id.
    const result = await acknowledgeAlert({ alertId, ...resolved.scope }, new Date(), resolved.supabase);
    if (result === "not_found") return NextResponse.json({ error: "Alert not found" }, { status: 404 });
    if (result === "forbidden") return NextResponse.json({ error: "Not allowed" }, { status: 403 });
    return NextResponse.json({ ok: true, result });
  } catch {
    return NextResponse.json({ error: "Failed to acknowledge alert" }, { status: 500 });
  }
}
