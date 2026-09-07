import { getRequestUser } from "@/lib/auth-server";
import { requireBillingAdmin } from "@/lib/billing/authz";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { acknowledgeAlert, listOpenAlerts } from "@/lib/visibility/v3/alerts-admin";
import { NextResponse } from "next/server";

/* Operational alerts for the workspace hub. Members see their workspace's open alerts;
   owners and admins also see fleet-level (global) ones, because those describe the
   pipeline rather than the brand and are only actionable by someone who runs the account. */

async function resolveScope(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  const workspace = await getUserPrimaryWorkspace(user.id);
  if (!workspace) return { error: NextResponse.json({ error: "Workspace not found" }, { status: 404 }) };
  const supabase = getSupabaseAdmin();
  if (!supabase) return { error: NextResponse.json({ error: "Service not configured" }, { status: 503 }) };
  const includeGlobal = await requireBillingAdmin(workspace.workspaceId, user.id);
  return { scope: { workspaceId: workspace.workspaceId, includeGlobal }, supabase };
}

export async function GET(request: Request) {
  try {
    const resolved = await resolveScope(request);
    if ("error" in resolved) return resolved.error;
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
    const result = await acknowledgeAlert({ alertId, ...resolved.scope }, new Date(), resolved.supabase);
    if (result === "not_found") return NextResponse.json({ error: "Alert not found" }, { status: 404 });
    if (result === "forbidden") return NextResponse.json({ error: "Not allowed" }, { status: 403 });
    return NextResponse.json({ ok: true, result });
  } catch {
    return NextResponse.json({ error: "Failed to acknowledge alert" }, { status: 500 });
  }
}
