import { getRequestUser } from "@/lib/auth-server";
import {
  BRAND_KIT_FIELDS,
  BRAND_KIT_TOTAL_CHAR_CAP,
  validateBrandKit,
  type BrandKitFields,
} from "@/lib/briefs/boilerplate";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

async function requireWorkspace(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  const workspace = await getUserPrimaryWorkspace(user.id);
  if (!workspace) {
    return { error: NextResponse.json({ error: "Workspace not found" }, { status: 404 }) };
  }
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return {
      error: NextResponse.json({ error: "Service not configured" }, { status: 503 }),
    };
  }
  return { workspace, supabase };
}

export async function GET(request: Request) {
  const ctx = await requireWorkspace(request);
  if ("error" in ctx) return ctx.error;

  const { data } = await ctx.supabase
    .from("brand_profiles")
    .select("brand_kit")
    .eq("workspace_id", ctx.workspace.workspaceId)
    .maybeSingle();

  const kit = ((data?.brand_kit as BrandKitFields) ?? {});
  return NextResponse.json({ kit, validation: validateBrandKit(kit) });
}

export async function PUT(request: Request) {
  try {
    const ctx = await requireWorkspace(request);
    if ("error" in ctx) return ctx.error;

    const body = (await request.json()) as { kit?: Record<string, unknown> };
    const raw = body.kit ?? {};
    const kit: BrandKitFields = {};
    let total = 0;
    for (const field of BRAND_KIT_FIELDS) {
      const value = String(raw[field.key] ?? "").trim();
      if (!value) continue;
      total += value.length;
      kit[field.key] = value;
    }
    if (total > BRAND_KIT_TOTAL_CHAR_CAP) {
      return NextResponse.json(
        { error: `Brand Kit is limited to ${BRAND_KIT_TOTAL_CHAR_CAP} characters in total` },
        { status: 400 }
      );
    }

    const { error } = await ctx.supabase
      .from("brand_profiles")
      .update({ brand_kit: kit })
      .eq("workspace_id", ctx.workspace.workspaceId);
    if (error) {
      return NextResponse.json(
        { error: "Could not save — apply the latest migration" },
        { status: 503 }
      );
    }
    return NextResponse.json({ ok: true, validation: validateBrandKit(kit) });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save Brand Kit";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
