-- Live first-scan feed: one row per LLM answer as it lands, so onboarding can
-- show real results during the wait instead of a spinner. Rows are transient —
-- cleared when the scan persists. Service-role only, like all scan tables.
create table if not exists public.scan_live_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  platform text not null,
  prompt text not null,
  mentioned boolean not null default false,
  position int,
  summary text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists scan_live_events_ws_created
  on public.scan_live_events (workspace_id, created_at);

alter table public.scan_live_events enable row level security;
revoke all on table public.scan_live_events from anon, authenticated;
grant all on table public.scan_live_events to service_role;
