import { getRequestUser } from "@/lib/auth-server";
import { domainOf } from "@/lib/domain-verification";
import { normalizeAndValidateWebsite } from "@/lib/net/safe-url";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

/* Brand identity: the facts every scan, audit and brief is built on.
   Aliases are load-bearing — a missing alias means a real mention is
   never counted, so they are editable here, not frozen at onboarding. */

const MAX_ALIASES = 12;
const MAX_VARIATIONS = 12;
const MAX_FIELD = 200;
const MAX_DESCRIPTION = 1000;

/** Truncate without splitting a surrogate pair — a lone half is invalid JSON
    text and Postgres rejects it with an opaque 500. */
function safeTruncate(value: string, max: number): string {
  if (value.length <= max) return value;
  const cut = value.slice(0, max);
  const last = cut.charCodeAt(cut.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? cut.slice(0, -1) : cut;
}

function cleanList(input: unknown, cap: number): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of input) {
    // Only real strings — coercing objects would store "[object Object]".
    if (typeof raw !== "string") continue;
    const value = safeTruncate(raw.trim(), MAX_FIELD);
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(value);
    if (out.length >= cap) break;
  }
  return out;
}

async function requireWorkspace(request: Request) {
  const user = await getRequestUser(request);
  if (!user) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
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
  const ctx = await requireWorkspace(request);
  if ("error" in ctx) return ctx.error;

  const { data, error } = await ctx.supabase
    .from("brand_profiles")
    .select(
      "brand_name, website_url, primary_industry, description, brand_aliases, domain_variations, domain_verified_at, domain_verified_host"
    )
    .eq("workspace_id", ctx.workspace.workspaceId)
    .maybeSingle();

  // A read failure must not render as an empty brand — that would show a blank
  // form and a readiness verdict derived from nothing.
  if (error) {
    return NextResponse.json({ error: "Could not load brand profile" }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "Brand profile not found" }, { status: 404 });
  }

  return NextResponse.json({
    profile: {
      brandName: String(data?.brand_name ?? ""),
      websiteUrl: String(data?.website_url ?? ""),
      primaryIndustry: String(data?.primary_industry ?? ""),
      description: String(data?.description ?? ""),
      brandAliases: Array.isArray(data?.brand_aliases)
        ? data.brand_aliases.filter((a): a is string => typeof a === "string")
        : [],
      domainVariations: Array.isArray(data?.domain_variations)
        ? data.domain_variations.filter((a): a is string => typeof a === "string")
        : [],
      // Host-bound, same rule as the audit gate — never report verified for a
      // proof that belongs to a different domain.
      domainVerified:
        Boolean(data?.domain_verified_at) &&
        String(data?.domain_verified_host ?? "").toLowerCase() ===
          domainOf(String(data?.website_url ?? "")),
    },
  });
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireWorkspace(request);
    if ("error" in ctx) return ctx.error;

    const body = (await request.json()) as {
      brandName?: string;
      websiteUrl?: string;
      primaryIndustry?: string;
      description?: string;
      brandAliases?: unknown;
      domainVariations?: unknown;
    };

    const { data: current } = await ctx.supabase
      .from("brand_profiles")
      .select("website_url")
      .eq("workspace_id", ctx.workspace.workspaceId)
      .maybeSingle();

    const update: Record<string, unknown> = {};

    if (body.brandName !== undefined) {
      const brandName = safeTruncate(String(body.brandName).trim(), MAX_FIELD);
      if (!brandName) {
        return NextResponse.json({ error: "Brand name is required" }, { status: 400 });
      }
      update.brand_name = brandName;
    }

    if (body.primaryIndustry !== undefined) {
      update.primary_industry = safeTruncate(
        String(body.primaryIndustry).trim(),
        MAX_FIELD
      );
    }
    if (body.description !== undefined) {
      update.description =
        safeTruncate(String(body.description).trim(), MAX_DESCRIPTION) || null;
    }
    if (body.brandAliases !== undefined) {
      if (!Array.isArray(body.brandAliases)) {
        return NextResponse.json(
          { error: "brandAliases must be a list" },
          { status: 400 }
        );
      }
      update.brand_aliases = cleanList(body.brandAliases, MAX_ALIASES);
    }
    if (body.domainVariations !== undefined) {
      if (!Array.isArray(body.domainVariations)) {
        return NextResponse.json(
          { error: "domainVariations must be a list" },
          { status: 400 }
        );
      }
      update.domain_variations = cleanList(body.domainVariations, MAX_VARIATIONS);
    }

    let domainReset = false;
    if (body.websiteUrl !== undefined) {
      const raw = String(body.websiteUrl).trim();
      if (!raw) {
        return NextResponse.json({ error: "Website URL is required" }, { status: 400 });
      }
      let websiteUrl: string;
      try {
        websiteUrl = await normalizeAndValidateWebsite(raw);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Invalid website URL";
        return NextResponse.json({ error: message }, { status: 400 });
      }
      update.website_url = websiteUrl;
      // SECURITY: verification proves ownership of a specific host. Point the
      // profile at a different host and that proof no longer applies. Compare
      // hosts, not full URLs, so http→https or a path edit doesn't force a
      // pointless re-verify. (isDomainVerified re-checks the host at the gate,
      // so this reset is defence in depth, not the only guard.)
      const previousHost = domainOf(String(current?.website_url ?? ""));
      const nextHost = domainOf(websiteUrl);
      if (previousHost && nextHost && previousHost !== nextHost) {
        update.domain_verified_at = null;
        update.domain_verification_method = null;
        update.domain_verified_host = null;
        domainReset = true;
      }
    }

    if (Object.keys(update).length === 0) {
      return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
    }

    const { data: written, error } = await ctx.supabase
      .from("brand_profiles")
      .update(update)
      .eq("workspace_id", ctx.workspace.workspaceId)
      .select("workspace_id");
    if (error) {
      return NextResponse.json({ error: "Could not save brand profile" }, { status: 500 });
    }
    // An update matching no row is not a success — never report "Saved".
    if (!written || written.length === 0) {
      return NextResponse.json({ error: "Brand profile not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, domainReset });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not save brand profile";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
