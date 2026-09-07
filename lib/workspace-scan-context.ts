import { getSupabaseAdmin } from "@/lib/supabase/server";

export interface WorkspaceScanContext {
  workspaceId: string;
  workspaceSlug: string;
  brandName: string;
  websiteUrl: string;
  industry: string;
  promptTexts: string[];
  /** v3 targeting: primary market (ISO 3166-1 alpha-2), extra markets, language, collector opt-out. */
  market: string;
  markets: string[];
  language: string;
  collectorOptOut: boolean;
}

const MARKET_RE = /^[A-Z]{2}$/;
const LANGUAGE_RE = /^[a-z]{2}$/;

export interface WorkspaceTargeting {
  market: string;
  markets: string[];
  language: string;
  collectorOptOut: boolean;
}

export const DEFAULT_TARGETING: WorkspaceTargeting = {
  market: "US",
  markets: [],
  language: "en",
  collectorOptOut: false,
};

/** Pure mapping from a brand_profiles row; invalid or missing values fall back to the defaults. */
export function targetingFromRow(row: {
  market?: unknown;
  markets?: unknown;
  language?: unknown;
  collector_opt_out?: unknown;
} | null | undefined): WorkspaceTargeting {
  if (!row) return { ...DEFAULT_TARGETING };
  const marketRaw = String(row.market ?? "").toUpperCase();
  const market = MARKET_RE.test(marketRaw) ? marketRaw : DEFAULT_TARGETING.market;
  const languageRaw = String(row.language ?? "").toLowerCase();
  const language = LANGUAGE_RE.test(languageRaw) ? languageRaw : DEFAULT_TARGETING.language;
  const markets = Array.isArray(row.markets)
    ? [...new Set(row.markets.map((m) => String(m ?? "").toUpperCase()).filter((m) => MARKET_RE.test(m) && m !== market))]
    : [];
  return { market, markets, language, collectorOptOut: Boolean(row.collector_opt_out) };
}

/** Separate read so a pre-migration database (no v3 columns) degrades to defaults instead of failing the scan. */
async function loadTargeting(workspaceId: string): Promise<WorkspaceTargeting> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { ...DEFAULT_TARGETING };
  try {
    const { data, error } = await supabase
      .from("brand_profiles")
      .select("market, markets, language, collector_opt_out")
      .eq("workspace_id", workspaceId)
      .maybeSingle();
    if (error) return { ...DEFAULT_TARGETING };
    return targetingFromRow(data);
  } catch {
    return { ...DEFAULT_TARGETING };
  }
}

function uniqByLower(values: string[]): string[] {
  const seen = new Set<string>();
  const output: string[] = [];
  for (const raw of values) {
    const value = raw.trim();
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    output.push(value);
  }
  return output;
}

async function loadWorkspaceScanContext(
  workspaceId: string,
  workspaceSlug: string
): Promise<WorkspaceScanContext | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const { data: brand, error: brandError } = await supabase
    .from("brand_profiles")
    .select("brand_name, website_url, primary_industry")
    .eq("workspace_id", workspaceId)
    .single();

  if (brandError || !brand) return null;

  const { data: prompts } = await supabase
    .from("kb_prompts")
    .select("prompt_text")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: true });

  const promptTexts = uniqByLower(
    (prompts ?? []).map((row) => String(row.prompt_text ?? ""))
  );
  const targeting = await loadTargeting(workspaceId);

  return {
    workspaceId,
    workspaceSlug,
    brandName: String(brand.brand_name),
    websiteUrl: String(brand.website_url),
    industry: String(brand.primary_industry),
    promptTexts,
    ...targeting,
  };
}

export async function getWorkspaceScanContextById(
  workspaceId: string
): Promise<WorkspaceScanContext | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const { data: workspace, error: workspaceError } = await supabase
    .from("workspaces")
    .select("id, slug, status")
    .eq("id", workspaceId)
    .single();

  if (workspaceError || !workspace) return null;
  if (String(workspace.status) !== "active") return null;

  return loadWorkspaceScanContext(
    workspace.id as string,
    String(workspace.slug)
  );
}

export async function getWorkspaceScanContextBySlug(
  workspaceSlug: string,
  userId: string
): Promise<WorkspaceScanContext | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const slug = workspaceSlug.trim().toLowerCase();
  if (!slug) return null;

  const { data: workspace, error: workspaceError } = await supabase
    .from("workspaces")
    .select("id, slug, status")
    .eq("slug", slug)
    .single();
  if (workspaceError || !workspace) return null;

  const workspaceId = workspace.id as string;
  const { data: member } = await supabase
    .from("workspace_members")
    .select("workspace_id")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!member) return null;

  return loadWorkspaceScanContext(workspaceId, String(workspace.slug));
}
