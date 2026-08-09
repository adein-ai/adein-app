-- ============================================================================
-- Shared rate-limit counters.
--
-- APPLIED 2026-08-09 (founder-approved in session). Kept here as the record.
--
-- Why: lib/rate-limit.ts is an in-memory fixed-window limiter, and its own
-- docstring is candid that it is "per-instance only (resets on deploy, not
-- shared across serverless instances)". On Vercel that makes the effective
-- ceiling `limit × warm instances`, reset on every cold start. That is an
-- acceptable accident-guard for low-traffic forms; it is not adequate for
-- /api/public/ai-readiness once that page becomes the site's main entry point,
-- because the endpoint makes outbound HTTP fetches to third-party sites and a
-- loop pointed at it would burn our bandwidth and our reputation.
--
-- Design: fixed window, same semantics as the in-memory version so the calling
-- code changes shape but not behaviour. One row per (key, window_start).
-- ============================================================================

create table if not exists public.rate_limits (
  key           text        not null,
  window_start  timestamptz not null,
  count         integer     not null default 0,
  primary key (key, window_start)
);

comment on table public.rate_limits is
  'Fixed-window rate-limit counters shared across serverless instances. Rows are disposable; prune anything older than the longest window in use.';

-- Lookups are always (key, window_start) via the primary key. This index exists
-- only to make the pruning sweep below cheap.
create index if not exists rate_limits_window_start_idx
  on public.rate_limits (window_start);

-- Atomic increment-and-test. Returns true when the request is allowed.
-- SECURITY DEFINER so the anon role never needs direct table rights; the
-- search_path pin matches 20260728120000_harden_function_search_path.sql.
create or replace function public.consume_rate_limit(
  p_key        text,
  p_limit      integer,
  p_window_ms  bigint
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_window_start timestamptz;
  v_count        integer;
begin
  -- Floor now() to the current window so every instance agrees on the bucket.
  v_window_start := to_timestamp(
    floor(extract(epoch from now()) / (p_window_ms / 1000.0))
    * (p_window_ms / 1000.0)
  );

  insert into public.rate_limits (key, window_start, count)
  values (p_key, v_window_start, 1)
  on conflict (key, window_start)
    do update set count = public.rate_limits.count + 1
  returning count into v_count;

  -- Opportunistic pruning: ~2% of calls sweep windows older than a day so the
  -- table stays tiny without a scheduled job. The index on window_start makes
  -- this a cheap range delete.
  if random() < 0.02 then
    delete from public.rate_limits where window_start < now() - interval '24 hours';
  end if;

  return v_count <= p_limit;
end;
$$;

comment on function public.consume_rate_limit(text, integer, bigint) is
  'Increments the counter for (key, current window) and returns true if the request is within limit.';

-- service_role ONLY. Granting anon would expose the function at
-- /rest/v1/rpc/consume_rate_limit, letting an attacker burn arbitrary keys —
-- including the global one, locking the tool for everyone. The server route
-- calls it through the admin client, which is service_role. (Flagged by the
-- Supabase security advisor on first apply; fixed same day.)
revoke all on function public.consume_rate_limit(text, integer, bigint) from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, integer, bigint) to service_role;

-- No RLS policies are granted: the table is reachable only through the
-- SECURITY DEFINER function above.
alter table public.rate_limits enable row level security;
