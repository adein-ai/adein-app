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

const MARKETPLACE_DOMAINS = [
  "flipkart.com",
  "nykaa.com",
  "myntra.com",
  "purplle.com",
  "tirabeauty.com",
  "ajio.com",
  "meesho.com",
  "sephora.com",
  "ulta.com",
  "walmart.com",
  "target.com",
  "etsy.com",
  "ebay.com",
  "bigbasket.com",
  "1mg.com",
  "iherb.com",
  "blinkit.com",
  "zeptonow.com",
];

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
  if (domain.startsWith("amazon.") || domain.includes(".amazon.")) {
    return { type: "marketplace", rule: "Known marketplace (amazon)" };
  }
  for (const target of MARKETPLACE_DOMAINS) {
    if (matchesDomain(domain, target)) {
      return { type: "marketplace", rule: `Known marketplace (${target})` };
    }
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
