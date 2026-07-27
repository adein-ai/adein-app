# ClerAEO Website — Content, Positioning & SEO Plan

**Status:** awaiting approval · **Date:** 2026-07-28 · **Branch:** `feature/design-8b`
**Design source:** Claude Design project `f756808b` — *CleraEO Website (Motion)*, Pricing, Compare, Customers, Resources, First Scan
**Build target:** `app/(marketing)/preview/*` in `theAEO` (Next.js 16 App Router), promoted to `/` at go-live

---

## 0. The decisions this plan rests on

| Decision | Answer |
|---|---|
| Brand spelling | **ClerAEO** (capital AEO) — everywhere, including `<title>`, schema, legal |
| Primary CTA | **Free scan** first · Book a demo second |
| Pricing | **On request** — no public numbers, "Get a quote" buttons |
| Logo wall / testimonials | **Kept**, using invented names only (see §3.3) |
| Site lives in | `theAEO` repo, `app/(marketing)` |
| Launch mode | Built at `/preview/*`, `/` stays Coming Soon until approved |

---

## 1. Positioning

### 1.1 What the category already sounds like

A 13-competitor sweep (Profound, Peec AI, Otterly, Scrunch, AthenaHQ, Evertune, Brandlight, Rankscale, Semrush, Ahrefs Brand Radar, Writesonic, Goodie, Bluefish, Daydream) found the messaging space is close to exhausted:

- **9 of 13** use "AI visibility" or "AI search visibility" as their core noun.
- **5 of 13** use a near-identical hero subhead: *"track your brand across ChatGPT, Perplexity, Gemini…"* — which is precisely the subhead in our current design.
- **3** use an "Own your AI [presence/journey/search]" headline.
- **4** publish a self-branded "AI Visibility Index" as their proof asset.
- **5** offer a free AI-visibility scan. The free scan is now **table stakes, not a differentiator**.

Burned, do not use: *"Be visible in AI search"*, *"The new SEO"*, *"Track your AI visibility"*, *"full-stack"*, *"all-in-one"*.

### 1.2 The gap nobody has taken

Every competitor's navigation is dominated by **monitoring nouns** — Monitoring, Insights, Visibility & Insights, Prompt Volume. Only AthenaHQ ("Content Agents") and Goodie gesture at prescriptive fixes, and neither leads with it.

**Nobody in the category headlines "here is what to change, and here is proof it worked."**

That is precisely what this product does and what most of its hardest engineering went into:

- **Recommendation detectors → Opportunity Store → scorecards** — the fix is generated, not left as an exercise.
- **QuickTask system** — dedupe on origin signature, origin chips, one-click from a finding to a tracked task.
- **Day-28 interim / day-60 final weighted pp attribution** — the product measures whether the fix actually moved the number, and refuses to claim a change below 5pp.
- **Reason-everything** — every score exposes its own breakdown rather than asserting a number.

That last pair is the real moat. Competitors sell a score. We can sell **a fix with a receipt**.

### 1.3 The positioning statement

> **Every AI-visibility tool gives you a score. ClerAEO gives you the fix — and the proof it worked.**

Three-beat product story, used as the spine of the whole site:

| Beat | Promise | Backed by |
|---|---|---|
| **SEE** | Where you actually stand in AI answers, and why | Visibility scan, share of voice, citations, sentiment, prompt coverage |
| **FIX** | The specific change to make this week | Opportunity detectors, content briefs, QuickTasks |
| **PROVE** | Whether it moved — measured, not asserted | Day-28/day-60 weighted pp attribution, <5pp = "no change" |

### 1.4 Voice

Carry the product's design persona onto the site: **SME founder-operator. Verdict first. Weakness surfaces itself. Reason everything.**

- Lead with the verdict, then the evidence. Never bury the answer.
- State limits out loud. "We track two engines today" beats a vague "multi-engine."
- No hype adjectives. No "revolutionary", "seamless", "powerful", "cutting-edge".
- Numbers get their derivation shown, or they don't get published.

---

## 2. Claims policy — what we may and may not say

Derived from the repo audit (`product-ground-truth.md`). **This table is binding on all copy.**

| Claim in the design | Verdict | What ships instead |
|---|---|---|
| "ChatGPT, Perplexity, Gemini and Google AI" | ❌ **False** — `lib/platforms.ts:21-36` returns true for **chatgpt and claude only**; the rest are `return false`. Google AI Overviews is absent from the codebase entirely | "ChatGPT and Claude today. Perplexity, Gemini and Copilot rolling out." |
| "12 AI models tracked" | ❌ **False** — off by 6× | Cut the stat. Replace with a metric we can derive (see §3.4) |
| "40k prompts monitored / day" | ❌ **False** — real ceiling ~150/day system-wide (`VISIBILITY_MONTHLY_CALL_BUDGET = 4500`) | Cut |
| "3.2× avg visibility lift" | ❌ **Unsupportable** — pre-launch, zero customers; attribution reports *percentage points*, explicitly framed as "movement, not proven causation", never multiples | Cut |
| "24 hours saved weekly" | ❌ **Unsupportable** | Cut |
| "Results are refreshed daily" | ⚠️ **Misleading** — sampling is twice daily, but no score displays below 3 days of data; competitors gate at 3 days, engine matrix at 5 | "Sampled twice daily. Your first scored baseline lands on day 3." |
| "You get a full visibility baseline on day one" | ⚠️ **Misleading** — same reason | "Day one you see raw answers. Day three you get a scored baseline." |
| "Free · no signup · ~15 seconds" | ⚠️ **Conditional** — true only once the scan is wired to the real API. Today the design fabricates results from a seeded PRNG | Keep the promise, **wire the endpoint** (§6.1) |
| Email digests / Slack alerts (Pricing page features) | ❌ **False** — no email or notification sending path exists anywhere in the repo | Cut from plan features until built |
| "SSO, SOC 2 & data controls" (Enterprise tier) | ❌ **Unsupportable** — no SOC 2, no SSO in repo | "Data controls and access review" — drop SSO/SOC 2 until real |
| Citations are observed from live browsing | ❌ **False** — `lib/llm/analysis.ts:17` is a roleplay completion prompt, no browsing or tools | Say "how models recall and describe you," not "what they browsed." This is honest **and** a defensible methodology note |

**Two structural gaps to close before go-live:** the repo has **no legal layer at all** (no entity name, address, privacy policy, terms, or copyright holder) and **no email sending path**. Both block a public launch. See §7.

---

## 3. Copy deck — Home (`CleraEO Website (Motion)`)

Section order and layout are unchanged from the design. Only words change.

### 3.1 Hero

- **Eyebrow:** `CLERAEO / ANSWER ENGINE OPTIMIZATION`
- **H1:** **Be the answer.** *(keep — it is short, ownable, and no competitor uses it)*
- **Lead:** *Every AI-visibility tool hands you a score. ClerAEO hands you the fix — the page to write, the source to earn, the prompt to win — then measures whether it moved.*
- **Pillar strip:** `SEE · FIX · PROVE` *(replaces `VISIBILITY · CITATIONS · SENTIMENT · ACTION`, which is the saturated four-noun pattern)*
- **CTAs:** `Run your first scan ↗` (solid, primary) · `Book a demo` (ghost, secondary) — **note the design has these reversed; primary CTA is now the scan**

**Floating chips** — engine-coloured, unchanged visually. Copy revised so no chip implies an engine we don't query:

| Chip | Dot |
|---|---|
| ChatGPT cited you **#1** | `#10A37F` |
| Claude recommends you **▲** | `#D97757` |
| "best AEO platform?" — **you rank #2** | `#21BCA9` |
| Share of voice **32%** | `#21BCA9` |
| New citation **earned** | `#A9DED6` |
| Sentiment **category leader** | `#A9DED6` |

*(Perplexity and Gemini chips return the day those integrations ship.)*

### 3.2 The two statement sections

