# Prompt — ClayHog in-app teardown

Paste everything below the line into a Claude session with browser access, **after** you have
signed in to `app.clayhog.com` yourself. Do not let the agent handle the signup or credentials.

---

You have browser access to a logged-in trial account on **ClayHog** (`app.clayhog.com`), an AI
search visibility / GEO product. I have signed in myself; the session is already authenticated.
Your job is to produce a complete, granular teardown of the product **from the inside**.

## Who I am and why this matters

I am the founder of **ClerAEO** (`cleraeoai.com`), a competing Answer Engine Optimization
product, currently pre-launch and feature-complete. ClayHog is our closest new competitor:
cheap, broad, ~7 months live, bootstrapped, shipping every 2–4 weeks. This is standard
competitive product research on a paid trial I signed up for legitimately.

**ClerAEO in one line, so you can judge relevance:** we track brand visibility inside AI
assistant answers (ChatGPT, Perplexity, Gemini, Claude — daily refresh), turn that into ranked
deterministic recommendations, and then **measure what moved after the user ships a fix**
(7-day window before vs 60 days after, reported as observed movement, never proven causation).
Our loop is *see → recommend → ship → measure*. ClayHog's appears to be *track → analyse →
generate content → publish to CMS*. **The single most important question in this whole exercise
is whether ClayHog has any measurement/attribution step at all.** Nothing on their marketing
site suggests they do. Confirm or refute that from inside the app.

## Starting point — the account is already set up

A brand is **already created**: **Pilgrim** (`discoverpilgrim.com`), an Indian D2C beauty and
personal-care brand. Start at:

**`https://app.clayhog.com/brand/1/dashboard`**

Do not create another brand — skip onboarding-by-doing and go straight to the walkthrough.
(You should still *inspect* the add-brand flow and note whether it costs credits, per Q11 —
just don't complete it.)

**Pilgrim is deliberately well chosen and you should exploit that.** It is almost exactly
ClerAEO's ideal customer: a D2C brand, mid-size, non-US market. So judge the product twice —
once as "what does ClayHog do", and once as **"how well does ClayHog serve a brand like this"**.
Specifically:

- **India / non-US handling.** Is there a region, market or locale setting? Are the AI answers
  it samples US-centric? Does it understand an Indian retail context at all?
- **Competitor detection quality.** Did it auto-detect Pilgrim's real competitors (Mamaearth,
  Minimalist, Plum, Dot & Key, WOW Skin Science, Foxtale)? Or did it produce generic global
  beauty brands? This is a sharp, checkable quality signal — report exactly what it detected.
- **Thin-data behaviour.** Pilgrim likely has low-to-moderate visibility in AI answers. This is
  the honest scenario for most of our ICP. **How does the product behave when the numbers are
  bad or sparse?** Does it demoralise, fabricate, show zeros where it means "no data", or
  motivate with a next action? Screenshot this — it is one of the most useful things you can
  bring back, because our own product principle is "null ≠ zero, never fabricate a number".

## Rules of engagement

- **Read-only wherever possible.** Click into everything, but do not delete the Pilgrim brand
  or its prompts, do not invite users, do not change billing, do not send anything outward, do
  not publish content to any CMS, and do not connect any of my real accounts or domains.
- Adding a few tracked prompts to the existing Pilgrim brand **is** allowed and useful — that
  is the normal trial flow and it's how you'll see the tracking pipeline work end to end.
- Do not attempt to access other tenants' data, guess IDs, or probe for vulnerabilities. If you
  hit something that looks like another customer's data, stop and tell me.
- Do not enter payment details, and do not accept anything that converts the trial to paid.
- Stay within normal human-paced usage. This is a product study, not a scrape.
- If a page or action would cost credits, note the cost and proceed only if the finding is
  worth it — track the credit balance as you go (see §7).

## What I already know from their public site — do NOT re-derive this

Skip the marketing pages. This is established:

