# Glossary expansions: 6 terms (copy for Codex)

Prepared by Claude 2026-10-06 for founder approval, following 05-glossary-plan.md. Nothing is live until approved.

## How Codex should wire this

Each term lives in `src/homepage/content/glossary.js` with `short`, `definition`, `body[]`, `related[]`.
- Replace `short`, `definition` and `body` with the copy below. `body` is an array of paragraphs; headings marked
  `###` become `{ t: "h3" }` blocks if the glossary renderer supports blocks, otherwise render them as bold lead-ins.
- New fields: `example` (one worked example) and `faq` (one Q and A). Render the FAQ visibly, then add FAQPage
  JSON-LD for it (only because it is visible on the page).
- Replace `related` with the list given. Every related slug already exists.
- Keep existing facts that are sourced (the Ahrefs citation study on citation-share is kept as is).

Rules applied: first sentence is a plain definition; worked examples use made-up round numbers and say so; "How
ClerAEO measures it" states only what the Methodology page states; no em dashes; one [CONFIRM].

---

## 1. citation-share

**short:** The share of the sources cited in AI answers that point to your own website.

**definition:** Citation share is the percentage of all sources cited across a set of AI answers that link to your
own domain. It shows whether AI engines use your pages as source material, which is different from simply naming
your brand.

**body:**

### How to calculate it
Take a fixed set of buyer questions, collect each engine's answers, and list every source each answer cites.
Citation share = citations pointing to your domain ÷ all citations in the set × 100. Count per engine, because each
engine cites differently, and only count answers that actually show sources.

### Citation share vs mention rate
Mention rate asks "did the answer name us?". Citation share asks "did the answer use our pages to say it?". A
brand can be named often while the engine cites review sites, marketplaces or press coverage instead of the brand's
own site. High mention rate with low citation share usually means your own pages are hard to retrieve, out of date,
or missing the facts the engine needed.

[keep existing paragraph 1: the Ahrefs study of 1.4 million ChatGPT prompts]

### How to raise it
Publish the pages buyers' questions actually need (comparisons, specs, pricing model, policies), keep them current
with visible dates, put the key fact in the first lines under a clear heading, and make sure AI search crawlers can
fetch them. Citation share moves slowly; track it monthly, not daily.

### How ClerAEO measures it
ClerAEO stores every answer with the sources the engine relied on, so you can see which pages each engine cited for
each question and how often your own domain is among them.

**example:** Across 40 answers, an engine cites 120 sources. 18 of them are pages on your site. Your citation share
for that engine is 18 ÷ 120 = 15%. (Illustrative numbers.)

**faq:**
- Q: Is citation share the same as share of voice?
- A: No. Share of voice compares how often your brand is named against competitors. Citation share measures how
  often your own pages are used as sources. They often move independently.

**related:** brand-mention-rate, share-of-voice-ai-search, model-recalled-citation, retrieval

---

## 2. schema-markup-for-ai

**short:** Structured data on a page that states facts about a business, product or article in a form machines
read without guessing.

**definition:** Schema markup for AI is structured data, usually schema.org vocabulary written as JSON-LD, that
states facts about a page explicitly (who the company is, what a product costs, who wrote an article) so AI systems
do not have to infer them from prose. It reduces misreading; it does not guarantee a mention or a citation.

**body:**

### Which types matter most
- **Organization:** legal and brand name, logo, website, and `sameAs` links to your official profiles. This is the
  backbone of a consistent brand identity.
- **Product with Offer:** name, brand, price, currency, availability. Add ratings only if they are real, on-page
  reviews.
- **Article:** headline, author, publish and update dates. Dates and authorship are trust signals.
- **BreadcrumbList:** where the page sits on the site.
- **FAQPage:** only for questions and answers that are visible on the page. Never mark up hidden text.

### Example (Organization)
```json
{
  "@context": "https://schema.org",
  "@type": "Organization",
  "name": "Example Skincare",
  "url": "https://www.example.com",
  "logo": "https://www.example.com/logo.png",
  "sameAs": [
    "https://www.linkedin.com/company/example-skincare",
    "https://www.instagram.com/exampleskincare"
  ]
}
```

