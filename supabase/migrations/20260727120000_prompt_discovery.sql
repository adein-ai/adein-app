-- Prompt Intelligence: Discovery + Competitor Mining.
-- Two-score model (Prompt_Intelligence_PRD_Update): Discovery Signal Score =
-- source evidence renormalized over AVAILABLE sources (V1 is not
-- volume-anchored); Tracking Priority = signal × brand relevance × intent ×
-- competitive gap. Manual approval only — approved candidates flow into
-- kb_prompts through the existing quota/entitlement path.

create table if not exists public.prompt_discovery_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  trigger text not null check (trigger in ('onboarding', 'weekly', 'manual')),
  run_key text not null,
  status text not null default 'queued' check (status in (
    'queued', 'running', 'completed', 'partial', 'failed'
  )),
  locale text not null default 'US-EN',
  country text not null default 'US',
  language text not null default 'en',
  raw_count int not null default 0,
  dedup_count int not null default 0,
  validated_count int not null default 0,
  surfaced_count int not null default 0,
  sources_available text[] not null default '{}',
  sources_unavailable text[] not null default '{}',
  sources_with_no_signal text[] not null default '{}',
  failure_reason text,
  locked_at timestamptz,
  locked_by text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (workspace_id, run_key)
);

create index if not exists prompt_discovery_runs_ws_idx
  on public.prompt_discovery_runs (workspace_id, created_at desc);

create table if not exists public.prompt_candidates (
  id uuid primary key default gen_random_uuid(),
  run_id uuid references public.prompt_discovery_runs(id) on delete set null,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  prompt_text text not null,
  canonical_prompt text not null,
  merged_variants text[] not null default '{}',
  category text not null default 'Demand Signals' check (category in (
    'Competitor Gaps', 'Demand Signals', 'Emerging Topics',
    'Community Questions', 'Content Opportunities', 'AI-Brainstormed Ideas'
  )),
  intent text check (intent in (
    'informational', 'commercial', 'comparison', 'transactional',
    'navigational', 'support'
  )),
  funnel_stage text check (funnel_stage in (
    'awareness', 'consideration', 'decision', 'retention'
  )),
  discovery_signal_score numeric(3,1),
  tracking_priority numeric(3,1),
  confidence text not null default 'medium' check (confidence in ('high', 'medium', 'low')),
  brand_relevance_score numeric(3,2),
  brand_relevance_reason text,
  competitor_gap_score numeric(3,2),
  competitor_context jsonb,
  volume_status text not null default 'pending',
  source_breakdown jsonb not null default '{}'::jsonb,
  score_explanation text,
  reddit_subreddit text,
  reddit_top_threads jsonb,  -- privacy-limited: subreddit/title/permalink/score/comments/observed only
  raw_evidence jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in (
    'pending', 'approved', 'rejected', 'archived', 'expired'
  )),
  rejection_reason text,
  rejected_until timestamptz,
  score_at_rejection numeric(3,1),
  approved_prompt_id uuid,
  decided_by uuid,
  decided_at timestamptz,
  decision_reason text,
  locale text not null default 'US-EN',
  first_discovered_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists prompt_candidates_rank_idx
  on public.prompt_candidates (workspace_id, status, tracking_priority desc);
create unique index if not exists prompt_candidates_canonical_uidx
  on public.prompt_candidates (workspace_id, canonical_prompt)
  where status in ('pending', 'approved');

create table if not exists public.discovery_cache (
  cache_key text primary key,
  source text not null default '',
  payload jsonb not null default '{}'::jsonb,
  fetched_at timestamptz not null default now(),
  stale_until timestamptz,
  expires_at timestamptz not null,
  source_status text not null default 'healthy',
  source_version text not null default 'v1'
);

-- Approved discovery candidates enter tracking with source = 'discovery'.
-- The original constraint is named _chk (20260615152000); older hand-applied
-- copies may carry the auto-generated _check name. Drop both, else the two
-- survive ANDed together and every source='discovery' insert fails.
alter table public.kb_prompts drop constraint if exists kb_prompts_source_chk;
alter table public.kb_prompts drop constraint if exists kb_prompts_source_check;
alter table public.kb_prompts add constraint kb_prompts_source_check
  check (source in ('manual', 'import_shopify', 'import_csv', 'import_api', 'discovery'));

alter table public.prompt_discovery_runs enable row level security;
alter table public.prompt_candidates enable row level security;
alter table public.discovery_cache enable row level security;
revoke all on table public.prompt_discovery_runs from anon, authenticated;
revoke all on table public.prompt_candidates from anon, authenticated;
revoke all on table public.discovery_cache from anon, authenticated;
grant all on table public.prompt_discovery_runs to service_role;
grant all on table public.prompt_candidates to service_role;
grant all on table public.discovery_cache to service_role;
