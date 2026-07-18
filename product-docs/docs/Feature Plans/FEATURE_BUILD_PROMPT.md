# ClerAEO Feature-Build Prompt (reusable template)

Copy everything below the line, replace the [BRACKETS], and paste as the first message of a new Claude Code session.

---

We are building the next feature chunk of ClerAEO: **[FEATURE NAME — e.g. Prompt Search / Competitor Analysis / Sources & Citations / Recommendations]**.

Follow the exact same process we used for the Onboarding rebuild. Context first:

## Project context
- Codebase: `~/Claude Code/ClerAEO/Codes/theAEO` (Next.js App Router + TypeScript + Supabase + CSS modules). Code directly in this repo — I do not need to open VS Code.
- Competitive teardowns live in `~/Claude Code/ClerAEO/docs/Competitive Intelligence/` — study ALL THREE for this feature: the Peec AI markdown teardown (in `Peec AI/`), the Otterly audit (PDF, or `study/Otterly_extracted.md`), and **Menttion** (covered in `study/Competitive_Study_and_Recommendations.md`). Sixthshop (`study/Sixthshop_extracted.md`) is optional — borrow engineering patterns only, not product scope. Compare, take the best of each, cut anything enterprise-heavy.
- Reference for how we work: `~/Claude Code/ClerAEO/Codes/theAEO/onboarding/README.md` (the finished Onboarding chunk) and the plan PDF in `docs/Feature Plans/Onboarding_Rebuild_V1.pdf`.
- ICP: SME / D2C marketing teams (skincare, beauty, apparel) — NOT enterprise. Simple on the client side, AI does the heavy lifting, rich structured data collected invisibly. It must never feel like a task to the user.
- Plan quotas: Standard = 20 tracked prompts, Pro = 40 (`lib/plan.ts`). Theme colors: exact tokens from `lib/theme.ts` (accent #138A7E, hover #107A70, softs #E9F4F2/#D6EBE8, bg #EBEDF0).
- Existing reusable pieces: `lib/llm/complete.ts` (completeJson Anthropic helper — Haiku for cheap calls via ANTHROPIC_FAST_MODEL, Sonnet default), `lib/plan.ts`, auth via `getRequestUser`/`apiFetch`, Supabase migrations in `supabase/migrations/`.
- Known environment facts: the Supabase MCP connector is a DIFFERENT account — never try to apply migrations remotely; write the migration file and give me the SQL to paste into the Supabase SQL editor (project szpramiskmycrjhawvzw). `NEXT_PUBLIC_API_URL` (Go backend) is disabled in `.env.local`; all routes are served by Next.js. Dev server runs via the preview tool (`theaeo-dev` launch config, autoPort).

## Process (follow in this order)
1. **Study — our deep-dive is the baseline**: FIRST read our own spec for this feature: the matching `~/Claude Code/ClerAEO/docs/[Feature]_DeepDive.docx` (e.g. PromptDiscovery_DeepDive, Visibility_DeepDive, RecEngineCore_DeepDive…), plus `ClerAEO_V1_EngineeringSpec.pdf` and the feature tracker. THEN read the Peec, Otterly and Menttion teardown sections for the same feature and run this comparison — our deep-dive features vs their features:
   - what we can TAKE from them (patterns, workflows, metrics worth adopting),
   - what we can REMOVE (ours or theirs — anything too enterprise/complicated for our SME ICP),
   - what WORKAROUNDS make it simpler or achievable with our stack,
   - how to make it CHEAPER (model choice, caching, lazy generation, shared calls — state the cost saving).
   The output of this step is the "best version" of the feature: our deep-dive improved by the comparison. Never complicated: detailed and data-rich for us, effortless for the client — using the platform must never feel like a trouble or a task.
2. **Explore**: Map what already exists in the codebase for this feature (routes, lib modules, tables, dashboard cards) — reuse before writing new code.
3. **Plan**: Produce a stress-tested plan — simplest possible client-side flow, data-rich for us, realistic hour estimates per phase for one engineer using Claude Code, risks with fallbacks, LLM model choice + per-use cost. The plan must state what is deliberately CUT, not just what's built. Present it for my approval before coding.
4. **Build**: Implement backend first (migration file, lib modules, API routes, quota enforcement where relevant), then frontend (components styled with exact theme tokens), then integration. Run `npx tsc --noEmit` after each phase (ignore pre-existing `scoring.test.ts` errors).
5. **Verify in the browser**: Start the dev server via preview, log in with the test account (claude.e2e.test.0716@cleraeo-test.dev / E2eTest!20260716), click through the feature end-to-end, screenshot proof. Report honestly what works and what's blocked.
6. **Package**: Create a copy-paste folder `Codes/theAEO/[feature-slug]/` (like `onboarding/`) with subfolders `ui/`, `api/`, `lib/`, `migration/` + a README.md containing: folder→live-path map, flow description, and a status/failures table.
7. **Document**: 
   - Save the approved plan as a PDF via `python3 scripts/generate_feature_plan_pdf.py <plan.md> "<Title>" <Basename>` (run from `~/Claude Code/ClerAEO`) into `docs/Feature Plans/`.
   - Update `Codes/theAEO/docs/costing/EXPENDITURES.md`: each feature gets its OWN section (all its build rows + a per-feature subtotal), and the "Grand total" section at the bottom must be recalculated every time.
   - Keep the copy-paste folder in sync with any later changes.

## Rules
- **Use smart agents throughout — mandatory, not optional**: fan out parallel Explore agents to map the codebase and read the competitor teardowns; use a Plan agent to design the implementation; and for big design decisions spawn 2–3 agents with different perspectives (simplest-UX-first, cost-first, data-richness-first) and have their proposals debated/judged against each other so the best version wins. Verify agent findings against the real code before acting on them.
- Ask me questions ONLY when a product decision genuinely needs my call (pricing, scope cuts, ICP trade-offs). Everything technical: decide yourself and state the decision.
- Simplicity beats features. If a step collects nothing or can be automated by AI, cut it.
- Every AI-generated value must be editable by the user and have a graceful fallback (manual entry) if LLM/fetch fails.
- Original UI informed by competitor patterns — never a visual clone.
- Update me with a clear summary at the end: what works (verified), what's blocked and the exact unblock step, and time/cost actually spent vs estimate.

## This session's feature
[DESCRIBE THE FEATURE IN 2–5 LINES: what it does, which teardown sections cover it, any decisions you've already made — e.g. "Prompt Search: ongoing prompt management page — active/suggested/archived tabs, AI suggest-more, bulk add, per-prompt analytics drill-down. Peec §Prompts + Fanouts; Otterly §5.1–5.2."]
