// Deterministic source-type classification for cited domains. Zero LLM.
// Every classification carries the rule that produced it (PRD: "Why?" tooltip).

export type SourceType =
  | "editorial"
  | "review"
  | "ugc"
  | "youtube"
  | "marketplace"
  | "press"
  | "own_site"
  | "other";

export interface SourceClassification {
  type: SourceType;
  rule: string;
}

export const SOURCE_TYPE_LABELS: Record<SourceType, string> = {
  editorial: "Editorial",
  review: "Review",
  ugc: "UGC / Community",
  youtube: "YouTube",
  marketplace: "Marketplace",
  press: "Press",
  own_site: "Own site",
  other: "Other",
};

export const SOURCE_TYPE_ORDER: SourceType[] = [
  "editorial",
  "review",
  "ugc",
  "youtube",
  "marketplace",
  "press",
  "own_site",
  "other",
];

// PRD action labels per source type.
export const SOURCE_TYPE_ACTIONS: Record<SourceType, string> = {
  editorial: "Pitch journalists / secure editorial coverage",
  review: "Generate and improve reviews",
  ugc: "Increase community mentions",
  youtube: "Partner with video creators",
  marketplace: "Optimize listings",
  press: "Run a PR campaign",
  own_site: "Improve GEO content",
  other: "Investigate and earn placements",
};

const UGC_DOMAINS = [
  "reddit.com",
  "quora.com",
  "x.com",
  "twitter.com",
  "tiktok.com",
  "instagram.com",
  "facebook.com",
  "pinterest.com",
  "discord.com",
  "tumblr.com",
  "threads.net",
];

const YOUTUBE_DOMAINS = ["youtube.com", "youtu.be", "vimeo.com", "dailymotion.com"];

export interface Retailer {
  domain: string;
  name: string;
  aliases: string[];
  region: "IN" | "GLOBAL";
}

/**
 * Shared retailer registry. Keep identity here so citation classification,
 * competitor filtering and the sales-channel controls cannot drift apart.
 */
export const RETAILERS = [
  { domain: "amazon.in", name: "Amazon India", aliases: ["Amazon", "Amazon.in"], region: "IN" },
  { domain: "amazon.com", name: "Amazon", aliases: ["Amazon.com"], region: "GLOBAL" },
  { domain: "flipkart.com", name: "Flipkart", aliases: [], region: "IN" },
  { domain: "nykaa.com", name: "Nykaa", aliases: [], region: "IN" },
  { domain: "nykaaman.com", name: "Nykaa Man", aliases: ["NykaaMan"], region: "IN" },
  { domain: "nykaafashion.com", name: "Nykaa Fashion", aliases: [], region: "IN" },
  { domain: "myntra.com", name: "Myntra", aliases: [], region: "IN" },
  { domain: "purplle.com", name: "Purplle", aliases: ["Purplle.com"], region: "IN" },
  { domain: "tirabeauty.com", name: "Tira", aliases: ["Tira Beauty"], region: "IN" },
  { domain: "ajio.com", name: "AJIO", aliases: ["Ajio"], region: "IN" },
  { domain: "meesho.com", name: "Meesho", aliases: [], region: "IN" },
  { domain: "bigbasket.com", name: "BigBasket", aliases: ["Big Basket"], region: "IN" },
  { domain: "1mg.com", name: "Tata 1mg", aliases: ["1mg", "Tata1mg"], region: "IN" },
  { domain: "blinkit.com", name: "Blinkit", aliases: [], region: "IN" },
  { domain: "zeptonow.com", name: "Zepto", aliases: ["Zepto Now"], region: "IN" },
  { domain: "apollopharmacy.in", name: "Apollo Pharmacy", aliases: ["Apollo"], region: "IN" },
  { domain: "netmeds.com", name: "Netmeds", aliases: ["Netmeds.com"], region: "IN" },
  { domain: "pharmeasy.in", name: "PharmEasy", aliases: ["Pharm Easy"], region: "IN" },
  { domain: "smytten.com", name: "Smytten", aliases: [], region: "IN" },
  { domain: "healthkart.com", name: "HealthKart", aliases: ["Health Kart"], region: "IN" },
  { domain: "firstcry.com", name: "FirstCry", aliases: ["First Cry"], region: "IN" },
  { domain: "jiomart.com", name: "JioMart", aliases: ["Jio Mart"], region: "IN" },
  { domain: "swiggy.com", name: "Swiggy Instamart", aliases: ["Instamart", "Swiggy"], region: "IN" },
  { domain: "dmart.in", name: "DMart", aliases: ["D Mart"], region: "IN" },
  { domain: "sephora.com", name: "Sephora", aliases: [], region: "GLOBAL" },
  { domain: "ulta.com", name: "Ulta Beauty", aliases: ["Ulta"], region: "GLOBAL" },
  { domain: "walmart.com", name: "Walmart", aliases: [], region: "GLOBAL" },
  { domain: "target.com", name: "Target", aliases: [], region: "GLOBAL" },
  { domain: "etsy.com", name: "Etsy", aliases: [], region: "GLOBAL" },
  { domain: "ebay.com", name: "eBay", aliases: ["Ebay"], region: "GLOBAL" },
  { domain: "iherb.com", name: "iHerb", aliases: ["IHerb"], region: "GLOBAL" },
  { domain: "boots.com", name: "Boots", aliases: ["Boots Pharmacy"], region: "GLOBAL" },
  { domain: "superdrug.com", name: "Superdrug", aliases: [], region: "GLOBAL" },
  { domain: "lookfantastic.com", name: "LOOKFANTASTIC", aliases: ["Look Fantastic", "Lookfantastic"], region: "GLOBAL" },
  { domain: "cultbeauty.co.uk", name: "Cult Beauty", aliases: ["CultBeauty"], region: "GLOBAL" },
  { domain: "feelunique.com", name: "Feelunique", aliases: ["Feel Unique"], region: "GLOBAL" },
  { domain: "yesstyle.com", name: "YesStyle", aliases: ["Yes Style"], region: "GLOBAL" },
  { domain: "stylevana.com", name: "Stylevana", aliases: [], region: "GLOBAL" },
  { domain: "oliveyoung.com", name: "Olive Young", aliases: ["OliveYoung"], region: "GLOBAL" },
  { domain: "beautybay.com", name: "Beauty Bay", aliases: ["BEAUTY BAY", "BeautyBay"], region: "GLOBAL" },
] satisfies Retailer[];

