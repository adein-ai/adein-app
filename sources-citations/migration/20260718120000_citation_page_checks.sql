-- Sources & Citations: per-URL "brand mentioned on cited page" cache.
-- UI shows Yes/No/N-A; the specific reason is persisted for retries/reporting.

create table if not exists public.citation_page_checks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  url text not null,
  domain text not null,
  brand_mentioned boolean,
  page_check_reason text not null default 'not_checked',
  matched_alias text,
  checked_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint citation_page_checks_reason_chk check (
    page_check_reason in (
      'mentioned', 'not_mentioned', 'blocked', 'timeout',
      'fetch_error', 'unsupported', 'not_checked'
    )
  )
);

create unique index if not exists citation_page_checks_workspace_url_uidx
  on public.citation_page_checks (workspace_id, url);

create index if not exists citation_page_checks_workspace_domain_idx
  on public.citation_page_checks (workspace_id, domain);

alter table public.citation_page_checks enable row level security;

revoke all on table public.citation_page_checks from anon, authenticated;
grant all on table public.citation_page_checks to service_role;
