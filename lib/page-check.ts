import { canonicalBrandKey } from "@/lib/competitor-analysis";
import { safeFetch } from "@/lib/net/safe-url";
import { getSupabaseAdmin } from "@/lib/supabase/server";

// "Brand Found on Page" = a normalized brand name or approved alias exists on
// the fetched page. It implies nothing about sentiment or endorsement (PRD 2.2).

export type PageCheckReason =
  | "mentioned"
  | "not_mentioned"
  | "blocked"
  | "timeout"
  | "fetch_error"
  | "unsupported"
  | "not_checked";

export interface PageCheckResult {
  url: string;
  brandMentioned: boolean | null;
  reason: PageCheckReason;
  matchedAlias: string | null;
}

const CHECK_TTL_DAYS = 7;
const DEFAULT_MAX_FETCHES = 8;
const FETCH_CONCURRENCY = 4;

export async function fetchPageText(url: string): Promise<
  { text: string } | { error: "timeout" | "blocked" | "fetch_error" | "unsupported" }
> {
  if (!/^https?:\/\//i.test(url)) return { error: "unsupported" };
  try {
    // safeFetch enforces the SSRF policy and re-validates every redirect hop.
    const res = await safeFetch(url, {
      timeoutMs: 8_000,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
      },
    });
    if (res.status === 403 || res.status === 401 || res.status === 429) {
      return { error: "blocked" };
    }
    if (!res.ok) return { error: "fetch_error" };

    const html = await res.text();
    const text = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&[a-z#0-9]+;/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
    return { text: text.slice(0, 60_000) };
  } catch (err) {
    if (err instanceof Error && (err.name === "AbortError" || err.name === "TimeoutError")) {
      return { error: "timeout" };
    }
    return { error: "fetch_error" };
  }
}

// PRD 2.3: short aliases (<4 chars) use word boundaries; long aliases use
// normalized contains with punctuation/legal-suffix normalization.
export function matchBrandOnPage(
  pageText: string,
  brandName: string,
  aliases: string[]
): { mentioned: boolean; matchedAlias: string | null } {
  const normalizedPage = pageText.toLowerCase();
  const strippedPage = canonicalizeText(normalizedPage);

  for (const candidate of [brandName, ...aliases]) {
    const name = candidate.trim();
    if (!name) continue;
    if (name.length < 4) {
      const pattern = new RegExp(
        `\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`,
        "i"
      );
      if (pattern.test(pageText)) {
        return { mentioned: true, matchedAlias: name };
      }
    } else {
      const key = canonicalBrandKey(name);
      if (key && strippedPage.includes(key)) {
        return { mentioned: true, matchedAlias: name };
      }
    }
  }
  return { mentioned: false, matchedAlias: null };
}

function canonicalizeText(text: string): string {
  return text.replace(/[^\p{L}\p{N} ]/gu, " ").replace(/\s+/g, " ");
}

async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<void>
): Promise<void> {
  let index = 0;
  async function worker() {
    while (index < items.length) {
      const i = index++;
      await fn(items[i]);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => worker())
  );
}

/**
 * Returns a map url → check result. Reads the citation_page_checks cache,
 * fetches up to maxFetches stale/missing URLs, and upserts results.
 * If the cache table is missing (migration not applied), returns
 * available=false and never throws.
 */
export async function runPageChecks(input: {
  workspaceId: string;
  urls: Array<{ url: string; domain: string; owned: boolean }>;
  brandName: string;
  aliases: string[];
  maxFetches?: number;
}): Promise<{ available: boolean; checks: Map<string, PageCheckResult> }> {
  const checks = new Map<string, PageCheckResult>();
  const supabase = getSupabaseAdmin();
  if (!supabase) return { available: false, checks };

  // Own-site pages trivially mention the brand, no fetch needed.
  for (const item of input.urls) {
    if (item.owned) {
      checks.set(item.url, {
        url: item.url,
        brandMentioned: true,
        reason: "mentioned",
        matchedAlias: input.brandName,
      });
    }
  }
  const candidates = input.urls.filter((item) => !item.owned);
  if (candidates.length === 0) return { available: true, checks };

  const { data: cached, error: cacheError } = await supabase
    .from("citation_page_checks")
    .select("url, brand_mentioned, page_check_reason, matched_alias, checked_at")
    .eq("workspace_id", input.workspaceId)
    .in(
      "url",
      candidates.map((c) => c.url)
    );

  if (cacheError) {
    // Table missing pre-migration → degrade gracefully.
    return { available: false, checks };
  }

  const staleBefore = new Date();
  staleBefore.setUTCDate(staleBefore.getUTCDate() - CHECK_TTL_DAYS);
  const fresh = new Set<string>();
  for (const row of cached ?? []) {
    const checkedAt = new Date(String(row.checked_at));
    const isFresh = checkedAt.getTime() >= staleBefore.getTime();
    if (isFresh) fresh.add(String(row.url));
    checks.set(String(row.url), {
      url: String(row.url),
      brandMentioned:
        row.brand_mentioned === null ? null : Boolean(row.brand_mentioned),
      reason: (row.page_check_reason ?? "not_checked") as PageCheckReason,
      matchedAlias: row.matched_alias ? String(row.matched_alias) : null,
    });
  }

  const toFetch = candidates
    .filter((c) => !fresh.has(c.url))
    .slice(0, input.maxFetches ?? DEFAULT_MAX_FETCHES);

  // Workers collect rows; one upsert lands them all. Writing per row made
  // every fetch wait on a round trip it did not need. Keyed by url so a
  // repeated url can never conflict with itself inside the batch.
  const upsertRows = new Map<string, Record<string, unknown>>();

  await runWithConcurrency(toFetch, FETCH_CONCURRENCY, async (item) => {
    const fetched = await fetchPageText(item.url);
    let result: PageCheckResult;
    if ("error" in fetched) {
      result = {
        url: item.url,
        brandMentioned: null,
        reason: fetched.error,
        matchedAlias: null,
      };
    } else {
      const match = matchBrandOnPage(fetched.text, input.brandName, input.aliases);
      result = {
        url: item.url,
        brandMentioned: match.mentioned,
        reason: match.mentioned ? "mentioned" : "not_mentioned",
        matchedAlias: match.matchedAlias,
      };
    }
    checks.set(item.url, result);

    upsertRows.set(item.url, {
      workspace_id: input.workspaceId,
      url: item.url,
      domain: item.domain,
      brand_mentioned: result.brandMentioned,
      page_check_reason: result.reason,
      matched_alias: result.matchedAlias,
      checked_at: new Date().toISOString(),
    });
  });

  if (upsertRows.size > 0) {
    await supabase
      .from("citation_page_checks")
      .upsert([...upsertRows.values()], { onConflict: "workspace_id,url" });
  }

  return { available: true, checks };
}
