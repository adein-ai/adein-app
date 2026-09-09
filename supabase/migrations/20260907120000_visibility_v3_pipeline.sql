-- ============================================================================
-- Visibility v3: neutral two-stage scan pipeline (2026-09-07)
-- Why: the v2 scan primed the engine with the brand name inside the generation
-- call, stored no raw answer and invented citations (dry run 1, 2026-09-04).
-- v3 stores the raw answer BEFORE any brand-aware analysis, labels every row
-- with its collection method, and never mixes collector and API series.
-- Additive only: legacy visibility_samples / scans stay untouched and are
-- excluded from active dashboards by score_version.
-- NOT APPLIED. Apply only after founder approval (standing rule).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Runs: one row per workspace x engine x run. A "batch" groups the engines
--    of one scheduled day / one Run Now press / one onboarding first scan.
-- ---------------------------------------------------------------------------
create table if not exists public.visibility_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  batch_id uuid not null,
  kind text not null check (kind in ('scheduled','on_demand','onboarding','canary','shadow')),
  engine text not null check (engine in ('chatgpt','gemini','perplexity','claude','ai_overview','ai_mode','copilot')),
  collection_method text not null check (collection_method in ('api','browser_collector','api_fallback')),
  market text not null check (market ~ '^[A-Z]{2}$'),
  language text not null default 'en' check (language ~ '^[a-z]{2}$'),
  status text not null default 'queued'
    check (status in ('queued','submitted','running','analysing','completed','partial','failed','cancelled','expired')),
  run_key text not null,
  scheduled_for date not null,
  vendor text check (vendor in ('brightdata','oxylabs','anthropic','openai','google','perplexity')),
  -- One vendor job for the whole run: Bright Data's snapshot id, or a Claude Message Batch id.
  vendor_job_id text,
  -- One vendor job PER PROMPT, in submission order, aligned index-for-index with submitted_jobs.
  -- Oxylabs issues one job per prompt, so a run holds N ids. Kept in its own column rather than
  -- folded into submitted_jobs: that column means "the prompts we asked for" and is read by the
  -- recovery path, which must not have to know anything about vendors.
  -- Empty for every single-job vendor, so vendor_job_id keeps its exact current meaning.
  vendor_job_ids jsonb not null default '[]'::jsonb,
  deadline_at timestamptz,
  locked_at timestamptz,
  locked_by text,
  attempt smallint not null default 1,
  storage_attempt smallint not null default 0,
  recovery_attempt smallint not null default 0,
  recovery_after timestamptz,
  submission_uncertain boolean not null default false,
  fallback_of uuid references public.visibility_runs(id) on delete set null,
  fallback_reason text,
  prompt_ids jsonb not null default '[]'::jsonb,
  -- Ordered job list handed to an asynchronous vendor at submit time (R2-L1): completion maps vendor
  -- records against this list, never against a reload of kb_prompts. Null for inline runs.
  submitted_jobs jsonb,
  expected_count integer not null default 0,
  delivered_count integer not null default 0,
  ok_count integer not null default 0,
  no_surface_count integer not null default 0,
  error_count integer not null default 0,
  generation_version text not null,
  analysis_version text,
  score_version text not null default 'v3_neutral_two_stage',
  cost_usd numeric(10,6) not null default 0,
  error text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists visibility_runs_run_key_uidx
  on public.visibility_runs (workspace_id, run_key);
create index if not exists visibility_runs_workspace_day_idx
  on public.visibility_runs (workspace_id, scheduled_for desc, engine);
create index if not exists visibility_runs_batch_idx
  on public.visibility_runs (batch_id);
create index if not exists visibility_runs_open_idx
  on public.visibility_runs (status, deadline_at)
  where status in ('queued','submitted','running','analysing');
create index if not exists visibility_runs_vendor_job_idx
  on public.visibility_runs (vendor, vendor_job_id)
  where vendor_job_id is not null;
-- Per-workspace "already scheduled today" check (L11 / L19) reads by day and kind, not by a LIKE on run_key.
create index if not exists visibility_runs_day_kind_idx
  on public.visibility_runs (scheduled_for, kind, workspace_id);
-- Quota (L13) and onboarding-state (L9) reads: workspace x kind, by creation time.
create index if not exists visibility_runs_workspace_kind_created_idx
  on public.visibility_runs (workspace_id, kind, created_at desc);

