// What the pages a brief talks about say today (2026-10-09): the brand's own pages from the
// stored site inventory, and pages AI cites from the shared cited-page cache. Read-only; a
// page we have no facts for is passed as its URL alone. Page text is untrusted data.

import { decodeEntities } from "@/lib/geo-audit/crawl";
import { defaultCacheDeps, type CachedPage, type StoredPageFacts } from "@/lib/opportunities/cited-page-cache";
import type { StoredInventory } from "@/lib/opportunities/grounding";
import { pageKey } from "@/lib/opportunities/grounding";
import type { PageFacts } from "@/lib/opportunities/grounding/page-checks";
import type { OpportunityRow } from "@/lib/opportunities/store";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export type PageRole = "target" | "candidate" | "placement" | "benchmark";

export interface PageSnapshot {
  role: PageRole;
  url: string;
  title: string;
  h1: string;
  headings: string[];
  /** Start of the main text, where an answer or a disclosure would be. */
  opening: string;
  wordCount: number | null;
  /** Placement pages: the page shows a way to be included (form, "get featured"). */
  inclusionRoute?: boolean;
}

const OPENING_CHARS = 450;
const MAX_HEADINGS = 10;

export interface BriefPageDeps {
  loadInventory: () => Promise<StoredInventory | null>;
  loadCited: (urls: string[]) => Promise<CachedPage[]>;
}

export function defaultBriefPageDeps(workspaceId: string): BriefPageDeps {
  const supabase = getSupabaseAdmin();
  return {
    loadInventory: async () => {
      if (!supabase) return null;
      const { data, error } = await supabase.from("site_inventories").select("inventory").eq("workspace_id", workspaceId).maybeSingle();
      if (error || !data?.inventory) return null;
      return data.inventory as StoredInventory;
    },
    loadCited: (urls) => defaultCacheDeps().load(urls),
  };
}

const clip = (s: string | undefined, n: number) => decodeEntities(String(s ?? "")).replace(/\s+/g, " ").trim().slice(0, n);

export function fromOwn(role: PageRole, facts: PageFacts): PageSnapshot {
  return {
    role,
    url: facts.url,
    title: clip(facts.title, 200),
    h1: clip(facts.h1, 200),
    headings: (facts.content?.headings ?? []).slice(0, MAX_HEADINGS).map((h) => clip(h, 160)),
    opening: clip(facts.content?.textSample, OPENING_CHARS),
    wordCount: Number.isFinite(facts.wordCount) ? facts.wordCount : null,
  };
}

export function fromCited(role: PageRole, url: string, facts: StoredPageFacts): PageSnapshot {
  return {
    role,
    url,
    title: clip(facts.title, 200),
    h1: clip(facts.h1, 200),
    headings: (facts.headings ?? []).slice(0, MAX_HEADINGS).map((h) => clip(h, 160)),
    opening: clip(facts.textSample, OPENING_CHARS),
    wordCount: Number.isFinite(facts.wordCount) ? facts.wordCount : null,
    inclusionRoute: facts.inclusionRoute,
  };
}

/** The pages a card's brief needs, with what each says today. Never throws. */
export async function loadBriefPages(card: Pick<OpportunityRow, "affectedUrl" | "gapType" | "grounding">, deps: BriefPageDeps): Promise<PageSnapshot[]> {
  const g = card.grounding;
  const fallbackUrl = String(card.affectedUrl ?? "").trim();
  const own = g?.matchedUrls?.length
    ? g.matchedUrls
    : fallbackUrl && card.gapType === "work" && (g?.mode === "improve" || g?.mode === "consolidate")
      ? [fallbackUrl]
      : [];
  const placements = g?.placementUrls?.length
    ? g.placementUrls
    : fallbackUrl && card.gapType === "citation"
      ? [fallbackUrl]
      : [];
  const benchmarks = (g?.benchmarks ?? []).slice(0, 3).map((b) => b.url);
  const out: PageSnapshot[] = [];

  if (own.length > 0) {
    const inventory = await deps.loadInventory().catch(() => null);
    const byKey = new Map(Object.values(inventory?.pages ?? {}).map((p) => [pageKey(p.url), p]));
    own.slice(0, 2).forEach((url, i) => {
      const facts = inventory?.pages[url] ?? byKey.get(pageKey(url));
      const role: PageRole = own.length > 1 ? "candidate" : i === 0 ? "target" : "candidate";
      out.push(facts && !facts.fetchError ? fromOwn(role, facts) : { role, url, title: "", h1: "", headings: [], opening: "", wordCount: null });
    });
  }

  const cited = [...placements.slice(0, 3), ...benchmarks];
  if (cited.length > 0) {
    const rows = await deps.loadCited(cited).catch(() => [] as CachedPage[]);
    const byUrl = new Map(rows.map((r) => [r.url, r]));
    for (const url of cited) {
      const role: PageRole = placements.includes(url) ? "placement" : "benchmark";
      const row = byUrl.get(url);
      out.push(row?.facts && row.status === "fetched" ? fromCited(role, url, row.facts) : { role, url, title: "", h1: "", headings: [], opening: "", wordCount: null });
    }
  }
  return out;
}