- Pricing: **Classic €29** (10,000 credits/mo), **Pro €129** (45,000), **Business €299**
  (100,000). Unlimited team members on all tiers. 7-day trial, no card.
- **Claude is gated to the €299 Business tier.** Classic/Pro get ChatGPT, Gemini, Perplexity,
  Google AI Overviews only.
- Credit-funded, marketed as "no hard caps on brands or prompts", but tracking **pauses** when
  credits run out. Their own SEO copy elsewhere says "€29/mo for 25 prompts" — **this
  contradiction is one of the things I want resolved from inside the app.**
- Claimed features: Prompt Tracking, Competitor Analysis, Brand Visibility Score, Citation
  Tracking, Sentiment Analysis, Content Creator (E-E-A-T + quality scoring + voice search),
  AI Crawler Logs (GPTBot/ClaudeBot/PerplexityBot), Domain Authority (rank/backlinks/organic
  traffic), AI Overview Tracking, Storyblok integration, MCP server, API, CSV export, Topic
  Research with search volume + SERP data, YouTube monitoring, Reddit Overviews, Brandbook,
  Multi-language, Scouts (scheduled runs), Team RBAC.
- Named agents: **Hogbert** (visibility), **Globby** (competitor analysis), **Sparky** (citation
  gaps), plus custom agents.
- Marked "Coming Soon" on their own site: **Reports**, **Real-Time Alerts**, Looker Studio.
- Rebranded from **GeoNudge** on 2026-01-17. Bootstrapped. Co-founder Nikola Milasinovic.

Your value is entirely in what is **only visible inside the app**.

## Method

1. **Screenshot aggressively and save as you go.** The trial is 7 days and access expires —
   write findings to the output file incrementally, never buffer everything to the end.
2. Walk **every** nav item, sub-nav item, tab, filter, dropdown, drawer, modal, empty state,
   loading state, error state and tooltip. Exhaustive means exhaustive.
3. **Capture the network layer.** Use the browser's network inspection to record the API
   surface: base URL, route patterns, methods, request/response shapes, auth mechanism,
   polling vs websocket, pagination style. The Peec teardown captured
   `https://backend.peec.ai/app/...` this way and it was the most valuable section in the doc.
   Do the same here. Record response *shapes*, not bulk data.
4. Distinguish **CONFIRMED** (you saw it) from **ASSUMED** (you inferred it) on every claim.
   Never present an inference as an observation. If you could not test something, say so.
5. Where a number appears, hunt for the **methodology** — tooltip, docs link, "how is this
   calculated". Note explicitly when a score is presented with no explanation.

## The 12 questions I most want answered

Answer these directly and prominently, each marked CONFIRMED or ASSUMED:

1. **Is there any before/after measurement?** Does anything anywhere tell the user "you made
   this change and visibility moved by X"? Or does the product end at recommendation/publish?
2. **Are Hogbert / Globby / Sparky real agents** — reasoning, tool use, adaptive — or a cron
   scheduler with mascot branding? What can a "custom agent" actually be configured to do?
   Show the configuration UI.
3. **Exact credit mechanics.** How many credits does one prompt run cost, per model? What else
   burns credits (content generation, crawler logs, competitor runs, topic research)? Is there
   a cost table in-app? Reconcile "no hard caps" with "25 prompts".
4. **What does the Brand Visibility Score actually measure**, and is the formula disclosed
   anywhere? Mention rate? Share of voice? Position-weighted? Sample size per data point?
5. **Refresh frequency.** How often does tracking actually run on each tier? Is it configurable
   via Scouts? What's the minimum interval? Is it daily, weekly, or credit-dependent?
6. **Citation tracking granularity** — page-level URLs, or just domains? Can you see the exact
   source that influenced a given answer? (Peec's edge over them was claimed to be source-level
   attribution — verify whether ClayHog has closed that gap.)
7. **How do AI Crawler Logs get data in?** JS snippet, log upload, Cloudflare/CDN integration,
   DNS, reverse proxy? How much setup friction? What does the output look like?
