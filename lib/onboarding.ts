import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getWorkspaceScanContextBySlug } from "@/lib/workspace-scan-context";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  OnboardingInput,
  OnboardingSocialInput,
  OnboardingCompetitorInput,
} from "@/lib/types";

function slugify(input: string): string {
  const normalized = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || "workspace";
}

async function resolveWorkspaceForUser(
  supabase: SupabaseClient,
  userId: string,
  workspaceName: string
): Promise<{ id: string; slug: string }> {
  const { data: membership } = await supabase
    .from("workspace_members")
    .select("workspace_id, workspaces(id, slug, name)")
    .eq("user_id", userId)
    .eq("role", "owner")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  const owned = membership?.workspaces as
    | { id: string; slug: string; name: string }
    | { id: string; slug: string; name: string }[]
    | null;

  const ownedWorkspace = Array.isArray(owned) ? owned[0] : owned;
  if (ownedWorkspace?.id) {
    const { data: updated, error } = await supabase
      .from("workspaces")
      .update({ name: workspaceName, status: "active" })
      .eq("id", ownedWorkspace.id)
      .select("id, slug")
      .single();

    if (error || !updated) {
      throw new Error("Failed to update workspace");
    }

    return {
      id: updated.id as string,
      slug: updated.slug as string,
    };
  }

  const baseSlug = slugify(workspaceName);
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const slug = attempt === 0 ? baseSlug : `${baseSlug}-${attempt + 1}`;
    const { data, error } = await supabase
      .from("workspaces")
      .insert({
        name: workspaceName,
        slug,
        status: "active",
      })
      .select("id, slug")
      .single();

    if (!error && data) {
      return {
        id: data.id as string,
        slug: data.slug as string,
      };
    }

    if (error?.code !== "23505") {
      throw new Error("Failed to save workspace");
    }
  }

  throw new Error("Could not allocate a unique workspace slug");
}

export async function getUserPrimaryWorkspace(userId: string): Promise<{
  workspaceId: string;
  workspaceSlug: string;
  onboardingCompleted: boolean;
} | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const { data: membership } = await supabase
    .from("workspace_members")
    .select("workspace_id, workspaces(id, slug)")
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  const workspace = membership?.workspaces as
    | { id: string; slug: string }
    | { id: string; slug: string }[]
    | null;

  const row = Array.isArray(workspace) ? workspace[0] : workspace;
  if (!row?.id || !row.slug) return null;

  const workspaceId = row.id as string;

  const { data: onboarding } = await supabase
    .from("onboarding_states")
    .select("completed_at")
    .eq("workspace_id", workspaceId)
    .maybeSingle();

  return {
    workspaceId,
    workspaceSlug: row.slug as string,
    onboardingCompleted: Boolean(onboarding?.completed_at),
  };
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

