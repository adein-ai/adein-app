// Daily "Pages that mention you" refresh (Day 0 finding 2026-09-29): the Sources page only reads
// the citation_page_checks cache, and nothing ever filled it, so the card always said "No data".
// This fetches each workspace's top cited third-party pages (at most 8 a day, 7-day cache) so the
// Sources page has results to read. No AI calls; plain page fetches.
import { buildSourceRows } from "@/lib/citation-analysis";
import { runPageChecks } from "@/lib/page-check";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { filterGenericAliases } from "@/lib/visibility/alias-guard";
import { loadWorkspaceContext } from "@/lib/workspace-data";

const TOP_ROWS = 20; // same as the Sources page, so the checked pages are the ones it shows
const WINDOW_DAYS = 7;
const MAX_FETCHES_PER_WORKSPACE = 8;

export async function refreshPageChecksForWorkspace(workspaceId: string, now: Date = new Date()): Promise<number> {
  const context = await loadWorkspaceContext(workspaceId, { windowDays: WINDOW_DAYS });
  if (!context) return 0;
  const rows = buildSourceRows(context.samples, context.brandWebsiteUrl, WINDOW_DAYS, now);
  if (rows.length === 0) return 0;
  const { checks } = await runPageChecks({
    workspaceId,
    urls: rows.slice(0, TOP_ROWS).map((row) => ({ url: row.url, domain: row.domain, owned: row.owned })),
    brandName: context.brandName,
    aliases: filterGenericAliases(context.aliases, context.brandName),
    maxFetches: MAX_FETCHES_PER_WORKSPACE,
  });
  return checks.size;
}

/** Every active workspace, one at a time; one failing workspace never stops the rest. */
export async function refreshAllPageChecks(now: Date = new Date()): Promise<number> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return 0;
  const { data } = await supabase.from("workspaces").select("id").eq("status", "active");
  let refreshed = 0;
  for (const row of data ?? []) {
    try {
      await refreshPageChecksForWorkspace(String(row.id), now);
      refreshed += 1;
    } catch {
      // best-effort per workspace
    }
  }
  return refreshed;
}
