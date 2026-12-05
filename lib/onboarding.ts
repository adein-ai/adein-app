import { filterGenericAliases } from "@/lib/visibility/alias-guard";
import { domainOf } from "@/lib/domain-verification";
import { isSafePublicUrl, normalizeAndValidateWebsite } from "@/lib/net/safe-url";
import { DEFAULT_PLAN, promptQuotaForPlan, type WorkspacePlan } from "@/lib/plan";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { applyDryRunAllowlistGrant } from "@/lib/dry-run-allowlist";
import { countByClass, promptMixError } from "@/lib/visibility/prompt-class";
import {
  isBrandedPrompt,
  promptClassFromFlag,
  resolveLanguageCode,
  resolveMarketCode,
} from "@/lib/visibility/v3/prompt-classifier";
import { getWorkspaceScanContextBySlug } from "@/lib/workspace-scan-context";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  OnboardingInput,
  OnboardingPromptInput,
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
  plan: string;
  goal: string | null;
  goals: string[];
} | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const { data: membership } = await supabase
    .from("workspace_members")
    .select("workspace_id, workspaces(id, slug, plan)")
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  const workspace = membership?.workspaces as
    | { id: string; slug: string; plan?: string }
    | { id: string; slug: string; plan?: string }[]
    | null;

  const row = Array.isArray(workspace) ? workspace[0] : workspace;
  if (!row?.id || !row.slug) return null;

  const workspaceId = row.id as string;

  // Both reads only need the workspace id, so they share one round trip. This
  // runs on every authenticated route, serialising them cost a full extra hop.
  const [{ data: onboarding }, { data: brandProfile }] = await Promise.all([
    supabase
      .from("onboarding_states")
      .select("completed_at")
      .eq("workspace_id", workspaceId)
      .maybeSingle(),
    supabase
      .from("brand_profiles")
      .select("metadata")
      .eq("workspace_id", workspaceId)
      .maybeSingle(),
  ]);
  const metadata = (brandProfile?.metadata ?? {}) as { goal?: unknown; goals?: unknown };
  const goal = typeof metadata.goal === "string" && metadata.goal ? metadata.goal : null;
  const goals = Array.isArray(metadata.goals)
    ? metadata.goals.map((item) => String(item ?? "").trim()).filter(Boolean)
    : goal
      ? goal.split(",").map((item) => item.trim()).filter(Boolean)
      : [];

  return {
    workspaceId,
    workspaceSlug: row.slug as string,
    onboardingCompleted: Boolean(onboarding?.completed_at),
    plan: String(row.plan ?? "standard"),
    goal,
    goals,
  };
}

/** Membership-only lookup for callers that need the workspace id and nothing
 *  else — skips the onboarding and brand-profile reads. */
export async function getWorkspaceIdForUser(
  userId: string
): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const { data: membership } = await supabase
    .from("workspace_members")
    .select("workspace_id")
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  const workspaceId = membership?.workspace_id;
  return workspaceId ? String(workspaceId) : null;
}

