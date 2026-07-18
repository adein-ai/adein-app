import { getRequestUser } from "@/lib/auth-server";
import { fetchAiTraffic, ga4ServiceAccountEmail, type Ga4Traffic } from "@/lib/ga4";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export const maxDuration = 60;

const CACHE_TTL_MS = 30 * 60 * 1000;

async function requireWorkspace(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  const workspace = await getUserPrimaryWorkspace(user.id);
  if (!workspace) {
    return { error: NextResponse.json({ error: "Workspace not found" }, { status: 404 }) };
  }
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return { error: NextResponse.json({ error: "Service not configured" }, { status: 503 }) };
  }
  return { workspace, supabase };
}

export async function GET(request: Request) {
  try {
    const ctx = await requireWorkspace(request);
    if ("error" in ctx) return ctx.error;

    const serviceEmail = ga4ServiceAccountEmail();
    const { data: profile } = await ctx.supabase
      .from("brand_profiles")
      .select("ga4_property_id, metadata")
      .eq("workspace_id", ctx.workspace.workspaceId)
      .maybeSingle();

    const propertyId = String(profile?.ga4_property_id ?? "").trim();
    if (!serviceEmail) {
      return NextResponse.json({ state: "not_configured", serviceEmail: null });
    }
    if (!propertyId) {
      return NextResponse.json({ state: "not_connected", serviceEmail });
    }

    const metadata = (profile?.metadata ?? {}) as Record<string, unknown>;
    const cache = metadata.ga4Cache as
      | { traffic: Ga4Traffic; fetchedAt: string; lastFailure?: string }
      | undefined;
    if (
      cache?.traffic &&
      Date.now() - new Date(cache.fetchedAt).getTime() < CACHE_TTL_MS
    ) {
      return NextResponse.json({
        state: "connected",
        serviceEmail,
        traffic: cache.traffic,
        cacheAgeMs: Date.now() - new Date(cache.fetchedAt).getTime(),
      });
    }

    const result = await fetchAiTraffic(propertyId);
    if ("error" in result) {
      // Keep serving stale cache on transient failure.
      await ctx.supabase
        .from("brand_profiles")
        .update({
          metadata: { ...metadata, ga4Cache: { ...cache, lastFailure: new Date().toISOString() } },
        })
        .eq("workspace_id", ctx.workspace.workspaceId);
      if (cache?.traffic) {
        return NextResponse.json({
          state: "connected",
          serviceEmail,
          traffic: cache.traffic,
          stale: true,
          lastError: result.error,
        });
      }
      return NextResponse.json({ state: result.error, serviceEmail });
    }

    await ctx.supabase
      .from("brand_profiles")
      .update({
        metadata: {
          ...metadata,
          ga4Cache: { traffic: result, fetchedAt: result.fetchedAt },
        },
      })
      .eq("workspace_id", ctx.workspace.workspaceId);

    return NextResponse.json({
      state: "connected",
      serviceEmail,
      traffic: result,
      cacheAgeMs: 0,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load GA4 data";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const ctx = await requireWorkspace(request);
    if ("error" in ctx) return ctx.error;

    const body = (await request.json()) as { propertyId?: string };
    const propertyId = String(body.propertyId ?? "").replace(/\D/g, "");
    if (!propertyId) {
      return NextResponse.json(
        { error: "Enter your numeric GA4 property ID" },
        { status: 400 }
      );
    }

    // Validate with a live call before saving.
    const result = await fetchAiTraffic(propertyId);
    if ("error" in result) {
      const messages: Record<string, string> = {
        not_configured: "GA4 is not configured on ClerAEO's side yet.",
        no_access: `No access — add ${ga4ServiceAccountEmail() ?? "our service account"} as a Viewer on this GA4 property.`,
        bad_property: "Property not found — check the numeric property ID.",
        api_error: "Google Analytics is temporarily unavailable. Try again shortly.",
      };
      return NextResponse.json({ error: messages[result.error] }, { status: 400 });
    }

    const { error } = await ctx.supabase
      .from("brand_profiles")
      .update({ ga4_property_id: propertyId })
      .eq("workspace_id", ctx.workspace.workspaceId);
    if (error) {
      return NextResponse.json(
        { error: "Could not save — apply the latest migration" },
        { status: 503 }
      );
    }
    return NextResponse.json({ ok: true, traffic: result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to connect GA4";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
