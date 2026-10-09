# Handoff: Recommendation Quality V2 (2026-10-09)

Start here in a new chat. Everything below is UNCOMMITTED on local branch `feature/rec-quality-v1`
in this repo. Founder rules for this work: do not commit, do not push, do not apply migrations, do
not deploy, do not write to production until the founder has seen screenshots and says go.
No em dashes anywhere. Report short.

## Context in one paragraph

Grounding V1 is live (main `cfeb510`). V1 + V2 recommendation-quality work is built on top, not
deployed. The team's 15-point plan (pasted by the founder on 2026-10-08) is the spec; the review page
for the team is https://claude.ai/artifact/C3Ro5YsSPL49Lmb9jmbrFB (PDF in
`docs/Feature Plans/2026-10-08 Recommendation Quality Review.pdf`). Founder decisions: no cap on the
Critical label (Critical needs evidence + concrete action, zero Critical allowed), a "Start here" box
shows the top 3, effort removed everywhere, add a "Where do you sell?" field, Critical = at least 50%
of the brand's top card, Strategic 25-50%.

## Codex (parallel, separate worktree)

Codex works in `/Users/tejsuniverse/Claude Code/ClerAEO/worktrees/rec-quality-v2-support` on branch
`codex/rec-quality-v2-support` (5 tasks, brief: `docs/brain/05-operations/Codex Handoff - Recommendation Quality V2.md`):
`sales_channels` field + migration `20261009120000_sales_channels.sql`, Dot & Key data check,
retailer registry in `lib/source-types.ts`, fixtures export script, admin held reasons.
`lib/source-types.ts` in this branch is a COPY of Codex's in-progress file (for `isRetailerDomain`,
`isRetailerName`, `retailerForDomain`); at merge take Codex's final version. Read Codex's report at
the bottom of that vault note before merging.

## What the engine does now (V2)

- `lib/opportunities/intent.ts`: buyer intent (product / category / brand_list / comparison /
  educational), skincare and personal-care vocabulary (ingredients, concerns, formats), own page
  roles from URL first (Shopify blogs embed add-to-cart), hair/body/skin areas, shared-word labels.
- `lib/opportunities/page-content.ts`: cited page facts from content (title, headings, schema,
  prices, add to cart, tables, FAQ, self names from JSON-LD and the home-link logo) and a
  two-signal classifier. `lib/opportunities/cited-page-cache.ts`: shared 30-day cache
  (`cited_page_facts`), polite crawler + robots, small model (Haiku) only when rules cannot decide.
- `lib/opportunities/ownership.ts`: competitor by SAVED website only, untracked vendor needs domain
  + self name, retailers never competitors, stores selling on the page treated as sellers.
- `lib/opportunities/work.ts`: work cards (improve a page with verified changes, or create a page),
  placement cards (realistic only), held cards with exact reasons, observations. Product questions
  -> product/collection pages only; product pages match on identity (name/title) and a concern only
  if the page already says it; changes only make existing claims more visible. Ties between
  near-duplicate pages pick the closest/richest; ties between different things are held.
- `lib/opportunities/scoring.ts`: opportunity score; held cards never count; Critical needs
  `criticalEligible` (2+ prompts on 2+ engines, concrete action) and share >= 5%.
- `lib/opportunities/grounding/index.ts` trimmed to inventory + validation; `refresh.ts` wires work,
  saves inventory once at the end, per_llm cards become observations, sparse data (< 20 answers or
  < 2 engines) = no cards, `analysis` stored in `opportunity_topics.analysis`.
- `lib/geo-audit/sitemap.ts`: read order articles -> products/collections (capped 150 each) -> pages;
  metaobject/media last. This fixed Oleum Cottage having zero product pages in its inventory.
- Migration (not applied): `supabase/migrations/20261008120000_recommendation_quality.sql`
  (priority labels, `opportunity_topics` + `analysis`, gap_type `work`, `cited_page_facts`).

## How to validate (read-only, writes nothing)

