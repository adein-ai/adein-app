import { getWorkspacePromptQuota } from "@/lib/plan";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { countByClass, promptMixChangeError, type PromptClass } from "@/lib/visibility/prompt-class";
import { loadBrandContext } from "@/lib/visibility/v3/brand-context";
import { defaultDeps } from "@/lib/visibility/v3/deps";
import { classifyPrompt, type BrandedPromptContext } from "@/lib/visibility/v3/prompt-classifier";

export interface WorkspacePromptRow {
  id: string;
  promptText: string;
  createdAt: string;
}

function uniqPrompt(text: string): string {
  return text.trim();
}

async function assertWorkspaceMember(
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

async function getPrimaryKbNodeId(workspaceId: string): Promise<string> {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    throw new Error("Supabase service is not configured");
  }

  const { data: existing } = await supabase
    .from("kb_nodes")
    .select("id")
    .eq("workspace_id", workspaceId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (existing?.id) {
    return String(existing.id);
  }

  const { data: brand } = await supabase
    .from("brand_profiles")
    .select("primary_industry")
    .eq("workspace_id", workspaceId)
    .maybeSingle();

  const nodeName = String(brand?.primary_industry ?? "General");

  const { data: created, error } = await supabase
    .from("kb_nodes")
    .insert({
      workspace_id: workspaceId,
      node_type: "category",
      name: nodeName,
      description: "Primary prompt category",
      sort_order: 0,
      metadata: {},
    })
    .select("id")
    .single();

  if (error || !created) {
    throw new Error("Failed to create knowledge base node");
  }

  return String(created.id);
}

/** The brand context prompts are classified against; brand name only when the profile has none. */
async function promptClassContext(workspaceId: string): Promise<BrandedPromptContext> {
  try {
    const brand = await loadBrandContext(workspaceId, defaultDeps());
    return {
      brandName: brand.brandName,
      aliases: brand.aliases,
      competitorNames: brand.competitors.map((c) => c.name),
    };
  } catch (err) {
    // Only a workspace with no brand profile at all falls back to the stored flags; a storage
    // fault must not let an edit skip the prompt-mix check.
    if (err instanceof Error && err.message === "brand profile not found") return { brandName: "" };
    throw err;
  }
}

/**
 * Prompt mix (2026-09-29): at least 50% Discovery, at most 25% Branded, at most 25% Comparison.
 * Throws when adding `addText` or removing `removeId` moves the workspace's prompts further past a
 * limit. Classification matches the scan: the stored branded flag or the classifier.
 */
async function assertPromptMixChange(
  workspaceId: string,
  change: { addText?: string; removeId?: string }
): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    throw new Error("Supabase service is not configured");
  }
  const { data, error } = await supabase
    .from("kb_prompts")
    .select("id, prompt_text, is_branded")
    .eq("workspace_id", workspaceId);
  if (error) {
    throw new Error("Failed to check the prompt mix");
  }
  const context = await promptClassContext(workspaceId);
  const rows = (data ?? []) as Array<{ id: string; prompt_text: string; is_branded: boolean | null }>;
  const classOf = (text: string, stored: boolean | null) => classifyPrompt(String(text ?? ""), context, Boolean(stored));
  const before: PromptClass[] = rows.map((row) => classOf(row.prompt_text, row.is_branded));
  const after: PromptClass[] = rows
    .filter((row) => String(row.id) !== change.removeId)
    .map((row) => classOf(row.prompt_text, row.is_branded));
  if (change.addText !== undefined) after.push(classOf(change.addText, false));
  const mixError = promptMixChangeError(countByClass(before), countByClass(after));
  if (mixError) {
    throw new Error(mixError);
  }
}

export async function listWorkspacePrompts(
  workspaceId: string,
  userId: string
): Promise<WorkspacePromptRow[]> {
  const allowed = await assertWorkspaceMember(workspaceId, userId);
  if (!allowed) return [];

  const supabase = getSupabaseAdmin();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("kb_prompts")
    .select("id, prompt_text, created_at")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: true });

  if (error || !data) return [];

  return data.map((row) => ({
    id: String(row.id),
    promptText: String(row.prompt_text),
    createdAt: String(row.created_at),
  }));
}

