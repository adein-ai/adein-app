import { getRequestUser } from "@/lib/auth-server";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

/* Team — read-only in V1. Invites need transactional email, which isn't
   wired yet, so this reports the true state instead of promising a flow
   that doesn't exist. */

export async function GET(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const workspace = await getUserPrimaryWorkspace(user.id);
    if (!workspace) {
      return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
    }
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json({ error: "Service not configured" }, { status: 503 });
    }

    const { data: rows } = await supabase
      .from("workspace_members")
      .select("user_id, role, created_at")
      .eq("workspace_id", workspace.workspaceId)
      .order("created_at", { ascending: true });

    const members = (rows ?? []).map((row) => ({
      userId: String(row.user_id),
      role: String(row.role ?? "member"),
      joinedAt: String(row.created_at ?? ""),
      isYou: String(row.user_id) === user.id,
      // Only the requesting user's email is knowable without an admin lookup;
      // never invent addresses for the others.
      email: String(row.user_id) === user.id ? (user.email ?? null) : null,
    }));

    return NextResponse.json({
      workspaceSlug: workspace.workspaceSlug,
      plan: workspace.plan,
      members,
      seatsUsed: members.length,
      // V1 ships one seat per workspace; Studio/Agency add more.
      seatLimit: 1,
      invitesAvailable: false,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load team";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