```bash
set -a; . ./.env.local; set +a; export VISIBILITY_V3_ENABLED=true
npx tsx scripts/.tmp-audit2.ts f8725bb4-2685-4aa0-972d-4188b360d435 3ccdb493-6d36-492f-b1d3-997c1d7a90d8 d695af49-4ea1-4983-ad8c-e4220b588acc 4499075c-c738-467a-b940-d8ab2ef5a866 a3ee94b6-9487-427e-bb68-6ad55299fd95 3f8d8cae-7270-467b-8f1c-ff3d4e3292e2 a4413d1e-0cd9-4ea2-bcbe-36ae46199782 32a190c6-71a9-490b-a2db-d079de72064d
```
Brands in order: Onlinesurvey.ai, AMINU, Communal, d'you, Dermalist, Oleum Cottage, Ravel, Dot & Key.
Do NOT run tests with `.env.local` loaded in the same shell (3 flaky failures appear); run `npm test`
in a clean shell. Gates: `npx tsc --noEmit`, `npm test` (545 pass at handoff), eslint on changed
files (one pre-existing warning in `lib/geo-audit/runner.ts`, untouched), `npm run build` (not yet run).

Round 7 output (after the tie + rival-page rules) is saved at
`dry-run/brands/onlinesurvey-ai/preview/round7-audit.txt` (gitignored, all 7 brands). It shows
regressions to fix FIRST:
- Onlinesurvey.ai: top card became "Publish a transparent comparison page" instead of improving
  `/blog/ai-survey-tools-compared-2026`; the new rival-named-page rule in `matchByWords` is likely
  excluding it (check which name in `exclude` matches a word of that URL). All placement cards
  (Conveo, G2, involve.me, Attest, Perspective) disappeared in this run: check whether those cited
  pages came back "pending"/"failed" (repeated runs may have been rate limited) or a rule changed.
- Communal: "skincare alternatives" now targets a PM routine article; brand-list questions must only
  target list or comparison pages (`ROUNDUP_SHAPE`); check the group's intent. The niacinamide tie
  was held as "different things" although one page's extra terms are a subset of the other's:
  check `sameTopic`.

Round 6 result (before the last two fixes) looked right on: Onlinesurvey.ai (AI-tools comparison
page), AMINU (serum collection, eye serum, longevity serum), d'you (toner mist), Oleum Cottage
(ceramide barrier moisturizer), Dermalist (face serum collection), Dot & Key (incomplete). Round 7
(tie resolution + rival-named pages) was running when the session ended; re-run it first.

## What is left (in order)

1. Re-run the 8-brand audit and review EVERY published and held card. Things to watch: brand-list
   "Publish a transparent comparison page" is Critical #1 on most D2C brands (allowed by team point
   12, confirm it reads well); Ravel shampoo/serum ties; Onlinesurvey.ai top card should be
   `/blog/ai-survey-tools-compared-2026`, not the Typeform page.
2. Regression tests: add `lib/opportunities/intent.test.ts`, `page-content.test.ts`,
   `ownership.test.ts`, `work.test.ts` (add to `package.json` test script) covering every bug found:
   number-in-URL list, marketplace pages, retailer as competitor, Dot & Key owner, Sprig logo
   ownership, hair vs face, eye serum vs eye cream, blog with add-to-cart is an article, product
   concern not claimed, brand-list needs a list page, rival-named page, metaobject sitemaps,
   near-duplicate ties, held when sparse. Use Codex's fixtures (`dry-run/fixtures/rec-quality/`)
   when they exist; never commit them.
3. Dashboard (`app/components/dashboard/OpportunitiesPanel.tsx`, `app/dashboard.css`): "Start here"
   top 3; observations section; "analysis incomplete" notice from `data.analysis.incomplete`;
   work-card drawer (target page, `grounding.changes` as the steps, benchmarks, rival pages);
   remove benchmark/placement leftovers that no longer apply. `fixStepsFor` in `rec-types.ts` needs
   a `gapType === "work"` branch that returns `grounding.changes` (mapRow in `store.ts`).
4. Briefs (`lib/briefs/generator.ts`): framing for `gapType === "work"` (improve: target page +
   changes; create: page answering the lead prompt; self-published comparison must disclose that
   the brand makes one of the products). Verify regenerated briefs follow target and changes.
5. Fresh-start script (read-only preview first): archive only open untouched cards
   (`detected`/`viewed` with no task); keep `fixed`, `in_progress`, `dismissed`, and anything linked
   to a task. Run only on the founder's go, after migration.
6. Merge Codex's branch, rerun gates, adversarial logic + UI review (both themes, phone), build,
   then screenshots via the dev-only harness (scratchpad `aeo-preview` copy, page
   `/dev-recs-preview`, launch config `recs-preview` on port 3110; regenerate data with
   `scripts/.tmp-score-preview.ts`). Update vault notes + `docs/costing/EXPENDITURES.md`
   (Haiku page classification cost, cited page cache).

Scratch scripts `scripts/.tmp-*` are gitignored; delete them before commit.
