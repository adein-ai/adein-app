// Day 0, read-only: count each dry-run brand's prompts the way the app will (dedupe, branded
// classification, 6-branded cap), so a brand that Run Now would refuse is caught before Run Now.
// Run: set -a; source .env.local; set +a; npx tsx dry-run/day0/check-prompts.mts
import { getSupabaseAdmin } from "../../lib/supabase/server";
import { loadWorkspacePrompts } from "../../lib/visibility/v3/scheduler";
import { defaultDeps } from "../../lib/visibility/v3/deps";
import { DRY_RUN_PROMPT_CAP } from "../../lib/visibility/v3/dry-run";

const supabase = getSupabaseAdmin();
if (!supabase) throw new Error("Supabase admin client not configured (source .env.local first)");
const deps = defaultDeps({ supabase });

const all: Array<{ id: string; email?: string }> = [];
for (let page = 1; ; page++) {
  const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
  if (error) throw error;
  all.push(...data.users);
  if (data.users.length < 200) break;
}
const targets = all.filter((u) => /^shuklatejanshu\+dryrun0[1-7]@gmail\.com$/.test(u.email ?? ""));
console.log(`${targets.length} of 7 dry-run accounts exist`);
let bad = targets.length !== 7;
for (const u of targets.sort((a, b) => String(a.email).localeCompare(String(b.email)))) {
  const { data: members, error: memberError } = await supabase.from("workspace_members").select("workspace_id").eq("user_id", u.id);
  if (memberError) { console.log(`${u.email}: could not read workspace membership (${memberError.code ?? "error"})`); bad = true; continue; }
  if ((members ?? []).length > 1) { console.log(`${u.email}: belongs to ${members!.length} workspaces; expected one`); bad = true; continue; }
  const member = members?.[0];
  if (!member) { console.log(`${u.email}: no workspace yet (onboarding not finished)`); bad = true; continue; }
  const ws = String(member.workspace_id);
  const { data: ent } = await supabase.from("entitlements").select("grant_reason").eq("workspace_id", ws).maybeSingle();
  try {
    const jobs = await loadWorkspacePrompts(ws, "standard", deps, { strictDryRun: true });
    const branded = jobs.filter((j) => j.isBranded).length;
    const ok = jobs.length === DRY_RUN_PROMPT_CAP;
    if (!ok) bad = true;
    console.log(`${u.email}: ${jobs.length} scannable prompts (${branded} branded)${ok ? "" : ` NEEDS EXACTLY ${DRY_RUN_PROMPT_CAP}`}; grant ${ent?.grant_reason ? "set" : "not set yet"}`);
  } catch (err) {
    bad = true;
    console.log(`${u.email}: ${err instanceof Error ? err.message : "could not load prompts"}`);
  }
}
console.log(bad ? "NOT READY: fix the lines above before Run Now" : "READY: all 7 brands have exactly 20 scannable prompts");
process.exit(bad ? 1 : 0);
