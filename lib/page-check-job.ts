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

/** Time left for this job inside the cron's 300 s limit (it runs after opportunities and discovery). */
const JOB_BUDGET_MS = 150_000;

/**
 * Active workspaces one at a time, within a time budget. The starting point rotates by day so a
 * large fleet that cannot finish in one run is not always cut off at the same workspaces
 * (review 2026-09-29). One failing workspace never stops the rest.
 */
export async function refreshAllPageChecks(now: Date = new Date()): Promise<number> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return 0;
  const { data } = await supabase.from("workspaces").select("id").eq("status", "active").order("id", { ascending: true });
  const ids = (data ?? []).map((row) => String(row.id));
  const start = ids.length > 0 ? Math.floor(now.getTime() / 86_400_000) % ids.length : 0;
  const ordered = [...ids.slice(start), ...ids.slice(0, start)];
  const began = Date.now();
  let refreshed = 0;
  for (const id of ordered) {
    if (Date.now() - began > JOB_BUDGET_MS) break;
    const row = { id };
    try {
      await refreshPageChecksForWorkspace(String(row.id), now);
      refreshed += 1;
    } catch {
      // best-effort per workspace
    }
  }
  return refreshed;
}
