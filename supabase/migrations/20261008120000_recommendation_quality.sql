-- Recommendation Quality V1 + V2 (2026-10-08, 2026-10-09)
-- 1. display_priority gains the customer labels Critical / Strategic / Lower impact / Early signal
--    (opportunity score, lib/opportunities/scoring.ts). Old labels stay valid so rows
--    written before this change keep satisfying the check until they are refreshed.
-- 2. opportunity_topics: per-workspace "Topic opportunities" from the last refresh,
--    replacing the old "Weak topic" recommendation cards.
-- 3. gap_type gains 'work': one card per piece of work (improve a page / create a page),
--    with competitor wins and cited pages as its evidence.
-- 4. opportunity_topics.analysis: data sufficiency and observations for the client view.
-- 5. cited_page_facts: shared 30-day cache of what each cited page is (content, not URL).

alter table public.opportunities drop constraint if exists opportunities_display_priority_check;
alter table public.opportunities add constraint opportunities_display_priority_check check (display_priority in (
  'Critical', 'Strategic', 'Lower impact', 'Early signal',
  'Quick Win', 'Easy Improvement', 'Nice to Have'
)) not valid;
alter table public.opportunities validate constraint opportunities_display_priority_check;

create table if not exists public.opportunity_topics (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  topics jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.opportunity_topics enable row level security;
revoke all on table public.opportunity_topics from anon, authenticated;
grant all on table public.opportunity_topics to service_role;

-- 3. gap_type gains 'work' (improve or create a specific page).
alter table public.opportunities drop constraint if exists opportunities_gap_type_check;
alter table public.opportunities add constraint opportunities_gap_type_check check (gap_type in (
  'citation', 'llm_matrix', 'topic', 'freshness', 'cannibalization', 'geo_issue', 'work'
)) not valid;
alter table public.opportunities validate constraint opportunities_gap_type_check;

-- 4. Analysis state shown to the client ("analysis incomplete", observations).
alter table public.opportunity_topics add column if not exists analysis jsonb not null default '{}'::jsonb;

-- 5. What each cited page is, read from its content. Shared across workspaces: the same
--    retailer and magazine pages are cited for many brands. Public page content only.
create table if not exists public.cited_page_facts (
  url text primary key,
  final_url text,
  -- fetched | blocked | failed
  status text not null check (status in ('fetched', 'blocked', 'failed')),
  http_status int,
  facts jsonb not null default '{}'::jsonb,
  -- Small-model page type when the rules could not decide; null = not asked or unresolved.
  model_type text,
  fetched_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists cited_page_facts_expires_idx on public.cited_page_facts (expires_at);
alter table public.cited_page_facts enable row level security;
revoke all on table public.cited_page_facts from anon, authenticated;
grant all on table public.cited_page_facts to service_role;

-- Paid brief generation is serialized per workspace. This makes the monthly
-- spend check and spend write one critical section, so concurrent clicks or
-- cron retries cannot each pass the same stale balance check.
create table if not exists public.brief_generation_locks (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  lock_token uuid not null,
  locked_at timestamptz not null default now()
);
alter table public.brief_generation_locks enable row level security;
revoke all on table public.brief_generation_locks from anon, authenticated;
grant all on table public.brief_generation_locks to service_role;

create or replace function public.claim_brief_generation_lock(
  p_workspace_id uuid,
  p_lock_token uuid,
  p_stale_before timestamptz
) returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  affected integer;
begin
  insert into public.brief_generation_locks (workspace_id, lock_token, locked_at)
  values (p_workspace_id, p_lock_token, now())
  on conflict (workspace_id) do update
    set lock_token = excluded.lock_token,
        locked_at = excluded.locked_at
    where public.brief_generation_locks.locked_at < p_stale_before;
  get diagnostics affected = row_count;
  return affected = 1;
end;
$$;
revoke all on function public.claim_brief_generation_lock(uuid, uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.claim_brief_generation_lock(uuid, uuid, timestamptz) to service_role;

-- Weekly recommendation opens are a security boundary, not a UI counter.
-- Lock the workspace row so concurrent requests cannot both pass the same
-- count and reveal more cards than the plan permits.
create or replace function public.claim_opportunity_view(
  p_workspace_id uuid,
  p_opportunity_id uuid,
  p_week_start timestamptz,
  p_opens_limit integer
) returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  card public.opportunities%rowtype;
  used integer;
  should_count boolean;
begin
  if p_opens_limit < 0 or p_opens_limit > 100 then return false; end if;
  perform 1 from public.workspaces where id = p_workspace_id for update;

  select * into card
  from public.opportunities
  where id = p_opportunity_id and workspace_id = p_workspace_id;
  if not found or card.status in ('held', 'archived') then return false; end if;
  if card.viewed_at is not null then return true; end if;

  should_count := coalesce(card.display_priority, '') <> 'Critical';
  if should_count then
    select count(*) into used
    from public.opportunities
    where workspace_id = p_workspace_id
      and viewed_counted = true
      and status <> 'held'
      and viewed_at >= p_week_start;
    if used >= p_opens_limit then return false; end if;
  end if;

  update public.opportunities
  set status = case when status = 'detected' then 'viewed' else status end,
      viewed_at = now(),
      viewed_counted = should_count
  where id = p_opportunity_id
    and workspace_id = p_workspace_id
    and viewed_at is null
    and status not in ('held', 'archived');
  return found;
end;
$$;
revoke all on function public.claim_opportunity_view(uuid, uuid, timestamptz, integer) from public, anon, authenticated;
grant execute on function public.claim_opportunity_view(uuid, uuid, timestamptz, integer) to service_role;

-- Founder ruling 2026-10-09: do not hide uncertain recommendations. Reopen
-- legacy held rows as low-confidence Early signals and keep the original reason.
update public.opportunities
set status = case when viewed_at is null then 'detected' else 'viewed' end,
    confidence = 'low',
    display_priority = 'Early signal',
    viewed_counted = false,
    grounding = coalesce(grounding, '{}'::jsonb) || jsonb_build_object(
      'earlySignal', coalesce(
        nullif(grounding->>'holdDetail', ''),
        nullif(grounding->>'earlySignal', ''),
        'This recommendation could not be fully verified; review the evidence before acting.'
      ),
      'criticalEligible', false,
      -- Same shape the app writes when it converts a failed check into an early signal
      -- (store.ts asVisibleCandidate), but the original result is kept for admin review.
      'validationOriginal', coalesce(grounding->'validation', 'null'::jsonb),
      'validation', jsonb_build_object('passed', true, 'failures', '[]'::jsonb)
    )
where status = 'held';
