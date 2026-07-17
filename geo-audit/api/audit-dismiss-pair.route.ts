import { getRequestUser } from "@/lib/auth-server";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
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

    const body = (await request.json()) as { urlA?: string; urlB?: string };
    const rawA = String(body.urlA ?? "").trim();
    const rawB = String(body.urlB ?? "").trim();
    if (!rawA || !rawB) {
      return NextResponse.json({ error: "Both URLs are required" }, { status: 400 });
    }
    const [urlA, urlB] = rawA <= rawB ? [rawA, rawB] : [rawB, rawA];

    const { error } = await supabase.from("geo_cannibalization_dismissals").upsert(
      { workspace_id: workspace.workspaceId, url_a: urlA, url_b: urlB },
      { onConflict: "workspace_id,url_a,url_b" }
    );
    if (error) {
      return NextResponse.json(
        { error: "Could not save dismissal — apply the latest migration" },
        { status: 503 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to dismiss pair";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
