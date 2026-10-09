# Recommendation Quality V2

**What it fixes.** [[Recommendation Grounding]] V1 checked recommendations against the brand's own site, but cards were still generic ("Get cited on X", "Weak topic"), retailers counted as competitors, roundups were read from URLs, and product questions could land on blog posts. V2 makes every card one specific piece of work with verified steps. Spec: the team's 15-point plan (2026-10-08), review page `docs/Feature Plans/2026-10-08 Recommendation Quality Review.pdf`. Branch `feature/rec-quality-v1`, **uncommitted, not deployed, migrations not applied** (as of 2026-10-09).

## Pipeline

```
lost prompts (brand missing, a competing brand named; retailers removed)
-> group by buyer intent + specific terms (intent.ts)
-> read the pages AI cites, from content, shared 30-day cache (page-content.ts, cited-page-cache.ts)
-> who publishes each page (ownership.ts)
-> per group: improve one own page with verified changes | create a page | early signal with a reason
-> placement cards (pages the brand can realistically be added to) + observations
-> opportunity score and Critical / Strategic / Lower impact (scoring.ts)
```

Entry: `refreshOpportunities` (`lib/opportunities/refresh.ts`) calls `buildWork` (`lib/opportunities/work.ts`).

## Rules

| Rule | Where |
| --- | --- |
| Intent: comparison needs two known names; "brands", "tools", "alternatives" with a ranking word is a brand list; a product format (serum, kit) makes it a product question, even "which brands make a moisturiser". A concern-led shopping question with no format ("good products for oily skin") is a category question and targets a concern collection, not an editorial buying guide. | `intent.ts` `promptIntent` |
| Product and category questions go to product or collection pages only. A product page must BE the asked product (format, and ingredient when asked, in its name or title). A concern must already be on the page; changes only make existing claims more visible. | `work.ts` `matchScore`, `changesFor` |
| Brand-list and comparison questions go only to own pages shaped as a list or comparison (path, title or H1). A bare "X vs Y" page answers comparisons only. Otherwise a transparent comparison page; when the cited format is not proven, it is an Early signal. | `work.ts` `answersListQuestion`, `matchByWords` |
| A page named after one rival ("typeform alternative") does not answer general questions. Rival names in a roundup's headings never count against it. | `work.ts` `matchByWords` |
| Hair, body and face never cross-match. An eye serum is eye care. | `intent.ts` `bodyArea` |
| Ties: near-duplicate pages resolve to the closest, then the one sharing most words with the prompts, then the richest. A true tie becomes a pick-one Early signal. Runs on every refresh, not only when new pages are fetched. | `work.ts` step 4 |
| Competitor ownership: saved website only, or an untracked vendor proven by domain plus the page's own name (JSON-LD, og:site_name, home-link logo). Retailers are never competitors. A store selling on the page is a seller (benchmark, not outreach). | `ownership.ts` |
| Listing cards use the brand's "Where do you sell?" answer; "other" stores count by URL domain. An unanswered or unverified listing is shown as an Early signal with the reason. | `refresh.ts` `channelDomain` |
| Sparse data (under 20 answers or 2 engines): cards still shown, all early signals, with an "early data" notice. | `work.ts` `buildWork` |
| Critical needs 2+ prompts on 2+ engines and a concrete action, at least 5% absolute share and at least 50% of the top card; Strategic starts at 25% of the top. Early signals never become Critical or claim prompts from verified cards. | `scoring.ts` |
| Rival pages list only the engines whose answers cited them. | `work.ts` `sourcesFor` |

## Early signals (founder ruling 2026-10-09)

Nothing is held. A card that cannot be fully verified is shown as **Early signal** with its reason (`grounding.earlySignal`): one prompt only, too little scan data, an unreadable or unclear page, two pages that fit equally ("pick one"), a concern the product page does not state (conditional change), a product the brand does not sell ("Product gap"), or a failed shared check. Early signals score at half weight, are never Critical and never take prompts from verified cards. See [[Decision Log]].

## Dashboard and briefs

"Start here" shows the top 3 open cards whatever their label (zero Critical is allowed). "What we noticed" lists observations. Work cards group as "Improve a page you have" and "Publish a new page"; their steps are exactly the verified changes (`fixStepsFor`, `gapType === "work"`).

Briefs now use one recipe per V2 card kind (`lib/briefs/recipes.ts`) and load the stored title, H1, headings and opening copy for every own, placement or benchmark page (`lib/briefs/pages.ts`). The draft must cover every verified change in order, quote a real buyer prompt, preserve Early-signal conditions and comparison disclosures, add no unrelated tactics, stay within the recipe length, and pass product-fact validation. Every deterministically valid draft also goes through a separate fail-closed semantic scope review against the immutable card changes; it rejects negated or substituted conditions and unrequested work without relying on a finite synonym list. One corrective retry is allowed; a second failure is not saved. Brief writes use a workspace lock, re-read the card under that lock, enforce the weekly regenerate limit there, and update only if `last_seen_at` still matches, so a concurrent recommendation refresh cannot attach an old brief to a changed card. The brief API uses the same ranked/redacted opportunity list as the dashboard, closing the direct-call quota bypass.

