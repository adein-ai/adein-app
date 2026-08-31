import { getSupabaseAdmin } from "@/lib/supabase/server";

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000;

function sweep(now: number) {
  if (buckets.size < MAX_BUCKETS) return;
  for (const [key, bucket] of buckets) {
    if (now >= bucket.resetAt) buckets.delete(key);
  }
}

/**
 * Fixed-window in-memory rate limiter. Per-instance only (resets on deploy,
 * not shared across serverless instances), a best-effort throttle for
 * brute-force and abuse, not a hard quota. Returns true if the request is
 * allowed.
 */
export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  sweep(now);
  const bucket = buckets.get(key);
  if (!bucket || now >= bucket.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= limit) return false;
  bucket.count += 1;
  return true;
}

export function rateLimitResponseInit(): ResponseInit {
  return { status: 429 };
}

/**
 * Durable fixed-window limiter backed by the `consume_rate_limit()` Postgres
 * function (migration 20260809120000_shared_rate_limits), so the count is
 * shared across serverless instances and survives deploys and cold starts.
 *
 * Falls back to the in-memory limiter when the database is unreachable or the
 * env is missing, a limiter outage must never take the endpoint down, and
 * best-effort throttling is still better than none.
 */
export async function rateLimitShared(
  key: string,
  limit: number,
  windowMs: number
): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return rateLimit(key, limit, windowMs);

  try {
    const { data, error } = await supabase.rpc("consume_rate_limit", {
      p_key: key,
      p_limit: limit,
      p_window_ms: windowMs,
    });
    if (error || typeof data !== "boolean") {
      console.error(
        JSON.stringify({
          event: "rate_limit_rpc_error",
          message: error?.message ?? `unexpected data: ${typeof data}`,
        })
      );
      return rateLimit(key, limit, windowMs);
    }
    return data;
  } catch (err) {
    console.error(
      JSON.stringify({
        event: "rate_limit_rpc_error",
        message: err instanceof Error ? err.message : String(err),
      })
    );
    return rateLimit(key, limit, windowMs);
  }
}

/**
 * Durable limiter for endpoints that spend money or protect credentials.
 * Unlike rateLimitShared(), this fails closed when Postgres is unavailable:
 * an infrastructure outage must not silently remove a spend/security ceiling.
 */
export async function rateLimitSharedStrict(
  key: string,
  limit: number,
  windowMs: number
): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;

  try {
    const { data, error } = await supabase.rpc("consume_rate_limit", {
      p_key: key,
      p_limit: limit,
      p_window_ms: windowMs,
    });
    if (error || typeof data !== "boolean") {
      console.error(
        JSON.stringify({
          event: "strict_rate_limit_rpc_error",
          message: error?.message ?? `unexpected data: ${typeof data}`,
        })
      );
      return false;
    }
    return data;
  } catch (err) {
    console.error(
      JSON.stringify({
        event: "strict_rate_limit_rpc_error",
        message: err instanceof Error ? err.message : String(err),
      })
    );
    return false;
  }
}
