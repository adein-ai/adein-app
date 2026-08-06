# Screenshots

The visual record of what's built. **61 images** live in `docs/brain/assets/` — copies, so the
vault is self-contained; the originals stay where they were.

Two rules from the build brief apply here:
**no dummy data in the live app ever** — mockups go to PNG and are shown in the report;
and **screenshots are evidence**, attached to verification claims in each feature note.

---

## Verification screenshots (`assets/screenshots/chunk_*.png`, `*-verified.png`)

Captured at the end of each build chunk as proof the panel renders correctly.

| Image | Feature |
|---|---|
| ![[chunk_competitors.png]] | [[Competitor Analysis]] |
| ![[share-of-voice-verified.png]] | [[Competitor Analysis]] — SoV verification |
| ![[chunk_sources.png]] | [[Sources and Citations]] |
| ![[chunk_site-health.png]] | [[GEO Audit]] |
| ![[chunk_issues.png]] | [[GEO Audit]] — issues list |
| ![[chunk_opportunities.png]] | [[Recommendation Engine]] |
| ![[chunk_brief_generator.png]] | [[Brief Generator]] |
| ![[tasks-attribution.png]] | [[Tasks and Attribution]] |
| ![[prompt-discovery.png]] | [[Prompt Intelligence]] |
| ![[chunk_insights_ga4.png]] | [[AI Insights and Traffic]] |
| ![[chunk_billing.png]] | [[Billing and Entitlements]] |
| ![[chunk_paywall.png]] | [[Billing and Entitlements]] — paywall gate |

## Design mocks (`assets/screenshots/mocks-*.png`)

Approved designs, used where live data wasn't available to screenshot.

**Onboarding** — ![[mocks-onb-live-stream.png]] ![[mocks-onb-success.png]]
![[mocks-onb-goal-routing.png]] ![[mocks-onb-skip.png]] ![[mocks-onb-verify.png]]
![[mocks-onb-free-audit.png]] ![[mocks-onb-google.png]] ![[mocks-onb-digest.png]]
![[mocks-onb-dash-hint.png]]

**Dashboard sections** — ![[mocks-breakdown-strip.png]] ![[mocks-prompts-portfolio.png]]
![[mocks-site-health.png]] ![[mocks-cannibal-verdict.png]] ![[mocks-traffic-connected.png]]
![[mocks-competitors-dummy.png]] ![[mocks-competitor-discovery.png]]

**Recommendations & tasks** — ![[mocks-rec-page-mature.png]] ![[mocks-rec-card-states.png]]
![[mocks-rec-day0-options.png]] ![[mocks-task-simple-options.png]]

## Architecture diagrams (`assets/diagrams/`)

29 pipeline and mechanism diagrams generated during the planning deep-dives — visibility
composition, position decay, rolling window, confidence tree, weight options; recommendation
core pipeline/lifecycle/UI; rec-type triggers and categorization; GEO audit pipeline and
cannibalization; prompt discovery pipeline and weights; brief generator pipeline and brand kit;
attribution lifecycle and timeline; metrics pipeline, position parsing, W/W timeline;
matrix and topic layouts; forum pipeline and tiers; free insights tab; and the master
workflow diagram.

![[workflow_diagram.png]]

## Missing from this record

- **No screenshots of the live dashboard on real multi-brand data** — the 5-brand dry run
  should produce them. → [[Current Status]]
- No before/after pairs for the design-system migration.
- No screenshots of the marketing site in its current state. → [[Marketing Site]]

---
*Assembled 2026-08-05. Originals: `docs/mocks-*.png`, `product-docs/docs/Feature Plans/screenshots/`, `product-docs/assets/`.*
