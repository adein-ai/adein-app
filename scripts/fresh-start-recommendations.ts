// Fresh start for Recommendation Quality V2 (2026-10-09).
//
// Archives open cards nobody has acted on (status detected or viewed, no task), so the next
// refresh shows only V2 cards. Keeps everything a customer touched: fixed, in_progress and
// dismissed cards, and any card linked to a task. Archived rows stay in the table
// (status "archived", archived_at set); nothing is deleted.
//
// Preview by default (reads only). Writes require --apply plus an exact count
// copied from the preview. Applying across every workspace also requires --all.
// Run only after the 20261008120000_recommendation_quality migration is applied.
//
//   npx tsx scripts/fresh-start-recommendations.ts [workspaceId ...]
//   npx tsx scripts/fresh-start-recommendations.ts --all
//   npx tsx scripts/fresh-start-recommendations.ts --apply --confirm-count=12 workspaceId ...
//   npx tsx scripts/fresh-start-recommendations.ts --apply --all --confirm-count=84

import { getSupabaseAdmin } from "@/lib/supabase/server";

const UNTOUCHED = ["detected", "viewed"];

(async () => {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const all = args.includes("--all");
  const confirmArg = args.find((a) => a.startsWith("--confirm-count="));
  const unknownFlags = args.filter((a) => a.startsWith("--") && a !== "--apply" && a !== "--all" && !a.startsWith("--confirm-count="));
  if (unknownFlags.length > 0) throw new Error(`Unknown option: ${unknownFlags.join(", ")}`);
  if (args.filter((a) => a.startsWith("--confirm-count=")).length > 1) throw new Error("Pass --confirm-count only once");
  const only = [...new Set(args.filter((a) => !a.startsWith("--")))];
  const invalidWorkspaceIds = only.filter((id) => !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id));
  if (invalidWorkspaceIds.length > 0) throw new Error(`Invalid workspace ID: ${invalidWorkspaceIds.join(", ")}`);
  if (all && only.length > 0) throw new Error("Choose explicit workspace IDs or --all, not both");
  if (apply && !all && only.length === 0) throw new Error("Refusing an unscoped write. Pass workspace IDs, or explicitly pass --all");
  const sb = getSupabaseAdmin();
  if (!sb) throw new Error("Supabase admin client not configured");

  // Paged: a single read stops at the API's row limit and would silently miss cards.
  const rows: Array<{ id: string; workspace_id: string; status: string; title: string }> = [];
  for (let from = 0; ; from += 1000) {
    let query = sb.from("opportunities").select("id, workspace_id, status, title").neq("status", "archived").order("id", { ascending: true }).range(from, from + 999);
    if (only.length > 0) query = query.in("workspace_id", only);
    const { data, error } = await query;
    if (error) throw new Error(`Could not read opportunities: ${error.message}`);
    rows.push(...((data ?? []) as typeof rows));
    if ((data ?? []).length < 1000) break;
  }

  const ids = (rows ?? []).map((r) => r.id as string);
  const linked = new Set<string>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data: tasks, error: taskError } = await sb.from("tasks").select("opportunity_id").in("opportunity_id", ids.slice(i, i + 200));
    if (taskError) throw new Error(`Could not read tasks: ${taskError.message}`);
    for (const t of tasks ?? []) if (t.opportunity_id) linked.add(String(t.opportunity_id));
  }

  const byWorkspace = new Map<string, { archive: string[]; keep: Record<string, number> }>();
  for (const r of rows ?? []) {
    const ws = String(r.workspace_id);
    const entry = byWorkspace.get(ws) ?? { archive: [], keep: {} };
    const reason = linked.has(r.id) ? "linked to a task" : UNTOUCHED.includes(r.status) ? null : r.status;
    if (reason === null) entry.archive.push(r.id);
    else entry.keep[reason] = (entry.keep[reason] ?? 0) + 1;
    byWorkspace.set(ws, entry);
  }

  const { data: brands } = await sb.from("brand_profiles").select("workspace_id, brand_name").in("workspace_id", [...byWorkspace.keys()]);
  const nameOf = new Map((brands ?? []).map((b) => [String(b.workspace_id), String(b.brand_name)]));

  let total = 0;
  for (const [ws, entry] of byWorkspace) {
    total += entry.archive.length;
    const kept = Object.entries(entry.keep).map(([k, n]) => `${n} ${k}`).join(", ") || "none";
    console.log(`${nameOf.get(ws) ?? ws} (${ws}): archive ${entry.archive.length}; keep ${kept}`);
  }
  console.log(`\nTotal to archive: ${total} cards in ${byWorkspace.size} workspaces.`);

  if (!apply) {
    console.log(`Preview only. Nothing was written. Re-run with --apply --confirm-count=${total}${only.length === 0 ? " --all" : " and the same workspace IDs"}.`);
    return;
  }
  const confirmed = confirmArg ? Number(confirmArg.slice("--confirm-count=".length)) : Number.NaN;
  if (!Number.isSafeInteger(confirmed) || confirmed !== total) {
    throw new Error(`Refusing to archive: --confirm-count must exactly equal the preview total (${total})`);
  }
  const nowIso = new Date().toISOString();
  let archived = 0;
  for (const entry of byWorkspace.values()) {
    for (let i = 0; i < entry.archive.length; i += 200) {
      const chunk = entry.archive.slice(i, i + 200);
      // Recheck task links immediately before each write. The status guard also
      // skips any card someone acted on since the preview was read.
      const { data: currentTasks, error: currentTaskError } = await sb
        .from("tasks")
        .select("opportunity_id")
        .in("opportunity_id", chunk);
      if (currentTaskError) throw new Error(`Could not recheck tasks after ${archived} cards: ${currentTaskError.message}`);
      const currentlyLinked = new Set((currentTasks ?? []).map((task) => String(task.opportunity_id)));
      const safeChunk = chunk.filter((id) => !currentlyLinked.has(id));
      if (safeChunk.length === 0) continue;
      const { data, error: updateError } = await sb
        .from("opportunities")
        .update({ status: "archived", archived_at: nowIso })
        .in("id", safeChunk)
        .in("status", UNTOUCHED)
        .select("id");
      if (updateError) throw new Error(`Archive failed after ${archived} cards: ${updateError.message}`);
      archived += data?.length ?? 0;
    }
  }
  console.log(`Archived ${archived} cards.`);
})().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
