-- ============================================================================
-- Billing: Razorpay next to Stripe, a payment ledger, and provider-agnostic webhook idempotency.
-- Additive only: no column is dropped, no row is rewritten. The one constraint that changes
-- (entitlements_source_check) is widened, never narrowed, so every existing row stays valid.
--
-- Access rule is unchanged: a verified provider webhook or a provider re-fetch is the only writer of
-- paid access. The ledger records what happened; it never grants access by itself.
-- ============================================================================

-- 1. entitlements: allow source = 'razorpay' and store Razorpay identifiers beside Stripe's.
alter table public.entitlements drop constraint if exists entitlements_source_check;
alter table public.entitlements
  add constraint entitlements_source_check
  check (source = any (array['stripe'::text, 'manual'::text, 'razorpay'::text]));

alter table public.entitlements
  add column if not exists razorpay_customer_id text,
  add column if not exists razorpay_subscription_id text,
  add column if not exists razorpay_plan_id text,
  -- Raw Razorpay subscription status (created, authenticated, active, pending, halted, cancelled,
  -- completed, paused, expired). stripe_status keeps the mapped equivalent so one access mapping
  -- (deriveAccessState) serves both providers.
  add column if not exists razorpay_status text,
  add column if not exists last_razorpay_event_at timestamptz,
  add column if not exists last_razorpay_event_id text;

-- Webhook lookups resolve the workspace by provider ids; without these each lookup scans the table.
create index if not exists entitlements_stripe_customer_idx
  on public.entitlements (stripe_customer_id) where stripe_customer_id is not null;
create unique index if not exists entitlements_razorpay_subscription_uidx
  on public.entitlements (razorpay_subscription_id) where razorpay_subscription_id is not null;
create index if not exists entitlements_razorpay_customer_idx
  on public.entitlements (razorpay_customer_id) where razorpay_customer_id is not null;

-- 2. Payment ledger: one row per provider payment (a Stripe invoice, a Razorpay payment).
create table if not exists public.billing_payments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  provider text not null check (provider in ('stripe', 'razorpay')),
  provider_payment_id text not null,
  provider_subscription_id text,
  provider_customer_id text,
  status text not null check (status in ('succeeded', 'failed', 'pending', 'refunded')),
  -- Smallest currency unit (cents, paise). Null when the provider did not say: never a guessed 0.
  amount_minor bigint check (amount_minor is null or amount_minor >= 0),
  currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  plan text check (plan is null or plan in ('standard', 'pro')),
  failure_reason text,
  paid_at timestamptz,
  source_event_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint billing_payments_provider_payment_uidx unique (provider, provider_payment_id)
);

create index if not exists billing_payments_workspace_created_idx
  on public.billing_payments (workspace_id, created_at desc);

drop trigger if exists trg_billing_payments_set_updated_at on public.billing_payments;
create trigger trg_billing_payments_set_updated_at
before update on public.billing_payments
for each row execute procedure public.set_updated_at();

alter table public.billing_payments enable row level security;
drop policy if exists billing_payments_member_read on public.billing_payments;
create policy billing_payments_member_read on public.billing_payments
  for select to authenticated
  using (public.is_workspace_member(workspace_id));
-- Writes: service role only (no insert/update/delete policy).

-- 3. Webhook idempotency for every provider. Stripe keeps stripe_webhook_events (unchanged code
--    path); Razorpay events land here, keyed by (provider, event id).
create table if not exists public.billing_webhook_events (
  provider text not null check (provider in ('stripe', 'razorpay')),
  event_id text not null,
  event_type text not null,
  event_created_at timestamptz,
  workspace_id uuid references public.workspaces(id) on delete set null,
  processing_status text not null default 'processed'
    check (processing_status in ('processed', 'skipped_stale', 'ignored', 'error')),
  error text,
  received_at timestamptz not null default now(),
  primary key (provider, event_id)
);

create index if not exists billing_webhook_events_workspace_idx
  on public.billing_webhook_events (workspace_id, received_at desc) where workspace_id is not null;

alter table public.billing_webhook_events enable row level security;
-- Service role only: no policies.
