// Buyer intent and topic terms for prompts and pages (Recommendation Quality V2, 2026-10-09).
// Pure. Built for skincare and personal care first (ClerAEO's D2C focus), with a generic
// fallback so B2B brands keep working.
//
// Specific terms (an ingredient, a concern, a product format) carry the meaning of a
// buyer question. "Best niacinamide serum for oily skin" is about {niacinamide, serum,
// oily}; generic words like "skin", "care", "best" never decide a match on their own.

export type Intent =
  /** A specific product: "best niacinamide serum for oily skin". */
  | "product"
  /** A product category: "best sunscreens in India", "moisturizers for dry skin". */
  | "category"
  /** A list of brands or tools: "top skincare brands in India", "best AI survey platforms". */
  | "brand_list"
  /** Two or more named options: "Minimalist vs The Derma Co". */
  | "comparison"
  /** How, what, why: "how to layer niacinamide and vitamin C". */
  | "educational";

export type TermKind = "ingredient" | "concern" | "format";

/** Phrase -> canonical term. Multi-word phrases are matched before single words. */
const VOCAB: Record<TermKind, Record<string, string>> = {
  ingredient: {
    niacinamide: "niacinamide", "vitamin c": "vitamin c", "vit c": "vitamin c", ascorbic: "vitamin c",
    retinol: "retinol", retinal: "retinol", retinoid: "retinol", bakuchiol: "bakuchiol",
    "hyaluronic acid": "hyaluronic acid", hyaluronic: "hyaluronic acid", ceramide: "ceramide", ceramides: "ceramide",
    "salicylic acid": "salicylic acid", salicylic: "salicylic acid", bha: "salicylic acid",
    "glycolic acid": "glycolic acid", glycolic: "glycolic acid", aha: "aha", "lactic acid": "lactic acid",
    "azelaic acid": "azelaic acid", azelaic: "azelaic acid", "kojic acid": "kojic acid", kojic: "kojic acid",
    "alpha arbutin": "alpha arbutin", arbutin: "alpha arbutin", "tranexamic acid": "tranexamic acid", tranexamic: "tranexamic acid",
    peptide: "peptide", peptides: "peptide", "snail mucin": "snail mucin", centella: "centella", cica: "centella",
    squalane: "squalane", "zinc oxide": "zinc oxide", zinc: "zinc", spf: "spf", "benzoyl peroxide": "benzoyl peroxide",
    "tea tree": "tea tree", "aloe vera": "aloe vera", aloe: "aloe vera", "rosehip": "rosehip", "jojoba": "jojoba",
    bhringraj: "bhringraj", rosemary: "rosemary", "onion oil": "onion", onion: "onion", biotin: "biotin",
    keratin: "keratin", "argan": "argan", "coconut oil": "coconut", "kumkumadi": "kumkumadi", saffron: "saffron",
    collagen: "collagen", "vitamin e": "vitamin e", turmeric: "turmeric", "rice water": "rice water",
  },
  concern: {
    pigmentation: "pigmentation", hyperpigmentation: "pigmentation", "dark spots": "pigmentation", "dark spot": "pigmentation",
    melasma: "pigmentation", "uneven skin tone": "pigmentation", "uneven tone": "pigmentation", tan: "tan", "de-tan": "tan",
    acne: "acne", pimples: "acne", breakouts: "acne", "acne scars": "acne scars", blackheads: "blackheads",
    "open pores": "pores", pores: "pores", "oily skin": "oily", oily: "oily", "dry skin": "dry", dry: "dry",
    "sensitive skin": "sensitive", sensitive: "sensitive", "combination skin": "combination", "skin barrier": "barrier",
    barrier: "barrier", "anti aging": "aging", "anti-aging": "aging", aging: "aging", ageing: "aging", wrinkles: "aging",
    "fine lines": "aging", dullness: "dullness", dull: "dullness", glow: "glow", brightening: "brightening",
    "dark circles": "dark circles", puffiness: "puffiness", redness: "redness", rosacea: "redness", eczema: "eczema",
    "hair fall": "hair fall", "hair loss": "hair fall", dandruff: "dandruff", frizz: "frizz", frizzy: "frizz",
    "dry scalp": "scalp", scalp: "scalp", "hair growth": "hair growth", "split ends": "split ends", "grey hair": "grey hair",
    "anti grey": "grey hair", "anti-grey": "grey hair", "greying": "grey hair", "premature grey": "grey hair",
    "body odour": "odour", "body odor": "odour", sweat: "odour", "sun protection": "sun protection", sunburn: "sun protection",
    humid: "humid", "humid weather": "humid", hydration: "hydration", hydrated: "hydration", hydrating: "hydration",
    dehydrated: "hydration", dehydration: "hydration",
  },
  format: {
    serum: "serum", serums: "serum", sunscreen: "sunscreen", sunscreens: "sunscreen", sunblock: "sunscreen",
    moisturizer: "moisturizer", moisturiser: "moisturizer", moisturizers: "moisturizer", moisturisers: "moisturizer",
    cleanser: "cleanser", cleansers: "cleanser", "face wash": "cleanser", facewash: "cleanser", toner: "toner", toners: "toner",
    cream: "cream", creams: "cream", "night cream": "night cream", "eye cream": "eye care", "eye serum": "eye care",
    "under eye": "eye care", "under-eye": "eye care", "eye gel": "eye care", "eye care": "eye care", "lip serum": "lip", gel: "gel",
    "face oil": "face oil", "face mask": "mask", mask: "mask", masks: "mask", "sheet mask": "mask", exfoliant: "exfoliant",
    scrub: "scrub", "lip balm": "lip balm", "body lotion": "body lotion", lotion: "body lotion", "body wash": "body wash",
    shampoo: "shampoo", shampoos: "shampoo", conditioner: "conditioner", conditioners: "conditioner",
    "hair oil": "hair oil", "hair serum": "hair serum", "hair growth serum": "hair serum", "hair mask": "hair mask", deodorant: "deodorant",
    perfume: "perfume", "lip": "lip", kit: "kit", routine: "routine",
  },
};

