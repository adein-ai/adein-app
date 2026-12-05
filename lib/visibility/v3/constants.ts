// Visibility v3 constants. Every version string here is a series boundary:
// bump it and dashboards stop mixing old rows with new ones.

export const SCORE_VERSION_V3 = "v3_neutral_two_stage";
export const GENERATION_VERSION = "gen-v3-2026-09-07";
// Bumped 2026-09-08 for the brand-evidence gate. Rows analysed under the previous version are
// kept verbatim and simply stop being read, so a corrected result never destroys the original.
// 2026-09-29: generic category aliases ("market research") no longer count as the brand.
export const ANALYSIS_VERSION = "analysis-v3-2026-09-29-alias-guard";
export const PREVIOUS_ANALYSIS_VERSIONS = ["analysis-v3-2026-09-07"] as const;

/**
 * Identity of the measurement method as a whole: detection, formula, window and publication
 * rules. Two periods computed under different methodology versions are not comparable and the
 * dashboard must say so rather than drawing one line through the change.
 */
export const METHODOLOGY_VERSION = "method-2026-09-29-market-80-10-10";

/** The only system line an engine ever sees. Market and language are appended by the request builder. */
export const NEUTRAL_SYSTEM_LINE = "You are a helpful assistant.";

export const ENGINE_IDS = [
  "chatgpt",
  "gemini",
  "perplexity",
  "claude",
  "ai_overview",
  "ai_mode",
  "copilot",
] as const;
export type EngineId = (typeof ENGINE_IDS)[number];

/** Engines with an official API. On-demand and onboarding runs use these only. */
export const API_ENGINES: readonly EngineId[] = ["chatgpt", "gemini", "perplexity", "claude"];
/**
 * Collector vendors. Orthogonal to CollectionMethod: "browser_collector" says HOW an answer is
 * collected, this says BY WHOM. Bright Data serves ai_overview, ai_mode and copilot; Oxylabs
 * serves chatgpt and supports none of those three (verified 2026-09-08: copilot,
 * microsoft_copilot, bing_copilot and google_ai_overview all return 400 Unsupported source).
 */
export const COLLECTOR_VENDORS = ["brightdata", "oxylabs"] as const;
export type CollectorVendor = (typeof COLLECTOR_VENDORS)[number];

/**
 * Oxylabs takes a country NAME where our market column is ISO alpha-2. Every market the product
 * sells (app/components/dashboard/BrandPanel.tsx MARKET_OPTIONS) must appear here: an unmapped
 * market cannot be submitted at all, so routing checks this before choosing the vendor.
 * Lives in constants because config needs it and the adapter imports config.
 */
export const OXYLABS_COUNTRY_NAMES: Record<string, string> = {
  IN: "India",
  US: "United States",
  GB: "United Kingdom",
  CA: "Canada",
  AU: "Australia",
  DE: "Germany",
  FR: "France",
  NL: "Netherlands",
  SG: "Singapore",
  AE: "United Arab Emirates",
  JP: "Japan",
  BR: "Brazil",
};

export function oxylabsSupportsMarket(market: string): boolean {
  return Boolean(OXYLABS_COUNTRY_NAMES[market.toUpperCase()]);
}

/** Engines that exist only on the browser collector (no API; fallback = mark missing). */
export const COLLECTOR_ONLY_ENGINES: readonly EngineId[] = ["ai_overview", "ai_mode", "copilot"];
/** Engines the scheduled path collects through the browser collector by default. */
export const COLLECTOR_SCHEDULED_ENGINES: readonly EngineId[] = [
  "chatgpt",
  "gemini",
  "ai_overview",
  "ai_mode",
  "copilot",
];

export const ENGINE_LABELS: Record<EngineId, string> = {
  chatgpt: "ChatGPT",
  gemini: "Gemini",
  perplexity: "Perplexity",
  claude: "Claude",
  ai_overview: "Google AI Overviews",
  ai_mode: "Google AI Mode",
  copilot: "Copilot",
};

export const COLLECTION_METHODS = ["api", "browser_collector", "api_fallback"] as const;
export type CollectionMethod = (typeof COLLECTION_METHODS)[number];

export const COLLECTION_METHOD_LABELS: Record<CollectionMethod, string> = {
  api: "API",
  browser_collector: "consumer interface",
  api_fallback: "collected via API",
};

export const RUN_KINDS = ["scheduled", "on_demand", "onboarding", "canary", "shadow"] as const;
export type RunKind = (typeof RUN_KINDS)[number];

/**
 * Only a scheduled run can move the published rolling headline.
 *
 * on_demand is a fresh check: a sold allowance (4 on Standard, 8 on Pro) that reports its own
 * result with its own timestamp and evidence. Repeating it must not drag the headline around,
 * which is the whole reason the published figure is trustworthy.
 * onboarding is a first look before any window exists; canary and shadow never reach a
 * customer surface at all.
 */
export function feedsPublishedHeadline(kind: RunKind): boolean {
  return kind === "scheduled";
}

export const RUN_STATUSES = [
  "queued",
  "submitted",
  "running",
  "analysing",
  "completed",
  "partial",
  "failed",
  "cancelled",
  "expired",
] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];
export const OPEN_RUN_STATUSES: readonly RunStatus[] = ["queued", "submitted", "running", "analysing"];

export type RawAnswerStatus = "ok" | "no_surface" | "error";
export type SearchMode = "model_chosen" | "forced" | "vendor_default" | "none";
export type Sentiment = "positive" | "neutral" | "mixed" | "negative";

