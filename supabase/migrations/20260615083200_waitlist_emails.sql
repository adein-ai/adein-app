create extension if not exists pgcrypto;

create table if not exists public.waitlist_emails (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  email text not null,
  email_normalized text generated always as (lower(btrim(email))) stored,
  source text not null default 'landing_page',
  status text not null default 'pending',
  metadata jsonb not null default '{}'::jsonb,

  constraint waitlist_emails_email_format_chk
    check (email ~* '^[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}$'),

  constraint waitlist_emails_status_chk
    check (status in ('pending', 'confirmed', 'unsubscribed', 'bounced'))
);

create unique index if not exists waitlist_emails_email_normalized_uidx
  on public.waitlist_emails (email_normalized);

create index if not exists waitlist_emails_created_at_idx
  on public.waitlist_emails (created_at desc);

create index if not exists waitlist_emails_status_idx
  on public.waitlist_emails (status);

alter table public.waitlist_emails enable row level security;

revoke all on table public.waitlist_emails from anon, authenticated;
grant all on table public.waitlist_emails to service_role;