const PHRASES: Array<{ phrase: string; term: string; kind: TermKind }> = (Object.keys(VOCAB) as TermKind[])
  .flatMap((kind) => Object.entries(VOCAB[kind]).map(([phrase, term]) => ({ phrase, term, kind })))
  .sort((a, b) => b.phrase.length - a.phrase.length);

function normalize(text: string): string {
  return ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
}

export interface TermHit {
  term: string;
  kind: TermKind;
}

/** Specific topic terms in a text, longest phrase first ("vitamin c serum" -> vitamin c, serum). */
export function specificTerms(text: string): TermHit[] {
  let hay = normalize(text);
  const hits = new Map<string, TermHit>();
  for (const { phrase, term, kind } of PHRASES) {
    const needle = ` ${phrase} `;
    if (!hay.includes(needle)) continue;
    hits.set(`${kind}:${term}`, { term, kind });
    hay = hay.split(needle).join(" ");
  }
  return [...hits.values()];
}

const EDU_RE = /^\s*(how|what|why|when|does|do|is|are|can|should i use|explain)\b|\b(how to|routine for|difference between|guide to|side effects|benefits of)\b/i;
const COMPARE_RE = /\b(vs\.?|versus|compared? to|compare|better than|or)\b/i;
const BRAND_LIST_RE =
  /\b(brands?|companies|labels|makers|tools?|platforms?|software|apps?|vendors?|solutions?|providers?)\b/i;
const RANKING_RE =
  /\b(best|top|leading|popular|recommend\w*|good|trusted|homegrown|indian|alternatives?|like|similar|options|which|buy|should i (get|use|choose|try))\b/i;

/**
 * The buyer intent of a prompt. Comparison needs two named options (the caller passes
 * brand names it knows); brand lists ask for brands or tools; product and category
 * questions name a product format; everything else educational.
 */
