# Fresh AI-answer collection vendors, verified 2026-09-06

Official pages only (brightdata.com, docs.brightdata.com, serpapi.com, apify.com). UNVERIFIED = not readable on an official page during this check.

## Bright Data

| Item | Finding | Status |
|---|---|---|
| Product | "ChatGPT Search, Search by Prompt" scraper, dataset `gd_m7aof0k82r803d5bjm`, part of Web Scraper API | VERIFIED |
| Fresh answer | Yes. "Each prompt triggers a separate ChatGPT search query", "Each request starts a fresh ChatGPT session", freshness "Real-time (scraped on demand)" | VERIFIED |
| Inputs | `url` (https://chatgpt.com/), `prompt` (max 4,096 chars), `country` (optional), `web_search` (default true), `additional_prompt`, `require_sources`, `index` | VERIFIED |
| Outputs | `answer_text`, `answer_text_markdown`, `answer_html`, `model` (e.g. gpt-4o), `web_search_triggered`, `citations[]` (title, url, position), `search_sources[]`, `links_attached[]`, `recommendations[]`, `references[]`, `country`, `prompt_sent_at` | VERIFIED |
| Session | Logged-out, public interface only (AUP bans data behind login) | VERIFIED |
| Country / India | `country` param exists, marketing says "any country"; no country list reachable, India not named | India UNVERIFIED |
| Price | PAYG $1.50 per 1k records; Scale $499/mo incl. 384k records then $1.30/1k; free tier 5,000 records/month, no card; promo APIS25 25% off 6 months | VERIFIED |
| Record | One prompt = one record (implied, not defined in prose) | UNVERIFIED |
| Failed requests | "No charges for failed deliveries", but FAQ: failures from incorrect user input are billed | VERIFIED |
| Delivery | Sync: max 20 inputs, waits up to 1 min then returns snapshot id; async trigger unlimited; JSON/NDJSON/CSV via API, webhook, S3, GCS, SFTP; snapshots kept 30 days | VERIFIED |
| Other engines | Perplexity, Google AI Mode, Gemini, Copilot at the same price; Grok unstable (blocked June 2026); Claude: none. Google AI Overviews only via SERP API parameter | VERIFIED |
| Terms | Client solely responsible for use; may not resell data to build a competing product to Bright Data; Bright Data may retain and reuse collected data; some services gated on KYC review. Nothing addresses OpenAI's terms or displaying answers to your own customers | VERIFIED (ToS URL 404) |

Sources: brightdata.com/products/web-scraper/chatgpt, docs.brightdata.com/products/scrapers/chatgpt/introduction, docs.brightdata.com/api-reference/scrapers/ai-search-apis/chatgpt-search-by-prompt, brightdata.com/pricing/web-scraper, docs.brightdata.com/datasets/scrapers/scrapers-library/faqs, brightdata.com/license, brightdata.com/acceptable-use-policy, brightdata.com/use-cases/seo-ai-visibility.

## SerpApi

- No ChatGPT endpoint. VERIFIED absent.
- Google AI Mode: `engine=google_ai_mode` with `q`, `location`, `gl`, `hl`; fresh answer, references, shopping. India supported (`gl=in`). VERIFIED.
- Google AI Overview: needs a `page_token` from a prior Google Search result, token expires in about 1 minute. Two-step. VERIFIED.
- Pricing: subscription only. Free 250/mo; $25 per 1,000; $75 per 5,000; $150 per 15,000; $725 per 100,000. Only successful searches counted. VERIFIED.

## Apify

- apify/chatgpt-search-scraper (official): bulk queries, fresh ChatGPT Search answers with sources; from $3.00 per 1,000; no documented country input. Price VERIFIED.
- jakubsuchy/chatgpt-prompt-response: browser-driven, US proxies only, 30 s to 3 min per prompt, 58.6% success rate, $5 per 1,000 plus compute. Weak. VERIFIED.
- tri_angle/gpt-search: $2 per 1,000 per search snippet only. UNVERIFIED.

## Gotchas

1. India targeting on Bright Data ChatGPT is not confirmed. Test `country: "in"` on the free tier first.
2. Logged-out chatgpt.com session; model may differ from a logged-in user's default. Log the returned `model` field per row.
3. Use `web_search_triggered` as the grounded flag, same rule as the API path.
4. Sync calls cap at 20 inputs and 1 minute; production must be async with polling or webhook.
5. Billing conflict on failures; validate inputs client-side.
6. KYC review may be required; Bright Data may retain and reuse collected data.
7. OpenAI ToS risk stays with the client under the license wording.
8. No Claude collector anywhere. Grok unstable. AI Overviews is a two-step call on both vendors.

## Cost at Bright Data PAYG, one prompt = one record

| Volume | Cost | Note |
|---|---|---|
| 90 (pilot) | $0.14 | free tier covers it |
| 130 (Standard brand-month) | $0.20 | vs $4.75 on the API path |
| 600 (Pro brand-month) | $0.90 | vs $21.84 on the API path |
| 5,000 per month | $0 | free tier ceiling, then $1.50 per 1k |

Apify official actor at $3 per 1k: $0.27 / $0.39 / $1.80. SerpApi Google AI Mode at the $25 plan: $2.25 / $3.25 / $15 as part of a 1,000-search subscription.
