# Codex Handoff: Recommendation Quality V2 support work

Written 2026-10-08 by Claude for Codex. Claude builds the recommendation engine itself in parallel
(page classification, competitor ownership, own-page matching, scoring, card merging). These five
tasks are independent of that work. Read this whole note before starting.

Context: the team's 15-point plan for Recommendation Quality V2 (founder-approved 2026-10-08) and
the review page "Recommendation Quality Review" (`docs/Feature Plans/2026-10-08 Recommendation Quality Review.pdf`).

## Rules (all tasks)

- Repo: `/Users/tejsuniverse/Claude Code/ClerAEO/Codes/theAEO`. Create your own branch from `main`:
  `codex/rec-quality-v2-support`. Do not use or modify the branch `feature/rec-quality-v1`
  (Claude's uncommitted work lives there).
- Touch only the files listed per task. Do NOT edit anything under `lib/opportunities/`,
  `app/components/dashboard/OpportunitiesPanel.tsx`, `lib/briefs/`, or
  `supabase/migrations/20261008120000_recommendation_quality.sql`.
- Your own migration file only: `supabase/migrations/20261009120000_sales_channels.sql`.
  Do NOT apply it to production.
- No commits to `main`, no push, no deploy, no production writes (SQL writes, refreshes, scans).
  Read-only production queries and read-only scripts are fine.
- Gates before you hand back: `npx tsc --noEmit`, `npm test`, `npm run build`, eslint on changed
  files, all clean. Add new tests to the `test` script in `package.json`.
- No em dashes anywhere in copy or docs. UI work: both themes (light and dark) and phone width,
  using the existing `.rd` dashboard tokens in `app/dashboard.css`.
- When done: list changed files, test results, and anything you were unsure about in a short
  report at the bottom of this note.

## Task 1: "Where do you sell?" field

Purpose: lets a brand tell us which retailers and marketplaces sell its products, so the engine
can recommend listing work only where the brand actually sells (team point 4).

Data contract (Claude's engine reads exactly this, do not change the shape):
- Column `brand_profiles.sales_channels jsonb not null default '[]'::jsonb`.
- Value: array of objects `{ "retailer": string, "url": string | null }`.
  - `retailer` is the retailer's registry domain from Task 3 (for example `nykaa.com`,
    `amazon.in`, `tirabeauty.com`), or the literal `"own_site"` for the brand's own store,
    or `"other"` with a `url`.
  - `url` optional: the brand's store or brand page on that retailer.
- Max 20 entries; dedupe by `retailer`; validate URLs (https only, host must match the retailer
  domain unless `retailer` is `"other"`).

Build:
1. Migration `20261009120000_sales_channels.sql`: add the column (if not exists), comment it.
2. API: extend `app/api/workspace/brand-profile/route.ts` GET to return `salesChannels` and
   PUT/PATCH to save it with the validation above. Keep every existing field working.
3. UI: in `app/components/dashboard/BrandPanel.tsx`, a "Where do you sell?" section: multi-select
   of retailers from the Task 3 registry (grouped India / Global), plus "Our own website" and
   "Other" (with URL), optional brand page URL per retailer, Save button, empty state
   ("Not set. Recommendations will not suggest marketplace listings until you add where you
   sell.").
4. Onboarding: optional, skippable step or field in `app/onboarding/page.tsx` with the same
   control. Must not block onboarding completion.
5. Tests for the validation (pure function, for example `lib/sales-channels.ts` +
   `lib/sales-channels.test.ts`).

## Task 2: Dot & Key data check (investigation, read-only)

Symptom (2026-10-08, read-only run): workspace `32a190c6-71a9-490b-a2db-d079de72064d`
(Dot & Key) has only 4 answers in its reporting window (2 Perplexity, 2 Gemini). Every other
active brand has about 80 (20 per engine). Its 7 Gemini citations are all
`https://vertexaisearch.cloud.google.com/grounding-api-redirect/...` links; no other brand has
any such links. The log also prints: "published figure counted 1/2, recomputed period has 3/4.
Publication cohort is not stored yet (pending migration)."

Find out, without changing production data:
1. Why Dot & Key's window holds 4 answers (scan schedule, failed runs, dry-run grants, paused
   flag, spend cap, reporting scope). Use `lib/visibility/v3/reporting-scope.ts`,
   `loadReportingScope`, and read-only SQL on the visibility tables.
2. Why its Gemini citations are redirect links while other brands' are not (collector path,
   collection method, engine config).
3. What "Publication cohort is not stored yet (pending migration)" refers to and whether a
   migration is actually missing in production.

Deliverable: a findings section at the bottom of this note with evidence (queries and results)
and a recommended fix. Do not apply a fix. If a code fix is small and outside the forbidden
paths, you may prepare it on your branch, tested, and say so.