**Presence — "See the whole answer landscape."**
Eyebrow: `ONE VIEW, EVERY ANSWER ENGINE WE TRACK`
Body: *Every question your buyers ask an AI is a place you're either named or missing. ClerAEO asks those questions on a schedule, reads the answers, and maps the mentions, citations, sources and competitors shaping your position.*

**Memory — "Shape what AI says next."**
Eyebrow: `FROM VISIBILITY TO AUTHORITY`
Body: *Seeing the gap is the easy half. ClerAEO turns it into a short list: the pages to write, the sources to earn, the prompts where you move from unseen to recommended — each one tracked as a task, each one measured after it ships.*

### 3.3 Proof strip (logo wall)

Label: `TRUSTED BY GROWTH & CONTENT TEAMS AT`
Names: **Northwind · Lumen · Cadence · Vela · Orbit · Fathom** — the invented set already used on the Customers page. Replaces Northbeam/Vext/Lumen Labs/Kavo/Foldwise/Arclight, which included at least one real company.

> ⚠️ **Pre-launch blocker.** These are placeholders. Ship real names with written consent, or hide the strip. Tracked in §7.

### 3.4 Stats strip

The four design stats are all unsupportable (§2). Replaced with four we can derive honestly from the product itself, each with a count-up animation as designed:

| Value | Label | Where it comes from |
|---|---|---|
| **2** | Answer engines wired today | `lib/platforms.ts` — honest, and the number rises as we ship |
| **6** | Signals scored per prompt | Presence, position, share of voice, sentiment, citations, competitor set |
| **40** | Prompts tracked per brand | Pro-tier quota, real |
| **60** | Days to a measured verdict | The day-60 final attribution window |

This turns the weakest section of the design into the most differentiated one: **every number is a product fact, and the "2" is a credibility signal, not a weakness.**

### 3.5 Metrics grid — "The metrics that decide if AI recommends you."

Six cells, unchanged structurally. Copy sharpened, all six verified against shipped features:

1. **Share of voice** — How often you surface versus competitors across the prompts your buyers actually ask. Alias-aware, so brand variants count as you.
2. **Citations & sources** — The URLs models reach for when they describe you, and the domains you should own but don't.
3. **Answer position** — Rank inside the answer, not just presence. First recommendation or a passing footnote.
4. **Sentiment** — How models characterise you: category leader, one option among many, or an afterthought.
5. **Prompt coverage** — Where you appear, and the high-intent questions where you're missing entirely.
6. **Competitor gap** — Who owns the answers you should, and what it takes to displace them.

### 3.6 Product boards — "One workspace for answer-engine growth."

Three boards, mapped to the SEE/FIX/PROVE spine:

1. **Visibility overview** *(SEE)* — Presence, share of voice and sentiment across every engine we track, in one scoreboard, sampled twice daily.
2. **Prompt explorer** *(FIX)* — Open any query to see the answer returned, the sources cited, where you rank, and the specific gap to close.
3. **Measured outcomes** *(PROVE)* — Ship a fix, and ClerAEO watches the prompts it touched. Day 28 gives an interim read, day 60 the verdict — in percentage points, or "no change" if it didn't move.

Board 3 is the new one, and it is the most important section on the page. It is the claim no competitor makes.

### 3.7 Testimonials

Kept as designed — three anonymous role-attributed quotes. Rewritten so none asserts a metric we can't back:

1. *"Other tools told us we were invisible. This one told us which four pages to fix first."* — Head of Growth · B2B SaaS
2. *"The breakdown under every score is the reason we trust it. Nothing is a black box."* — Content Lead · Fintech
3. *"The prompt explorer replaced a spreadsheet and about half a day a week."* — SEO Director · Marketplace

> ⚠️ **Pre-launch blocker.** Illustrative until real customers consent. Same gate as the logo wall.

### 3.8 FAQ