export const MARKETPLACE_DOMAINS = RETAILERS.map((retailer) => retailer.domain);

const REVIEW_DOMAINS = [
  "trustpilot.com",
  "g2.com",
  "capterra.com",
  "yelp.com",
  "mouthshut.com",
  "consumeraffairs.com",
  "sitejabber.com",
  "influenster.com",
  "makeupalley.com",
  "beautypedia.com",
];

const PRESS_DOMAINS = [
  "reuters.com",
  "apnews.com",
  "bloomberg.com",
  "forbes.com",
  "businessinsider.com",
  "cnbc.com",
  "cnn.com",
  "bbc.com",
  "bbc.co.uk",
  "nytimes.com",
  "theguardian.com",
  "indiatimes.com",
  "hindustantimes.com",
  "thehindu.com",
  "ndtv.com",
  "economictimes.com",
  "livemint.com",
  "moneycontrol.com",
  "yourstory.com",
  "inc42.com",
  "prnewswire.com",
  "businesswire.com",
  "prweb.com",
];

const EDITORIAL_DOMAINS = [
  "byrdie.com",
  "allure.com",
  "vogue.com",
  "vogue.in",
  "elle.com",
  "harpersbazaar.com",
  "cosmopolitan.com",
  "cosmopolitan.in",
  "healthline.com",
  "webmd.com",
  "medicalnewstoday.com",
  "verywellhealth.com",
  "femina.in",
  "popxo.com",
  "bebeautiful.in",
  "pinkvilla.com",
  "wikipedia.org",
  "wikihow.com",
];

const PRESS_KEYWORDS = ["news", "times", "tribune", "herald", "gazette", "express"];
const EDITORIAL_KEYWORDS = ["blog", "magazine", "beauty", "skincare", "derm", "health"];

function matchesDomain(domain: string, target: string): boolean {
  return domain === target || domain.endsWith(`.${target}`);
}

function normalizedDomain(domainOrUrl: string): string {
  const input = domainOrUrl.trim().toLowerCase();
  if (!input) return "";
  try {
    const parsed = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(input) ? input : `https://${input}`);
    return parsed.hostname.replace(/^www\./, "").replace(/\.$/, "");
  } catch {
    return "";
  }
}