### What schema does not do
No published controlled study shows that a particular schema type reliably increases AI citations, so treat claims
of fixed percentage lifts with care. Schema cannot fix a page an engine cannot fetch, facts that contradict the rest
of the web, or content that does not answer the question. Markup that disagrees with what the page shows can hurt
trust.

### How ClerAEO measures it
The free scan checks whether a site publishes structured data that engines can read, as part of its AI-readiness
checks.

**example:** A product page says "₹649" in the text but has no Offer markup. An engine reading it may miss the price
or pick up a stale one from a marketplace. Adding Offer markup with `"price": "649"` and `"priceCurrency": "INR"`
states it once, clearly. (Illustrative.)

**faq:**
- Q: Do I need schema markup to appear in ChatGPT answers?
- A: No. Many brands appear without it. Schema helps engines read your facts correctly once they find your page; it
  does not make the page findable on its own.

**related:** entity-consistency, ai-crawler, retrieval, llms-txt

---

## 3. ai-crawler

**short:** A bot that fetches web pages for an AI company, either to train models or to answer a live question.

**definition:** An AI crawler is an automated bot run by an AI company that fetches web pages, either to collect
training data or to retrieve pages while answering a user's question. Most companies run separate bots for these
jobs, and each can be allowed or blocked on its own in robots.txt.

**body:**

