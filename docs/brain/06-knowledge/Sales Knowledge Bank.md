# Sales Knowledge Bank

**Started:** 2026-09-27. **Purpose:** raw material for sales messages, the methodology page, pitch decks and objection handling. Keep adding to it.

**Rule for anything taken from here into a customer-facing message:** use only lines marked VERIFIED or ADEIN DATA as stated facts. SECONDARY and INFERENCE lines are context, not claims. Check brand truth and voice first ([[cleraeo-brand]] skill); no em dashes.

Evidence labels: **VERIFIED** = primary source read. **SECONDARY** = reputable third party. **INFERENCE** = reasoning, not documented. **ADEIN DATA** = our own measurements.

---

## 1. Claims we can and cannot make

**Safe to say**
- "AI answers change from run to run and month to month. A single check tells you almost nothing." (SECONDARY: SparkToro, Ahrefs, Profound all agree; ADEIN DATA agrees.)
- "We measure repeated answers and show your real position, with the sample behind every number."
- "Engines that search the web can pick up new pages within days to weeks; what a model learned in training changes only at a new model release."
- "We read the actual consumer websites buyers use, not just the developer APIs, which often answer differently." (ADEIN DATA, §5.)

**Never say**
- "Results in N weeks" or any fixed timeline.
- Any percentage uplift promise.
- "AI platforms update their knowledge every few weeks" (confuses web retrieval with model retraining).
- The GEO paper's "up to 40%" as a real-world brand result (it is a lab benchmark).
- "Daily scan" (locked wording: "monitored daily, every prompt refreshed weekly / every 6 days").

## 2. The core objection: "If visibility moves on its own, why pay to monitor it?"

**Answer in one line:** individual answers are random, but the average is not, and the average tells you what to do.

1. **Noise in single answers is not the absence of signal.** Like a poll: one voter tells you nothing, 1,000 give a result within a few points. ADEIN DATA: a 24-answer batch swung 62.5% to 33.3% in 10 minutes with nothing changed; three 120-answer rounds landed within 2.5 points of each other.
2. **The volatility is the reason to buy.** Today a marketing head types one question into ChatGPT and reacts to noise. We replace guesses with the real number.
3. **What monitoring tells them to do:**

| They see | They act |
|---|---|
| Competitors named instead of them, per question | Know who wins the AI conversation and where |
| Questions they are missing from | Content gaps to fill |
| Sites the AI cites (reviews, listicles, Reddit, marketplaces) | The biggest lever: get mentioned on those sites (PR, reviews, outreach). SECONDARY: Ahrefs, brand web mentions correlate 0.664 with AI Overview visibility vs 0.218 for backlinks (75k brands; correlation, not causation) |
| Differences by engine | Fix where they are weak |
| Wrong facts (old prices, discontinued products) | Correct the sources the AI learned from |
| Sudden real shifts (competitor surge, model release) | Catch it early |
| Whether their fixes worked over 2 to 8 weeks | Proof their content and PR spend pays off |

4. **Same as SEO.** Rankings move daily and nobody controls Google, yet rank tracking (Semrush, Ahrefs) is a large market: the value is trend, gaps and proof, not control.
5. **Product implication:** monitoring alone is the weakest pitch; measure, act, verify is the pitch. See the open decision on what $29 Standard shows ([[Latest Feature Changes]] §6.5).

## 3. How visibility actually moves (research, 2026-09-27)

**Case 2, do nothing:** the score still moves.
- Same prompt gives the same brand list less than 1% of the time (SECONDARY: SparkToro/Gumshoe, ~3,000 runs; Gumshoe sells tracking).
- 40 to 60% of domains cited by AI answers are different a month later; by engine: AI Overviews 59.3%, ChatGPT 54.1%, Copilot 53.4%, Perplexity 40.5% (SECONDARY: Profound, ~80k prompts per platform, own data).
- AI Overview text changes 70% of the time between observations and 45.5% of cited sources are new, but meaning stays ~0.95 similar (SECONDARY: Ahrefs, 43k keywords).
- ADEIN DATA: same configuration agrees with itself ~0.54 on brand sets; Gemini gave the same yes/no mention verdict across 4 runs only 60 to 65% of the time.

**Case 1, make changes:** depends on where each engine's answer comes from.

