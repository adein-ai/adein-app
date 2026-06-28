create table if not exists public.scans (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  triggered_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  source text not null default 'run_now',
  status text not null default 'completed',
  model text not null,
  brand_name text not null,
  category text not null,
  score numeric(5,2) not null,
  mention_rate numeric(6,5) not null,
  avg_position numeric(6,3),
  sentiment text not null,
  prompt_count integer not null,
  breakdown jsonb not null default '{}'::jsonb,
  top_competitors jsonb not null default '[]'::jsonb,
  missing_topics jsonb not null default '[]'::jsonb,
  why_this_score jsonb not null default '[]'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  constraint scans_source_chk check (source in ('run_now', 'scheduled', 'onboarding')),
  constraint scans_status_chk check (status in ('running', 'completed', 'failed')),
  constraint scans_sentiment_chk check (sentiment in ('positive', 'neutral', 'mixed', 'negative', 'not mentioned'))
);

create index if not exists scans_workspace_created_at_idx
  on public.scans (workspace_id, created_at desc);

create table if not exists public.scan_prompt_results (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid not null references public.scans(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  prompt text not null,
  topic text not null,
  mentioned boolean not null,
  position numeric(6,3),
  sentiment text not null,
  competitors jsonb not null default '[]'::jsonb,
  answer_summary text not null default '',
  evidence text not null default '',
  created_at timestamptz not null default now(),
  constraint scan_prompt_results_sentiment_chk
    check (sentiment in ('positive', 'neutral', 'mixed', 'negative'))
);

create index if not exists scan_prompt_results_scan_idx
  on public.scan_prompt_results (scan_id, created_at);

create table if not exists public.scan_platform_scores (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid not null references public.scans(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  platform text not null,
  visibility_score numeric(5,2) not null,
  mention_rate numeric(6,5),
  avg_position numeric(6,3),
  prompt_count integer not null default 0,
  created_at timestamptz not null default now(),
  constraint scan_platform_scores_platform_chk
    check (platform in ('chatgpt', 'perplexity', 'gemini', 'claude', 'copilot'))
);

create unique index if not exists scan_platform_scores_scan_platform_uidx
  on public.scan_platform_scores (scan_id, platform);

create table if not exists public.scan_citations (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid not null references public.scans(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  domain text not null,
  url_path text not null default '/',
  platform text not null,
  citation_count integer not null default 1,
  is_owned boolean not null default false,
  created_at timestamptz not null default now(),
  constraint scan_citations_platform_chk
    check (platform in ('chatgpt', 'perplexity', 'gemini', 'claude', 'copilot'))
);

create index if not exists scan_citations_scan_domain_idx
  on public.scan_citations (scan_id, domain, created_at desc);

create table if not exists public.daily_visibility_snapshots (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  snapshot_date date not null,
  platform text not null default 'all',
  score numeric(5,2) not null,
  mention_rate numeric(6,5),
  avg_position numeric(6,3),
  created_at timestamptz not null default now(),
  primary key (workspace_id, snapshot_date, platform),
  constraint daily_visibility_snapshots_platform_chk
    check (platform in ('all', 'chatgpt', 'perplexity', 'gemini', 'claude', 'copilot'))
);

create index if not exists daily_visibility_snapshots_workspace_date_idx
  on public.daily_visibility_snapshots (workspace_id, snapshot_date desc);

alter table public.scans enable row level security;
alter table public.scan_prompt_results enable row level security;
alter table public.scan_platform_scores enable row level security;
alter table public.scan_citations enable row level security;
alter table public.daily_visibility_snapshots enable row level security;

revoke all on table public.scans from anon, authenticated;
revoke all on table public.scan_prompt_results from anon, authenticated;
revoke all on table public.scan_platform_scores from anon, authenticated;
revoke all on table public.scan_citations from anon, authenticated;
revoke all on table public.daily_visibility_snapshots from anon, authenticated;

grant all on table public.scans to service_role;
grant all on table public.scan_prompt_results to service_role;
grant all on table public.scan_platform_scores to service_role;
grant all on table public.scan_citations to service_role;
grant all on table public.daily_visibility_snapshots to service_role;
