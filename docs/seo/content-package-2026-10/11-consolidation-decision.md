# Consolidation decision (delegated by founder 2026-10-05: "do whatever is best")

## Comparison cluster: 4 pages become 2

| Page | Decision | Why |
|---|---|---|
| `how-to-choose-an-ai-visibility-tool` | **Keep as the primary evaluation page** | Neutral by nature, evaluation intent, 1,541 words, fits the founder's educate-not-attack rule |
| `profound-vs-peec-vs-otterly-alternatives` | **Keep, neutral rewrite** (brief: 02-neutral-comparison-brief.md) | Has existing signals; serves people already comparing those three |
| `best-geo-tools-generative-engine-optimization` | **Merge into best-aeo-tools-2026, 301 to it** | Near-duplicate intent ("best tools in this category"); two pages split signals |
| `best-aeo-tools-2026` | **Keep as the single category page, rewrite neutrally** as "AI visibility tools: categories and how they differ", same URL | Longest (2,639 words) and has a clean slug; becomes the one neutral list |

Codex task: 301 `/resources/best-geo-tools-generative-engine-optimization` to `/resources/best-aeo-tools-2026`;
remove the merged page from the sitemap (backend repo) and update internal links. Claude task: neutral rewrite copy
for best-aeo-tools-2026 (rules: same as the comparison brief: disclosure, sourced facts, same rows for everyone,
no winner).

## "Why ChatGPT doesn't mention my brand"
**No new page.** Upgrade the existing `why-your-brand-doesnt-appear-in-chatgpt-answers` (same URL); Google already
shows it for 9 phrasings of this question. Draft: pages/08-10-articles.md, Article 8.

## Other overlaps
- What is GEO vs AEO vs GEO vs SEO: keep both; GEO article owns the definition, the AEO-vs article owns the
  difference; cross-link, stop repeating definitions.
- Visibility-score cluster: the Methodology page is the hub; the "vanity metric" article and the glossary term link to it.
