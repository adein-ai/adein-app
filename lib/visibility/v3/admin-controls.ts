// Operator controls read by the pipeline: a campaign-wide pause and per-brand pause / spend cap.
// Both are stored by the admin panel (lib/admin) and only READ here. Unreadable = treated as
// paused for new purchases, so a storage fault can never buy answers the operator did not want.
import type { SupabaseClient } from "@supabase/supabase-js";

export const CAMPAIGN_SETTING_KEY = "campaign";

export interface WorkspaceControls {
  paused: boolean;
  capUsd: number | null;
  capSince: string | null;
}

export async function isCampaignPaused(supabase: SupabaseClient | null): Promise<boolean> {
  if (!supabase) return true;
  const { data, error } = await supabase
    .from("visibility_admin_settings")
    .select("value")
    .eq("key", CAMPAIGN_SETTING_KEY)
    .maybeSingle();
  if (error) {
    // Pre-migration (table missing) reads as "not paused" so the existing pipeline keeps working;
    // any other fault fails closed.
    return !isMissingTable(error);
  }
  const value = (data?.value ?? {}) as { paused?: unknown };
  return value.paused === true;
}

export async function loadWorkspaceControls(workspaceId: string, supabase: SupabaseClient | null): Promise<WorkspaceControls> {
  if (!supabase) return { paused: true, capUsd: null, capSince: null };
  const { data, error } = await supabase
    .from("brand_profiles")
    .select("visibility_paused, spend_cap_usd, spend_cap_since")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (error) {
    if (isMissingColumn(error)) return { paused: false, capUsd: null, capSince: null };
    return { paused: true, capUsd: null, capSince: null };
  }
  const cap = data?.spend_cap_usd == null ? null : Number(data.spend_cap_usd);
  return {
    paused: data?.visibility_paused === true,
    capUsd: cap !== null && Number.isFinite(cap) && cap > 0 ? cap : null,
    capSince: data?.spend_cap_since ? String(data.spend_cap_since) : null,
  };
}

/** True when nothing new may be bought for this workspace: campaign paused or brand paused. */
export async function isPurchasingPaused(workspaceId: string, supabase: SupabaseClient | null): Promise<boolean> {
  if (await isCampaignPaused(supabase)) return true;
  return (await loadWorkspaceControls(workspaceId, supabase)).paused;
}

function isMissingTable(error: { code?: string; message?: string }): boolean {
  return error.code === "42P01" || /relation .* does not exist/i.test(error.message ?? "");
}
function isMissingColumn(error: { code?: string; message?: string }): boolean {
  return error.code === "42703" || /column .* does not exist/i.test(error.message ?? "");
}