| Engine | Answer source | Time for a change to show |
|---|---|---|
| Perplexity | Searches the web on every query, own crawler (VERIFIED) | Fastest, likely days (INFERENCE); most stable engine |
| ChatGPT with search | Live web search via OAI-SearchBot (VERIFIED); index provider not confirmed | Days to weeks. New pages: median ~6.8 days to first ChatGPT/Claude citation, P90 ~37 days (SECONDARY: Profound, ~900 pages) |
| ChatGPT / Claude without search, and the APIs | Training data only (VERIFIED) | Only at a new model release, months, unscheduled |
| Claude with search | Live search; reportedly Brave (SECONDARY) | Days to weeks (INFERENCE) |
| Gemini | Model decides per prompt whether to use Google Search (VERIFIED) | Google crawl: "a few days to a few weeks" (VERIFIED) |
| Google AI Overviews / AI Mode | Google index with query fan-out; no special schema needed (VERIFIED) | As Google crawl |
| Copilot | Bing grounding (SECONDARY) | Days to weeks (INFERENCE); IndexNow can speed discovery |

- No engine documents the time from a content change to appearing in answers. Realistic expectation (INFERENCE): little clear change in weeks 1 to 2, retrieval engines move over ~2 to 8 weeks, trained knowledge unchanged until a release.
- **The SEO comparison:** "keywords show in a day or two" is indexing, not ranking. Google: crawling takes "a few days to a few weeks" and a crawl request "does not guarantee inclusion" (VERIFIED). AI engines are at least as slow, plus the page must be retrieved and picked by the model on a noisy draw.
- **How to judge movement:** rolling windows of 2 to 4 weeks with ~200+ answers per headline. Rough 95% noise band between two periods near 50%: ±28 pts at 24 answers, ±14 at 96, ±9 at 240, ±6 at 480 (ADEIN DATA planning math; real noise is larger).

## 4. Competitors

**Timing and uplift claims (verified 2026-09-27)**

| Claim | Vendor | Verdict |
|---|---|---|
| "+45% net answer share" in 30 days vs Peec +8%, Profound -1% | AthenaHQ | MISLEADING: own product, simulated questions, no control |
| SoV 2.0% to 12.6% in 60 days; 25x mentions in 4 months | AthenaHQ case studies | UNSUPPORTED: single clients, no method |
| "+146% Share of Voice" in 2 months | Semrush (on itself) | UNSUPPORTED |
| "Measurable improvements within 2-4 weeks", "3-6 weeks as AI platforms update their knowledge" | Goodie | UNSUPPORTED / MISLEADING (retrieval vs retraining) |
| Gains "within 24 hours", "sustained by 90 days" | Peec (attribution unconfirmed) | UNVERIFIABLE |
| 40-60% monthly citation drift; 6.8-day median to first citation | Profound | PARTLY SUPPORTED: large sample, own data |
| AIO changes 70% between checks | Ahrefs | SUPPORTED as volatility |
| "Up to 40% visibility boost" | GEO paper (Aggarwal et al.) | Real but a lab benchmark, not live brand visibility |

Every "X% uplift in Y weeks" claim in the market is marketing. **Our edge:** publish a per-engine noise band from our own data; no competitor does.

**On-demand runs (2026-09-26, public pages)**
- No competitor documents free, repeatable re-runs of existing prompts.
- Rankscale: real on-demand runs, charged to the customer's credits ("manual runs consume the same credits as automatic ones").
- Athena: credit-based, "1 credit = 1 AI response".
- Otterly: one-time "instant report within 1 or 2 minutes" when a prompt is added; its pricing page says daily tracking, its blog says weekly.
- Peec, Profound (new prompts 24 to 48 h to show data), Semrush, LLM Pulse, Promptwatch, Goodie: scheduled only.

**Claude as a paid extra**
- Otterly: Claude add-on $29 (Lite), $109 (Standard), $439 (Premium); Gemini and AI Mode only $9 / $59 / $149.
- LLM Pulse: Claude a paid extra model, "from 8 € per month, per model".
- Profound: Claude on Enterprise only. Semrush: no Claude.

**Pricing landscape:** see [[Competitor Pricing 2026-09]].

## 5. Adein proof points (our own measurements)

- **ChatGPT, website vs API, same 40 prompts:** brand mentioned 75.0% via the collector vs 32.5% via the API; API and website agree on 51% of brands and 40% of top picks. (2026-09-09)
- **Gemini, website vs API, 20 Dot & Key prompts:** Dot & Key mentioned unprompted 40 to 45% on the website (two independent collectors) vs **0%** via the API. The two collectors agree with each other more than with the API; they share only 1 to 2% of cited sites with the API. (2026-09-26, `dry-run/cost-probe/2026-09-26-collector-vs-api/analysis.md`)
- **Pitch line:** "Tools that only query the AI APIs can tell you you're invisible when real buyers see you, or the reverse. We read what the buyer actually sees."
- **Brand-blind scanning:** our prompts never name the brand in the request; a primed prompt inflated ChatGPT mentions 9/10 vs 2/10 neutral (dry run 1, 2026-09-04).