export function promptIntent(prompt: string, knownNames: readonly string[] = []): Intent {
  const p = prompt.toLowerCase();
  const named = knownNames.filter((n) => n.trim().length >= 3 && normalize(p).includes(normalize(n))).length;
  if (named >= 2 && COMPARE_RE.test(p)) return "comparison";
  const terms = specificTerms(prompt);
  // A kit is something you buy ("buy a routine kit for pigmentation"); a routine is not.
  const formats = terms.filter((t) => t.kind === "format" && t.term !== "routine");
  // "Which brands make a moisturiser for sensitive skin?" asks for a product, not a brand list.
  if (BRAND_LIST_RE.test(p) && RANKING_RE.test(p) && formats.length === 0) return "brand_list";
  // "Best alternatives to Minimalist" asks for brands; "an alternative to retinol" asks about an
  // ingredient, and "how do I find alternatives to focus groups" is a how-to question.
  if (
    /\balternatives?\b/.test(p) &&
    formats.length === 0 &&
    !terms.some((t) => t.kind === "ingredient") &&
    (!EDU_RE.test(p) || /\b(best|top|good|leading|popular|recommend\w*)\b/.test(p))
  ) return "brand_list";
  if (formats.length > 0) {
    if (EDU_RE.test(p) && !RANKING_RE.test(p)) return "educational";
    // A format plus an ingredient or concern narrows to products; a bare plural format is a category.
    const narrow = terms.some((t) => t.kind !== "format");
    const plural = /\b(serums|sunscreens|moisturi[sz]ers|cleansers|toners|creams|shampoos|conditioners|masks|oils|lotions|products)\b/.test(p);
    return narrow || !plural ? "product" : "category";
  }
  // A concern-led shopping question with no format ("good products for oily
  // skin") is asking for a browsable set of products, not a brand roundup or
  // an editorial buying guide. Route it to a concern collection first, with a
  // product page as the fallback when the catalogue has only one good match.
  if (
    terms.some((t) => t.kind === "concern") &&
    /\b(products?|items?|options?|recommendations?)\b/i.test(p) &&
    (RANKING_RE.test(p) || /\b(products?|items?|options?|recommendations?)\s+(?:are\s+)?(?:suitable\s+)?for\b/i.test(p))
  ) return "category";
  if (EDU_RE.test(p)) return "educational";
  if (RANKING_RE.test(p)) return "brand_list";
  return "educational";
}

// Only terms that belong to one part of the body decide it; "serum", "oil", ingredients are neutral.
const HAIR_TERMS = new Set(["shampoo", "conditioner", "hair oil", "hair serum", "hair mask", "hair fall", "dandruff", "frizz", "scalp", "hair growth", "split ends", "grey hair", "bhringraj"]);
const BODY_TERMS = new Set(["body lotion", "body wash", "deodorant", "odour"]);
const SKIN_TERMS = new Set([
  "pigmentation", "tan", "acne", "acne scars", "blackheads", "pores", "oily", "dry", "sensitive", "combination", "barrier",
  "aging", "dullness", "glow", "brightening", "dark circles", "puffiness", "redness", "eczema", "sunscreen", "moisturizer",
  "cleanser", "toner", "eye care", "night cream", "face oil", "exfoliant", "lip balm", "hydration",
]);

/** Which part of the body a set of terms is about: hair, body, or face and skin (the default). */
export function bodyArea(terms: Iterable<string>): "hair" | "body" | "skin" | null {
  let hair = 0;
  let body = 0;
  let skin = 0;
  for (const t of terms) {
    if (HAIR_TERMS.has(t)) hair += 1;
    else if (BODY_TERMS.has(t)) body += 1;
    else if (SKIN_TERMS.has(t)) skin += 1;
  }
  if (hair === 0 && body === 0 && skin === 0) return null;
  // Ties go to hair, then body: "body lotion for dry skin" is about the body.
  return hair >= skin && hair >= body ? "hair" : body >= skin ? "body" : "skin";
}

/** Stable topic key for grouping prompts that need the same work: intent + sorted specific terms. */
export function topicKey(prompt: string, intent: Intent): string {
  const terms = specificTerms(prompt)
    .filter((t) => t.term !== "routine")
    .map((t) => t.term)
    .sort();
  return `${intent}:${terms.join("+") || "general"}`;
}

/** Readable label for a topic key: "niacinamide serum", "skincare brands". */
export function topicLabel(key: string): string {
  const [intent, terms] = key.split(":");
  if (terms && terms !== "general") return terms.split("+").join(" ");
  return intent === "brand_list" ? "brand and tool lists" : intent === "comparison" ? "comparisons" : "general questions";
}

/** Page roles on the brand's own site that can answer each intent, best first. */
export const TARGET_ROLES: Record<Intent, PageRole[]> = {
  // Team point 5: product questions -> product pages, category questions -> specific
  // collections, educational and list questions -> articles. No cross-over fallbacks.
  product: ["product", "collection"],
  category: ["collection", "product"],
  brand_list: ["article"],
  comparison: ["article"],
  educational: ["article"],
};