drop trigger if exists trg_visibility_runs_set_updated_at on public.visibility_runs;
create trigger trg_visibility_runs_set_updated_at
  before update on public.visibility_runs
  for each row execute procedure public.set_updated_at();

alter table public.visibility_runs enable row level security;
revoke all on table public.visibility_runs from anon, authenticated;
grant all on table public.visibility_runs to service_role;

-- ---------------------------------------------------------------------------
-- 2. Raw answers: stored before any analysis. The request that produced them
--    never contained brand data (enforced in code + tests, request_hash keeps
--    the proof). Full page HTML is never stored; answer section only, capped.
-- ---------------------------------------------------------------------------
create table if not exists public.visibility_raw_answers (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  run_id uuid not null references public.visibility_runs(id) on delete cascade,
  prompt_id uuid references public.kb_prompts(id) on delete set null,
  prompt_text text not null,
  prompt_hash text not null,
  is_branded boolean not null default false,
  request_hash text not null,
  engine text not null check (engine in ('chatgpt','gemini','perplexity','claude','ai_overview','ai_mode','copilot')),
  model text,
  collection_method text not null check (collection_method in ('api','browser_collector','api_fallback')),
  vendor text,
  vendor_job_id text,
  market text not null,
  language text not null default 'en',
  status text not null check (status in ('ok','no_surface','error')),
  search_used boolean,
  search_mode text not null default 'model_chosen' check (search_mode in ('model_chosen','forced','vendor_default','none')),
  search_queries jsonb not null default '[]'::jsonb,
  citations jsonb not null default '[]'::jsonb,
  sources_consulted jsonb not null default '[]'::jsonb,
  shopping jsonb not null default '[]'::jsonb,
  ads jsonb not null default '[]'::jsonb,
  answer_text text,
  answer_markdown text,
  answer_section_html text,
  page_build_id text,
  input_tokens integer,
  output_tokens integer,
  cached_input_tokens integer,
  search_units integer,
  cost_usd numeric(10,6) not null default 0,
  latency_ms integer,
  error text,
  generation_version text not null,
  generated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint visibility_raw_answers_section_html_cap check (answer_section_html is null or length(answer_section_html) <= 65536)
);

create unique index if not exists visibility_raw_answers_run_prompt_uidx
  on public.visibility_raw_answers (run_id, prompt_hash);
create index if not exists visibility_raw_answers_workspace_time_idx
  on public.visibility_raw_answers (workspace_id, generated_at desc);
create index if not exists visibility_raw_answers_workspace_engine_method_idx
  on public.visibility_raw_answers (workspace_id, engine, collection_method, generated_at desc);

alter table public.visibility_raw_answers enable row level security;
revoke all on table public.visibility_raw_answers from anon, authenticated;
grant all on table public.visibility_raw_answers to service_role;

-- ---------------------------------------------------------------------------
-- 3. Analyses: brand-aware stage, one per raw answer per analysis version.
--    Retrying analysis never regenerates the answer.
-- ---------------------------------------------------------------------------
create table if not exists public.visibility_analyses (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  raw_answer_id uuid not null references public.visibility_raw_answers(id) on delete cascade,
  run_id uuid not null references public.visibility_runs(id) on delete cascade,
  analysis_version text not null,
  status text not null check (status in ('ok','parse_error','error','skipped')),
  brand_mentioned boolean not null default false,
  brand_position integer,
  brand_sentiment text check (brand_sentiment is null or brand_sentiment in ('positive','neutral','mixed','negative')),
  prose_mention boolean not null default false,
  card_presence boolean not null default false,
  citation_presence boolean not null default false,
  citation_verified boolean not null default false,
  indeterminate boolean not null default false,
  answer_type text,
  brands jsonb not null default '[]'::jsonb,
  competitor_names jsonb not null default '[]'::jsonb,
  mention_spans jsonb not null default '[]'::jsonb,
  deterministic_hits jsonb not null default '{}'::jsonb,
  model text,
  input_tokens integer,
  output_tokens integer,
  cost_usd numeric(10,6) not null default 0,
  error text,
  created_at timestamptz not null default now()
);

create unique index if not exists visibility_analyses_answer_version_uidx
  on public.visibility_analyses (raw_answer_id, analysis_version);
create index if not exists visibility_analyses_workspace_idx
  on public.visibility_analyses (workspace_id, created_at desc);
create index if not exists visibility_analyses_run_idx
  on public.visibility_analyses (run_id);

alter table public.visibility_analyses enable row level security;
revoke all on table public.visibility_analyses from anon, authenticated;
grant all on table public.visibility_analyses to service_role;

