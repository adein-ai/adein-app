# Billing + Packaging V1 — Complete Package

Stripe checkout + customer portal + hardened webhooks → entitlements cache → **capability-gated
enforcement across the whole app**. Standard $29 / Pro $59 (INR ≈₹2,400/₹4,900 via Stripe
currency_options); Studio/Agency = Contact us; **hard paywall, manual pilot trials only.**
Built to `Billing_and_Entitlements_PRD_Update.docx`. **Core rule: Stripe is the source of truth —
only verified webhooks or `syncStripeSubscription` ever write access.**

## Folder map (copy → live path)

| File here | Live path |
|---|---|
| `lib/stripe.ts` | `lib/billing/stripe.ts` (raw-fetch client, timing-safe signatures, config validator — no SDK) |
| `lib/entitlements.ts` | `lib/billing/entitlements.ts` (access mapping, capabilities, requireEntitlement, event processor, reconciler) |
| `lib/authz.ts` | `lib/billing/authz.ts` (owner/admin gate) |
| `api/checkout.route.ts` | `app/api/billing/checkout/route.ts` |
| `api/portal.route.ts` | `app/api/billing/portal/route.ts` |
| `api/webhook.route.ts` | `app/api/billing/webhook/route.ts` |
| `api/workspace-billing.route.ts` | `app/api/workspace/billing/route.ts` (+?sync=1, +?diagnostics=1) |
| `ui/BillingPanel.tsx`, `ui/PaywallGate.tsx` | `app/components/dashboard/…` |
| `migration/20260723120000_entitlements.sql` | `supabase/migrations/…` (**7th of 7 in the pile**) |

Enforcement wired live: requireEntitlement gates run-now scans, audit runs, opportunity refresh,
brief generation, prompt creation (402 subscription_required w/ accessState + upgradeUrl); the
daily collector skips unentitled workspaces; `getWorkspacePlan` reads entitlements first.
`/api/workspace/me` carries the access summary; DashboardPageInner renders the PaywallGate
(full lock) or grace/cancel banners; Billing nav always accessible.

## Stripe setup (one-time, ~15 min — required before live E2E)
1. Stripe Dashboard → create products "ClerAEO Standard" ($29/mo) + "ClerAEO Pro" ($59/mo);
   on each Price add **currency_options: INR** (₹2,400 / ₹4,900). Copy the two price IDs.
2. Developers → Webhooks → add endpoint `https://<app>/api/billing/webhook` with events:
   checkout.session.completed, customer.subscription.created/updated/deleted,
   invoice.paid, invoice.payment_failed, invoice.payment_action_required. Copy signing secret.
3. Env: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_STANDARD`,
   `STRIPE_PRICE_PRO`, `NEXT_PUBLIC_APP_URL`.
4. Verify with `GET /api/workspace/billing?diagnostics=1` (owner) — checks the price IDs live.

## Manual pilot trial (backend-granted — the only trial path)
```sql
insert into entitlements (workspace_id, plan, source, access_state, trial_ends_at, granted_by, granted_at, grant_reason)
values ('<WORKSPACE_ID>', 'pro', 'manual', 'active', now() + interval '14 days', 'founder', now(), 'pilot customer #1')
on conflict (workspace_id) do update set plan = excluded.plan, source = 'manual',
  access_state = 'active', trial_ends_at = excluded.trial_ends_at, grant_reason = excluded.grant_reason;
```

## PRD mechanics implemented
Raw stripe_status ≠ derived access_state (exact mapping table) · grace set ONCE on first failure,
+7d, cleared on payment (never from updated_at) · 7 webhook events, `stripe_webhook_events`
idempotency (PK on event id), ordering guard w/ reconcile-on-stale · checkout completion = sync
signal only (always re-fetches the subscription) · success-page polling + "Sync billing" ·
double-checkout → portal redirect · timing-safe multi-v1 signature verification · owner/admin-only
routes · config diagnostics · centralized capability snapshot · precedence paid > manual trial >
grace > locked · fail-open pre-migration with honest "enforcement temporarily unavailable" copy ·
read-only history when locked · support context without raw Stripe IDs.

## Status / failures log (2026-07-23)

| Item | Status |
|---|---|
| 20/20 fixtures: signature (valid, multi-v1, wrong, expired, malformed, null, tampered body), full PRD access-state mapping (11 rows incl. manual trial valid/expired), capabilities, price mapping | ✅ Verified |
| TypeScript + smoke (checkout/portal/billing 401 unauth; webhook 503 not-configured — 400 bad-signature path fixture-verified) | ✅ Clean |
| Screenshots (`chunk_billing.png`, `chunk_paywall.png`) | ✅ Captured |
| Enforcement wiring (5 routes + cron skip) | ✅ Built; behavior pre-migration = fail-open (unchanged access), activates with the entitlements migration |
| **Live Stripe test-mode E2E** (checkout 4242 → active → enforce → cancel → locked) | ⏸ Needs the 15-min Stripe setup above + migrations — end-of-chunks pass |
| Migration pile | **7 files**: workspace_plan, citation_page_checks, geo_audits, opportunities, briefs_brand_kit, ga4_property, entitlements |