## 6. Shopping cards (next version)

**What they are:** when a buyer asks a shopping question, ChatGPT's website shows product cards (product, price, rating, reviews, merchant) above or beside the written answer. A brand can win a card without being named in the text, or appear only as a merchant.

**What we already have (ADEIN DATA, code):**
- The ChatGPT collector captures cards; the API returns none. 266 products across two 40-prompt rounds (2026-09-09); in India the cards showed INR prices, ratings, review counts and merchants such as "Purplle.com + others".
- Every answer's cards are stored, and the analysis records whether the brand and each competitor appear in a card (`lib/visibility/v3/analysis/deterministic.ts`, "card presence" signal). Not yet shown on the dashboard beyond the methodology page.

**What the next version could offer (proposal, not built):** a Shopping view showing which prompts trigger cards, whether the brand's products appear, at what price and position, which merchant is shown, which competitor products win the cards, and how often cards appear per engine.

**How brands win cards (to verify before any sales use):**
- OpenAI has described shopping results as drawn from structured product data from third-party providers and merchants, with a merchant product-feed program. UNVERIFIED in this session: check OpenAI's current merchant documentation.
- Google AI Mode / AI Overviews shopping draws on Google Merchant Center and the Shopping Graph. UNVERIFIED in this session.
- Likely levers (INFERENCE): complete, accurate product feeds; consistent price and availability across marketplaces; strong ratings and review counts; presence on the marketplaces the AI shows (Nykaa, Amazon, Purplle in India).
- **Before building:** a research pass like 2026-09-27's, plus a collector test on shopping-heavy prompts.

## 7. Message building blocks

- **Problem:** "Buyers now ask ChatGPT, Gemini and Perplexity what to buy. One search tells you nothing: the same question gives a different answer almost every time."
- **What we do:** "We ask your buyers' questions again and again, on the real consumer websites, and show your true share of answers against competitors."
- **Why it matters:** "See who AI recommends instead of you, which sites it trusts, and which questions you are missing."
- **Proof:** the website-vs-API numbers in §5.
- **Action:** "Get the specific fixes: which sources to get mentioned on, which questions to cover, and whether each fix worked."
- **Honesty as a feature:** "We show the sample behind every number and never promise a ranking."
- **Next version:** "See whether your products win the shopping cards in AI answers, and what it takes to win them."

## Sources

Research agent and verifier, 2026-09-27; collector test 2026-09-26; competitor checks 2026-09-26/27.
- Google: https://developers.google.com/search/docs/appearance/ai-features, https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl
- Gemini grounding: https://ai.google.dev/gemini-api/docs/google-search
- OpenAI crawlers: https://developers.openai.com/api/docs/bots
- Perplexity bots: https://docs.perplexity.ai/guides/bots
- Anthropic crawlers: https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler
- IndexNow: https://www.bing.com/indexnow
- GEO paper: https://arxiv.org/abs/2311.09735
- SparkToro: https://sparktoro.com/blog/new-research-ais-are-highly-inconsistent-when-recommending-brands-or-products-marketers-should-take-care-when-tracking-ai-visibility/
- Ahrefs: https://ahrefs.com/blog/ai-overview-change, https://ahrefs.com/blog/ai-overview-brand-correlation/
- Profound: https://www.tryprofound.com/blog/ai-search-volatility
- AthenaHQ: https://athenahq.ai/blog/geo-platform-showdown-athenahq-vs-profound-vs-peec, https://athenahq.ai/case-studies
- Semrush: https://enterprise.semrush.com/case-studies/semrush/
- Goodie: https://higoodie.com/case-studies/
- Otterly: https://otterly.ai/pricing, https://otterly.ai/blog/keyword-prompt-monitoring-ai/
- Rankscale: https://help.rankscale.ai/articles/6845473063-automatic-updates
- Peec: https://docs.peec.ai/agencies/understanding_credits
- LLM Pulse: https://llmpulse.ai/pricing
- AthenaHQ pricing: https://www.athenahq.ai/pricing

Related: [[Latest Feature Changes]], [[Pricing Discussion]], [[Competitor Pricing 2026-09]], [[Competitive Landscape]].

## 2026-10-05: open-source GEO audit skills commoditize one-off audits
- **Finding (verified on GitHub, 2026-10-05):** free Claude Code skills now run full SEO + GEO audits:
  AgriciDaniel/claude-seo (~9.4k stars, 26 sub-skills incl. llms.txt, schema, AI crawlers),
  zubair-trabzada/geo-seo-claude (citability scoring, AI crawler analysis; its author teaches agencies to sell these audits).