## Task 3: Extend the retailer and marketplace registry

File: `lib/source-types.ts` (the shared registry, do not create a second list), plus
`lib/source-types.test.ts` (new) added to the test script.

1. Add retailers and marketplaces, at least: `amazon.in`, `amazon.com` (amazon is already handled
   by prefix, keep that), `apollopharmacy.in`, `netmeds.com`, `pharmeasy.in`, `smytten.com`,
   `healthkart.com`, `firstcry.com`, `jiomart.com`, `swiggy.com` (instamart), `dmart.in`,
   `boots.com`, `superdrug.com`, `lookfantastic.com`, `cultbeauty.co.uk`, `feelunique.com`,
   `yesstyle.com`, `stylevana.com`, `oliveyoung.com`, `beautybay.com`, `nykaaman.com`,
   `nykaafashion.com`. Keep existing entries. Note: `smytten.com` publishes a skincare blog;
   it is still a retailer.
2. Export a structured registry, for example
   `export const RETAILERS: Array<{ domain: string; name: string; aliases: string[]; region: "IN" | "GLOBAL" }>`
   with display names and the names AI answers use for them (for example Tira and
   "Tira Beauty" for `tirabeauty.com`, "Nykaa" for `nykaa.com`, "1mg" and "Tata 1mg" for
   `1mg.com`, "Apollo" and "Apollo Pharmacy" for `apollopharmacy.in`).
3. Export helpers:
   - `isRetailerDomain(domainOrUrl: string): boolean` (handles `www.`, subdomains, full URLs)
   - `retailerForDomain(domainOrUrl: string): (typeof RETAILERS)[number] | null`
   - `isRetailerName(name: string): boolean` (case-insensitive, matches name or alias; used so
     that "Tira" or "Nykaa" named in an AI answer as a place to buy is never treated as a
     competing skincare brand)
4. `MARKETPLACE_DOMAINS` classification must keep working (existing callers in
   `lib/citation-analysis.ts`). Tests for every helper including subdomains
   (`beauty.nykaa.com`), lookalikes that must NOT match (`notnykaa.com`), and aliases.

## Task 4: Regression data from all 8 brands (read-only)

Purpose: real-data fixtures so every bug found on 2026-10-08 becomes a permanent test.

Write `scripts/export-rec-fixtures.ts` (read-only) that, for each active workspace:
1. Loads the current reporting scope with `loadReportingScope` (see `scripts/preview-recs.ts`
   for how to set up env and deps; run with `set -a; . ./.env.local; set +a` and
   `VISIBILITY_V3_ENABLED=true`).
2. Writes `dry-run/fixtures/rec-quality/<brand-slug>.json` (gitignored path, see below) with:
   brand name, website, tracked competitors with their saved `company_name` and `website_url`
   (table `competitors`), the samples needed by the engine (prompt, topic, platform,
   brandMentioned, indeterminate, sampledAt, citedUrls, competitorNames, promptClass), and the
   brand's site inventory URLs from `site_inventories.inventory->'urls'`.
3. For the top 25 cited URLs per brand (by number of answers citing them), fetch the page once
   with the existing polite crawler (`crawlPage` from `lib/geo-audit/crawl.ts` with
   `getSiteAccess` and `siteFetchPolicy` from `lib/net/site-access.ts`, robots.txt respected) and
   store a content snapshot: requested URL, status, title, meta description, first H1, all
   H2/H3 texts (max 40), JSON-LD `@type` values, count of `<li>` items in the main content,
   whether add-to-cart or price markup is present, `og:site_name`, word count, and the error if
   blocked. Do not store full HTML.
4. Add `dry-run/fixtures/` to `.gitignore` (these hold client data). Print a summary table.

Do not write anything to the database.

## Task 5: Admin held-card reasons

File: `app/admin/brands/[id]/page.tsx` only (plus its CSS if needed).

The admin brand page already lists held recommendations with `FAILURE_TEXT`. V2 adds new hold
reasons and an optional detail string. Prepare the page for them without editing
`lib/opportunities/`:
1. Above the held table, show a count per reason (failure code) for this brand.
2. For each held row, show `grounding.holdDetail` (string, optional) under the reason when
   present, and fall back to the raw code when `FAILURE_TEXT` has no entry (already the case).
3. New codes Claude will add (show them readably via a local fallback map in the admin page
   until Claude's `FAILURE_TEXT` covers them): `page_type_uncertain`, `ownership_unverified`,
   `retailer_not_competitor`, `listing_unverified`, `not_relevant_to_offering`,
   `page_match_uncertain`, `no_concrete_action`, `inventory_incomplete`, `fetch_blocked`,
   `sparse_data`.
4. Both themes, phone width.

## Report (Codex fills in)

- Changed files:
- Test and build results:
- Dot & Key findings:
- Open questions:
