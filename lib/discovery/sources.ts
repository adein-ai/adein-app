import { completeJson } from "@/lib/llm/complete";
import { getSupabaseAdmin } from "@/lib/supabase/server";

// The 4 free discovery sources. Each runs independently, a failure means
// "source unavailable" (excluded from the score's available maximum), never
// zero demand. cachedFetch: fresh cache wins; on live failure a stale copy is
// served (marked); a valid cache row is never overwritten by an error.

const FAST_MODEL =
  process.env.ANTHROPIC_FAST_MODEL?.trim() || "claude-haiku-4-5-20251001";
const SOURCE_VERSION = "v1";
const USER_AGENT = "ClerAEO-discovery/1.0 (brand visibility research; contact@cleraeo.com)";

export interface SourceResult<T> {
  ok: boolean;
  data: T;
  usedStaleCache: boolean;
  error?: string;
}

// ── Cache layer ────────────────────────────────────────────────────

export async function cachedFetch<T>(
  cacheKey: string,
  source: string,
  ttlDays: number,
  fn: () => Promise<T>
): Promise<SourceResult<T | null>> {
  const supabase = getSupabaseAdmin();
  const now = new Date();

  if (supabase) {
    const { data: row } = await supabase
      .from("discovery_cache")
      .select("payload, expires_at, stale_until")
      .eq("cache_key", cacheKey)
      .maybeSingle();
    if (row && new Date(String(row.expires_at)).getTime() > now.getTime()) {
      return { ok: true, data: (row.payload as { value: T }).value, usedStaleCache: false };
    }
    // expired row kept around as a stale fallback below
    try {
      const value = await fn();
      try {
        await supabase.from("discovery_cache").upsert({
          cache_key: cacheKey,
          source,
          payload: { value },
          fetched_at: now.toISOString(),
          expires_at: new Date(now.getTime() + ttlDays * 86_400_000).toISOString(),
          stale_until: new Date(now.getTime() + ttlDays * 3 * 86_400_000).toISOString(),
          source_status: "healthy",
          source_version: SOURCE_VERSION,
        });
      } catch {
        // cache write is best-effort (table may predate its migration)
      }
      return { ok: true, data: value, usedStaleCache: false };
    } catch (err) {
      // Live failure: serve stale if within stale_until, never overwrite the
      // valid cached payload with an error.
      if (
        row &&
        row.stale_until &&
        new Date(String(row.stale_until)).getTime() > now.getTime()
      ) {
        return { ok: true, data: (row.payload as { value: T }).value, usedStaleCache: true };
      }
      return {
        ok: false,
        data: null,
        usedStaleCache: false,
        error: err instanceof Error ? err.message : "fetch failed",
      };
    }
  }

  // No storage (pre-migration): straight through, no caching.
  try {
    return { ok: true, data: await fn(), usedStaleCache: false };
  } catch (err) {
    return {
      ok: false,
      data: null,
      usedStaleCache: false,
      error: err instanceof Error ? err.message : "fetch failed",
    };
  }
}

export async function recordSourceHealth(source: string, ok: boolean): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;
  try {
    const key = `health:${source}`;
    const { data: row } = await supabase
      .from("discovery_cache")
      .select("payload")
      .eq("cache_key", key)
      .maybeSingle();
    const prev = (row?.payload ?? {}) as {
      consecutiveFailures?: number;
      lastSuccessfulAt?: string;
      lastFailedAt?: string;
    };
    const nowIso = new Date().toISOString();
    const consecutiveFailures = ok ? 0 : (prev.consecutiveFailures ?? 0) + 1;
    await supabase.from("discovery_cache").upsert({
      cache_key: key,
      source,
      payload: {
        consecutiveFailures,
        lastSuccessfulAt: ok ? nowIso : prev.lastSuccessfulAt ?? null,
        lastFailedAt: ok ? prev.lastFailedAt ?? null : nowIso,
      },
      fetched_at: nowIso,
      expires_at: new Date(Date.now() + 365 * 86_400_000).toISOString(),
      source_status: ok ? "healthy" : consecutiveFailures >= 3 ? "unavailable" : "degraded",
      source_version: SOURCE_VERSION,
    });
  } catch {
    // best-effort
  }
}

// ── Reddit OAuth (app-only, free) ──────────────────────────────────
// Reddit requires OAuth for JSON access. Setup (~2 min, documented in the
// package README): create a "script" app at reddit.com/prefs/apps, set
// REDDIT_CLIENT_ID + REDDIT_CLIENT_SECRET. Without them the Reddit source is
// "not configured", which is neither available nor unavailable, the composite
// renormalizes over the sources that do exist, and the run never dies.

let redditToken: { token: string; expiresAt: number } | null = null;

/**
 * Credentials present? A missing integration is not a failed source: callers
 * must keep an unconfigured Reddit out of the available list (it would add to
 * the score's available maximum and deflate every candidate) and out of the
 * unavailable list (it never went down).
 */
