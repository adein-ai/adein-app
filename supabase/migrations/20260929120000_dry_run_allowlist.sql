-- Dry-run allow-list (founder call 2026-09-29): an account whose email is listed here gets the
-- dry-run grant written during onboarding, so it never sees the paywall and needs no manual SQL.
-- Service role only: RLS on, no policies. Additive.
create table if not exists public.dry_run_allowlist (
  email text primary key check (email = lower(btrim(email)) and email <> ''),
  addons jsonb not null default '["claude"]'::jsonb,
  trial_ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  -- Set when the grant is written: each email grants one workspace.
  used_by_workspace_id uuid null,
  used_at timestamptz null
);

alter table public.dry_run_allowlist enable row level security;