### The main crawlers
| Company | Training | Search / live answers |
|---|---|---|
| OpenAI | GPTBot | OAI-SearchBot (search index), ChatGPT-User (fetches when a user's chat needs a page) |
| Anthropic | ClaudeBot | Claude-SearchBot, Claude-User |
| Perplexity | (not used for training, per Perplexity) | PerplexityBot (index), Perplexity-User (on request) |
| Google | Google-Extended (a robots.txt control, not a separate bot: it tells Google whether content crawled by Googlebot may be used for Gemini training) | Googlebot (AI Overviews and AI Mode use Google Search's index) |

Names and behaviour change; check each company's crawler documentation before you edit robots.txt.

### Training vs search
Blocking a training crawler keeps your pages out of future model training. Blocking a search crawler removes your
pages from that engine's live answers, which usually costs visibility. Many brands therefore block or allow
training by preference but keep search crawlers allowed.

### Example robots.txt
```
# Allow AI search and live-answer crawlers
User-agent: OAI-SearchBot
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Claude-SearchBot
Allow: /

# Opt out of training (optional, your choice)
User-agent: GPTBot
Disallow: /

User-agent: Google-Extended
Disallow: /
```

### How ClerAEO measures it
The free scan checks crawler access as one of its AI-readiness checks, so you can see whether AI crawlers can reach
your site.

**example:** A brand blocks all bots except Googlebot to stop scraping. Its pages are now invisible to
OAI-SearchBot and PerplexityBot, so ChatGPT search and Perplexity cite marketplaces and reviews instead of the
brand's own pages. (Illustrative.)

**faq:**
- Q: If I block GPTBot, will ChatGPT stop mentioning my brand?
- A: Not by itself. GPTBot is OpenAI's training crawler. ChatGPT's live search uses OAI-SearchBot and ChatGPT-User,
  which are controlled separately.

**related:** llms-txt, retrieval, rag, schema-markup-for-ai

---

## 4. brand-mention-rate

**short:** How often AI answers name your brand across a fixed set of buyer questions.

**definition:** Brand mention rate is the percentage of AI answers, across a defined set of buyer questions, that
name your brand anywhere in the response. It is the base measure of AI visibility: whether you appear at all,
before position, wording or sources are considered.

**body:**

### How it is measured fairly
The questions should be the ones buyers ask, mostly without your brand name in them ("best sunscreen for oily skin
in India"), because naming the brand in the question makes engines far more likely to mention it. Each question is
asked on each engine, the answers are stored, and each answer is marked mentioned or not mentioned. Mention rate =
answers that name you ÷ answers analysed × 100.

### Why one check is not enough
AI answers vary between runs of the same question. A single check is a sample; repeated checks over time give a
rate you can trust and compare.

### What it does not tell you
Being named is not the same as being recommended. Read mention rate together with position (how early you appear),
share of voice (how you compare with competitors) and the sources behind the answer.

### How ClerAEO measures it
ClerAEO asks your buyer questions without your brand in them, stores every answer, measures across up to seven
engines depending on your plan, reports each engine separately, and refreshes the questions on a schedule. See the
Methodology page.

**example:** 50 buyer questions on one engine, asked on 3 days, give 150 answers. Your brand is named in 33. Your
mention rate on that engine is 33 ÷ 150 = 22%. (Illustrative numbers.)

**faq:**
- Q: What is a good brand mention rate?
- A: There is no universal benchmark. It depends on the category, the questions chosen and the engine. Compare
  yourself with the competitors measured on the same questions, and watch the trend.

**related:** share-of-voice-ai-search, answer-position, citation-share, visibility-score

---

## 5. visibility-score

**short:** A single number that summarises how visible a brand is in AI answers. How it is calculated varies by
tool.

**definition:** A visibility score is a single number meant to summarise a brand's presence in AI answers. Some
tools blend several measures (mentions, position, citations, sentiment) into one index; others build it from one
clear measure such as mention rate. Because formulas differ, scores from different tools are not comparable.

**body:**

### Why blended scores can mislead
A blended score hides which ingredient moved. If it drops, you cannot tell whether you are mentioned less, placed
lower, or cited less, and each needs a different fix. Weights are a choice made by the tool, so the same brand can
score very differently in two tools, and a small move may be noise rather than change.

### Questions to ask any tool about its score
1. What exactly goes into it, and with what weights?
2. Can I see the underlying answers behind the number?
3. How many answers does each period use, and how much does the score move by chance alone?
4. Is the brand ever named inside the questions?

### How ClerAEO measures it
ClerAEO's headline visibility figure is built from mention rate on neutral buyer questions, with share of voice and
position shown beside it rather than blended in, and every number traceable to the stored answers. [CONFIRM: wording
matches the live dashboard headline]

**example:** Tool A weights position heavily; Tool B counts mentions only. The same brand, named often but late in
answers, scores 38 in Tool A and 61 in Tool B. Neither is wrong; they measure different things. (Illustrative.)

**faq:**
- Q: Can I compare my visibility score across two tools?
- A: No. Compare the underlying measures instead, such as mention rate on the same questions and engines.

**related:** brand-mention-rate, share-of-voice-ai-search, answer-position

Also link: the article "Why an AI Visibility Score Can Be a Vanity Metric" and the Methodology page (hub for this
cluster, per 11-consolidation-decision.md).

---

## 6. entity-consistency

**short:** Whether the facts about your brand match everywhere AI engines look.

**definition:** Entity consistency is how closely your brand's name, category, products, location and other core
facts agree across every place AI engines read about you. When sources disagree, engines describe you differently
depending on the question or engine, or pick the wrong version.

**body:**

### Where the facts must match (checklist)
- Your own site: homepage, About page, product pages, footer, Organization schema.
- Google Business Profile, if you have one.
- LinkedIn, Instagram, X and other official profiles (bios and links).
- Marketplaces and retailer listings (for Indian D2C: Amazon, Flipkart, Nykaa and others you sell on).
- Business databases and directories (Crunchbase, startup and industry directories).
- Wikipedia and Wikidata, only if an entry already exists. Do not create one for promotion.
- Press boilerplate and media kit.
- Review sites and comparison articles that describe you.

### What to keep identical
Brand name spelling, one-line description, category, founding year, headquarters city, product range, price
positioning, and official website and social URLs.

### How to fix inconsistency
Fix your own pages first, then the profiles you control, then ask third parties to correct outdated facts. Use the
same one-line description everywhere. Add `sameAs` links in Organization schema so engines can connect your
profiles to one entity.

### How ClerAEO measures it
ClerAEO stores what each engine says about your brand and which sources it used, so you can see where engines
describe you differently and which pages they relied on.

**example:** Your site says "clean skincare for oily skin", your Amazon listing says "Ayurvedic beauty brand", and an
old press article says you sell haircare. One engine calls you Ayurvedic, another calls you a haircare brand.
Aligning the three descriptions removes the conflict. (Illustrative.)

**faq:**
- Q: How long does it take for AI engines to pick up corrected facts?
- A: It varies. Engines that search the web live can reflect changes once they recrawl the page; facts learned
  during model training change only when the model is updated.

**related:** schema-markup-for-ai, answer-engine, hallucination, citation-share

Also link the article "Entity Consistency: The Boring AI Visibility Fix" (it currently ranks near position 11 for
this term).
