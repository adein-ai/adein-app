-- Dry-run scan record (founder call 2026-09-30): one row per finished scan of a dry-run brand,
-- written by the minute scheduler (pg_cron -> /api/cron/visibility-tick), so the record never depends
-- on the GitHub screenshot job. metrics is recomputable from stored answers; dashboard is the payload
-- the brand's dashboard served when the row was written (null for scans backfilled after a newer one).
-- Service role only: RLS on, no policies. Additive.
create table if not exists public.dry_run_scan_snapshots (
  batch_id uuid primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_name text not null,
  kind text not null,
  scan_date date not null,
  scan_day integer,
  settled_at timestamptz not null,
  metrics jsonb not null,
  dashboard jsonb,
  recorded_at timestamptz not null default now()
);

create index if not exists dry_run_scan_snapshots_workspace_idx
  on public.dry_run_scan_snapshots (workspace_id, scan_date);

alter table public.dry_run_scan_snapshots enable row level security;
