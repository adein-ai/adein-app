# ChatGPT collection: API vs Bright Data collector, differences a founder is likely to miss (2026-09-06)

Evidence: the one good collector record (`2026-09-06-brightdata-check/bd-variants-results.json`, key IN_upper) and its no-country twin; the API benchmark in `2026-09-06-full/`; `VENDORS-collection.md`; Bright Data docs and license; Peec docs; a Profound blog post. OpenAI help and terms pages returned 403 to the fetcher, so OpenAI-side claims not visible in the record are marked UNVERIFIED and sourced to third-party coverage.

## Facts from the record itself

- `model` is null in both real records. The logged-out UI has no model picker and the 720 KB `answer_html` contains no model slug. The collector cannot say which model answered. The API returned `gpt-5.4-mini-2026-03-17` on all 90 answers.
- `web_search_triggered: true` means Bright Data's browser clicked the Web Search button (docs). That is forced search, not model-chosen search. The API path is model-chosen (88 percent). The two grounded flags do not mean the same thing.
- `country: "IN"` produced a shopping panel (4 product cards with INR prices, ratings, review counts, merchant strings such as "Purplle.com + others"). The no-country twin had no shopping panel, 2 citations instead of 4, and a 7-row table instead of a 4-item list. Same prompt, one minute apart.
- The free-text `geolocation` field returns no answer. Only `country` works, uppercase only.
- Page served with `lang="en-US"`, locale en-US, unauthenticated mobile-web shell. Language and device defaults are not controllable.
- The HTML loads OpenAI's Sentinel anti-automation SDK and Turnstile. The collector drives exactly the surface OpenAI defends.
- Citation tags differ: collector URLs carry `utm_source=chatgpt.com`; API citations carry `utm_source=openai` (0 of 90 API answers contain chatgpt.com). Two referral tags for the same "ChatGPT". Strip both before matching.
- Citation ecosystems differ. For P01 the API cited brand product pages (reequil.com, beminimalist.co, uvdoux.com, fixderma.com, PubMed). The collector cited a Nykaa blog, oilyskinfix.in, top10reviewlist.com, an Apollo Pharmacy blog. "Who gets cited" will look different between paths.
- Three overlapping citation lists in a collector record: `citations` (4), `search_sources` (6, with rank and date), `links_attached` (12, each URL twice). `answer_position` is never populated.
- `recommendations`, `references`, `response_raw`, `web_search_query`, `business_locations`, `map`, `ads.carousel_cards` all null in this record. The ad field exists, so sponsored cards are expected on this surface.
- Storage: 763 KB raw per collector record with `answer_html` (147 KB gzip), 36 KB without. API record about 5 KB.

## Differences table

| Dimension | API | Collector | Why it matters | Severity |
|---|---|---|---|---|
| Model identity | Pinned, returned per call | Unknown, null in record. Third-party reports: logged-out users get the smallest current model with a mini fallback under load (UNVERIFIED) | A silent model swap changes every score with no signal in the data | High |
| Fidelity | API model, no consumer UI | Closest to an anonymous Indian visitor; not a logged-in Free, Go or Plus user (memory, ads, other models) | Both are proxies; say so on the methodology page | High |
| Search trigger | Model decides | Button forced on | Grounded rate not comparable; collector cannot measure organic search rate | Medium |
| Shopping cards | None | Present with country IN, absent without | A brand can win a card without being in prose, or appear only as a merchant | High |
| Ads | None | Field exists, null here. Reports: ads only for logged-in Free/Go, India rollout announced Aug 2026 (UNVERIFIED) | Sponsored cards must never count as organic | Medium |
| Answer shape and rank | Prose lists | Numbered list plus quick-choice table plus cards (IN); a table (no country) | Rank needs a definition per surface; Peec uses mention order over all detected brands | High |
| Run-to-run variance | Brand-set agreement about 0.54 | Unknown; 3 vs 7 brands with only the country flag changed | Adds a parameter-sensitivity axis | High |
| Citation identity | utm_source=openai, brand pages | utm_source=chatgpt.com, retailer blogs and review sites | Citation share and "sources to target" diverge; the tag also tells customers which GA4 referrer to watch | High |
| Citation counting | One list | Three lists, `links_attached` double-counts | Canonical list = `citations` deduplicated on URL without query string | Medium |
| Localisation | `user_location` on the web_search tool (documented, unused so far) | `country` only; locale forced en-US | City-level or Hinglish promises cannot be kept on the collector | Medium |
| Personalisation | None | None per session; possible anonymous device identifier (UNVERIFIED) | Log job ids, check for cross-prompt leakage in the pilot | Low |
| Latency | 8 s | About 2 minutes per job, sync cap 20 inputs | Free onboarding first scan cannot run on the collector synchronously | High |
| Failure modes | HTTP 429, recoverable | Anti-bot, UI change breaking the parser, silent null fields, input-error billing | Collector fails silently more often than loudly; schema-check every record | High |
| Evidence and storage | 5 KB | 763 KB with HTML, 36 KB without | Storage cost and retention decision | Medium |
| Terms exposure | OpenAI API terms | OpenAI Terms of Use prohibit programmatic extraction except via the API (UNVERIFIED verbatim); Bright Data license: client solely responsible, Israeli law, indemnity, Bright Data may retain and reuse data | Contractual risk sits with ClerAEO. Peec and Profound carry the same risk, which is a comfort, not a defence | High |
| Data residency | OpenAI US, Supabase | Indian residential exit IP, control plane Israel/EU/US, snapshots kept 30 days and reusable by vendor | Customer prompts visible to a third party; disclose in privacy policy | Medium |
| India law | None specific | DPDP 2023 exempts public data; MeitY has argued scrapers still owe obligations (secondary sources) | Low direct exposure; the exposure is contractual | Low |
| Vendor concentration | Commodity API | Bright Data only; Apify official actor has no country input; Grok already blocked on Bright Data June 2026 | One vendor outage or KYC gate stops ChatGPT collection | High |
| Cost | $0.036 per answer with analysis | $0.0015 per record after 5,000 free per month | 24x cheaper; the reason to do it | Medium |
| Change detection | Model id per response | Only `data-build="prod-..."` inside the HTML | Without a canary the series breaks unnoticed | High |