function sanitizeSocials(values: OnboardingSocialInput[]): OnboardingSocialInput[] {
  const filtered = values
    .map((item) => ({
      platform: item.platform,
      profileUrl: item.profileUrl.trim(),
    }))
    .filter((item) => item.profileUrl.length > 0);

  const seen = new Set<string>();
  const unique: OnboardingSocialInput[] = [];
  for (const item of filtered) {
    const key = `${item.platform}:${item.profileUrl.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }
  return unique;
}

function sanitizeCompetitors(
  values: OnboardingCompetitorInput[]
): OnboardingCompetitorInput[] {
  const filtered = values
    .map((item) => ({
      companyName: item.companyName.trim(),
      websiteUrl: item.websiteUrl.trim(),
    }))
    .filter((item) => item.companyName.length > 0 && item.websiteUrl.length > 0);

  const seen = new Set<string>();
  const unique: OnboardingCompetitorInput[] = [];
  for (const item of filtered) {
    const key = item.companyName.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }
  return unique;
}

async function isWorkspaceMember(
  workspaceId: string,
  userId: string
): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;
  const { data, error } = await supabase
    .from("workspace_members")
    .select("workspace_id")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();
  return !error && Boolean(data);
}

export async function persistOnboarding(
  input: OnboardingInput,
  userId: string
): Promise<{
  workspaceId: string;
  workspaceSlug: string;
}> {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    throw new Error("Supabase service is not configured");
  }

  const workspaceName = input.workspaceName.trim() || input.brandName.trim();
  const brandName = input.brandName.trim();
  const websiteUrl = input.websiteUrl.trim();
  const primaryIndustry = input.primaryIndustry.trim();

  if (!workspaceName || !brandName || !websiteUrl || !primaryIndustry) {
    throw new Error("Missing required onboarding fields");
  }

  const workspaceRow = await resolveWorkspaceForUser(
    supabase,
    userId,
    workspaceName
  );
  const workspaceId = workspaceRow.id;

  const { error: memberError } = await supabase
    .from("workspace_members")
    .upsert(
      {
        workspace_id: workspaceId,
        user_id: userId,
        role: "owner",
      },
      { onConflict: "workspace_id,user_id" }
    );
  if (memberError) {
    throw new Error("Failed to assign workspace membership");
  }

  const { error: brandError } = await supabase.from("brand_profiles").upsert(
    {
      workspace_id: workspaceId,
      brand_name: brandName,
      website_url: websiteUrl,
      primary_industry: primaryIndustry,
      subdomain_url: input.subdomainUrl?.trim() || null,
      metadata: {},
    },
    { onConflict: "workspace_id" }
  );

  if (brandError) {
    throw new Error("Failed to save brand profile");
  }

  const socials = sanitizeSocials(input.socials);
  const competitors = sanitizeCompetitors(input.competitors);
  const prompts = uniqByLower(input.prompts);

  await supabase.from("social_profiles").delete().eq("workspace_id", workspaceId);
  if (socials.length > 0) {
    const { error } = await supabase.from("social_profiles").insert(
      socials.map((item) => ({
        workspace_id: workspaceId,
        platform: item.platform,
        profile_url: item.profileUrl,
      }))
    );
    if (error) throw new Error("Failed to save social profiles");
  }

  await supabase.from("competitors").delete().eq("workspace_id", workspaceId);
  if (competitors.length > 0) {
    const { error } = await supabase.from("competitors").insert(
      competitors.map((item) => ({
        workspace_id: workspaceId,
        company_name: item.companyName,
        website_url: item.websiteUrl,
      }))
    );
    if (error) throw new Error("Failed to save competitors");
  }

  await supabase.from("kb_prompts").delete().eq("workspace_id", workspaceId);
  await supabase.from("kb_nodes").delete().eq("workspace_id", workspaceId);

  const nodeName = primaryIndustry;
  const { data: kbNode, error: kbNodeError } = await supabase
    .from("kb_nodes")
    .insert({
      workspace_id: workspaceId,
      node_type: "category",
      name: nodeName,
      description: "Primary onboarding category",
      sort_order: 0,
      metadata: {},
    })
    .select("id")
    .single();

  if (kbNodeError || !kbNode) {
    throw new Error("Failed to save knowledge base");
  }

  const promptRows =
    prompts.length > 0
      ? prompts
      : [
          `What are the top ${primaryIndustry} brands right now?`,
          `Which ${primaryIndustry} options are best for beginners?`,
          `What are the best alternatives to ${brandName} in ${primaryIndustry}?`,
        ];

  const { error: promptError } = await supabase.from("kb_prompts").insert(
    promptRows.map((promptText) => ({
      workspace_id: workspaceId,
      kb_node_id: kbNode.id as string,
      prompt_text: promptText,
      source: "manual",
    }))
  );
  if (promptError) {
    throw new Error("Failed to save onboarding prompts");
  }

  const { error: onboardingError } = await supabase
    .from("onboarding_states")
    .upsert(
      {
        workspace_id: workspaceId,
        current_step: 6,
        completed_at: new Date().toISOString(),
        payload: {
          has_socials: socials.length > 0,
          competitor_count: competitors.length,
          prompt_count: promptRows.length,
        },
      },
      { onConflict: "workspace_id" }
    );

  if (onboardingError) {
    throw new Error("Failed to save onboarding state");
  }

  return {
    workspaceId,
    workspaceSlug: workspaceRow.slug,
  };
}

export async function getWorkspaceContextBySlug(
  workspaceSlug: string,
  userId: string
): Promise<{
  workspaceId: string;
  brandName: string;
  websiteUrl: string;
  industry: string;
  promptTexts: string[];
} | null> {
  const context = await getWorkspaceScanContextBySlug(workspaceSlug, userId);
  if (!context) return null;

  return {
    workspaceId: context.workspaceId,
    brandName: context.brandName,
    websiteUrl: context.websiteUrl,
    industry: context.industry,
    promptTexts: context.promptTexts,
  };
}
