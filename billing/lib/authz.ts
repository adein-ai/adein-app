import { getSupabaseAdmin } from "@/lib/supabase/server";

/** Billing management is owner/admin-only (PRD §3). */
export async function requireBillingAdmin(
  workspaceId: string,
  userId: string
): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;
  const { data } = await supabase
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();
  return data?.role === "owner" || data?.role === "admin";
}