Paste-ready wording is a separate customer artifact (2026-10-09). The model must put every directly publishable passage on a `Paste-ready copy:` line. Internal fact tags are removed before storage; the exact source quote and URL are rendered in a separate evidence appendix, and the dashboard gives each clean passage its own **Copy wording** action. Positioning, audience, suitability and quality language are treated as claims, not harmless prose. The semantic reviewer receives the exact source quotes and rejects untagged, wrongly tagged or broader claims: for example, “250 free responses a month” does not establish “on its free plan”, and feature facts do not establish “built for product, research, and growth teams” or “rigorous”.

Follow-up hardening (2026-10-09): the deterministic claim check exempts exact quoted buyer prompts, preserving other assertions in the same sentence. Writer instructions and every recipe now align with the reviewer: quantities need their own matching fact tag, claims cannot broaden a quote into plan or audience positioning, and missing evidence goes in customer-confirmation instructions outside copy. Explicit count and unit checks catch number-to-fact mismatches; semantic entailment reviews broader meaning. Comparison disclosure labels, shared grouped-tag parsing, placeholder filtering and regenerated-brief UI state are covered by regressions.

The dead V1 `benchmark` gap type was removed (it was never allowed by the database).

## Storage

Migrations (not applied): `20261008120000_recommendation_quality.sql` (priority labels, `opportunity_topics` + `analysis`, gap_type `work`, `cited_page_facts`, per-workspace brief-generation lock, and conversion of legacy held rows to Early signals) and Codex's `20261009120000_sales_channels.sql`. Fresh start: `scripts/fresh-start-recommendations.ts` (preview by default; writes require explicit workspace IDs or `--all` plus the exact preview count; it archives open cards nobody acted on and keeps fixed, in progress, dismissed and task-linked cards). Preview on 2026-10-09: 270 cards in 8 workspaces, 1 kept (task-linked).

## Tests

`boilerplate.test.ts`, `recipes.test.ts`, `intent.test.ts`, `page-content.test.ts`, `ownership.test.ts`, `work.test.ts` (end-to-end engine cases with small inline inputs, no client fixtures), `lib/geo-audit/sitemap.test.ts`.

## Security and failure handling

- Brief generation is serialized per workspace, cost-ledger reads fail closed and paginate, and a conservative spend row is written before the first paid call then replaced with actual usage. If reconciliation fails, the larger reserve remains. Concurrent initial or regeneration requests return 409 instead of making duplicate paid calls.
- Paid model calls are capped at five per request (draft, scope review, and at most one corrected draft plus review, with one truncation retry). Storage success requires an updated row with the same workspace, recommendation id and `last_seen_at`; zero-row writes and concurrent card changes fail closed.
- Weekly card locks are enforced before cached briefs are returned, not only in the dashboard. Invalid JSON returns 400 and internal errors remain server-side.
- Status changes require a successful open first, and the final weekly-open quota claim is serialized in Postgres. Concurrent requests cannot reveal extra cards. Free stale-card refreshes are distinct from customer regenerations and recheck staleness under the brief lock, so a repaired brief cannot consume the weekly allowance.
- Brand Kit XML is escaped. Brand-kit values, cited-page data, prompts, quotes, titles and URLs are explicitly treated as untrusted data by both brief and page-classification prompts. Prompt fields and citation URLs have size limits.
- Citation canonicalization removes fragments and tracking parameters but keeps semantic query parameters such as retailer searches. Credentials and URLs over 2,048 characters are rejected.
- JSON-LD parsing has block, size, depth and node budgets. The fresh-start maintenance script is preview-first and requires an exact count before writes.
- Workspace opportunity APIs return generic 500 responses; server details stay in logs.
- The production dependency tree is patched to Next.js 16.4.0, Sharp 0.35.5 and source-map-js 1.2.2; the production-only advisory scan reports zero vulnerabilities.

## Known limits

- The Haiku page classification is not written to `llm_spend_events`, so it does not count against the workspace caps (cost is tiny; see EXPENDITURES Feature 29).
- Topic opportunities still show for a brand whose analysis is incomplete (real numbers, few answers).
- The "N untracked brands" card always shows 3 (`detectors.ts` slices to 3) and does not filter retailers.

## Verification, 2026-10-09 via Codex

- Adversarial logic/security review and independent UI/API review completed, followed by a fix pass and re-verification.
- Confirmed fixes included stale-brief completeness, optimistic concurrency, exact persistence checks, direct API quota enforcement, weekly regeneration races, validation bypasses, missing-page fallbacks, retry semantics and screen-reader status/error announcements.
- `npx tsc --noEmit`: pass. `npm test`: 619 pass, 0 fail. `npm run build`: pass (60 pages). Changed-file ESLint and `git diff --check`: pass. Full ESLint from the preceding hardening pass: 0 errors (54 pre-existing warnings). `npm audit --omit=dev` from the preceding hardening pass: 0 vulnerabilities.
- Regression coverage includes exact buyer-question exemption without exempting adjacent claims, mismatched quantity tags (including punctuation before a tag), unsupported positioning, broader free-plan wording, grouped tags, comparison disclosure labels, and safe copy extraction.
- Independent logic and UI source reviews completed with fixes and second-pass review. No live generation, production writes, migration, commit, push or deployment; founder will regenerate through Claude.
- Final combined-tree release gate after quota and stale-refresh hardening: `npx tsc --noEmit` pass, `npm test` 632 pass / 0 fail, `npm run build` pass (60 pages), and `git diff --check` pass. The production dependency audit was not rerun because network disclosure approval was unavailable; the preceding production-only audit remains recorded as zero vulnerabilities.
