-- Workspace plans + richer brand profile fields for the AI onboarding wizard

alter table public.workspaces
  add column if not exists plan text not null default 'standard';

alter table public.workspaces
  drop constraint if exists workspaces_plan_chk;

alter table public.workspaces
  add constraint workspaces_plan_chk check (plan in ('standard', 'pro'));

alter table public.brand_profiles
  add column if not exists description text;

alter table public.brand_profiles
  add column if not exists include_subdomains boolean not null default true;

alter table public.brand_profiles
  add column if not exists domain_variations jsonb not null default '[]'::jsonb;
