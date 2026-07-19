import { getRequestUser } from "@/lib/auth-server";
import { matchesTrackedName } from "@/lib/competitor-analysis";
import { normalizeAndValidateWebsite } from "@/lib/net/safe-url";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

const MAX_COMPETITORS = 15;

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

    const body = (await request.json()) as {
      companyName?: string;
      websiteUrl?: string;
    };
    const companyName = String(body.companyName ?? "").trim();
    if (!companyName) {
      return NextResponse.json(
        { error: "Competitor name is required" },
        { status: 400 }
      );
    }

    const { data: existing } = await supabase
      .from("competitors")
      .select("company_name")
      .eq("workspace_id", workspace.workspaceId);

    if ((existing?.length ?? 0) >= MAX_COMPETITORS) {
      return NextResponse.json(
        { error: `Competitor limit is ${MAX_COMPETITORS}` },
        { status: 400 }
      );
    }
    if (
      (existing ?? []).some((row) =>
        matchesTrackedName(String(row.company_name), companyName)
      )
    ) {
      return NextResponse.json(
        { error: "This competitor is already tracked" },
        { status: 400 }
      );
    }

    // Competitor sites get crawled on demand, so validate before storing.
    const rawWebsite = String(body.websiteUrl ?? "").trim();
    let websiteUrl = "";
    if (rawWebsite) {
      try {
        websiteUrl = await normalizeAndValidateWebsite(rawWebsite);
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : "Invalid website URL" },
          { status: 422 }
        );
      }
    }

    const { error } = await supabase.from("competitors").insert({
      workspace_id: workspace.workspaceId,
      company_name: companyName,
      website_url: websiteUrl,
    });
    if (error) {
      throw new Error("Failed to add competitor");
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to add competitor";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
