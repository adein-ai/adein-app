-- Recommendation Engine: Opportunity Store.
-- Dedup via dedup_key; status machine detected → viewed → in_progress →
-- fixed / dismissed / archived; weekly scorecard opens counted via
-- viewed_counted + viewed_at (no separate quota table).

create table if not exists public.opportunities (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  rec_type text not null check (rec_type in (
    'content_gap', 'onpage_rewrite', 'schema_fix', 'freshness_decay',
    'per_llm', 'prompt_recommendation', 'cannibalization_fix',
    'competitor_prompt_mining'
  )),
  gap_type text not null check (gap_type in (
    'citation', 'llm_matrix', 'topic', 'freshness', 'cannibalization', 'geo_issue'
  )),
  dedup_key text not null,
  recommendation_hash text,
  detector_version text not null default 'v1',
  category text not null default 'Content'
    check (category in ('Content', 'Technical', 'Authority', 'Monitoring')),
  title text not null,
  recommendation text not null,
  why_this_exists text not null default '',
  expected_outcome text not null default '',
  evidence jsonb not null default '[]'::jsonb,
  impact int not null,
  previous_impact int,
  impact_breakdown jsonb not null default '{}'::jsonb,
  confidence text not null default 'medium'
    check (confidence in ('low', 'medium', 'high')),
  confidence_sources text not null default '',
  effort text not null default '1 hour',
  difficulty text not null default 'Medium'
    check (difficulty in ('Easy', 'Medium', 'Hard')),
  estimated_gain text not null default 'Medium'
    check (estimated_gain in ('Very High', 'High', 'Medium', 'Low')),
  display_priority text not null default 'Nice to Have'
    check (display_priority in ('Quick Win', 'Strategic', 'Easy Improvement', 'Nice to Have')),
  roi_stars int not null default 3 check (roi_stars between 1 and 5),
  recommended_owner text not null default 'Content',
  blocked_by uuid references public.opportunities(id) on delete set null,
  affected_url text,
  affected_platform text,
  affected_competitor text,
  affected_topic text,
  affected_prompts jsonb not null default '[]'::jsonb,
  status text not null default 'detected' check (status in (
    'detected', 'viewed', 'in_progress', 'fixed', 'dismissed', 'archived'
  )),
  first_detected_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  viewed_at timestamptz,
  viewed_counted boolean not null default false,
  fixed_at timestamptz,
  dismissed_at timestamptz,
  dismissed_reason text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists opportunities_workspace_dedup_uidx
  on public.opportunities (workspace_id, dedup_key)
  where status != 'archived';

create index if not exists opportunities_active_idx
  on public.opportunities (workspace_id, status, impact desc)
  where status in ('detected', 'viewed', 'in_progress');

drop trigger if exists trg_opportunities_set_updated_at on public.opportunities;
create trigger trg_opportunities_set_updated_at
before update on public.opportunities
for each row execute procedure public.set_updated_at();

alter table public.opportunities enable row level security;
revoke all on table public.opportunities from anon, authenticated;
grant all on table public.opportunities to service_role;
