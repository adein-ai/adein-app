import { getRequestUser } from "@/lib/auth-server";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export const maxDuration = 60;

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
      return NextResponse.json(
        { error: "Supabase service is not configured" },
        { status: 503 }
      );
    }

    try {
      const { data: audit, error } = await supabase
        .from("geo_audits")
        .select("*")
        .eq("workspace_id", workspace.workspaceId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      if (!audit) return NextResponse.json({ audit: null });

      const { data: pages } = await supabase
        .from("geo_audit_pages")
        .select("*")
        .eq("audit_id", audit.id)
        .order("is_cited", { ascending: false });

      return NextResponse.json({ audit, pages: pages ?? [] });
    } catch {
      // Table missing pre-migration.
      return NextResponse.json({ audit: null, storageAvailable: false });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load audit";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