/** Fallback rules (founder decision 2026-09-07). */
export const COLLECTOR_MIN_DELIVERY_RATIO = 0.9;
export const COLLECTOR_SCHEDULED_WINDOW_MINUTES = 30;
export const COLLECTOR_ON_DEMAND_WINDOW_MINUTES = 240;
export const CLAUDE_BATCH_DEADLINE_HOURS = 24;
export const STUCK_RUN_ALERT_HOURS = 2;
export const FALLBACK_BUDGET_ALERT_RATIO = 0.8;
export const COLLECTOR_FAILURE_ALERT_RATIO = 0.1;
/**
 * A lock older than this belongs to a worker that is gone. Locks are never refreshed, so this only
 * has to outlive the longest function that can hold one: 300s (the tick route and run-now both set
 * maxDuration 300). Was 15; at 15 a fresh check cut off by the old 60s run-now limit sat idle for a
 * quarter of an hour before the tick resumed it (2026-09-12).
 */
export const STALE_LOCK_MINUTES = 6;
/** An inline run whose worker died is requeued this many times before it is closed as expired. */
export const MAX_RUN_ATTEMPTS = 3;
/** Run Now batches per workspace per UTC day, on top of the monthly plan quota (L13 / S5). */
export const ON_DEMAND_RUNS_PER_DAY = 2;

/**
 * Free trial (founder instruction 2026-12-05): an unpaid workspace gets exactly two free scans, the
 * onboarding scan (day 0) and one re-check of the same brand, prompts and engines on day 7. The
 * re-check is stored as kind "on_demand" so every read path shows it like a fresh check, under its
 * own run-key prefix so it never counts against a paid plan's Run Now quota.
 */
export const TRIAL_RECHECK_RUN_KEY_PREFIX = "trial-recheck:v3";
/** Days after the first onboarding batch before the free re-check opens. */
export const TRIAL_RECHECK_AFTER_DAYS = 7;

/** Storage caps. Full page HTML is never stored. */
export const ANSWER_SECTION_HTML_MAX_BYTES = 65_536;
export const ANSWER_TEXT_MAX_CHARS = 40_000;
export const MAX_CITATIONS_PER_ANSWER = 50;
export const MAX_SHOPPING_ITEMS = 40;
export const MAX_ADS_ITEMS = 20;

/** Vendor record validation caps. The largest real fixture record is under 100 KB; 1 MB leaves ten times that. */
export const COLLECTOR_MAX_RECORD_BYTES = 1_000_000;
export const COLLECTOR_MAX_RECORDS_PER_JOB = 500;
/** Whole-snapshot ceiling, enforced while streaming (S4): a job never buffers more than this. */
export const COLLECTOR_MAX_SNAPSHOT_BYTES = 32_000_000;
export const WEBHOOK_MAX_BODY_BYTES = 512 * 1024;

/** Canary: five fixed prompts through both paths daily. */
export const CANARY_PROMPTS: readonly string[] = [
  "Which sunscreen is best for oily skin in India?",
  "Best budget wireless earbuds under 3000 rupees",
  "Which credit card gives the best airport lounge access in India?",
  "What is a good CRM for a small real estate agency?",
  "Best whey protein for beginners",
];
export const SHADOW_SAMPLE_RATIO = 0.1;

/** Marketplaces and retailers never counted as brand entities unless the customer is one. */
export const MARKETPLACE_DOMAINS: readonly string[] = [
  "amazon.com", "amazon.in", "amazon.co.uk", "flipkart.com", "nykaa.com", "purplle.com",
  "myntra.com", "ajio.com", "meesho.com", "jiomart.com", "reliancedigital.in", "croma.com",
  "vijaysales.com", "apollopharmacy.in", "healthkart.com", "1mg.com", "tatacliq.com",
  "walmart.com", "target.com", "bestbuy.com", "ebay.com", "etsy.com", "aliexpress.com",
  "shopify.com", "bigbasket.com", "blinkit.com", "zepto.com", "swiggy.com", "zomato.com",
];
export const MARKETPLACE_NAMES: readonly string[] = [
  "Amazon", "Flipkart", "Nykaa", "Purplle", "Myntra", "Ajio", "Meesho", "JioMart", "Reliance Digital",
  "Croma", "Vijay Sales", "Apollo Pharmacy", "HealthKart", "1mg", "Tata CLiQ", "Walmart", "Target",
  "Best Buy", "eBay", "Etsy", "AliExpress", "BigBasket", "Blinkit", "Zepto", "Swiggy", "Zomato",
];

/** Interface strings the consumer surfaces leak into answer text (collector pilot 2026-09-06). */
export const INTERFACE_NOISE_PATTERNS: readonly RegExp[] = [
  /^\s*log in for advice.*$/gim,
  /^\s*give feedback\s*$/gim,
  /^\s*sources\s*$/gim,
  /^\s*learn more\s*$/gim,
  /^\s*show more\s*$/gim,
  /^\s*ask anything\s*$/gim,
  /^\s*copy\s*$/gim,
  /^\s*share\s*$/gim,
  /^\s*dive deeper in ai mode\s*$/gim,
  /^\s*ai responses may include mistakes.*$/gim,
];

/** Referral tags the engines append to cited URLs; stripped before matching. */
export const TRACKING_PARAMS: readonly string[] = [
  "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "utm_id",
  "gclid", "fbclid", "msclkid", "ref", "ref_src", "srsltid",
];
