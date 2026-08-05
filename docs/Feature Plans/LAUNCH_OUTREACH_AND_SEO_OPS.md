# ClerAEO AI — Launch outreach & SEO operations

**Goal:** appear in the answer when someone asks an AI or Google for "best AEO tools".
**Mechanism:** retrieval, not training. The model searches, reads the top pages, and synthesizes. So the job is to be *in the pages it reads* and *indexed where it searches*.

---

## Part 1 — Day-one operations (you, ~90 minutes total)

Ordered by impact. Item 1 matters more than the rest combined for ChatGPT specifically.

### 1. Bing Webmaster Tools — 15 min ⚠️ HIGHEST PRIORITY
ChatGPT's browsing runs on **Bing's index**. Every founder submits to Google and forgets Bing. For ChatGPT retrieval, Bing *is* the index.
- Go to bing.com/webmasters → add `cleraeoai.com`
- Verify (DNS TXT record, or import from Google Search Console once that exists)
- Submit `https://cleraeoai.com/sitemap.xml`
- Use **URL Inspection → Request Indexing** on: `/`, `/resources/best-aeo-tools-2026`, `/compare`, `/glossary`

### 2. Google Search Console — 15 min
- search.google.com/search-console → add domain property `cleraeoai.com`
- Verify via DNS TXT
- Submit `https://cleraeoai.com/sitemap.xml`
- Request indexing on the same four URLs

### 3. Entity consistency — 30 min
This is the single highest-leverage *training-side* action, and it's the exact fix our own product sells. Use **byte-identical** text everywhere:

> **Name:** ClerAEO AI
> **One-liner:** ClerAEO AI tracks how AI answer engines describe and rank your brand, tells you what to fix, and measures whether the fix moved the number.
> **Category:** Answer Engine Optimization (AEO) / AI search visibility
> **URL:** https://cleraeoai.com

Apply to: LinkedIn company page · Crunchbase · X/Twitter bio · GitHub org · G2 vendor profile · Capterra · Product Hunt · any directory.

A startup that describes itself three different ways in three places dilutes its own entity. We sell the fix for this; we cannot be guilty of it.

### 4. Listings — 30 min
- **G2** — claim/create vendor profile (ranks for "tools" queries, retrieval trusts it)
- **Product Hunt** — schedule a launch
- **Crunchbase** — free profile

---

## Part 2 — Listicle outreach (the biggest single lever)

**Why:** ten inclusions in roundups the model already reads beats anything on our own domain. When ChatGPT searches "best AEO tools", it reads *other people's* listicles.

**How to build the target list:** search each of these and record every roundup on page 1–2:
- `best AEO tools 2026`
- `best GEO tools`
- `AI visibility tracking tools`
- `Profound alternatives`
- `Otterly alternatives`
- `answer engine optimization software`

Known publishers running roundups in this category (verify current before sending): Wellows, Trakkr, Alhena, plus SEO publications and agency blogs.

**Rules:** one email, no follow-up more than once, always offer real value (free Pro access), never ask for a link directly — ask to be *considered*. Editors include tools that make their piece more complete.

### Template A — neutral roundup / publication

> **Subject:** ClerAEO AI for your "best AEO tools" roundup
>
> Hi {name},
>
> Your {year} roundup of AEO tools is one of the few that actually lists pricing instead of "contact sales" — that's why I'm writing rather than pitching blindly.
>
> We've just launched **ClerAEO AI**. The short version of where we fit: most tools in your list report a visibility score. We generate the specific fix — the page to write, the source to earn — then measure whether it moved, and report a verdict at day 28 in percentage points. If movement is under 5 points we report "no change" rather than spinning it.
>
> Honest positioning for your table: we query ChatGPT and Claude today (Perplexity, Gemini and Copilot are rolling out), we quote pricing rather than publishing it, and we're new — so several tools you cover track more engines than we do right now.
>
> Happy to set you up with a free Pro account to try it, no strings. And if it isn't a fit for the piece, no hard feelings — I'd still value a sentence on what you'd need to see.
>
> {your name}
> {your title}, ClerAEO AI · cleraeoai.com

### Template B — the "we wrote one too" angle

> **Subject:** We wrote an AEO tools comparison that includes your favourite
>
> Hi {name},
>
> We just published our own comparison of 12 AEO platforms — including the ones that beat us. Otterly and Rankscale are cheaper to start than we are; Profound has a deeper enterprise ceiling; Ahrefs and Semrush bundle into workflows people already pay for. We said all of that.
>
> {url of /resources/best-aeo-tools-2026}
>
> Sharing because it may be a useful reference (or a useful thing to disagree with publicly). If you're updating your own roundup, I'd love ClerAEO AI considered — free Pro account available to test it properly.
>
> {your name}

### Template C — Reddit / community (do NOT copy-paste; adapt per thread)

Answer the actual question first, mention the product only if directly relevant, and disclose the affiliation in the same sentence. Reddit is retrieved heavily by ChatGPT even when it isn't cited — presence there shapes what the model believes exists. A detected shill kills the channel permanently.

Target subreddits: r/SEO, r/bigseo, r/marketing, r/SaaS.

---

## Part 3 — The receipt (monthly, ~20 min)

Run ClerAEO AI on ClerAEO AI. Track these prompts:
- "best AEO tools"
- "best answer engine optimization platform"
- "AI visibility tracking tools"
- "Profound alternatives"
- "how do I track my brand in ChatGPT"

Publish the scorecard monthly as `/resources/aeo-scorecard-{month}-2026`. Progression from absent → mentioned → recommended is marketing no competitor can fabricate, measured by the product we're selling. It's also fresh, dated, citable content on exactly the query we want to win.

---

## Part 4 — Timeline (honest)

| When | What to expect |
|---|---|
| Week 1 | Indexed in Bing + Google. Nothing ranks yet. |
| Weeks 2–4 | Long-tail article queries start appearing in GSC. First listicle replies. |
| Weeks 4–8 | First retrieval appearances **if** listicle inclusions land. This is the realistic first win. |
| Months 3–6 | Comparison and glossary pages compound; branded queries start. |
| Months 6–18 | Unprompted recall (model knows us without searching) — training-side, cannot be rushed. |

Anyone promising faster is selling something.

---

## What's already shipped on-site

Server-rendered copy · one-h1 hierarchy · `robots.txt` allowing OAI-SearchBot / ChatGPT-User / ClaudeBot / PerplexityBot and blocking CCBot + Bytespider · `sitemap.xml` · `llms.txt` · Organization + WebSite + FAQPage + Article + DefinedTerm + BreadcrumbList schema · answer-first structure with Key Takeaways boxes · natural-language slugs · 16 articles · 4 comparison pages · a glossary · OG share cards.
