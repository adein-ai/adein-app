-- Brief Generator + Brand Kit: structured brand kit, lazy briefs on
-- opportunities, and LLM spend logging for the cost cap.

alter table public.brand_profiles
  add column if not exists brand_kit jsonb not null default '{}'::jsonb;

alter table public.opportunities
  add column if not exists brief text,
  add column if not exists brief_generated_at timestamptz,
  add column if not exists brief_updated_at timestamptz,
  add column if not exists brief_model text,
  add column if not exists brief_regenerated_at timestamptz,
  add column if not exists brief_meta jsonb not null default '{}'::jsonb;

create table if not exists public.llm_spend_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  feature text not null,
  cost_estimate numeric(8,5) not null default 0,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  cache_read_tokens int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists llm_spend_events_workspace_month_idx
  on public.llm_spend_events (workspace_id, created_at desc);

alter table public.llm_spend_events enable row level security;
revoke all on table public.llm_spend_events from anon, authenticated;
grant all on table public.llm_spend_events to service_role;
