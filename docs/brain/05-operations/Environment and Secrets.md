# Environment and Secrets

> **This vault records variable NAMES only, never values.** Never paste a key, password, token
> or connection string into any note here. If you need a value, read `.env.local` directly —
> it is git-ignored and stays that way.

## Currently set in `.env.local`

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` / `SUPABASE_URL` | Supabase project endpoint |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Client-side Supabase key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side privileged key — **never expose to the client** |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `ANTHROPIC_CONCURRENCY`, `ANTHROPIC_MAX_RETRIES` | Claude — sampling, classification, briefs |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | Embeddings |
| `VISIBILITY_CRON_SECRET` | Authorises the sampling cron |
| `VISIBILITY_V2_ENABLED` | Feature flag for the v2 sample pipeline |
| `NEXT_PUBLIC_APP_URL` | Absolute app URL (used by Stripe redirects) |

## Documented in `.env.example` but not currently set

`ALLOWED_ORIGINS` · `ENABLE_INTERNAL_CRON` · `NEXT_PUBLIC_API_URL` ·
`NEXT_PUBLIC_VISIBILITY_API_URL` · `PORT` · `VISIBILITY_MONTHLY_CALL_BUDGET` ·
`OPENAI_CONCURRENCY` · `OPENAI_MAX_RETRIES`

`NEXT_PUBLIC_API_URL` is **deliberately unset** — it disables the legacy Go API at
`services/api`, which still carries the old contract. See [[Contradictions]].

## Required before launch (not yet set)

| Variable | Needed for |
|---|---|
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_STANDARD`, `STRIPE_PRICE_PRO` | [[Billing and Entitlements]] |
| `GA4_SERVICE_ACCOUNT_JSON` | [[AI Insights and Traffic]] |
| `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET` | Reddit source in [[Prompt Intelligence]] (degrades gracefully without) |
| `BRIEF_MONTHLY_COST_CAP` | Optional — defaults to $2/workspace/month ([[Brief Generator]]) |

## Rules

1. **Never commit `.env.local`.** It is in `.gitignore`; keep it there.
2. **Never paste secrets into chat.** They persist in session transcripts on disk — this has
   already happened, see [[Risks]].
3. Service-role keys are server-only. Anything prefixed `NEXT_PUBLIC_` is visible to the browser
   by definition — never put a secret behind that prefix.
4. Rotating a key is an approval-required action; it breaks running jobs.

## Useful commands

```bash
npm run dev
```

```bash
npx tsc --noEmit && npm test && npm run build
```

---
*Verified against `.env.example` and `.env.local` variable names on 2026-08-05. No values recorded.*