export type PageRole = "product" | "collection" | "article" | "index" | "home" | "utility" | "other";

/**
 * The role of one of the brand's own pages from its URL and (when fetched) its content.
 * Index pages, the whole shop, home, cart, account and policies are never targets.
 */
export function ownPageRole(url: string, facts?: { jsonLdTypes?: string[]; hasAddToCart?: boolean }): PageRole {
  let path = "/";
  try {
    path = new URL(url).pathname.toLowerCase().replace(/\/+$/, "") || "/";
  } catch {
    return "other";
  }
  if (path === "/") return "home";
  if (/^\/(cart|checkout|account|login|search|pages\/(contact|faq|shipping|returns|refund|privacy|terms)|policies)(\/|$)/.test(path)) {
    return "utility";
  }
  if (/^\/(collections\/(all|frontpage|best-?sellers?|new|shop-all|all-products)|collections|shop|products|blogs?|blogs\/[^/]+|news|articles|resources|insights|learn)$/.test(path)) {
    return "index";
  }
  // The URL decides first: Shopify blog posts often embed "add to cart" product widgets.
  if (/^\/(products?|shop\/p|p)\//.test(path)) return "product";
  if (/^\/(collections?|categories|category|c)\//.test(path)) return "collection";
  if (/^\/(blogs?|blog|articles?|news|resources|insights|learn|guides?|journal)\//.test(path)) return "article";
  const types = (facts?.jsonLdTypes ?? []).map((t) => t.toLowerCase());
  if (types.includes("article") || types.includes("blogposting")) return "article";
  if (types.includes("product") && facts?.hasAddToCart) return "product";
  return "other";
}

// ── General questions (no ingredient, concern or format) ─────────────────────

const STOP_WORDS = new Set(
  ("a an and or the for of in on to with from by at as is are was be been can could should would will do does did " +
    "what which who whom how why when where there their them they you your yours our we i me my it its this that these those " +
    "best top good great most more better any some all one two need want get got use using used looking find give tell " +
    "options option recommend recommended recommendation suggest list help like just also really actually please " +
    "india indian available online 2024 2025 2026 vs versus than about into over under without beyond basic " +
    "brand brands company companies product products buy buying price cheap affordable worth try")
    .split(/\s+/)
);
const WORD_SYNONYM: Record<string, string> = {
  tools: "tool", platform: "tool", platforms: "tool", software: "tool", apps: "tool", app: "tool", solution: "tool", solutions: "tool",
  surveys: "survey", researchers: "research", teams: "team", insights: "insight", responses: "response", questions: "question",
};

/** Meaningful words of a text, normalised ("survey platforms" -> survey, tool). */
export function contentWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !STOP_WORDS.has(w))
    .map((w) => WORD_SYNONYM[w] ?? w);
}

/** Words a group of prompts keeps coming back to, with the share of prompts using each. */
export function sharedWords(prompts: readonly string[], exclude: readonly string[] = []): Array<{ word: string; share: number }> {
  // Only one-word brand names are skipped: "Zoho Survey" must not remove "survey" itself.
  const skip = new Set(exclude.map((n) => contentWords(n)).filter((w) => w.length === 1).map((w) => w[0]));
  const counts = new Map<string, number>();
  for (const p of prompts) for (const w of new Set(contentWords(p))) if (!skip.has(w)) counts.set(w, (counts.get(w) ?? 0) + 1);
  const min = prompts.length <= 2 ? 1 : 2;
  return [...counts.entries()]
    .filter(([, n]) => n >= min)
    .map(([word, n]) => ({ word, share: n / Math.max(1, prompts.length) }))
    .sort((a, b) => b.share - a.share || a.word.localeCompare(b.word));
}

/** Readable label for a group: its specific terms, else the words its prompts share. */
export function groupLabel(groupKey: string, prompts: readonly string[], exclude: readonly string[] = []): string {
  const [, terms] = groupKey.split(":");
  if (terms && terms !== "general") return terms.split("+").join(" ");
  const words = sharedWords(prompts, exclude).slice(0, 2).map((w) => w.word);
  return words.length > 0 ? words.join(" ") : topicLabel(groupKey);
}
