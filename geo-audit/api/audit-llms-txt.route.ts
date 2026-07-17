import { getRequestUser } from "@/lib/auth-server";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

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

    const { data } = await supabase
      .from("geo_audits")
      .select("llms_txt")
      .eq("workspace_id", workspace.workspaceId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const content = String(data?.llms_txt ?? "").trim();
    if (!content) {
      return NextResponse.json(
        { error: "No llms.txt generated yet — run an audit first" },
        { status: 404 }
      );
    }

    return new NextResponse(content, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": 'attachment; filename="llms.txt"',
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to download llms.txt";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
