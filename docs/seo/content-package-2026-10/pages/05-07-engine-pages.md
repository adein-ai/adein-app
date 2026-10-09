# Pages 5 to 7: ChatGPT, Gemini and Perplexity visibility (full first drafts)

Each page carries engine-specific content so the three are not near-duplicates. Statements about how an engine
works link to that company's own documentation (verify each link is live before publishing). Everything else is
labelled as our observation. Shared: Schema WebPage + BreadcrumbList; links to Methodology, India pillar,
/free-scan, the other two engine pages; CTA = 30-minute walkthrough.

---

## Page 5: ChatGPT visibility

- **URL:** `/chatgpt-brand-visibility`
- **Primary search:** ChatGPT brand visibility. Secondary: does ChatGPT mention my brand, track brand in ChatGPT.
- **Title (55):** ChatGPT Brand Visibility: Is Your Brand Named? | ClerAEO
- **Meta (146):** How ChatGPT decides which brands to name in an answer, why results vary, and how to measure your brand's mention rate across real buyer questions.

### H1: Is ChatGPT naming your brand?

Ask ChatGPT "which protein powder is good for beginners in India" and it will usually name a handful of brands.
Each of those names was a choice. This page explains what shapes that choice and how to find out whether your
brand is making the cut.

### Two ways ChatGPT answers

ChatGPT can answer from what its model learned during training, or it can search the web and cite pages. For
shopping and "best X" questions it often searches. That matters because the two paths reward different things:
training rewards how widely and consistently you were described across the web before the model was built;
search rewards what it can find and read today.

### The crawler detail that removes brands by accident

OpenAI uses separate crawlers for separate jobs. GPTBot collects content for training; OAI-SearchBot finds pages
for ChatGPT's search answers ([OpenAI: crawlers](https://platform.openai.com/docs/bots)). A site that blocks
everything from OpenAI to opt out of training can also drop out of ChatGPT's search answers. Check your robots.txt
for both names. Our article on GPTBot covers the trade-off.

### Why your own test is not a measurement

Two things make a single check in your own ChatGPT misleading:
- **Personalisation.** Your account history and location shape answers.
- **Variation.** We observe that the same question asked twice often returns a different set of brands.

### A fair 10-minute check

1. Open a logged-out session.
2. Ask five questions a buyer would ask, **without your brand name** in any of them.
3. Note which brands are named and which sites are cited.
4. Repeat on another day.

If you are missing from most answers, the article "Why ChatGPT doesn't mention your brand" walks through the
six usual causes.

### How ClerAEO measures ChatGPT

ClerAEO runs your buyer questions through ChatGPT on a schedule, never with your brand in the question, keeps
every answer and its sources, and reports your mention rate, share of voice against chosen competitors and
position, alongside up to six other engines.

---

## Page 6: Gemini visibility

- **URL:** `/gemini-brand-visibility`
- **Primary search:** Gemini brand visibility. Secondary: how Gemini recommends brands.
- **Title (55):** Gemini Brand Visibility: How Gemini Names Brands | ClerAEO
- **Meta (142):** Gemini can answer with Google Search behind it. Here is what that means for which brands it names, and how to measure your brand's presence.

### H1: How Gemini decides which brands to name

Gemini sits next to the world's largest search index. When it grounds an answer in Google Search, it pulls
current results into its response and can show the sources ([Google: grounding with Google Search](https://ai.google.dev/gemini-api/docs/google-search)).
For brands, that makes Gemini the assistant where ordinary Google health plausibly matters most.

### What that means in practice (our reading, not Google's statement)

- **Indexing comes first.** Pages Google has not indexed cannot be found by grounding.
- **Clear structured facts help.** Product names, prices, availability and reviews marked up properly are easier to
  match to a question.
- **Your wider Google footprint counts.** Reviews, marketplace listings and articles that rank for your category
  are the material grounding finds.

### Gemini is not the same as Google's AI Overviews

AI Overviews appear inside Google Search results; Gemini is a separate assistant. They draw on related systems
but can name different brands for the same question. ClerAEO measures them as separate engines.

### A fair check

Ask Gemini five neutral buyer questions in your category, note the brands and sources, and compare with Google AI
Overviews for the same questions. Differences between the two are common and worth knowing.

### How ClerAEO measures Gemini

Same method as every engine: neutral buyer questions, answers stored with their sources, mention rate and share of
voice over repeated scans, reported separately from AI Overviews and AI Mode.

---

## Page 7: Perplexity visibility

- **URL:** `/perplexity-brand-visibility`
- **Primary search:** Perplexity brand visibility. Secondary: how Perplexity chooses sources.
- **Title (52):** Perplexity Brand Visibility: Getting Cited | ClerAEO
- **Meta (143):** Perplexity shows its sources for every answer. Here is what that means for brands, and how to measure how often yours is named and cited.

### H1: Perplexity cites its sources. Is one of them about you?

Perplexity shows numbered sources beside its answers. For a brand, that is unusually useful: you can see not only
whether you were named, but which pages earned the mention, yours or someone else's.

### Two different wins

- **Named:** your brand appears in the answer text.
- **Cited:** a page you own, or a page about you, is one of the sources.

They do not always go together. A review site can be cited while your brand is named only through it. Tracking
both tells you whether to work on your own pages or on being covered by others.

### What we observe in cited sources

For product questions we commonly see review sites, comparison articles, marketplace pages, forums and news
among the sources. [DATA BLOCK after Oct 11: source-type breakdown from the dry run, approved figures only.]

### Go deeper

Our article "How to get cited by Perplexity: what the retrieval layer actually rewards" covers the mechanics.

### How ClerAEO measures Perplexity

Neutral buyer questions on a schedule; every answer stored with its citations; mention rate, citation share and
share of voice per engine over time.
