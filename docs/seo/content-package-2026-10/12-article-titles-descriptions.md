# Article title tags and meta descriptions (copy list for Codex)

Prepared by Claude 2026-10-06 for founder approval. Fixes audit finding 7 (titles over 60 characters, descriptions
over 160). Nothing is live until the founder approves and Codex wires it.

## How Codex should wire this

- Today the title tag is built as `${post.title}` plus an em-dash ClerAEO suffix (prerender) and the H1 also uses `post.title`. That makes
  every title tag 10 characters longer and puts an em dash in it.
- **Add a `seoTitle` field** to each post and render it verbatim in `<title>`, `og:title` and `twitter:title`, with
  no automatic suffix. Keep `post.title` as the on-page H1, so the article headings people read do not change.
- **Add a `metaDescription` field** and use it for `<meta name="description">`, `og:description` and
  `twitter:description`. Fall back to `excerpt` when it is empty. Keep `excerpt` for cards on /resources.
- Glossary and other pages: change the em-dash ClerAEO and ClerAEO Glossary suffixes to ` | ClerAEO` (no em dash),
  same as the homepage and pricing titles.
- Limits used here: title tag 60 characters or fewer, description 160 or fewer. Counts below are exact.

## Copy

`same` = keep the current excerpt as the description (already within limit).

| Slug | New title tag | Chars (was) | Meta description | Chars (was) |
|---|---|---|---|---|
| what-is-geo-generative-engine-optimization | What Is GEO? Generative Engine Optimization \| ClerAEO | 53 (74) | GEO is how brands get named when buyers ask AI instead of searching. A plain-language primer: what it is, how it differs from SEO, and what engines reward. | 155 (180) |
| why-your-brand-doesnt-appear-in-chatgpt-answers | Why ChatGPT Doesn't Mention Your Brand (and How to Check) | 57 (83) | Six reasons ChatGPT leaves a brand out of its recommendations, how to test which one applies to you, and what to fix first. No guesswork, no promises. | 150 (140) |
| how-to-get-cited-by-perplexity-what-the-retrieval-layer-rewards | How to Get Cited by Perplexity \| ClerAEO | 40 (83) | Perplexity searches the web before it answers. What its retrieval layer appears to reward, and the page-level changes that make a source easier to cite. | 152 (139) |
| aeo-vs-geo-vs-seo-one-job-each | AEO vs GEO vs SEO: One Job Each \| ClerAEO | 41 (66) | Three acronyms, three jobs: SEO earns retrieval, GEO earns citation, AEO shapes how the answer describes you. Where the work overlaps, and where it doesn't. | 156 (162) |
| entity-consistency-the-boring-fix-that-moves-ai-visibility-most | Entity Consistency: The Boring AI Visibility Fix | 48 (74) | same | 156 |
| what-share-of-voice-means-when-there-is-only-one-answer | Share of Voice in AI Answers, Explained \| ClerAEO | 49 (66) | When an AI gives one answer instead of ten links, share of voice changes meaning. How to measure it against your competitors, and how to read it. | 145 (163) |
| how-answer-engines-choose-sources-what-the-research-shows | How Answer Engines Choose Sources: The Research | 47 (78) | What published studies show about how ChatGPT, Perplexity and Google's AI results pick the sources they cite, and what that means for your pages. | 145 (162) |
| llms-txt-what-it-does-what-it-doesnt-and-whether-to-bother | llms.txt: What It Does and Whether to Bother | 44 (72) | same | 154 |
| should-you-allow-gptbot-the-block-training-allow-search-split | Should You Allow GPTBot? Training vs Search Bots | 48 (74) | same | 160 |
| reading-an-ai-answer-like-an-analyst-position-framing-hedging | How to Read an AI Answer: Position, Framing, Hedging | 52 (74) | same | 146 |
| why-a-visibility-score-without-attribution-is-a-vanity-metric | Why an AI Visibility Score Can Be a Vanity Metric | 49 (71) | same | 156 |
| the-28-day-loop-shipping-a-fix-and-proving-it-moved | The 28-Day Loop: Ship a Fix, Measure the Change | 47 (62) | same | 152 |
| what-we-get-wrong-a-methodology-note-on-model-recalled-citations | What We Get Wrong: Model-Recalled Citations | 43 (75) | Some citations in AI answers come from the model's memory, not a live search. Why that matters, where our measurement can be wrong, and how we handle it. | 153 (175) |
| how-to-choose-an-ai-visibility-tool | How to Choose an AI Visibility Tool: 8-Point Checklist | 54 (78) | same | 157 |
| best-aeo-tools-2026 | AI Visibility Tools: Categories and How They Differ | 51 (46) | A neutral guide to AI visibility tools: the main categories, what each answers, and published pricing checked October 2026. Written by a vendor, disclosed. | 155 (162) |
| profound-vs-peec-vs-otterly-alternatives | Profound, Peec AI and Otterly: How Three AI Trackers Differ | 59 (85) | How Profound, Peec AI and Otterly differ on engines, pricing model and trial, from each vendor's public pages, checked October 2026. No winner picked. | 150 (167) |

Notes:
- `best-geo-tools-generative-engine-optimization` is left out: it is being merged into `best-aeo-tools-2026` with a 301
  (11-consolidation-decision.md).
- `why-your-brand...` uses the Article 8 title and meta already drafted in pages/08-10-articles.md.
- `best-aeo-tools-2026` and `profound-vs-peec...` titles and descriptions go live together with their rewrites
  (pages/11-neutral-rewrites.md), not before: the new descriptions mention the October check.
- The H1s stay as they are. If the founder also wants shorter H1s, say so and I will supply them.