/** Postgres 42703 (undefined_column), or PostgREST's schema-cache phrasing of the same thing. */
function isUndefinedColumn(error: { code?: string; message?: string }, column: string): boolean {
  if (error.code === "42703" || error.code === "PGRST204") return true;
  return (error.message ?? "").toLowerCase().includes(column);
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

function sanitizePrompts(values: OnboardingPromptInput[]): OnboardingPromptInput[] {
  const seen = new Set<string>();
  const output: OnboardingPromptInput[] = [];
  for (const raw of values) {
    const text = String(raw?.text ?? "").trim();
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    output.push({
      topic: String(raw?.topic ?? "").trim() || "General",
      text,
    });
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
  const primaryIndustry = input.primaryIndustry.trim();

  if (!workspaceName || !brandName || !input.websiteUrl?.trim() || !primaryIndustry) {
    throw new Error("Missing required onboarding fields");
  }

  // SECURITY: this URL is later fetched by the audit crawler, so it must be
  // validated before storage, otherwise a user could point us at internal
  // hosts or cloud metadata (stored SSRF).
  const websiteUrl = await normalizeAndValidateWebsite(input.websiteUrl);

  const socials = sanitizeSocials(input.socials);
  const competitors = sanitizeCompetitors(input.competitors);
  const prompts = sanitizePrompts(input.prompts);

  if (prompts.length === 0) {
    throw new Error("At least one prompt is required");
  }

  // Read-only lookup of existing owner workspace + plan so validation and
  // transactional RPC execute before any DB writes occur.
  const { data: existingMembership } = await supabase
    .from("workspace_members")
    .select("workspace_id, workspaces(id, slug, plan)")
    .eq("user_id", userId)
    .eq("role", "owner")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  const existingOwned = existingMembership?.workspaces as
    | { id: string; slug: string; plan?: string }
    | { id: string; slug: string; plan?: string }[]
    | null;
  const existingWorkspace = Array.isArray(existingOwned) ? existingOwned[0] : existingOwned;
  const existingWorkspaceId = existingWorkspace?.id ? String(existingWorkspace.id) : null;

  const planKey = String(existingWorkspace?.plan ?? DEFAULT_PLAN);
  const plan: WorkspacePlan = planKey === "pro" ? "pro" : "standard";
  const quota = promptQuotaForPlan(planKey);
  if (prompts.length > quota) {
    throw new Error(`Prompt limit is ${quota} on your current plan`);
  }

  // Branded prompts count in Visibility like any other prompt (founder call 2026-09-29, no separate
  // cap). The flag is still stored: the neutrality gate lets only a flagged prompt name the brand.
  const brandedContext = {
    brandName,
    aliases: uniqByLower(input.brandAliases ?? []),
    competitorNames: competitors.map((item) => item.companyName),
  };
  const brandedFlags = prompts.map((prompt) => isBrandedPrompt(prompt.text, brandedContext));
  // Prompt mix (2026-09-29): at least 50% Discovery, at most 25% Branded, at most 25% Comparison.
  const mixError = promptMixError(
    countByClass(prompts.map((prompt, index) => promptClassFromFlag(brandedFlags[index], prompt.text)))
  );
  if (mixError) {
    throw new Error(mixError);
  }

  const safeCompetitors = await Promise.all(
    competitors.map(async (item) => ({
      companyName: item.companyName,
      websiteUrl: (await isSafePublicUrl(item.websiteUrl)) ? item.websiteUrl : "",
    }))
  );

  const topicNames: string[] = [];
  for (const prompt of prompts) {
    if (!topicNames.includes(prompt.topic)) {
      topicNames.push(prompt.topic);
    }
  }

  let priorHost = "";
  if (existingWorkspaceId) {
    const { data: priorBrand } = await supabase
      .from("brand_profiles")
      .select("website_url")
      .eq("workspace_id", existingWorkspaceId)
      .maybeSingle();
    priorHost = domainOf(String(priorBrand?.website_url ?? ""));
  }
  const nextHost = domainOf(websiteUrl);
  const resetVerification = Boolean(priorHost && nextHost && priorHost !== nextHost);

  const marketCode = resolveMarketCode(input.marketCode ?? input.market);
  const language = resolveLanguageCode(input.language);
  const sanitizedAliases = filterGenericAliases(uniqByLower(input.brandAliases ?? []), brandName);
  const normalizedVariations = uniqByLower(input.domainVariations ?? []);
  const profileMetadata = {
    ...(input.goal ? { goal: input.goal } : {}),
    ...(input.goals?.length ? { goals: input.goals } : {}),
    ...(input.market ? { market: input.market } : {}),
  };
  const brandKit = input.description?.trim() ? { products: input.description.trim() } : {};
  const onboardingPayload = {
    has_socials: socials.length > 0,
    competitor_count: competitors.length,
    prompt_count: prompts.length,
    topic_count: topicNames.length,
    goal: input.goal ?? null,
    goals: input.goals ?? null,
  };

  // Prefer the transactional Postgres RPC when the migration is applied; fall
  // back cleanly to sequential writes on pre-migration databases (PGRST202).
  const { data: rpcRows, error: rpcError } = await supabase.rpc("persist_onboarding_tx", {
    p_user_id: userId,
    p_workspace_id: existingWorkspaceId,
    p_workspace_name: workspaceName,
    p_workspace_slug: existingWorkspace?.slug ? String(existingWorkspace.slug) : slugify(workspaceName),
    p_reset_verification: resetVerification,
    p_brand_name: brandName,
    p_website_url: websiteUrl,
    p_primary_industry: primaryIndustry,
    p_subdomain_url: input.subdomainUrl?.trim() || null,
    p_description: input.description?.trim() || null,
    p_brand_aliases: sanitizedAliases,
    p_include_subdomains: input.includeSubdomains !== false,
    p_domain_variations: normalizedVariations,
    p_metadata: profileMetadata,
    p_brand_kit: brandKit,
    p_market: marketCode,
    p_language: language,
    p_socials: socials,
    p_competitors: safeCompetitors,
    p_topics: topicNames,
    p_prompts: prompts.map((prompt, index) => ({
      topic: prompt.topic,
      text: prompt.text,
      is_branded: brandedFlags[index],
    })),
    p_onboarding_payload: onboardingPayload,
  });

  if (!rpcError && Array.isArray(rpcRows) && rpcRows[0]?.workspace_id) {
    try {
      await applyDryRunAllowlistGrant(supabase, String(rpcRows[0].workspace_id), userId);
    } catch (err) {
      console.error("dry-run allowlist grant failed", err instanceof Error ? err.message : "unknown");
    }
    return {
      workspaceId: String(rpcRows[0].workspace_id),
      workspaceSlug: String(rpcRows[0].workspace_slug ?? existingWorkspace?.slug ?? slugify(workspaceName)),
    };
  }

  const rpcMissing =
    rpcError?.code === "PGRST202" ||
    rpcError?.code === "42883" ||
    /persist_onboarding_tx/i.test(rpcError?.message ?? "");
  if (rpcError && !rpcMissing) {
    throw new Error(rpcError.message || "Failed to save onboarding");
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

  const verificationReset = resetVerification
    ? {
        domain_verified_at: null,
        domain_verification_method: null,
        domain_verified_host: null,
      }
    : {};

  const { error: brandError } = await supabase.from("brand_profiles").upsert(
    {
      workspace_id: workspaceId,
      ...verificationReset,
      brand_name: brandName,
      website_url: websiteUrl,
      primary_industry: primaryIndustry,
      subdomain_url: input.subdomainUrl?.trim() || null,
      description: input.description?.trim() || null,
      brand_aliases: sanitizedAliases,
      include_subdomains: input.includeSubdomains !== false,
      domain_variations: normalizedVariations,
      metadata: profileMetadata,
      brand_kit: brandKit,
    },
    { onConflict: "workspace_id" }
  );

  if (brandError) {
    throw new Error("Failed to save brand profile");
  }

  try {
    await supabase
      .from("brand_profiles")
      .update({ market: marketCode, language })
      .eq("workspace_id", workspaceId);
  } catch {
    // pre-migration: columns absent
  }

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
  if (safeCompetitors.length > 0) {
    const { error } = await supabase.from("competitors").insert(
      safeCompetitors.map((item) => ({
        workspace_id: workspaceId,
        company_name: item.companyName,
        website_url: item.websiteUrl,
      }))
    );
    if (error) throw new Error("Failed to save competitors");
  }

  await supabase.from("kb_prompts").delete().eq("workspace_id", workspaceId);
  await supabase.from("kb_nodes").delete().eq("workspace_id", workspaceId);

  const { data: kbNodes, error: kbNodeError } = await supabase
    .from("kb_nodes")
    .insert(
      topicNames.map((name, index) => ({
        workspace_id: workspaceId,
        node_type: "category",
        name,
        description: "Onboarding topic",
        sort_order: index,
        metadata: {},
      }))
    )
    .select("id, name");

  if (kbNodeError || !kbNodes || kbNodes.length === 0) {
    throw new Error("Failed to save knowledge base");
  }

  const nodeIdByTopic = new Map<string, string>(
    kbNodes.map((node) => [String(node.name), String(node.id)])
  );
  const fallbackNodeId = String(kbNodes[0].id);

  const promptRows = prompts.map((prompt, index) => ({
    workspace_id: workspaceId,
    kb_node_id: nodeIdByTopic.get(prompt.topic) ?? fallbackNodeId,
    prompt_text: prompt.text,
    source: "manual",
    is_branded: brandedFlags[index],
  }));
  let { error: promptError } = await supabase.from("kb_prompts").insert(promptRows);
  if (promptError && isUndefinedColumn(promptError, "is_branded")) {
    // Pre-migration database: store the prompts without the flag rather than
    // failing onboarding; the v3 scheduler treats a missing flag as unbranded.
    ({ error: promptError } = await supabase
      .from("kb_prompts")
      .insert(promptRows.map((row) => Object.fromEntries(Object.entries(row).filter(([key]) => key !== "is_branded")))));
  }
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
          prompt_count: prompts.length,
          topic_count: topicNames.length,
          goal: input.goal ?? null,
          goals: input.goals ?? null,
        },
      },
      { onConflict: "workspace_id" }
    );

  if (onboardingError) {
    throw new Error("Failed to save onboarding state");
  }

  // Dry-run accounts on the allow-list get their grant here, so they never see the paywall.
  // Best effort: a failure leaves a normal account, which the manual grant script can still fix.
  try {
    await applyDryRunAllowlistGrant(supabase, workspaceId, userId);
  } catch (err) {
    console.error("dry-run allowlist grant failed", err instanceof Error ? err.message : "unknown");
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