1. **What is Answer Engine Optimization?** — AEO is getting your brand accurately described, cited and recommended inside AI-generated answers, the way SEO does for result pages. The unit isn't a ranking, it's a sentence.
2. **Which AI engines do you track?** — ChatGPT and Claude are wired today. Perplexity, Gemini and Copilot are next. We name them explicitly rather than claiming coverage we haven't shipped.
3. **How do you know what a model says about us?** — We ask each model the questions your buyers ask, on a schedule, and read the answers it returns. We report what the model recalls and how it describes you, and we show the underlying answers so you can check our work.
4. **How is this different from SEO?** — SEO ranks pages in a list. AEO shapes the single synthesized answer. Same goal, different surface, different signals — citations and entity consistency matter more than backlinks.
5. **How fast do we see results?** — Day one you see raw answers. Day three you get a scored baseline. Fixes get an interim read at day 28 and a final verdict at day 60.
6. **What if a fix doesn't work?** — Then we say so. Movement under 5 percentage points is reported as no change, not spun as a win.

*(6 questions vs the design's 4 — same accordion, adds the two highest-intent queries.)*

### 3.9 Scan finale + demo

Finale copy holds, with one correction:
- **Eyebrow:** `FREE · NO SIGNUP · ~15 SECONDS` — valid **only** once wired (§6.1)
- **H2:** Run your first scan.
- **Body:** *See how AI answer engines describe and rank your brand right now — before you talk to anyone here.*

Demo section unchanged in structure. Sub-copy: *Tell us about your brand and grab a time. We'll walk your live answer-engine visibility and the fastest path from mentioned to recommended.*

---

## 4. The other pages

### 4.1 `/pricing` — already correct
The design ships **"On request"** across all three tiers (Growth / Scale / Enterprise), a "Why we quote" rationale, and a pricing FAQ. This matches the decision exactly and needs only claims cleanup: **remove email digests, Slack exports, SSO and SOC 2** until they exist.

Strategic note, recorded not acted on: 6–8 of 14 competitors publish real prices, and "on request" forfeits comparison-intent search traffic ("ClerAEO pricing", "X alternative"), which is the highest-converting cluster in the category. The rationale copy on the page is a good mitigation. Worth revisiting after launch.

### 4.2 `/compare` — the biggest SEO asset
The design's comparison page is strong and already carries the right disclaimer (`PRICING & FEATURES FROM PUBLIC SOURCES · VERIFIED JUL 2026`). Corrections required before publishing, because the matrix currently overstates us:

| Row | Design says | Must say |
|---|---|---|
| AI engines tracked (ClerAEO) | "ChatGPT, Perplexity, Gemini, Google AI +" | "ChatGPT, Claude (2 live)" |
| Free instant scan | ✓ for us, — for all four rivals | AthenaHQ, Otterly, Ahrefs and Semrush **all** ship free scans. Change to ✓/✓ and win the row on *depth*, not existence |
| Entry positioning | "Full-stack" | Banned word. Use "Fix + proof" |

Verified competitor pricing for the matrix: Otterly $29/mo · Profound $99/mo · Scrunch $250/mo · AthenaHQ $295/mo (free tier w/ $25 credit) · Rankscale $20/mo · Ahrefs Brand Radar $398/mo. Peec, Evertune, Brandlight, Bluefish and Writesonic publish nothing.

**Split into individual routes** for SEO: `/compare/cleraeo-vs-profound`, `-otterly`, `-peec-ai`, `-scrunch`, with `/compare` as the hub. Four pages, each genuinely differentiated. Do **not** mass-generate more — templated comparison pages where only the proper noun changes are the classic helpful-content-filter casualty.

### 4.3 `/customers` — gate it
The design is honest with itself (`LOGOS TBC`, `ILLUSTRATIVE PLACEHOLDER METRICS · REPLACE WITH VERIFIED CUSTOMER RESULTS`, `Placeholder Name`). Build the page, keep the labels, and **do not link it from the nav until one real case study exists.** A customers page with three placeholder case studies does more damage than no customers page.

### 4.4 `/resources` — the content engine
Design ships a featured article, a 6-post grid, category filters and a newsletter capture ("The Citation Brief"). Structure is right. Two of the six mock posts cite claims our own research flagged as **industry folklore with no primary source** — *"Question-format H2s get cited 2× more"* and the 44% front-loading rule. Do not publish either as fact.

Replace with posts we can source or originate (§5.2). Newsletter capture needs an email path that doesn't exist yet — ship the form disabled or wire it to the existing `/api/waitlist` route.

### 4.5 `/first-scan` — must be rebuilt, not ported
The design is a **convincing fake**: `seedFrom(domain + category)` → LCG PRNG → invented score, engine breakdown, competitor bars, prompt verdicts. Ported as-is it would show every visitor fabricated data about their own brand, on the page we're making the primary CTA.

Rebuild against the real scan pipeline. Keep every pixel of the three-phase UI (idle → scanning → results), the conic-gradient score ring, the verdict tiers and the engine rows — that design is genuinely good. Only the data source changes. Where we have no data for an engine, show "not tracked yet", never a generated number.

---

## 5. SEO architecture

### 5.1 URL map

| Type | Pattern | Intent | Launch |
|---|---|---|---|
| Home | `/` | Brand + category head | 1 |
| Product | `/product/{see,fix,prove}` | Commercial investigation | 3 |
| Pricing | `/pricing` | Commercial | 1 |
| Pillar | `/what-is-aeo`, `/what-is-geo` | Category head terms | 2 |
| Compare | `/compare/cleraeo-vs-{competitor}` | Late-funnel comparison | 4 + hub |
| Alternatives | `/alternatives/{competitor}-alternative` | Switcher research | Month 3 |
| Glossary | `/glossary/{term}` | Definitional | 15–25 |
| Blog | `/blog/{slug}` | JTBD long-tail | 8–12 |
| Free tool | `/scan` | Tool intent | 1 |
| Customers | `/customers` | Proof | built, unlinked |
| Legal | `/privacy`, `/terms` | Required | 2 |

**Highest-ROI cluster is not the head terms.** "Answer engine optimization" and "generative engine optimization" are contested by Wikipedia, HubSpot, Search Engine Land, Adobe and Jasper — unwinnable in month 1. The money is in **Cluster B**: *"why isn't my brand in AI overviews"*, *"how to get cited by Perplexity"*, *"how to rank in ChatGPT answers"*. Low competition individually, high aggregate, and high buying intent — the searcher has already diagnosed their own problem.

**The glossary is unclaimed territory.** None of the 13 competitors runs a real public glossary. It is cheap to produce, ideal LLM-citation bait (short, structured, unambiguous), and doubles as internal-linking scaffolding.

**Do not chase "AI visibility checker."** Ahrefs, Semrush, HubSpot, SE Ranking and Otterly all have live free checkers. We cannot out-authority them on the head term.

### 5.2 Launch content — 12 posts, all sourceable

Each must answer its question in the first 40–80 words, before elaboration. That single structural rule is what makes a passage extractable by an answer engine.

1. Why your brand doesn't appear in ChatGPT answers (and how to diagnose it)
2. How to get cited by Perplexity: what the retrieval layer actually rewards
3. AEO vs GEO vs SEO — one job each, and where they overlap
4. Entity consistency: the boring fix that moves AI visibility most
5. What "share of voice" means when there's only one answer
6. How answer engines choose sources — what the research actually shows
7. llms.txt: what it does, what it doesn't, and whether to bother
8. Should you allow GPTBot? The block-training / allow-search split
9. Reading an AI answer like an analyst: position, framing, hedging
10. Why a visibility score without attribution is a vanity metric
11. The 60-day loop: shipping a fix and proving it moved
12. What we get wrong: a methodology note on model-recalled citations

Posts 10–12 are the differentiated ones — nobody else can write them, and #12 (publishing our own limitations) is exactly the trust move that fits the voice.

**Sourced claims available to us** (verified, with citations):
- GEO content optimization lifts visibility in generative engines by **up to 40%** — [arXiv:2311.09735](https://arxiv.org/abs/2311.09735), Princeton/Georgia Tech/IIT Delhi/AI2, KDD 2024
- ChatGPT cites ~**50%** of retrieved URLs; Search-sourced content is cited **88.5%** of the time vs Reddit **1.9%** — Ahrefs, 1.4M prompts
- Natural-language URL slugs cited **89.8%** vs **81.1%** for non-natural — same study
- llms.txt sits at ~5–10% adoption with **no measured citation lift** — OrganiKPI

**Do not repeat** the widely-circulated "question headings get 2× citations", "consistent heading levels = 40% more citations", or "FAQPage schema = +30% citations" — no primary source exists for any of them. Publishing an unsourced stat that an answer engine then cites, and that later gets disproven, is worse than publishing none.

### 5.3 Technical

- `metadataBase` in root layout — without it, relative OG and canonical URLs silently break in production.
- `generateMetadata` + explicit `alternates.canonical` on every dynamic route. Compare pages especially: pick one direction (`cleraeo-vs-x`) and canonical the reverse.
- `app/sitemap.ts` and `app/robots.ts`.
- **Bot policy: allow the retrieval bots.** `OAI-SearchBot`, `ChatGPT-User`, `ClaudeBot`, `Claude-SearchBot`, `PerplexityBot` → allow. Pure training crawlers (`CCBot`, `Bytespider`) → optional block. We sell AI visibility; blocking the bots that could cite us would be self-defeating.
- **Schema:** `Organization` + `WebSite` sitewide · `Article` on posts · `FAQPage` on Q&A · `SoftwareApplication` on product/pricing · `BreadcrumbList` · **`DefinedTerm`/`DefinedTermSet`** on glossary — semantically exact and almost nobody uses it.
- **JSON-LD under our CSP:** `default-src 'self'` with no external scripts means inline `<script type="application/ld+json">` needs a nonce. Nonce forces dynamic rendering, which costs static caching on exactly the pages we want static. **Put JSON-LD behind one typed helper component** so the mechanism can be swapped without touching every page.
- **Core Web Vitals — the 90k-particle hero is a real risk.** Shader compilation and geometry upload are main-thread work: they threaten LCP if the canvas is the largest above-fold element, and INP during the load window. Mitigations, all planned into the build: the H1 is server-rendered plain text so it (not the canvas) is the LCP element; three.js loads via `next/dynamic` `{ssr:false}` after first paint; particle count already degrades to 45k on ≤4 cores and 20k under `prefers-reduced-motion`; add a static-image fallback below 900px. **Full page copy must be server-rendered — AI crawlers don't execute WebGL.**

---

## 6. Build sequence

### 6.1 Blockers before anything goes public
1. **Wire `/scan` to the real pipeline.** Non-negotiable — this is the primary CTA and currently fabricates data.
2. **Fix every engine claim** to ChatGPT + Claude.
3. **Strip the four unsupportable stats**; ship the four derived ones.
4. **Write `/privacy` and `/terms`** — the repo has no legal layer at all.
5. **Decide the logo wall** — real names with consent, or hide.

### 6.2 Then
6. Home, Pricing, Compare hub + 4 routes, Resources shell, Customers (unlinked)
7. `robots.ts`, `sitemap.ts`, schema helper, metadataBase, OG images
8. 15–25 glossary entries, 12 posts
9. Promote `/preview/*` → `/`, retire Coming Soon

---

## 7. Open items for you

| # | Item | Needs |
|---|---|---|
| 1 | Legal entity name, registered address, support email | Only you have this |
| 2 | Real customer names + written consent, or confirm the wall stays placeholder to launch | Your call |
| 3 | Calendly link `calendly.com/cleraeo/demo` — is it live? | Verify |
| 4 | Canonical domain (assuming `cleraeo.com`) | Confirm |
| 5 | Hold the site until Perplexity + Gemini ship, or launch honest at two engines? | Your call — plan assumes launch at two |
| 6 | Newsletter "Citation Brief" needs an email path that doesn't exist | Build or disable |