-- ---------------------------------------------------------------------------
-- 4. Webhook idempotency, canary, alerts
-- ---------------------------------------------------------------------------
create table if not exists public.visibility_webhook_events (
  id uuid primary key default gen_random_uuid(),
  vendor text not null,
  event_key text not null,
  run_id uuid references public.visibility_runs(id) on delete set null,
  status text not null default 'received' check (status in ('received','processed','ignored','error')),
  payload_bytes integer not null default 0,
  error text,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);
create unique index if not exists visibility_webhook_events_key_uidx
  on public.visibility_webhook_events (vendor, event_key);
alter table public.visibility_webhook_events enable row level security;
revoke all on table public.visibility_webhook_events from anon, authenticated;
grant all on table public.visibility_webhook_events to service_role;

create table if not exists public.visibility_canary_daily (
  id uuid primary key default gen_random_uuid(),
  canary_date date not null,
  engine text not null,
  collection_method text not null,
  prompt_hash text not null,
  raw_answer_id uuid references public.visibility_raw_answers(id) on delete set null,
  brands jsonb not null default '[]'::jsonb,
  brand_overlap numeric(5,4),
  page_build_id text,
  model text,
  status text not null check (status in ('ok','no_surface','error')),
  created_at timestamptz not null default now()
);
create unique index if not exists visibility_canary_daily_uidx
  on public.visibility_canary_daily (canary_date, engine, collection_method, prompt_hash);
alter table public.visibility_canary_daily enable row level security;
revoke all on table public.visibility_canary_daily from anon, authenticated;
grant all on table public.visibility_canary_daily to service_role;

create table if not exists public.visibility_alerts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces(id) on delete cascade,
  kind text not null,
  severity text not null default 'warning' check (severity in ('info','warning','critical')),
  message text not null,
  context jsonb not null default '{}'::jsonb,
  dedupe_key text,
  created_at timestamptz not null default now(),
  acknowledged_at timestamptz
);
create unique index if not exists visibility_alerts_dedupe_uidx
  on public.visibility_alerts (dedupe_key) where dedupe_key is not null;
create index if not exists visibility_alerts_open_idx
  on public.visibility_alerts (created_at desc) where acknowledged_at is null;
alter table public.visibility_alerts enable row level security;
revoke all on table public.visibility_alerts from anon, authenticated;
grant all on table public.visibility_alerts to service_role;

-- ---------------------------------------------------------------------------
-- 5. Columns on existing tables
-- ---------------------------------------------------------------------------
-- Pre-v3 prompts default to unbranded here; the pipeline re-classifies at load time with the brand
-- profile (lib/visibility/v3/runs-store.ts classifyJobs, L8), so a prompt that names the brand is
-- never sent as a neutrality violation. The flag is only ever widened, never cleared, by that path.
alter table public.kb_prompts add column if not exists is_branded boolean not null default false;

alter table public.brand_profiles add column if not exists market text not null default 'US';
alter table public.brand_profiles add column if not exists language text not null default 'en';
alter table public.brand_profiles add column if not exists markets jsonb not null default '[]'::jsonb;
alter table public.brand_profiles add column if not exists collector_opt_out boolean not null default false;
alter table public.brand_profiles drop constraint if exists brand_profiles_market_chk;
alter table public.brand_profiles add constraint brand_profiles_market_chk check (market ~ '^[A-Z]{2}$');
alter table public.brand_profiles drop constraint if exists brand_profiles_language_chk;
alter table public.brand_profiles add constraint brand_profiles_language_chk check (language ~ '^[a-z]{2}$');

alter table public.llm_spend_events add column if not exists engine text;
alter table public.llm_spend_events add column if not exists model text;
alter table public.llm_spend_events add column if not exists vendor text;
alter table public.llm_spend_events add column if not exists collection_method text;
alter table public.llm_spend_events add column if not exists stage text;
alter table public.llm_spend_events add column if not exists run_id uuid;
alter table public.llm_spend_events add column if not exists search_units integer not null default 0;
create index if not exists llm_spend_events_feature_month_idx
  on public.llm_spend_events (feature, created_at desc);
-- Monthly spend is summed in id-keyset pages (L4): (feature, created_at, id) keeps each page an index range scan.
create index if not exists llm_spend_events_feature_created_id_idx
  on public.llm_spend_events (feature, created_at, id);

