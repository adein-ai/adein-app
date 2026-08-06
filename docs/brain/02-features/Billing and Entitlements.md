# Billing and Entitlements

Stripe checkout + customer portal + hardened webhooks → an entitlements cache →
**capability-gated enforcement across the whole app**.

## The core rule

> **Stripe is the source of truth. Only verified webhooks or `syncStripeSubscription` ever
> write access.**

Nothing else may grant or revoke entitlement — not the client, not a success-page redirect.
Checkout completion is treated as a *sync signal only*: it always re-fetches the subscription.

## Access model

Raw `stripe_status` ≠ derived `access_state` — an explicit mapping table separates them.

- **Grace** is set **once** on first payment failure, +7 days, cleared on payment — never
  derived from `updated_at`.
- Precedence: **paid > manual trial > grace > locked**.
- 7 webhook events with `stripe_webhook_events` idempotency (PK on event id) and an ordering
  guard that reconciles on stale events.
- Timing-safe multi-`v1` signature verification. Owner/admin-only routes.
- **Fail-open before migration** with honest copy ("enforcement temporarily unavailable"),
  read-only history when locked, support context without exposing raw Stripe IDs.

## Enforcement (wired live)

`requireEntitlement` gates: run-now scans · audit runs · opportunity refresh · brief generation ·
prompt creation. Returns **402 `subscription_required`** with `accessState` + `upgradeUrl`.
The daily collector skips unentitled workspaces. `/api/workspace/me` carries the access summary;
the dashboard renders a PaywallGate (full lock) or grace/cancel banners. **Billing nav is always
accessible** — you can never get locked out of the page that lets you pay.

> Fixed dishonesty: audit and brief limits were *displayed but never enforced* —
> `requireEntitlement` ignored its capability argument. Now enforced monthly from the same
> tables the meters count, fail-open if the count can't be read. Cached brief reads are served
> **before** the gate, so re-opening an existing brief never 402s.

## Setup required before live E2E (~15 min, not code)

1. Stripe → create products "ClerAEO Standard" ($29/mo) and "ClerAEO Pro" ($59/mo); add
   `currency_options: INR` (₹2,400 / ₹4,900) on each price. Copy both price IDs.
2. Webhooks → endpoint `https://<app>/api/billing/webhook` with:
   `checkout.session.completed`, `customer.subscription.created/updated/deleted`,
   `invoice.paid`, `invoice.payment_failed`, `invoice.payment_action_required`.
3. Env: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_STANDARD`,
   `STRIPE_PRICE_PRO`, `NEXT_PUBLIC_APP_URL`.
4. Verify with `GET /api/workspace/billing?diagnostics=1` (owner) — checks price IDs live.

## Manual pilot trial

The **only** trial path. A backend-granted row in `entitlements` with `source = 'manual'` and
`trial_ends_at`. The SQL template is in `billing/README.md`. See [[Pricing and Plans]].

## Verification

**20/20 fixtures**: signature handling (valid, multi-v1, wrong, expired, malformed, null,
tampered body), the full access-state mapping (11 rows including manual trial valid/expired),
capabilities, price mapping. Smoke: checkout/portal/billing 401 unauth; webhook 503 when
not configured, with the 400 bad-signature path fixture-verified.

**Live Stripe test-mode E2E still pending** (checkout 4242 → active → enforce → cancel →
locked) — blocked only on the account setup above.

## Code paths

`lib/billing/{stripe,entitlements,authz}.ts` (raw fetch, **no Stripe SDK**) ·
`/api/billing/{checkout,portal,webhook}` · `/api/workspace/billing` ·
`BillingPanel.tsx` · `PaywallGate.tsx`

## Screenshots

![[chunk_billing.png]]
![[chunk_paywall.png]]

---
*Sources: `billing/README.md`, `Billing_and_Entitlements_PRD_Update.docx`, `docs/UI_Fixes.md`. Curated 2026-08-05.*
