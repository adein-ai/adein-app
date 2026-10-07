-- Recommendation Grounding V1 (2026-10-07)
-- 1. opportunities.grounding: mode, matched pages, metric + baseline, control label,
--    review windows and validation result for every recommendation.
-- 2. 'held' status: a rec that fails validation is stored but never shown to customers.
-- 3. rec_type check gains citation_win, prompt_winback, offsite_action. The engine has
--    produced these since July but the original check rejected them, so the inserts
--    failed silently and they never reached customers.
-- 4. site_inventories: cached sitemap inventory + matched page facts (7-day TTL).
-- 5. product_facts: sourced product facts used by the brief generator.
-- 6. product_fact_sources: one content hash per source page, so an unchanged page
--    is never re-sent to the model (also when it yielded no facts).

alter table public.opportunities add column if not exists grounding jsonb;

-- Constraint swap: existing rows already satisfy the wider checks. The table is
-- small; the lock is held for the (short) migration transaction.
alter table public.opportunities drop constraint if exists opportunities_status_check;
alter table public.opportunities add constraint opportunities_status_check check (status in (
  'detected', 'viewed', 'in_progress', 'fixed', 'dismissed', 'archived', 'held'
)) not valid;
alter table public.opportunities validate constraint opportunities_status_check;

alter table public.opportunities drop constraint if exists opportunities_rec_type_check;
alter table public.opportunities add constraint opportunities_rec_type_check check (rec_type in (
  'content_gap', 'onpage_rewrite', 'schema_fix', 'freshness_decay',
  'per_llm', 'prompt_recommendation', 'cannibalization_fix',
  'competitor_prompt_mining', 'citation_win', 'prompt_winback', 'offsite_action'
)) not valid;
alter table public.opportunities validate constraint opportunities_rec_type_check;

create table if not exists public.site_inventories (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  inventory jsonb not null,
  matched_urls jsonb not null default '[]'::jsonb,
  built_at timestamptz not null,
  updated_at timestamptz not null default now()
);
alter table public.site_inventories enable row level security;
revoke all on table public.site_inventories from anon, authenticated;
grant all on table public.site_inventories to service_role;

create table if not exists public.product_facts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  fact_key text not null check (fact_key ~ '^[a-z0-9_]{2,60}$'),
  fact text not null,
  category text not null default 'feature'
    check (category in ('pricing', 'limit', 'feature', 'export', 'integration', 'other')),
  source_url text not null,
  source_quote text not null,
  page_hash text not null,
  status text not null default 'active' check (status in ('active', 'stale')),
  confirmed_by text not null default 'site' check (confirmed_by in ('site', 'customer')),
  checked_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (workspace_id, fact_key)
);
create index if not exists product_facts_workspace_idx
  on public.product_facts (workspace_id, status);
alter table public.product_facts enable row level security;
revoke all on table public.product_facts from anon, authenticated;
grant all on table public.product_facts to service_role;

create table if not exists public.product_fact_sources (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  source_url text not null,
  page_hash text not null,
  fact_count int not null default 0,
  checked_at timestamptz not null default now(),
  primary key (workspace_id, source_url)
);
alter table public.product_fact_sources enable row level security;
revoke all on table public.product_fact_sources from anon, authenticated;
grant all on table public.product_fact_sources to service_role;
