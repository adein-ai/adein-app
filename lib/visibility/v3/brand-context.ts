// Brand context for the analysis stage ONLY. Nothing here may be passed to request-builder or an engine.
import { filterGenericAliases } from "@/lib/visibility/alias-guard";
import { domainOf } from "./citations";
import { MARKETPLACE_DOMAINS } from "./constants";
import type { PipelineDeps } from "./deps";
import { StorageUnavailableError, StorageWriteError } from "./runs-store";
import type { BrandContext } from "./types";

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((v) => (typeof v === "string" ? v.trim() : "")).filter(Boolean);
}

/** Accepts a URL or a bare host; returns the lowercase host without www, or null. */
export function normaliseDomain(value: string): string | null {
  const raw = value.trim().toLowerCase();
  if (!raw) return null;
  const fromUrl = domainOf(raw.includes("://") ? raw : `https://${raw}`);
  return fromUrl && fromUrl.includes(".") ? fromUrl : null;
}

function unique(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const key = value.toLowerCase();
    if (!value || seen.has(key)) continue;
    seen.add(key);
    out.push(value);
  }
  return out;
}

export async function loadBrandContext(workspaceId: string, deps: PipelineDeps): Promise<BrandContext> {
  if (!deps.supabase) throw new StorageUnavailableError();
  const supabase = deps.supabase;

  const { data: brand, error } = await supabase
    .from("brand_profiles")
    .select("brand_name, brand_aliases, website_url, domain_variations")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  // A read error is a storage fault, retryable (R3-L2); only a clean empty result is "not found".
  if (error) throw new StorageWriteError("brand_profiles", error.code);
  if (!brand) throw new Error("brand profile not found");

  const brandName = String(brand.brand_name ?? "").trim();
  const domains = unique(
    [String(brand.website_url ?? ""), ...asStringArray(brand.domain_variations)]
      .map(normaliseDomain)
      .filter((d): d is string => Boolean(d))
  );
  // A category phrase ("market research") is not a name: it would count every answer that uses it.
  const aliases = unique(
    filterGenericAliases(asStringArray(brand.brand_aliases), brandName).filter(
      (a) => a.toLowerCase() !== brandName.toLowerCase()
    )
  );

  const { data: competitorRows, error: competitorError } = await supabase
    .from("competitors")
    .select("id, company_name, website_url")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: true });
  // A failed read must not analyse against zero competitors (R3-L2): surface it so the run retries.
  if (competitorError) throw new StorageWriteError("competitors", competitorError.code);
  const competitors = ((competitorRows ?? []) as Array<{ id: string; company_name: string; website_url: string | null }>)
    .map((row) => ({
      id: String(row.id),
      name: String(row.company_name ?? "").trim(),
      domain: row.website_url ? normaliseDomain(String(row.website_url)) : null,
    }))
    .filter((c) => c.name.length > 0);

  const isMarketplace = domains.some((d) => MARKETPLACE_DOMAINS.includes(d));
  return { workspaceId, brandName, aliases, domains, competitors, isMarketplace };
}