-- Server-side monthly aggregate for the spend guards (R2-L10): one row per (collection_method, engine)
-- instead of paging every event of the month before each run. Service role only; the code falls back
-- to the paged read when this function is missing and fails closed on any other error.
create or replace function public.visibility_v3_monthly_spend(p_month_start timestamptz, p_workspace_id uuid default null)
returns table (collection_method text, engine text, total_usd numeric, events bigint)
language sql
security definer
set search_path = public
stable
as $$
  select e.collection_method, e.engine, coalesce(sum(e.cost_estimate), 0)::numeric as total_usd, count(*)::bigint as events
  from public.llm_spend_events e
  where e.feature = 'visibility_v3'
    and e.created_at >= p_month_start
    and (p_workspace_id is null or e.workspace_id = p_workspace_id)
  group by e.collection_method, e.engine;
$$;
revoke all on function public.visibility_v3_monthly_spend(timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.visibility_v3_monthly_spend(timestamptz, uuid) to service_role;

alter table public.entitlements add column if not exists addons jsonb not null default '[]'::jsonb;

-- Paid work is reserved before dispatch. Known outcomes are journalled before raw/run writes;
-- pending ledger exports and uncertain outcomes continue to consume budget.
create table if not exists public.visibility_paid_operations (
  operation_key text primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  run_id uuid not null references public.visibility_runs(id) on delete cascade,
  collection_method text,
  ceiling_usd numeric(14,6) not null check (ceiling_usd >= 0),
  cost_usd numeric(14,6),
  result jsonb,
  event jsonb,
  state text not null default 'reserved' check (state in ('reserved','ready','published')),
  created_at timestamptz not null default now()
);
alter table public.visibility_paid_operations enable row level security;
revoke all on public.visibility_paid_operations from anon, authenticated;
grant all on public.visibility_paid_operations to service_role;
create index if not exists visibility_paid_operations_pending_idx
  on public.visibility_paid_operations(created_at) where state <> 'published';
alter table public.llm_spend_events add column if not exists operation_key text;
-- Preserve six-decimal per-call estimates through journal publication.
alter table public.llm_spend_events alter column cost_estimate type numeric(14,6);
create unique index if not exists llm_spend_events_operation_key_uidx
  on public.llm_spend_events(operation_key) where operation_key is not null;

create or replace function public.visibility_v3_reserve_operation(
  p_key text, p_workspace uuid, p_run uuid, p_method text, p_ceiling numeric,
  p_global_limit numeric, p_fallback_limit numeric, p_workspace_limit numeric
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  existing public.visibility_paid_operations;
  month_start timestamptz := date_trunc('month', now() at time zone 'UTC') at time zone 'UTC';
  total numeric; fallback_total numeric; workspace_total numeric;
begin
  -- Serializes only admission/accounting transactions, never vendor calls.
  perform pg_advisory_xact_lock(731900017);
  select * into existing from public.visibility_paid_operations where operation_key = p_key;
  if found then
    if existing.workspace_id <> p_workspace or existing.run_id <> p_run then raise exception 'operation owner mismatch'; end if;
    return jsonb_build_object('created',false,'ready',existing.state <> 'reserved','result',existing.result);
  end if;
  if p_ceiling is null or p_ceiling <= 0 or p_global_limit is null or p_global_limit <= 0 then return null; end if;
  if not exists (select 1 from public.visibility_runs where id=p_run and workspace_id=p_workspace) then raise exception 'run owner mismatch'; end if;
  select coalesce(sum(cost),0),
         coalesce(sum(cost) filter (where method='api_fallback'),0),
         coalesce(sum(cost) filter (where method='api_fallback' and ws=p_workspace),0)
  into total, fallback_total, workspace_total
  from (
    select cost_estimate as cost, collection_method as method, workspace_id as ws
      from public.llm_spend_events where feature='visibility_v3' and created_at >= month_start
    union all
    select coalesce(cost_usd,ceiling_usd),collection_method,workspace_id
      from public.visibility_paid_operations where state <> 'published'
  ) costs;
  if total + p_ceiling > p_global_limit then return null; end if;
  if p_method='api_fallback' and
    (p_fallback_limit is null or p_workspace_limit is null or
     fallback_total + p_ceiling > p_fallback_limit or workspace_total + p_ceiling > p_workspace_limit)
    then return null; end if;
  insert into public.visibility_paid_operations(operation_key,workspace_id,run_id,collection_method,ceiling_usd)
    values(p_key,p_workspace,p_run,p_method,p_ceiling);
  return jsonb_build_object('created',true,'ready',false,'result',null);
end $$;

create or replace function public.visibility_v3_save_operation(p_key text,p_result jsonb,p_event jsonb)
returns void language plpgsql security definer set search_path=public as $$
begin
  perform pg_advisory_xact_lock(731900017);
  update public.visibility_paid_operations set
    result=coalesce(nullif(p_result,'null'::jsonb),result),
    event=coalesce(nullif(p_event,'null'::jsonb),event),
    cost_usd=case when p_event is not null and p_event <> 'null'::jsonb then greatest(0,(p_event->>'costUsd')::numeric) else cost_usd end,
    state='ready'
    where operation_key=p_key and state <> 'published';
  if not found and not exists(select 1 from public.visibility_paid_operations where operation_key=p_key and state='published')
    then raise exception 'operation missing'; end if;
end $$;

create or replace function public.visibility_v3_flush_operations()
returns void language plpgsql security definer set search_path=public as $$
declare op public.visibility_paid_operations;
begin
  perform pg_advisory_xact_lock(731900017);
  for op in select * from public.visibility_paid_operations where state='ready' and event is not null
    order by created_at limit 100 for update skip locked
  loop
    insert into public.llm_spend_events(workspace_id,feature,stage,engine,model,vendor,collection_method,run_id,
      cost_estimate,input_tokens,output_tokens,cache_read_tokens,search_units,operation_key,created_at)
    values(op.workspace_id,'visibility_v3',op.event->>'stage',op.event->>'engine',op.event->>'model',
      op.event->>'vendor',op.collection_method,op.run_id,op.cost_usd,
      coalesce((op.event->>'inputTokens')::integer,0),coalesce((op.event->>'outputTokens')::integer,0),
      coalesce((op.event->>'cacheReadTokens')::integer,0),coalesce((op.event->>'searchUnits')::integer,0),op.operation_key,op.created_at)
    on conflict(operation_key) where operation_key is not null do nothing;
    update public.visibility_paid_operations set state='published' where operation_key=op.operation_key;
  end loop;
end $$;
revoke all on function public.visibility_v3_reserve_operation(text,uuid,uuid,text,numeric,numeric,numeric,numeric) from public,anon,authenticated;
revoke all on function public.visibility_v3_save_operation(text,jsonb,jsonb) from public,anon,authenticated;
revoke all on function public.visibility_v3_flush_operations() from public,anon,authenticated;
grant execute on function public.visibility_v3_reserve_operation(text,uuid,uuid,text,numeric,numeric,numeric,numeric) to service_role;
grant execute on function public.visibility_v3_save_operation(text,jsonb,jsonb) to service_role;
grant execute on function public.visibility_v3_flush_operations() to service_role;

-- Admission summaries include unpublished charges and uncertain reservations, not just ledger rows.
create or replace function public.visibility_v3_monthly_spend(p_month_start timestamptz,p_workspace_id uuid default null)
returns table(collection_method text,engine text,total_usd numeric,events bigint)
language sql security definer set search_path=public stable as $$
  select x.method,x.engine,sum(x.cost)::numeric,count(*)::bigint from (
    select e.collection_method as method,e.engine,e.cost_estimate as cost,e.workspace_id
      from public.llm_spend_events e where e.feature='visibility_v3' and e.created_at >= p_month_start
    union all
    select o.collection_method,coalesce(o.event->>'engine',r.engine),coalesce(o.cost_usd,o.ceiling_usd),o.workspace_id
      from public.visibility_paid_operations o join public.visibility_runs r on r.id=o.run_id
      where o.state <> 'published'
  ) x where p_workspace_id is null or x.workspace_id=p_workspace_id group by x.method,x.engine;
$$;

-- Re-assert the ACL after the final redefinition above. `create or replace` preserves an
-- existing function's privileges, so the earlier revoke/grant normally carries over - but that
-- makes the file's safety depend on statement ORDER. If the function is ever created fresh by
-- the last definition (a trimmed replay, a reorder), PostgreSQL's default of EXECUTE to PUBLIC
-- applies and the function becomes reachable at /rest/v1/rpc/visibility_v3_monthly_spend, where
-- a null p_workspace_id aggregates spend across every workspace. This happened once, on
-- 2026-09-10, and was caught by the Supabase security advisor. Repeating the grant is idempotent
-- and removes the ordering dependency.
revoke all on function public.visibility_v3_monthly_spend(timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.visibility_v3_monthly_spend(timestamptz, uuid) to service_role;
