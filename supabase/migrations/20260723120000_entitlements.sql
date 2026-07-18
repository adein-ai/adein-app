-- Billing & Entitlements. Stripe is the source of truth; this table is a
-- synchronized access cache. Only verified webhooks or direct reconciliation
-- write here.

create table if not exists public.entitlements (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  plan text not null default 'standard' check (plan in ('standard', 'pro')),
  source text not null default 'stripe' check (source in ('stripe', 'manual')),
  stripe_status text check (stripe_status in (
    'active', 'trialing', 'past_due', 'unpaid', 'canceled',
    'incomplete', 'incomplete_expired', 'paused'
  )),
  access_state text not null default 'locked' check (access_state in (
    'active', 'active_with_warning', 'active_until_period_end', 'locked'
  )),
  stripe_customer_id text,
  stripe_subscription_id text,
  stripe_price_id text,
  stripe_product_id text,
  billing_currency text,
  billing_interval text,
  cancel_at_period_end boolean not null default false,
  canceled_at timestamptz,
  access_ends_at timestamptz,
  current_period_start timestamptz,
  current_period_end timestamptz,
  subscription_started_at timestamptz,
  last_payment_failed_at timestamptz,
  last_payment_succeeded_at timestamptz,
  grace_started_at timestamptz,
  grace_ends_at timestamptz,
  last_synced_at timestamptz,
  last_stripe_event_created_at timestamptz,
  last_stripe_event_id text,
  -- manual trials
  trial_ends_at timestamptz,
  granted_by text,
  granted_at timestamptz,
  grant_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint entitlements_workspace_uidx unique (workspace_id)
);

create index if not exists entitlements_stripe_sub_idx
  on public.entitlements (stripe_subscription_id);

drop trigger if exists trg_entitlements_set_updated_at on public.entitlements;
create trigger trg_entitlements_set_updated_at
before update on public.entitlements
for each row execute procedure public.set_updated_at();

-- Webhook idempotency: each Stripe event processed exactly once.
create table if not exists public.stripe_webhook_events (
  stripe_event_id text primary key,
  event_type text not null,
  event_created_at timestamptz,
  processed_at timestamptz not null default now(),
  processing_status text not null default 'processed'
    check (processing_status in ('processed', 'skipped_stale', 'error')),
  error text
);

alter table public.entitlements enable row level security;
alter table public.stripe_webhook_events enable row level security;

revoke all on table public.entitlements from anon, authenticated;
revoke all on table public.stripe_webhook_events from anon, authenticated;

grant all on table public.entitlements to service_role;
grant all on table public.stripe_webhook_events to service_role;
