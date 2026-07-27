# Build Brief — Scheduled Run ~06:30 AM IST, 2026-07-28 — WORKSPACE HUB

Authorized by Tejanshu in chat (2026-07-28, full design + build authority, user away;
report read later). Work in `/Users/tejsuniverse/Claude Code/ClerAEO/Codes/theAEO`,
branch `feature/design-8b`. Push to `origin` (Rusty29-Pipelined/cleraeo-final) ONLY —
NEVER the `shubham` remote. Dev server: preview `theaeo-dev` (port 58677 if still up;
otherwise start via launch.json). Test login cleraeo.e2e.0719@gmail.com / E2eTest!20260719.
Test workspace: brand Minimalist, domain beminimalist.co (domain_verified_at set in dev DB).

## Scope — the four Workspace sections, full treatment
1. **Brand** (BrandPanel): research what competitors (Otterly, Peec, Profound, Searchable,
   HubSpot AEO, Menttion) keep in their brand/company settings — aliases, competitors,
   markets, brand voice, products. Add anything free that strengthens scan quality or the
   brand kit (brief generation uses it — kit completeness ring exists). Verdict-ish summary.
2. **Team** (TeamPanel): competitor patterns (roles, seat limits by plan, invites). Free
   additions only; polish to section standard.
3. **Billing** (BillingPanel): my call — plan card + quota meters (prompts, weekly opens,
   scans), honest usage numbers from real state, upgrade path. No fake numbers ever.
4. **Integrations** (IntegrationsPanel): my call — engine key tiles from real key state
   (exists), GA4 status (reuse Traffic state machine), decide what integrations to present
   as roadmap (dimmed, like KSE assets pattern) vs live. Honest states only.

## Standing rules (memory: cleraeo-verification-rule)
- Persona: SME founder-operator, verdict-first, weakness-surfaces-itself, calm density,
  numbers survive cross-examination. Design language: dashboard.css tokens both themes
  (dark default), 8b widgets. NO dummy data in live app; mocks → PNG in docs/.
- Research first (WebSearch per section), classify features free vs costly. FREE → build
  without asking, list in report. COSTLY → do NOT build, list with reasoning in report/chat.
- EVERY section: adversarial logic + UI agents → fix ALL confirmed findings → round-2
  re-verify → zero bugs/errors. Gates: npx tsc --noEmit, npm test, npx next build.
- Show-less pattern: long lists cap at ~5 with "+ Show all N" (user preference).
  Task buttons extreme right. Zero-value cards render nothing when empty.
- QuickTask only where improvement is needed. Update docs/UI_Fixes.md +
  docs/costing/EXPENDITURES.md + memory (cleraeo-design-system-v2). Commit + push origin.
- Final report: per section what changed / free added / costly parked / verification
  scorecard. User reads it on return — make it self-contained.

## Do NOT
- Push to shubham · commit .env.local · destructive DB ops · paid features · V1.5/V2 scope
