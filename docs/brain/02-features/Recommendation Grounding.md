# Recommendation Grounding (V1)

**What it fixes.** The [[Recommendation Engine]] reasoned from AI answers only, so "you are not cited" became "you have nothing, build it". On Onlinesurvey.ai it advised five new comparison pages for a site with 47. Grounding checks the customer's own site, product and measurement before a recommendation ships. Built 2026-10-07 on branch `feature/rec-grounding-v1`; **live in production 2026-10-08** (`main` `5c3278a`, migration applied). Plan: `docs/Feature Plans/2026-10-07 Recommendation Grounding V1.pdf`.

## Pipeline

```
detectors (unchanged) -> site inventory (7-day cache) -> match content recs to pages
-> mode: create / improve / consolidate / unknown -> findings on matched pages
-> metric + baseline, control label, review windows -> validation -> store (held if failed)
```

Entry: `refreshOpportunities` in `lib/opportunities/refresh.ts` calls `groundCandidates` (`lib/opportunities/grounding/index.ts`).

## Rules

| Rule | Where |
| --- | --- |
| Inventory before "create": sitemap.xml, robots.txt `Sitemap:`, then homepage + /blog links. Content sitemaps first (Shopify lists products first). 500-URL cap. | `lib/geo-audit/sitemap.ts` `discoverSiteUrls` |
| Strong match = competitor name + comparison word (vs, alternative, compare, best) in slug, title or H1. Prompt subjects: 60% of significant words, ignoring words in >20% of the site's URLs. Weak matches never change a rec. General page beats audience-specific page on ties. | `grounding/match.ts` |
| 2+ strong pages -> existing embedding overlap check on main content only; overlap with the primary -> consolidate + `cannibalization_fix`. | `grounding/index.ts` |
| Findings on matched pages, cited or not: opening (first two real paragraphs) names brand, visible updated date, dateModified < 90 days, links to /features or /pricing, 500+ words, FAQPage schema. | `grounding/page-checks.ts` |
| Every rec gets a metric and a baseline from scan samples; never estimated. | `grounding/measure.ts` |
| Control label: in_house / needs_customers / needs_third_party ("get cited on another site" = third party). Top 3 prefers in-house on equal rank. | `rec-types.ts` `controlFor`, `store.ts` `compareRank` |
| Validator: create without a strong match and with a working inventory; metric and baseline present; control label present. Fail -> status `held`, shown only on the admin brand page. | `grounding/validate.ts`, `app/admin/brands/[id]/page.tsx` |
| Briefs cite product facts as `[fact:key]`; unknown tags or untagged product assertions -> one retry -> not saved. Facts come from /features and /pricing via one Haiku call, kept only if the quote is verbatim on the page, re-extracted only when the page changes. Fact replacement fails closed on storage errors and advances the page hash only after replacement succeeds. | `lib/briefs/facts.ts`, `lib/briefs/generator.ts` |

## Security

Public pages are read without domain verification, under robots.txt rules for ClerAEOBot (`lib/net/site-access.ts`). The same-host and allowed-path policy is applied to discovery requests, page requests and every redirect hop; a robots.txt 429 pauses reading. See [[Security Posture]].

## Storage

Migration `20261007120000_recommendation_grounding.sql`: `opportunities.grounding` jsonb, `held` status, rec_type check extended with `citation_win`, `prompt_winback`, `offsite_action` (the engine produced these since July; the old check rejected them silently, so customers never saw them), tables `site_inventories` and `product_facts` (service role only).

## Known limits (V1)

- A site whose robots.txt blocks ClerAEOBot, or does not respond, is not read; its content recs are held with that reason.
- Topic gaps ("Weak topic: X") and citation gaps ("Get cited on X") are not matched to pages: they do not name one page.
- Matching reads slugs first; a page whose slug does not name the subject is found only if fetched for another reason.
- The deterministic untagged-claim guard targets product assertions (offers, inclusions, support, integrations, prices, limits and regulated claims). Novel phrasing outside those patterns remains a model-output risk and must be added to the guard when observed.

## Recommendation Quality V2 support (2026-10-08, branch only)

The V2 engine itself is described in [[Recommendation Quality V2]].

Branch `codex/rec-quality-v2-support` adds the support layer for the V2 quality pass without
changing recommendation detectors or shipping to production:

- A structured retailer registry and validated workspace sales channels, including optional
  onboarding and Settings controls. Marketplace recommendations can now be constrained to channels
  the brand actually uses after the V2 engine consumes this field.
- Readable admin labels and counts for the expanded held-reason vocabulary.
- A read-only fixture exporter for all active workspaces. It reuses the reporting scope and crawler
  safety policy, caps cited-page snapshots at 25 per brand, stores structured page signals only,
  and never stores HTML.
- A read-only Dot & Key investigation. Its four current samples come from a legacy published period,
  not a missing migration; the workspace is paused and archived. See [[Reporting Scope]].

Migration `20261009120000_sales_channels.sql` is additive and has not been applied. The branch has
not been merged, pushed or deployed.