## Risks and mitigations

1. Silent model or routing change. Store `data-build` from the HTML and treat a change as a version boundary; daily canary of 5 fixed prompts through both paths, alert on a drop in brand overlap vs the trailing 14 days; ask Bright Data why `model` is null.
2. Shopping cards distort counts. Parse `shopping[]` separately; three visibility signals per answer (prose mention, card presence, citation) scored separately; never merge merchant strings into brand entities.
3. Ads reach the scraped surface later. Read `ads.carousel_cards` on every record and exclude; add a "sponsored seen" flag now.
4. Forced search misrepresents grounded rate. Label collector answers "search on" not "grounded"; run a small `web_search: false` control if organic behaviour is needed.
5. Country parameter changes answer shape. Fix `country=IN` permanently and never mix records with and without it.
6. Rank undefined across list, table, cards. Adopt mention order in the answer text as primary rank; card order as a secondary, separately reported rank.
7. Citation double counting. Canonical = `citations` deduplicated; `search_sources` = consulted; drop `links_attached`.
8. OpenAI terms and anti-bot. Keep the API fallback wired and tested weekly; a forced switch is an announced "collection method change"; never call the collector "official".
9. Bright Data may retain and reuse prompts. Disclose in the privacy policy; keep customer-authored prompts on the API path if a customer objects.
10. Vendor exit. Vendor-neutral stored schema; try the Apify actor once so the switch cost is known.
11. Latency kills the free first scan. First scan on the API path labelled as such, collector run replaces it within a day.
12. Storage. Keep `answer_section_html` (17 KB) and markdown, drop full HTML after 30 days unless disputed; gzip.
13. Billing surprises. Free tier covers 8 Pro brands; validate inputs client-side; schema-check every record before counting it delivered.

## What the 90-answer pilot can and cannot answer

Can: run-to-run agreement on the collector at country IN; shopping-card frequency and card-only brands; how often `model` stays null; failure and latency distribution; same-day agreement with the API; whether `links_attached` is always 2x `citations`; whether `data-build` changes within the week; whether ads ever appear logged-out in India.

Cannot: which model answered; whether OpenAI A/B tests anonymous users; how a logged-in Indian Free or Go user differs; OpenAI's future stance; formal India support in Bright Data's country list; Hindi or non-English prompts.

## Peec and Profound

Peec (docs.peec.ai/understanding-chats): one prompt, one model, one location, one day per chat; per-chat flags for Ads, Maps, Web Search, Shopping, Product Comparison; position = mention order across detected brands; citations = sources referenced in visible text; read trends over weeks. Profound (blog): argues consumer engines diverge from API answers and monitors the front end; no numbers, no logged-in state disclosed. ClerAEO's hybrid matches both; the opening is to be more explicit about model and logged-out state than either.

## Labelling

Per answer: `collection_method` = `chatgpt_web_anon_in` or `chatgpt_api`, model id when known, "model not disclosed by interface" when null. Dashboard: engine tile tag, separate "Product cards" count next to "Mentions", a "Method changed" marker on the timeline. Methodology page: one paragraph per path, the forced-search caveat, the shopping and ads rules, the citation definition, and that scores across the two paths are not directly comparable.

## Recommendation on the hybrid

Keep it, with four changes: never fall back silently (an API answer goes into its own series or the day is marked missing); run a permanent API shadow sample of about 10 percent of prompts so drift is detectable; run the free first scan on the API path labelled as such; define the three-signal metric and mention-order rank before the pilot is scored, not after.

Sources: docs.brightdata.com/api-reference/scrapers/ai-search-apis/chatgpt-search-by-prompt; docs.brightdata.com/products/scrapers/chatgpt/introduction; brightdata.com/license; brightdata.com/acceptable-use-policy; docs.peec.ai/understanding-chats; tryprofound.com/blog/seeing-what-customers-see-direct-ai-search-engine-monitoring-vs-api-limitations. UNVERIFIED third-party: engadget.com free-tier model coverage; honeyb.ai and cnbc.com on ads; ospo.co on OpenAI terms clause; cloro.dev on Sentinel/Turnstile; iapp.org and law.asia on India scraping law.