export function redditConfigured(): boolean {
  return Boolean(
    process.env.REDDIT_CLIENT_ID?.trim() && process.env.REDDIT_CLIENT_SECRET?.trim()
  );
}

async function getRedditToken(): Promise<string | null> {
  const clientId = process.env.REDDIT_CLIENT_ID?.trim();
  const clientSecret = process.env.REDDIT_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  if (redditToken && redditToken.expiresAt > Date.now() + 60_000) {
    return redditToken.token;
  }
  const res = await fetch("https://www.reddit.com/api/v1/access_token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": USER_AGENT,
    },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Reddit auth HTTP ${res.status}`);
  const json = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) throw new Error("Reddit auth: no token");
  redditToken = {
    token: json.access_token,
    expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000,
  };
  return redditToken.token;
}

async function redditJson(path: string): Promise<unknown> {
  const token = await getRedditToken();
  if (!token) throw new Error("Reddit not configured (REDDIT_CLIENT_ID/SECRET)");
  await redditThrottle();
  const res = await fetch(`https://oauth.reddit.com${path}`, {
    headers: { Authorization: `Bearer ${token}`, "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

// ── Rate limiting (in-process token bucket for Reddit) ─────────────

let lastRedditRequest = 0;
async function redditThrottle(): Promise<void> {
  const wait = Math.max(0, lastRedditRequest + 1100 - Date.now());
  lastRedditRequest = Date.now() + wait;
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
}

async function fetchJson(url: string, timeoutMs = 10_000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: controller.signal,
      redirect: "follow",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// ── Source 1: Google Autocomplete (30-day cache per seed) ──────────

export async function fetchAutocomplete(
  seeds: string[],
  locale: string
): Promise<SourceResult<string[]>> {
  // Nothing to ask is not an outage: recording health here would mark a
  // healthy source failed and, after three empty runs, trip its breaker.
  const usableSeeds = seeds.map((s) => s.trim()).filter(Boolean).slice(0, 8);
  if (usableSeeds.length === 0) {
    return { ok: false, data: [], usedStaleCache: false, error: "no seeds" };
  }

  const all: string[] = [];
  let anyOk = false;
  let usedStale = false;
  let lastError: string | undefined;
  for (const seed of usableSeeds) {
    const key = `autocomplete:${locale}:${seed.toLowerCase().trim()}:${SOURCE_VERSION}`;
    const result = await cachedFetch<string[]>(key, "autocomplete", 30, async () => {
      const url = `https://suggestqueries.google.com/complete/search?client=firefox&hl=en&q=${encodeURIComponent(seed)}`;
      const json = (await fetchJson(url)) as [string, string[]];
      return Array.isArray(json?.[1]) ? json[1].map(String).slice(0, 10) : [];
    });
    if (result.ok && result.data) {
      anyOk = true;
      usedStale = usedStale || result.usedStaleCache;
      all.push(...result.data);
    } else {
      lastError = result.error;
    }
  }
  await recordSourceHealth("autocomplete", anyOk);
  return { ok: anyOk, data: [...new Set(all)], usedStaleCache: usedStale, error: lastError };
}

// ── Source 2: Google Trends (7-day cache; 429 = skip, never kills run) ─

export async function fetchTrends(
  seeds: string[],
  locale: string
): Promise<SourceResult<Map<string, number>>> {
  const directions = new Map<string, number>();
  // Same rule as autocomplete: no seeds means the source was never asked.
  const usableSeeds = seeds.map((s) => s.trim()).filter(Boolean).slice(0, 4);
  if (usableSeeds.length === 0) {
    return { ok: false, data: directions, usedStaleCache: false, error: "no seeds" };
  }

  let anyOk = false;
  let usedStale = false;
  let lastError: string | undefined;
  for (const seed of usableSeeds) {
    const key = `trends:${locale}:${seed.toLowerCase().trim()}:${SOURCE_VERSION}`;
    const result = await cachedFetch<Array<{ query: string; direction: number }>>(
      key,
      "trends",
      7,
      async () => {
        // Unofficial endpoint, notoriously flaky; any failure skips the source.
        const url = `https://trends.google.com/trends/api/autocomplete/${encodeURIComponent(seed)}?hl=en-US`;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        try {
          const res = await fetch(url, {
            headers: { "User-Agent": USER_AGENT },
            signal: controller.signal,
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const text = await res.text();
          const json = JSON.parse(text.replace(/^\)\]\}',?\s*/, "")) as {
            default?: { topics?: Array<{ title?: string }> };
          };
          const topics = json.default?.topics ?? [];
          // Presence in Trends autocomplete = active topic → stable/rising.
          return topics
            .filter((t) => typeof t.title === "string")
            .map((t) => ({ query: String(t.title), direction: 0.85 }));
        } finally {
          clearTimeout(timer);
        }
      }
    );
    if (result.ok && result.data) {
      anyOk = true;
      usedStale = usedStale || result.usedStaleCache;
      for (const item of result.data) {
        directions.set(item.query.toLowerCase(), item.direction);
      }
    } else {
      lastError = result.error;
    }
  }
  await recordSourceHealth("trends", anyOk);
  return { ok: anyOk, data: directions, usedStaleCache: usedStale, error: lastError };
}

/** Direction multiplier for a candidate: exact/substring match vs Trends topics. */
export function trendsDirectionFor(candidate: string, directions: Map<string, number>): number {
  const key = candidate.toLowerCase();
  if (directions.has(key)) return directions.get(key) ?? 0;
  for (const [topic, dir] of directions) {
    if (key.includes(topic) || topic.includes(key)) return dir * 0.85;
  }
  return 0;
}

// ── Source 3: Reddit (7-day cache; privacy-limited fields) ─────────

export interface RedditThread {
  subreddit: string;
  title: string;
  permalink: string;
  score: number;
  comments: number;
  observedAt: string;
  createdUtc: number;
}

export async function fetchRedditThreads(
  query: string
): Promise<SourceResult<RedditThread[]>> {
  if (!redditConfigured()) {
    return { ok: false, data: [], usedStaleCache: false, error: "reddit not configured" };
  }
  const key = `reddit:search:${query.toLowerCase().trim()}:${SOURCE_VERSION}`;
  const result = await cachedFetch<RedditThread[]>(key, "reddit", 7, async () => {
    const json = (await redditJson(
      `/search?q=${encodeURIComponent(query)}&sort=relevance&t=month&limit=25`
    )) as {
      data?: { children?: Array<{ data?: Record<string, unknown> }> };
    };
    const observedAt = new Date().toISOString();
    return (json.data?.children ?? [])
      .map((c) => c.data ?? {})
      .filter((d) => !d.removed_by_category && !d.is_crosspostable_disabled)
      .map((d) => ({
        // Privacy rule: subreddit, title, permalink, score/comments, date ONLY.
        subreddit: String(d.subreddit ?? ""),
        title: String(d.title ?? "").slice(0, 200),
        permalink: `https://www.reddit.com${String(d.permalink ?? "")}`,
        score: Number(d.score ?? 0),
        comments: Number(d.num_comments ?? 0),
        observedAt,
        createdUtc: Number(d.created_utc ?? 0),
      }))
      .filter((t) => t.subreddit && t.title && (t.score > 0 || t.comments > 0));
  });
  await recordSourceHealth("reddit", result.ok);
  return { ok: result.ok, data: result.data ?? [], usedStaleCache: result.usedStaleCache, error: result.error };
}

export async function fetchSubredditInfo(
  name: string
): Promise<SourceResult<{ subscribers: number }>> {
  const key = `reddit:about:${name.toLowerCase()}:${SOURCE_VERSION}`;
  const result = await cachedFetch<{ subscribers: number }>(key, "reddit", 7, async () => {
    const json = (await redditJson(`/r/${encodeURIComponent(name)}/about`)) as {
      data?: { subscribers?: number };
    };
    return { subscribers: Number(json.data?.subscribers ?? 0) };
  });
  return { ok: result.ok, data: result.data ?? { subscribers: 0 }, usedStaleCache: result.usedStaleCache, error: result.error };
}

// ── Source 4: Haiku brainstorm (no cache, fresh per run) ──────────

export async function fetchLlmBrainstorm(context: {
  brandName: string;
  industry: string;
  trackedPrompts: string[];
  brandKitSummary: string;
}): Promise<SourceResult<string[]>> {
  try {
    const response = await completeJson<{ prompts: string[] }>({
      model: FAST_MODEL,
      maxTokens: 1200,
      temperature: 1,
      system:
        "You generate realistic questions people ask AI assistants when researching products. Strict JSON only.",
      user: [
        `Brand: ${context.brandName} (${context.industry || "consumer brand"}).`,
        context.brandKitSummary ? `Brand context: ${context.brandKitSummary}` : "",
        `Already tracked prompts (do NOT repeat or lightly rephrase these):`,
        ...context.trackedPrompts.slice(0, 25).map((p) => `- ${p}`),
        "",
        "Generate 20 NEW prompts this brand's buyers plausibly ask AI assistants",
        "(ChatGPT/Perplexity/Gemini). Natural phrasing, 4-12 words, mix of",
        "informational / comparison / commercial intent. No brand names unless a",
        "comparison. Return JSON: {\"prompts\": [\"...\", ...]}",
      ]
        .filter(Boolean)
        .join("\n"),
    });
    const prompts = (response.prompts ?? []).map(String).filter(Boolean).slice(0, 20);
    await recordSourceHealth("llm_brainstorm", true);
    return { ok: true, data: prompts, usedStaleCache: false };
  } catch (err) {
    await recordSourceHealth("llm_brainstorm", false);
    return {
      ok: false,
      data: [],
      usedStaleCache: false,
      error: err instanceof Error ? err.message : "brainstorm failed",
    };
  }
}
