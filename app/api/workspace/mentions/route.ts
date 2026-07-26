import { getRequestUser } from "@/lib/auth-server";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export const maxDuration = 30;

// Raw AI-answer evidence (must-have F3): the verbatim answer behind every
// score, with the brand's mention + cited competitors. Reads scan_prompt_results
// from the most recent scan — that's the only table carrying answer text.

export async function GET(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const workspace = await getUserPrimaryWorkspace(user.id);
    if (!workspace) return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
    const supabase = getSupabaseAdmin();
    if (!supabase) return NextResponse.json({ error: "Storage unavailable" }, { status: 503 });

    const { data: latestScan } = await supabase
      .from("scans")
      .select("id, brand_name, created_at")
      .eq("workspace_id", workspace.workspaceId)
      .eq("status", "completed")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!latestScan) {
      return NextResponse.json({ brandName: null, scanAt: null, mentions: [] });
    }

    const { data: rows, error: rowsError } = await supabase
      .from("scan_prompt_results")
      .select("prompt, topic, platform, mentioned, position, sentiment, competitors, answer_summary, evidence")
      .eq("scan_id", latestScan.id)
      .order("created_at", { ascending: true });
    if (rowsError) {
      return NextResponse.json({ error: "Failed to load answers" }, { status: 500 });
    }

    const brandName =
      typeof latestScan.brand_name === "string" && latestScan.brand_name.trim()
        ? latestScan.brand_name.trim()
        : null;

    const mentions = (rows ?? []).map((row) => ({
      prompt: String(row.prompt),
      topic: String(row.topic ?? "General"),
      platform: String(row.platform ?? "chatgpt"),
      mentioned: Boolean(row.mentioned),
      position:
        row.position === null || row.position === undefined ? null : Number(row.position),
      sentiment: String(row.sentiment ?? "neutral"),
      competitors: Array.isArray(row.competitors)
        ? row.competitors.filter((c): c is string => typeof c === "string")
        : [],
      answer: String(row.answer_summary ?? ""),
      evidence: String(row.evidence ?? ""),
    }));

    return NextResponse.json({
      brandName,
      scanAt: String(latestScan.created_at),
      mentions,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load mentions";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
