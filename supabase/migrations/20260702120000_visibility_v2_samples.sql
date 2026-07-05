-- Visibility V2: sample-level storage, failures, and score versioning

alter table public.brand_profiles
  add column if not exists brand_aliases jsonb not null default '[]'::jsonb;

alter table public.scans
  add column if not exists score_version text not null default 'v1_legacy';

alter table public.daily_visibility_snapshots
  add column if not exists score_version text not null default 'v1_legacy';

create table if not exists public.visibility_samples (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  prompt_id uuid references public.kb_prompts(id) on delete set null,
  prompt_text text not null,
  topic text not null default 'General',
  platform text not null,
  sample_date date not null,
  sample_slot text not null,
  sample_index smallint not null default 1,
  sampled_at timestamptz not null,
  brand_mentioned boolean not null default false,
  position numeric(6,3),
  indeterminate boolean not null default false,
  cited_urls jsonb not null default '[]'::jsonb,
  competitor_names jsonb not null default '[]'::jsonb,
  score_version text not null default 'v2_visibility',
  created_at timestamptz not null default now(),
  constraint visibility_samples_slot_chk check (sample_slot in ('morning', 'evening')),
  constraint visibility_samples_index_chk check (sample_index in (1, 2)),
  constraint visibility_samples_platform_chk
    check (platform in ('chatgpt', 'perplexity', 'gemini', 'claude', 'copilot'))
);

alter table public.visibility_samples
  add column if not exists sample_index smallint not null default 1;

drop index if exists visibility_samples_idempotency_uidx;
create unique index if not exists visibility_samples_idempotency_uidx
  on public.visibility_samples (
    workspace_id,
    prompt_text,
    platform,
    sample_date,
    sample_slot,
    sample_index
  );

create index if not exists visibility_samples_workspace_sampled_idx
  on public.visibility_samples (workspace_id, sampled_at desc);

create index if not exists visibility_samples_workspace_topic_idx
  on public.visibility_samples (workspace_id, topic, sampled_at desc);

create table if not exists public.visibility_sample_failures (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  platform text not null,
  prompt_text text not null,
  sample_date date not null,
  sample_slot text not null,
  error_code text not null,
  error_message text not null default '',
  created_at timestamptz not null default now(),
  constraint visibility_sample_failures_slot_chk check (sample_slot in ('morning', 'evening'))
);

create index if not exists visibility_sample_failures_workspace_date_idx
  on public.visibility_sample_failures (workspace_id, sample_date desc);

alter table public.visibility_samples enable row level security;
alter table public.visibility_sample_failures enable row level security;

revoke all on table public.visibility_samples from anon, authenticated;
revoke all on table public.visibility_sample_failures from anon, authenticated;

grant all on table public.visibility_samples to service_role;
grant all on table public.visibility_sample_failures to service_role;
