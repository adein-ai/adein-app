// Dry-run allow-list (2026-09-29): during onboarding, an owner whose email is on
// public.dry_run_allowlist gets the same grant dry-run/day0/grant-dry-run.sql writes by hand.
// The grant_reason starts with "dry-run", which is what turns on the dry-run schedule and removes
// the subscription layer (lib/visibility/v3/dry-run.ts, lib/billing/entitlements.ts).
import type { SupabaseClient } from "@supabase/supabase-js";

export interface AllowlistRow {
  email: string;
  addons: unknown;
  trial_ends_at: string;
  used_by_workspace_id: string | null;
}

/** Whether this listed email may grant this workspace: unused, or already used by the same one. */
export function allowlistGrantAllowed(row: Pick<AllowlistRow, "used_by_workspace_id">, workspaceId: string): boolean {
  return row.used_by_workspace_id === null || row.used_by_workspace_id === workspaceId;
}

/** Never replace a paying customer's subscription with a manual grant. */
export function entitlementReplaceable(existing: { source: string | null } | null): boolean {
  return !existing || existing.source !== "stripe";
}

export function dryRunGrantReason(email: string): string {
  return `dry-run allowlist ${email}`;
}

/**
 * Writes the dry-run grant when the owner is on the allow-list. Returns true when a grant was written.
 * Anything unexpected (table missing, read fault) leaves the normal onboarding path untouched.
 */
export async function applyDryRunAllowlistGrant(
  supabase: SupabaseClient,
  workspaceId: string,
  userId: string,
  now: Date = new Date()
): Promise<boolean> {
  const { data: userResult, error: userError } = await supabase.auth.admin.getUserById(userId);
  const email = userResult?.user?.email?.trim().toLowerCase();
  if (userError || !email) return false;

  const { data: listed, error: listError } = await supabase
    .from("dry_run_allowlist")
    .select("email, addons, trial_ends_at, used_by_workspace_id")
    .eq("email", email)
    .maybeSingle();
  if (listError || !listed) return false;
  const row = listed as AllowlistRow;
  if (!allowlistGrantAllowed(row, workspaceId)) return false;

  const { data: existing, error: existingError } = await supabase
    .from("entitlements")
    .select("source")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (existingError || !entitlementReplaceable(existing as { source: string | null } | null)) return false;

  const stamp = now.toISOString();
  const { error: grantError } = await supabase.from("entitlements").upsert(
    {
      workspace_id: workspaceId,
      plan: "standard",
      source: "manual",
      access_state: "active",
      addons: Array.isArray(row.addons) ? row.addons : ["claude"],
      trial_ends_at: row.trial_ends_at,
      grant_reason: dryRunGrantReason(email),
      granted_by: "dry-run allowlist",
      granted_at: stamp,
    },
    { onConflict: "workspace_id" }
  );
  if (grantError) return false;

  // Same as the manual grant: no hard spend cap, spend measured from now, not paused.
  await supabase
    .from("brand_profiles")
    .update({ spend_cap_usd: null, spend_cap_since: stamp, visibility_paused: false })
    .eq("workspace_id", workspaceId);
  await supabase
    .from("dry_run_allowlist")
    .update({ used_by_workspace_id: workspaceId, used_at: stamp })
    .eq("email", email);
  return true;
}
