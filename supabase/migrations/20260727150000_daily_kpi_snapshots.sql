-- B4: daily history for the non-score KPIs (rank, share of voice, citations)
-- so their sparklines can be real series, mirroring daily_visibility_snapshots.
create table if not exists public.daily_kpi_snapshots (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  snapshot_date date not null,
  rank integer,
  sov numeric(6,2),
  citations integer,
  brand_mentions integer,
  score_version text not null default 'v2_visibility',
  created_at timestamptz not null default now(),
  unique (workspace_id, snapshot_date)
);

alter table public.daily_kpi_snapshots enable row level security;
-- service-role only, same posture as daily_visibility_snapshots (no anon policies).

create index if not exists idx_daily_kpi_snapshots_ws_date
  on public.daily_kpi_snapshots (workspace_id, snapshot_date desc);