8. **Content Creator end-to-end.** Generate one piece. How good is it? What are the actual
   inputs, the pipeline steps, the quality/E-E-A-T scoring rubric? Does publishing genuinely
   work, or is Storyblok the only path? Screenshot the full output.
9. **Onboarding and time-to-first-value.** The brand already exists, so reconstruct the flow
   from what's on screen: how are prompts suggested, were competitors auto-detected and were
   they *right* for an Indian D2C beauty brand, how much manual setup does the product demand
   before showing anything? Re-run or inspect any "add prompts / suggest prompts" flow you can
   reach without creating a new brand. This is the flow I care most about copying.
10. **Recommendations quality.** When it says "here's a gap" — how specific is it? Per-engine
    or generic? Deterministic or LLM-generated prose? Give 3 verbatim examples.
11. **Multi-brand / agency mechanics.** Workspace switching, per-client access, does adding a
    brand cost credits, is there real white-labelling below Enterprise?
12. **What is visibly broken, thin, or fake?** Empty states that never fill, "coming soon"
    tiles, features that are one screen deep, numbers that look placeholder, dead links,
    charts with no data. Be blunt — this is where our wedge is.

## Output

Write a single markdown file to:

`/Users/tejsuniverse/Claude Code/ClerAEO/Codes/theAEO/product-docs/docs/Competitive Intelligence/ClayHog/ClayHog_Competitor_Teardown_<YYYY-MM-DD>.md`

Save screenshots alongside it in `.../ClayHog/screenshots/` and reference them inline.

Match the structure of our existing Peec AI teardown exactly:

```
# ClayHog — Competitor Teardown & Rebuild Plan
## 0. Scope, Method & Caveats          (what you could and couldn't access; tier you were on)
## Executive Summary                    (10-15 bullets, the 12 questions answered up front)

# PART 1 — UI & Navigation / Page-Map
## 1.1 Page / route table               (every route, purpose, what's on it)
## 1.2 Modals / drawers / dropdowns
## 1.3 UI states observed               (empty, loading, error, no-data, quota-exhausted)
## 1.4 Reusable components & design patterns
## 1.5 Navigation map                   (Mermaid)
## 1.6 Confirmed vs Assumptions (UI)

# PART 2 — Features & Workflows
## 2.1 Feature inventory                (table: feature | where | what it does | depth 1-5 | notes)
## 2.2 Core workflow docs               (step-by-step for each major flow)
## 2.3 Workflow flowcharts              (Mermaid)
## 2.4 Edge cases & alternate flows
## 2.5 Confirmed vs Assumptions (Features)

# PART 3 — Integrations & Data Model
## 3.1 Connector / integration table
## 3.2 Observed API surface             (base URL, routes, methods, payload shapes, auth)
## 3.3 Inferred entity-relationship model (Mermaid)
## 3.4 Known vs Inferred (data model)
## 3.5 Open questions

# PART 4 — What ClerAEO Should Do
## 4.1 Where ClayHog is genuinely ahead of us   (be honest, no flattery)
## 4.2 Where we are ahead                        (evidence, not assertion)
## 4.3 Steal list                                (ranked, with build-effort estimate)
## 4.4 Ignore list                               (with the reason it's a trap)
## 4.5 Pricing & packaging implications
## 4.6 Positioning / comparison-page ammunition  (quotable, specific, verifiable)
## 4.7 Verdict on ICP fit                        (how well did it actually serve Pilgrim —
                                                  an Indian D2C brand? where did it fall down?)

# Appendix A — Could we replicate ClayHog's UI/workflows from this doc alone?
# Appendix B — Screenshot index
```

## Tone

Blunt and evidence-led. I do not want reassurance — if ClayHog is better than us at something,
say so plainly and specify how much better. Every recommendation in Part 4 must trace to
something you actually observed, with a screenshot reference. If you didn't see it, don't
claim it.

Start by taking stock of the logged-in state and telling me what tier and what access I have,
then work through it. Report progress as you go.