export async function addWorkspacePrompt(
  workspaceId: string,
  userId: string,
  promptText: string,
  source: "manual" | "discovery" = "manual"
): Promise<WorkspacePromptRow> {
  const allowed = await assertWorkspaceMember(workspaceId, userId);
  if (!allowed) {
    throw new Error("Workspace not found");
  }

  const text = uniqPrompt(promptText);
  if (!text) {
    throw new Error("Prompt text is required");
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    throw new Error("Supabase service is not configured");
  }

  const { count } = await supabase
    .from("kb_prompts")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", workspaceId);

  const quota = await getWorkspacePromptQuota(workspaceId);
  if ((count ?? 0) >= quota) {
    throw new Error(`Prompt limit is ${quota} on your current plan`);
  }

  // Escape ilike wildcards so "50% off" can't pattern-match other prompts.
  const likeSafe = text.replace(/[\\%_]/g, (c) => `\\${c}`);
  const { data: duplicate } = await supabase
    .from("kb_prompts")
    .select("id")
    .eq("workspace_id", workspaceId)
    .ilike("prompt_text", likeSafe)
    .maybeSingle();

  if (duplicate) {
    throw new Error("This prompt already exists");
  }

  await assertPromptMixChange(workspaceId, { addText: text });

  const kbNodeId = await getPrimaryKbNodeId(workspaceId);

  const { data, error } = await supabase
    .from("kb_prompts")
    .insert({
      workspace_id: workspaceId,
      kb_node_id: kbNodeId,
      prompt_text: text,
      source,
    })
    .select("id, prompt_text, created_at")
    .single();

  if (error || !data) {
    throw new Error("Failed to save prompt");
  }

  return {
    id: String(data.id),
    promptText: String(data.prompt_text),
    createdAt: String(data.created_at),
  };
}

/* Swap Advisor: retire a dead-weight prompt and start tracking a Discover
   candidate in one call. Supabase-js has no client transactions, so the
   sequence is delete → add, with a compensating re-insert of the retired
   prompt if the add fails, the slot count can never end up off by one. */
export async function swapWorkspacePrompt(
  workspaceId: string,
  userId: string,
  retirePromptId: string,
  candidateId: string
): Promise<WorkspacePromptRow> {
  const allowed = await assertWorkspaceMember(workspaceId, userId);
  if (!allowed) {
    throw new Error("Workspace not found");
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    throw new Error("Supabase service is not configured");
  }

  const { data: retire } = await supabase
    .from("kb_prompts")
    .select("id, kb_node_id, prompt_text, source")
    .eq("workspace_id", workspaceId)
    .eq("id", retirePromptId)
    .maybeSingle();
  if (!retire) {
    throw new Error("The prompt to retire no longer exists");
  }

  const { data: candidate } = await supabase
    .from("prompt_candidates")
    .select("id, prompt_text, status")
    .eq("workspace_id", workspaceId)
    .eq("id", candidateId)
    .maybeSingle();
  if (!candidate || String(candidate.status) !== "pending") {
    throw new Error("That Discover candidate is no longer available");
  }
  if (
    String(candidate.prompt_text).trim().toLowerCase() ===
    String(retire.prompt_text).trim().toLowerCase()
  ) {
    throw new Error("The candidate matches the prompt being retired");
  }

  const { error: deleteError } = await supabase
    .from("kb_prompts")
    .delete()
    .eq("workspace_id", workspaceId)
    .eq("id", retirePromptId);
  if (deleteError) {
    throw new Error("Failed to retire the old prompt");
  }

  let created: WorkspacePromptRow;
  try {
    created = await addWorkspacePrompt(
      workspaceId,
      userId,
      String(candidate.prompt_text),
      "discovery"
    );
  } catch (err) {
    // Compensate: put the retired prompt back so the slot count stays intact.
    // (A concurrent add could in theory claim the freed slot first; restoring
    // the user's prompt takes priority over the quota in that rare race.)
    const { error: restoreError } = await supabase.from("kb_prompts").insert({
      workspace_id: workspaceId,
      kb_node_id: retire.kb_node_id,
      prompt_text: retire.prompt_text,
      source: retire.source ?? "manual",
    });
    if (restoreError) {
      console.error("swapWorkspacePrompt: failed to restore retired prompt", restoreError);
      throw new Error(
        `Swap failed and the retired prompt could not be restored, re-add it manually: "${String(retire.prompt_text)}"`
      );
    }
    throw err instanceof Error ? err : new Error("Failed to track the new prompt");
  }

  // Best-effort bookkeeping, the swap itself already succeeded.
  await supabase
    .from("prompt_candidates")
    .update({ status: "approved" })
    .eq("workspace_id", workspaceId)
    .eq("id", candidateId);

  return created;
}

export async function deleteWorkspacePrompt(
  workspaceId: string,
  userId: string,
  promptId: string
): Promise<void> {
  const allowed = await assertWorkspaceMember(workspaceId, userId);
  if (!allowed) {
    throw new Error("Workspace not found");
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    throw new Error("Supabase service is not configured");
  }

  const { count } = await supabase
    .from("kb_prompts")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", workspaceId);

  if ((count ?? 0) <= 1) {
    throw new Error("At least one prompt is required");
  }

  await assertPromptMixChange(workspaceId, { removeId: promptId });

  const { error } = await supabase
    .from("kb_prompts")
    .delete()
    .eq("workspace_id", workspaceId)
    .eq("id", promptId);

  if (error) {
    throw new Error("Failed to delete prompt");
  }
}
