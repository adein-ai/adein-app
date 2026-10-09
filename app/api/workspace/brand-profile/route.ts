import { getRequestUser } from "@/lib/auth-server";
import { requireBillingAdmin } from "@/lib/billing/authz";
import { domainOf } from "@/lib/domain-verification";
import { normalizeAndValidateWebsite } from "@/lib/net/safe-url";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { getWorkspacePlan } from "@/lib/plan";
import { validateSalesChannels, type SalesChannel } from "@/lib/sales-channels";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { V3_PLAN_LIMITS } from "@/lib/visibility/v3/plans";
import { NextResponse } from "next/server";

/* v3 collection settings (market, language, collector opt-out) live on the
   same row but arrive with the v3 migration. They are read in a second query
   so a database without that migration still serves the identity fields. */
const MARKET_RE = /^[A-Z]{2}$/;
const DEFAULT_MARKET = "US";
const DEFAULT_LANGUAGE = "en";

interface CollectionSettings {
  market: string;
  markets: string[];
  language: string;
  collectorOptOut: boolean;
  /** false when the columns are missing (v3 migration not applied). */
  available: boolean;
}

interface StoredSalesChannels {
  channels: SalesChannel[];
  available: boolean;
}

function cleanMarkets(input: unknown): string[] | null {
  if (!Array.isArray(input)) return null;
  const out: string[] = [];
  for (const raw of input) {
    if (typeof raw !== "string") return null;
    const code = raw.trim().toUpperCase();
    if (!MARKET_RE.test(code)) return null;
    if (!out.includes(code)) out.push(code);
  }
  return out;
}

/* Brand identity: the facts every scan, audit and brief is built on.
   Aliases are load-bearing, a missing alias means a real mention is
   never counted, so they are editable here, not frozen at onboarding. */

const MAX_ALIASES = 12;
const MAX_VARIATIONS = 12;
const MAX_FIELD = 200;
const MAX_DESCRIPTION = 1000;

