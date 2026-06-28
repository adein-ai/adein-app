import { getSupabaseAdmin } from "@/lib/supabase/server";

export interface WorkspaceScanContext {
  workspaceId: string;
  workspaceSlug: string;
  brandName: string;
  websiteUrl: string;
  industry: string;
  promptTexts: string[];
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

  return {
    workspaceId,
    workspaceSlug,
    brandName: String(brand.brand_name),
    websiteUrl: String(brand.website_url),
    industry: String(brand.primary_industry),
    promptTexts,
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
