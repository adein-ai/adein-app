import { getRequestUser } from "@/lib/auth-server";
import {
  buildGapSignal,
  buildLeaderboard,
  detectUntrackedBrands,
  type TrackedCompetitor,
} from "@/lib/competitor-analysis";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { promptResultToSample } from "@/lib/visibility/adapters";
import { loadVisibilitySamples } from "@/lib/visibility/sample-store";
import type { VisibilitySampleInput } from "@/lib/visibility/types";
import { NextResponse } from "next/server";

function clampWindowDays(raw: string | null): number {
  const value = Number.parseInt(raw ?? "", 10);
  return value === 30 || value === 90 ? value : 7;
}

async function loadFallbackSamples(
  workspaceId: string,
  aliases: string[]
): Promise<VisibilitySampleInput[]> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return [];

  const { data: latestScan } = await supabase
    .from("scans")
    .select("id, created_at")
    .eq("workspace_id", workspaceId)
    .eq("status", "completed")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!latestScan?.id) return [];

  const { data: rows } = await supabase
    .from("scan_prompt_results")
    .select("platform, prompt, topic, mentioned, position, competitors, created_at")
    .eq("scan_id", latestScan.id);
  if (!rows) return [];

  return rows.map((row) =>
    promptResultToSample(
      {
        prompt: String(row.prompt),
        topic: String(row.topic ?? "General"),
        mentioned: Boolean(row.mentioned),
        position:
          row.position === null || row.position === undefined
            ? null
            : Number(row.position),
        sentiment: "neutral",
        competitors: Array.isArray(row.competitors)
          ? row.competitors.filter((c): c is string => typeof c === "string")
          : [],
        answerSummary: "",
        evidence: "",
      },
      String(row.platform ?? "chatgpt"),
      String(row.created_at ?? latestScan.created_at),
      aliases
    )
  );
}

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

    const { searchParams } = new URL(request.url);
    const windowDays = clampWindowDays(searchParams.get("windowDays"));

    const [{ data: brandProfile }, { data: competitorRows }] =
      await Promise.all([
        supabase
          .from("brand_profiles")
          .select("brand_name, brand_aliases")
          .eq("workspace_id", workspace.workspaceId)
          .maybeSingle(),
        supabase
          .from("competitors")
          .select("company_name, created_at")
          .eq("workspace_id", workspace.workspaceId)
          .order("created_at", { ascending: true }),
      ]);

    const brandName = String(brandProfile?.brand_name ?? "").trim();
    if (!brandName) {
      return NextResponse.json({ error: "Brand not configured" }, { status: 404 });
    }
    const aliases = Array.isArray(brandProfile?.brand_aliases)
      ? brandProfile.brand_aliases.filter(
          (a): a is string => typeof a === "string"
        )
      : [];

    const trackedCompetitors: TrackedCompetitor[] = (competitorRows ?? []).map(
      (row) => ({
        name: String(row.company_name),
        createdAt: row.created_at ? String(row.created_at) : null,
      })
    );

    let samples = await loadVisibilitySamples({
      workspaceId: workspace.workspaceId,
      windowDays: Math.max(windowDays, 14),
    });
    if (samples.length === 0) {
      samples = await loadFallbackSamples(workspace.workspaceId, [
        brandName,
        ...aliases,
      ]);
    }

    const now = new Date();
    return NextResponse.json({
      brandName,
      windowDays,
      leaderboard: buildLeaderboard(samples, brandName, trackedCompetitors, windowDays, now),
      gaps: buildGapSignal(samples, brandName, trackedCompetitors, windowDays, now),
      detected: detectUntrackedBrands(samples, brandName, trackedCompetitors, windowDays, now),
      sampleCount: samples.length,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load competitor analysis";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