/** Truncate without splitting a surrogate pair, a lone half is invalid JSON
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
    // Only real strings, coercing objects would store "[object Object]".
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

// Settings redesign S.5.4: a bare-domain shape check. Dot & Key's own
// "Other domains" list holds ".in" (no label before the dot), which would
// never match a citation, an alias never gets this check because it isn't a
// domain.
const DOMAIN_SHAPE_RE = /^(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$/i;

function cleanDomainList(input: unknown, cap: number): string[] {
  return cleanList(input, cap).filter((value) => DOMAIN_SHAPE_RE.test(value));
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
  return { workspace, supabase, user };
}

async function readCollectionSettings(
  supabase: NonNullable<ReturnType<typeof getSupabaseAdmin>>,
  workspaceId: string
): Promise<CollectionSettings> {
  const { data, error } = await supabase
    .from("brand_profiles")
    .select("market, markets, language, collector_opt_out")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (error || !data) {
    return { market: DEFAULT_MARKET, markets: [], language: DEFAULT_LANGUAGE, collectorOptOut: false, available: false };
  }
  const marketRaw = String(data.market ?? DEFAULT_MARKET).toUpperCase();
  const market = MARKET_RE.test(marketRaw) ? marketRaw : DEFAULT_MARKET;
  const extra = (cleanMarkets(data.markets) ?? []).filter((m) => m !== market);
  return {
    market,
    markets: [market, ...extra],
    language: String(data.language ?? DEFAULT_LANGUAGE),
    collectorOptOut: Boolean(data.collector_opt_out),
    available: true,
  };
}

async function readSalesChannels(
  supabase: NonNullable<ReturnType<typeof getSupabaseAdmin>>,
  workspaceId: string
): Promise<StoredSalesChannels> {
  const { data, error } = await supabase
    .from("brand_profiles")
    .select("sales_channels, website_url")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (error || !data) return { channels: [], available: false };
  const checked = validateSalesChannels(data.sales_channels, { ownSiteUrl: String(data.website_url ?? "") });
  return { channels: checked.ok ? checked.value : [], available: true };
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

  // A read failure must not render as an empty brand, that would show a blank
  // form and a readiness verdict derived from nothing.
  if (error) {
    return NextResponse.json({ error: "Could not load brand profile" }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "Brand profile not found" }, { status: 404 });
  }

  const [collection, sales] = await Promise.all([
    readCollectionSettings(ctx.supabase, ctx.workspace.workspaceId),
    readSalesChannels(ctx.supabase, ctx.workspace.workspaceId),
  ]);

  return NextResponse.json({
    profile: {
      market: collection.market,
      markets: collection.markets,
      language: collection.language,
      collectorOptOut: collection.collectorOptOut,
      collectionSettingsAvailable: collection.available,
      salesChannels: sales.channels,
      salesChannelsAvailable: sales.available,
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
      // Host-bound, same rule as the audit gate, never report verified for a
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

    const body = (await request.json().catch(() => null)) as {
      brandName?: string;
      websiteUrl?: string;
      primaryIndustry?: string;
      description?: string;
      brandAliases?: unknown;
      domainVariations?: unknown;
      markets?: unknown;
      collectorOptOut?: unknown;
      salesChannels?: unknown;
    } | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }

    // SECURITY (S12): markets and the collector opt-out decide what the workspace pays to
    // collect and which vendors see its prompts; only a billing admin (owner / admin) may
    // change them. Identity fields stay editable by every member.
    if (body.markets !== undefined || body.collectorOptOut !== undefined) {
      const admin = await requireBillingAdmin(ctx.workspace.workspaceId, ctx.user.id);
      if (!admin) {
        return NextResponse.json({ error: "Only a workspace owner or admin can change collection settings" }, { status: 403 });
      }
    }

    const { data: current, error: currentError } = await ctx.supabase
      .from("brand_profiles")
      .select("website_url")
      .eq("workspace_id", ctx.workspace.workspaceId)
      .maybeSingle();
    if (currentError) {
      return NextResponse.json({ error: "Could not load brand profile" }, { status: 500 });
    }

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
      update.domain_variations = cleanDomainList(body.domainVariations, MAX_VARIATIONS);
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
      // pointless re-verify. (Verification is optional since 2026-10-08: public
      // pages are read under robots.txt rules, lib/net/site-access.ts.)
      const previousHost = domainOf(String(current?.website_url ?? ""));
      const nextHost = domainOf(websiteUrl);
      if (previousHost && nextHost && previousHost !== nextHost) {
        update.domain_verified_at = null;
        update.domain_verification_method = null;
        update.domain_verified_host = null;
        domainReset = true;
      }
    }

    if (body.salesChannels !== undefined) {
      const checked = validateSalesChannels(body.salesChannels, {
        ownSiteUrl: String(update.website_url ?? current?.website_url ?? ""),
      });
      if (!checked.ok) {
        return NextResponse.json({ error: checked.error }, { status: 400 });
      }
      update.sales_channels = checked.value;
    }

    // v3 collection settings. Markets arrive as one list; the first entry is
    // the primary market column, the rest go to the jsonb list. Standard sells
    // one market, so a longer list is refused rather than silently trimmed.
    if (body.markets !== undefined) {
      const markets = cleanMarkets(body.markets);
      if (!markets || markets.length === 0) {
        return NextResponse.json(
          { error: "markets must be a list of two-letter country codes" },
          { status: 400 }
        );
      }
      const plan = await getWorkspacePlan(ctx.workspace.workspaceId);
      const cap = V3_PLAN_LIMITS[plan].markets;
      if (markets.length > cap) {
        return NextResponse.json(
          {
            error:
              cap === 1
                ? "Standard tracks one market. Upgrade to Pro to add more."
                : `Your plan tracks up to ${cap} markets.`,
          },
          { status: 400 }
        );
      }
      update.market = markets[0];
      update.markets = markets.slice(1);
    }
    if (body.collectorOptOut !== undefined) {
      if (typeof body.collectorOptOut !== "boolean") {
        return NextResponse.json({ error: "collectorOptOut must be true or false" }, { status: 400 });
      }
      update.collector_opt_out = body.collectorOptOut;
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
      // The collection columns arrive with the v3 migration; a database without
      // it rejects the update and must say so instead of a generic failure.
      const touchedCollection = "market" in update || "collector_opt_out" in update;
      const touchedSalesChannels = "sales_channels" in update;
      return NextResponse.json(
        {
          error: touchedCollection
            ? "Collection settings are not available on this server yet"
            : touchedSalesChannels
              ? "Sales channels are not available on this server yet"
            : "Could not save brand profile",
        },
        { status: touchedCollection || touchedSalesChannels ? 503 : 500 }
      );
    }
    // An update matching no row is not a success, never report "Saved".
    if (!written || written.length === 0) {
      return NextResponse.json({ error: "Brand profile not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, domainReset });
  } catch {
    // Fixed code only (S13): an exception message can carry a fragment of the request body
    // or an internal detail, neither belongs in a response.
    return NextResponse.json({ error: "Could not save brand profile" }, { status: 500 });
  }
}

export const PUT = PATCH;