const AMAZON_DOMAINS = [
  "amazon.ae",
  "amazon.ca",
  "amazon.cn",
  "amazon.co.jp",
  "amazon.co.uk",
  "amazon.com",
  "amazon.com.au",
  "amazon.com.be",
  "amazon.com.br",
  "amazon.com.mx",
  "amazon.com.tr",
  "amazon.de",
  "amazon.eg",
  "amazon.es",
  "amazon.fr",
  "amazon.in",
  "amazon.it",
  "amazon.nl",
  "amazon.pl",
  "amazon.sa",
  "amazon.se",
  "amazon.sg",
];

function isAmazonDomain(domain: string): boolean {
  return AMAZON_DOMAINS.some((target) => matchesDomain(domain, target));
}

export function retailerForDomain(domainOrUrl: string): (typeof RETAILERS)[number] | null {
  const domain = normalizedDomain(domainOrUrl);
  if (!domain) return null;
  const exact = RETAILERS.find((retailer) => matchesDomain(domain, retailer.domain));
  if (exact) return exact;
  // Citation classification has always treated every Amazon country domain as
  // one marketplace family. Return the global entry when a country-specific
  // Amazon domain is not listed separately.
  return isAmazonDomain(domain)
    ? RETAILERS.find((retailer) => retailer.domain === "amazon.com") ?? null
    : null;
}

export function isRetailerDomain(domainOrUrl: string): boolean {
  return retailerForDomain(domainOrUrl) !== null;
}

export function isRetailerName(name: string): boolean {
  const normalized = name.trim().toLocaleLowerCase("en-US").replace(/\s+/g, " ");
  if (!normalized) return false;
  return RETAILERS.some((retailer) =>
    [retailer.name, ...retailer.aliases].some(
      (candidate) => candidate.toLocaleLowerCase("en-US").replace(/\s+/g, " ") === normalized
    )
  );
}

function domainLabel(domain: string): string {
  return domain.split(".")[0] ?? domain;
}

export function classifySourceType(
  rawDomain: string,
  owned: boolean
): SourceClassification {
  const domain = rawDomain.trim().toLowerCase().replace(/^www\./, "");

  if (owned) {
    return { type: "own_site", rule: "Your own domain" };
  }
  if (!domain) {
    return { type: "other", rule: "Unrecognized domain" };
  }

  for (const target of UGC_DOMAINS) {
    if (matchesDomain(domain, target)) {
      return { type: "ugc", rule: `Known community/social platform (${target})` };
    }
  }
  for (const target of YOUTUBE_DOMAINS) {
    if (matchesDomain(domain, target)) {
      return { type: "youtube", rule: `Known video platform (${target})` };
    }
  }
  if (isAmazonDomain(domain)) {
    return { type: "marketplace", rule: "Known marketplace (amazon)" };
  }
  const retailer = retailerForDomain(domain);
  if (retailer) {
    return { type: "marketplace", rule: `Known marketplace (${retailer.domain})` };
  }
  for (const target of REVIEW_DOMAINS) {
    if (matchesDomain(domain, target)) {
      return { type: "review", rule: `Known review platform (${target})` };
    }
  }
  for (const target of PRESS_DOMAINS) {
    if (matchesDomain(domain, target)) {
      return { type: "press", rule: `Known news publisher (${target})` };
    }
  }
  for (const target of EDITORIAL_DOMAINS) {
    if (matchesDomain(domain, target)) {
      return { type: "editorial", rule: `Known editorial publisher (${target})` };
    }
  }

  const label = domainLabel(domain);
  if (label.includes("review")) {
    return { type: "review", rule: `Matched keyword: review` };
  }
  if (domain.endsWith(".news")) {
    return { type: "press", rule: "News top-level domain" };
  }
  for (const keyword of PRESS_KEYWORDS) {
    if (label.includes(keyword)) {
      return { type: "press", rule: `Matched keyword: ${keyword}` };
    }
  }
  for (const keyword of EDITORIAL_KEYWORDS) {
    if (label.includes(keyword)) {
      return { type: "editorial", rule: `Matched keyword: ${keyword}` };
    }
  }

  return { type: "other", rule: "No rule matched" };
}
