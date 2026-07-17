# Onboarding V1 — Complete Package

Everything for the 3-step AI onboarding (Peec + Otterly best-of, SME/D2C edition).
These are **copies** for easy reading/copy-paste — the live code already sits at the
"Live path" locations below and is wired up.

## Folder map (copy → paste destination)

| File here | Live path in the app |
|---|---|
| `ui/page.tsx` | `app/onboarding/page.tsx` |
| `ui/state.ts` | `app/onboarding/state.ts` |
| `ui/styles.module.css` | `app/onboarding/styles.module.css` |
| `ui/steps/*.tsx` | `app/onboarding/steps/*.tsx` |
| `api/complete.route.ts` | `app/api/onboarding/complete/route.ts` |
| `api/suggest-brand-profile.route.ts` | `app/api/onboarding/suggest-brand-profile/route.ts` |
| `api/suggest-competitors.route.ts` | `app/api/onboarding/suggest-competitors/route.ts` |
| `api/suggest-prompts.route.ts` | `app/api/onboarding/suggest-prompts/route.ts` |
| `api/workspace-me.route.ts` | `app/api/workspace/me/route.ts` |
| `lib/onboarding.ts` | `lib/onboarding.ts` |
| `lib/onboarding-suggestions.ts` | `lib/onboarding-suggestions.ts` |
| `lib/plan.ts` | `lib/plan.ts` |
| `lib/complete.ts` | `lib/llm/complete.ts` |
| `migration/20260716120000_workspace_plan.sql` | `supabase/migrations/…` + **paste into Supabase SQL editor** |

Other live files touched (not copied here, small edits): `lib/types.ts` (OnboardingInput),
`lib/workspace-prompts.ts`, `lib/run-workspace-scan.ts`, `lib/scan.ts`,
`lib/visibility/collector.ts` (all: 10-prompt cap → plan quota),
`app/components/dashboard/YourPromptsPanel.tsx` (quota-aware),
`app/app/DashboardPageInner.tsx` (kickoff polling), `app/auth/AuthForm.tsx` (`?mode=signup`).

## Flow
1. **Your brand** — name + URL → Analyze → AI fills description/industry/aliases (editable chips). Competitors prefetch in parallel.
2. **Competitors** — AI cards, ✕ to remove, + Add manual. Prompts prefetch on mount.
3. **Prompts** — topic-grouped, pre-checked to quota, "N/20 selected" → **Start tracking** → save + first scan + dashboard (auto-refresh poll).

Quotas: Standard 20 / Pro 40 (`lib/plan.ts`), enforced server-side everywhere.
Resume: sessionStorage (`cleraeo.onboarding.v1`). Cost: ~$0.03–0.05/onboarding (Haiku + Sonnet).

## Status / failures log (2026-07-16)

| Item | Status |
|---|---|
| Signup → wizard → all 3 steps (browser-tested, brand: Minimalist) | ✅ Working |
| Suggestion endpoints (profile 7.4s, competitors 3.4s, prompts 12.1s) | ✅ 200s, quality output |
| Quota badge, dismiss, prefetch-instant steps | ✅ Working |
| **Start tracking / save** | ❌ Fails: "Failed to save brand profile" — **DB migration not applied yet**. Fix: paste `migration/20260716120000_workspace_plan.sql` into Supabase SQL editor (project szpramiskmycrjhawvzw), then retry. |
| First scan kickoff | Fixed (was silently broken — missing workspaceSlug). Untestable until migration applied. |
| Go API backend (`services/api`, localhost:8080) | ⚠️ Disabled via `.env.local` (`NEXT_PUBLIC_API_URL` commented out) — still has OLD contract + 10-prompt cap. Port task spawned separately. |
| Auth hardening | ⚠️ `lib/auth-server.ts` trusts JWT claims without signature verification (fallback path) — fix before production. |
