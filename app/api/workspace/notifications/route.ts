import { getRequestUser } from "@/lib/auth-server";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

// Derived notification feed — no table. Aggregates the most recent events from
// existing data (new recommendations, scan completed, task trend ready, new
// discovery candidates) into one time-sorted list for the top-bar bell.

interface Item {
  type: "recommendation" | "scan" | "task" | "discovery";
  title: string;
  at: string;
  href: string;
}

export async function GET(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const workspace = await getUserPrimaryWorkspace(user.id);
    if (!workspace) return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
    const supabase = getSupabaseAdmin();
    if (!supabase) return NextResponse.json({ notifications: [] });

    const wsId = workspace.workspaceId;
    const items: Item[] = [];

    const [opps, scans, tasks, candidates] = await Promise.all([
      supabase
        .from("opportunities")
        .select("title, first_detected_at")
        .eq("workspace_id", wsId)
        .eq("status", "detected")
        .order("first_detected_at", { ascending: false })
        .limit(5),
      supabase
        .from("scans")
        .select("created_at, mention_rate")
        .eq("workspace_id", wsId)
        .eq("status", "completed")
        .order("created_at", { ascending: false })
        .limit(2),
      supabase
        .from("tasks")
        .select("title, measured_at, measurement_status")
        .eq("workspace_id", wsId)
        .in("measurement_status", ["measured", "low_confidence"])
        .order("measured_at", { ascending: false })
        .limit(3),
      supabase
        .from("prompt_candidates")
        .select("created_at, status")
        .eq("workspace_id", wsId)
        .eq("status", "pending")
        .order("created_at", { ascending: false })
        .limit(1),
    ]);

    for (const o of opps.data ?? []) {
      if (!o.first_detected_at) continue;
      items.push({
        type: "recommendation",
        title: `New recommendation: ${String(o.title)}`,
        at: String(o.first_detected_at),
        href: "/app?section=actions&tab=recommendations",
      });
    }
    for (const s of scans.data ?? []) {
      if (!s.created_at) continue;
      // Visibility is the mention rate (stored 0..1). `scans.score` held the retired 0.5/0.3/0.2
      // composite. A scan with no stored rate says nothing rather than printing a fabricated 0%.
      const rate =
        s.mention_rate === null || s.mention_rate === undefined || !Number.isFinite(Number(s.mention_rate))
          ? null
          : Number(s.mention_rate) * 100;
      items.push({
        type: "scan",
        title: rate === null ? "Scan completed" : `Scan completed, visibility ${rate.toFixed(2)}%`,
        at: String(s.created_at),
        href: "/app?section=insights&tab=visibility",
      });
    }
    for (const t of tasks.data ?? []) {
      if (!t.measured_at) continue;
      items.push({
        type: "task",
        title: `Visibility trend ready: ${String(t.title)}`,
        at: String(t.measured_at),
        href: "/app?section=actions&tab=tasks",
      });
    }
    const cand = (candidates.data ?? [])[0];
    if (cand?.created_at) {
      items.push({
        type: "discovery",
        title: "New prompt suggestions to review",
        at: String(cand.created_at),
        href: "/app?section=actions&tab=prompts",
      });
    }

    items.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
    return NextResponse.json({ notifications: items.slice(0, 12) });
  } catch {
    return NextResponse.json({ notifications: [] });
  }
}
