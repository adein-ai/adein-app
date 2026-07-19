import { getWorkspacePromptQuota } from "@/lib/plan";
import { getSupabaseAdmin } from "@/lib/supabase/server";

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

  const { data: duplicate } = await supabase
    .from("kb_prompts")
    .select("id")
    .eq("workspace_id", workspaceId)
    .ilike("prompt_text", text)
    .maybeSingle();

  if (duplicate) {
    throw new Error("This prompt already exists");
  }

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

  const { error } = await supabase
    .from("kb_prompts")
    .delete()
    .eq("workspace_id", workspaceId)
    .eq("id", promptId);

  if (error) {
    throw new Error("Failed to delete prompt");
  }
}