- **Implication (inference):** a one-off GEO audit is no longer a differentiator; agencies can hand them out free.
  Adein's /free-scan is a lead magnet, not the product. Sell the ongoing part these skills do not do:
  repeated neutral-prompt measurement across engines over time, competitor share of voice, trend + what-changed, India/D2C prompts.
- **Objection to expect:** "I can get a GEO audit free from Claude/an agency." Answer: an audit is a snapshot; Adein measures whether AI engines actually mention you, week after week, against competitors.

## 2026-10-09: Onlinesurvey.ai, first client report from the V2 engine
- **Finding (verified, Adein scan 2026-10-08):** on 17 buyer prompts across ChatGPT, Claude, Gemini and Perplexity, Onlinesurvey.ai was named in 0 of 68 answers; AI named Qualtrics, SurveyMonkey and Typeform and cited guideflow.com (21), sprig.com (9), learn.g2.com (8) and pollfish.com (7).
- **Finding (verified by reading the live page):** the client already has the right page (`/blog/ai-survey-tools-compared-2026`) and already discloses it is one of the platforms compared, but the highlighted summary box at the top never names it. A leftover editing note ("Confirm current figures before publishing") is visible on the live page.
- **Implication (inference):** the strongest first wins for content-rich B2B clients are often small edits to pages they already own, not new pages. That is a cheap, fast story to sell: "the page you have, fixed where AI reads first".

## 2026-10-11: RankBuddy (rankbuddy.io) markets AI visibility it cannot measure
- **Finding (VERIFIED, hands-on trial 2026-10-11):** RankBuddy ($29/$49/$79 per month, 100/200/400 credits) lists "AI visibility in ChatGPT, Gemini, Perplexity... checked against live answers" on its pricing and feature pages. Asked to do it, its agent replied it has no AI visibility tool and "can't query ChatGPT, Gemini or Perplexity", used Google SERPs as a proxy, and told the user to run 20 to 30 prompts by hand each month.
- **Finding (VERIFIED, same trial):** "Run a rank check every Monday", the example on their SEO Automation page, returned "I can't schedule anything to run on its own." Asked for its 13 agents: "I'm a single assistant."
- **Finding (VERIFIED, rankbuddy.io/mcp):** data is DataForSEO + Ahrefs Domain Rating + PageSpeed + Google Search Console; 17 MCP tools, none for AI answers. Their home page lists Otterly ($29) as the AI-visibility tool they "replace".
- **Implication (INFERENCE):** low-cost AI SEO agents are bundling "AI visibility" as a checkbox without a measurement engine. Buyers comparing on price will see it listed; the counter is a live test.
- **Message block:** "RankBuddy's own agent tells you to check ChatGPT by hand. Adein asks ChatGPT, Claude, Gemini and Perplexity your buyers' questions every week and shows who gets named."
- **Objection:** "RankBuddy is $29 and includes AI visibility." Answer: ask it to check ChatGPT for your brand; it says it can't.
- Full teardown: [[Competitor RankBuddy 2026-10]].

## 2026-11-21: Zerply (zerply.ai) grades on a curve and caps engines at 4
- **Finding (VERIFIED, in-app trial, Posterized, India, Day 0):** Zerply gave Posterized a letter grade **A** while it was named in only **23%** of answers (10 of 44). Their code (`gradeFromCompetitiveVisibility`) grades by rank among the 4 competitors Zerply picked, then only caps below 10% mention rate.
- **Finding (VERIFIED, same trial):** prompts for an India-targeted brand carry US flags and one asks for a set "under $30"; 7 of 19 auto-generated prompts were about glue dots ("Office Supplies").
- **Finding (VERIFIED, billing page):** Starter $41 / Pro $166 / Business $249 a month billed annually; any 4 engines (ChatGPT, Gemini, AI Overviews, AI Mode by default); Claude tracking is an add-on at $10 a month per 5 prompts; the trial takes a card and auto-bills Pro at $1,992 a year.
- **Finding (VERIFIED, in-app):** their Query Fanouts page is empty: "ChatGPT stopped sharing its searches at the end of September 2026."
- **Implication (INFERENCE):** Zerply sells execution (agent + hosted CMS), not measurement accuracy. Our counter is the honest number in the buyer's own market and more engines in the base plan.
- **Message block:** "Zerply gave this brand an A while AI left it out of 77% of answers. Adein shows the real number, asked the way Indian buyers ask."
- **Objection:** "Zerply also writes and publishes the fix." Answer: drafting is easy to buy anywhere; knowing which fix moved AI answers is the hard part, and that is what Adein measures.
- Full teardown: `docs/Competitive Intelligence/Zerply/Zerply_Competitor_Teardown_2026-11-21.md` (outside the repo, in the ClerAEO docs folder).
