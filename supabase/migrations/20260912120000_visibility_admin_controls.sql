-- Dry-run command center: operator controls for the visibility v3 pipeline.
--
-- Adds a campaign-wide pause, a per-brand pause, a per-brand spend cap whose counter is never
-- rewritten by a cap change, an audit trail of operator actions, and a spend aggregate the
-- admin panel reads. Every table is service-role only; the panel gates on
-- VISIBILITY_OPERATOR_USER_IDS in application code.

-- ---------------------------------------------------------------------------
-- Settings (one row per key; the only key today is 'campaign')
-- ---------------------------------------------------------------------------
create table if not exists public.visibility_admin_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table public.visibility_admin_settings enable row level security;
revoke all on public.visibility_admin_settings from public, anon, authenticated;
grant all on public.visibility_admin_settings to service_role;

-- ---------------------------------------------------------------------------
-- Per-brand controls live on brand_profiles next to the other v3 knobs
-- ---------------------------------------------------------------------------
alter table public.brand_profiles add column if not exists visibility_paused boolean not null default false;
alter table public.brand_profiles add column if not exists spend_cap_usd numeric(10,2);
-- Spend counted against the cap starts here. A cap change never moves it; only an explicit
-- "reset counter" action does, and that action is logged.
alter table public.brand_profiles add column if not exists spend_cap_since timestamptz not null default now();

-- ---------------------------------------------------------------------------
-- Operator audit trail
-- ---------------------------------------------------------------------------
create table if not exists public.visibility_admin_actions (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null,
  action text not null,
  workspace_id uuid references public.workspaces(id) on delete set null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists visibility_admin_actions_created_idx on public.visibility_admin_actions(created_at desc);
alter table public.visibility_admin_actions enable row level security;
revoke all on public.visibility_admin_actions from public, anon, authenticated;
grant all on public.visibility_admin_actions to service_role;

-- ---------------------------------------------------------------------------
-- Spend since a point in time, per workspace and engine (ledger only; reservations are read
-- separately so the panel can show them as "held").
-- ---------------------------------------------------------------------------
create or replace function public.visibility_admin_spend(p_since timestamptz)
returns table(workspace_id uuid, engine text, total_usd numeric, events bigint)
language sql security definer set search_path = public as $$
  select workspace_id, coalesce(engine, 'unknown') as engine,
         coalesce(sum(cost_estimate), 0)::numeric as total_usd, count(*) as events
  from public.llm_spend_events
  where feature = 'visibility_v3' and created_at >= p_since
  group by workspace_id, coalesce(engine, 'unknown');
$$;
revoke all on function public.visibility_admin_spend(timestamptz) from public, anon, authenticated;
grant execute on function public.visibility_admin_spend(timestamptz) to service_role;

-- ---------------------------------------------------------------------------
-- Admission: the reserve function gains an optional per-brand cap over ALL v3 spend since
-- p_workspace_cap_since. Same fail-closed shape as the existing guards. The 8-argument
-- version is dropped so the name resolves to exactly one function.
-- ---------------------------------------------------------------------------
drop function if exists public.visibility_v3_reserve_operation(text,uuid,uuid,text,numeric,numeric,numeric,numeric);

create or replace function public.visibility_v3_reserve_operation(
  p_key text, p_workspace uuid, p_run uuid, p_method text, p_ceiling numeric,
  p_global_limit numeric, p_fallback_limit numeric, p_workspace_limit numeric,
  p_workspace_cap numeric default null, p_workspace_cap_since timestamptz default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  existing public.visibility_paid_operations;
  month_start timestamptz := date_trunc('month', now() at time zone 'UTC') at time zone 'UTC';
  cap_since timestamptz := coalesce(p_workspace_cap_since, month_start);
  total numeric; fallback_total numeric; workspace_total numeric; workspace_capped numeric;
begin
  perform pg_advisory_xact_lock(731900017);
  select * into existing from public.visibility_paid_operations where operation_key = p_key;
  if found then
    if existing.workspace_id <> p_workspace or existing.run_id <> p_run then raise exception 'operation owner mismatch'; end if;
    return jsonb_build_object('created',false,'ready',existing.state <> 'reserved','result',existing.result);
  end if;
  if p_ceiling is null or p_ceiling <= 0 or p_global_limit is null or p_global_limit <= 0 then return null; end if;
  if not exists (select 1 from public.visibility_runs where id=p_run and workspace_id=p_workspace) then raise exception 'run owner mismatch'; end if;
  select coalesce(sum(cost) filter (where at >= month_start),0),
         coalesce(sum(cost) filter (where method='api_fallback' and at >= month_start),0),
         coalesce(sum(cost) filter (where method='api_fallback' and ws=p_workspace and at >= month_start),0),
         coalesce(sum(cost) filter (where ws=p_workspace and at >= cap_since),0)
  into total, fallback_total, workspace_total, workspace_capped
  from (
    select cost_estimate as cost, collection_method as method, workspace_id as ws, created_at as at
      from public.llm_spend_events where feature='visibility_v3' and created_at >= least(month_start, cap_since)
    union all
    select coalesce(cost_usd,ceiling_usd),collection_method,workspace_id,created_at
      from public.visibility_paid_operations where state <> 'published'
  ) costs;
  if total + p_ceiling > p_global_limit then return null; end if;
  if p_method='api_fallback' and
    (p_fallback_limit is null or p_workspace_limit is null or
     fallback_total + p_ceiling > p_fallback_limit or workspace_total + p_ceiling > p_workspace_limit)
    then return null; end if;
  if p_workspace_cap is not null and workspace_capped + p_ceiling > p_workspace_cap then return null; end if;
  insert into public.visibility_paid_operations(operation_key,workspace_id,run_id,collection_method,ceiling_usd)
    values(p_key,p_workspace,p_run,p_method,p_ceiling);
  return jsonb_build_object('created',true,'ready',false,'result',null);
end $$;
revoke all on function public.visibility_v3_reserve_operation(text,uuid,uuid,text,numeric,numeric,numeric,numeric,numeric,timestamptz) from public,anon,authenticated;
grant execute on function public.visibility_v3_reserve_operation(text,uuid,uuid,text,numeric,numeric,numeric,numeric,numeric,timestamptz) to service_role;
