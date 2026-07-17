-- AI Search Health Audit: audit runs, per-page results, cannibalization dismissals.

create table if not exists public.geo_audits (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  status text not null default 'complete'
    check (status in ('running', 'complete', 'failed')),
  health_score numeric(5,1),
  audit_confidence numeric(5,1),
  dimension_scores jsonb not null default '{}'::jsonb,
  pages_attempted int not null default 0,
  pages_scanned int not null default 0,
  pages_failed int not null default 0,
  timeouts int not null default 0,
  avg_response_ms int,
  entity_checked_count int not null default 0,
  robots_matrix jsonb not null default '[]'::jsonb,
  llms_txt_detected boolean,
  llms_txt_detected_at timestamptz,
  llms_txt text,
  llms_txt_generated_at timestamptz,
  cannibalization jsonb not null default '[]'::jsonb,
  positives jsonb not null default '[]'::jsonb,
  warning text,
  created_at timestamptz not null default now()
);

create index if not exists geo_audits_workspace_created_idx
  on public.geo_audits (workspace_id, created_at desc);

create table if not exists public.geo_audit_pages (
  id uuid primary key default gen_random_uuid(),
  audit_id uuid not null references public.geo_audits(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  url text not null,
  is_cited boolean not null default false,
  http_status int,
  fetch_error text,
  title text,
  meta_description text,
  word_count int,
  bulk_score numeric(5,1),
  full_score numeric(5,1),
  dimension_scores jsonb not null default '{}'::jsonb,
  failed_checks jsonb not null default '[]'::jsonb,
  entity_score numeric(5,1),
  entity_confidence numeric(5,1),
  entity_finding text,
  entity_fix text,
  entity_evidence text,
  created_at timestamptz not null default now(),
  constraint geo_audit_pages_audit_url_uidx unique (audit_id, url)
);

create index if not exists geo_audit_pages_workspace_idx
  on public.geo_audit_pages (workspace_id);

create table if not exists public.geo_cannibalization_dismissals (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  url_a text not null,
  url_b text not null,
  dismissed_at timestamptz not null default now(),
  constraint geo_cannib_dismiss_uidx unique (workspace_id, url_a, url_b)
);

alter table public.geo_audits enable row level security;
alter table public.geo_audit_pages enable row level security;
alter table public.geo_cannibalization_dismissals enable row level security;

revoke all on table public.geo_audits from anon, authenticated;
revoke all on table public.geo_audit_pages from anon, authenticated;
revoke all on table public.geo_cannibalization_dismissals from anon, authenticated;

grant all on table public.geo_audits to service_role;
grant all on table public.geo_audit_pages to service_role;
grant all on table public.geo_cannibalization_dismissals to service_role;
