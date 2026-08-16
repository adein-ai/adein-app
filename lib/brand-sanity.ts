// Deterministic guards that keep non-brands out of competitor lists.
//
// Why this exists: LLM extraction and suggestion both occasionally emit
// ingredients ("Niacinamide"), categories ("Sunscreen") or generic terms as
// if they were competing brands. ClayHog ships exactly this bug, its Pilgrim
// demo lists Niacinamide→theordinary.com and Vitamin C→cerave.com as rival
// brands, polluting its own Share-of-Voice math (teardown 2026-08-09, §4.2).
// These checks are intentionally conservative: a false "generic" verdict
// hides a real brand, which is worse than letting an odd name through.

/** Lowercase exact-match lexicon of terms that are never brands on their own.
 *  Grouped for maintenance; matching is against the whole normalized name. */
const GENERIC_TERMS = new Set(
  [
    // Actives & ingredients (beauty / personal care / supplements)
    "niacinamide", "retinol", "retinoid", "bakuchiol", "squalane", "ceramide",
    "ceramides", "peptides", "collagen", "keratin", "biotin", "caffeine",
    "hyaluronic acid", "salicylic acid", "glycolic acid", "lactic acid",
    "kojic acid", "azelaic acid", "tranexamic acid", "mandelic acid",
    "ferulic acid", "glutathione", "redensyl", "anagain", "procapil",
    "minoxidil", "ketoconazole", "benzoyl peroxide", "adapalene",
    "aloe vera", "tea tree", "shea butter", "argan oil", "coconut oil",
    "jojoba oil", "rosehip oil", "castor oil", "almond oil", "onion oil",
    "vitamin c", "vitamin e", "vitamin a", "vitamin d", "vitamin d3",
    "vitamin b12", "zinc", "magnesium", "iron", "calcium", "ashwagandha",
    "spirulina", "melatonin", "creatine", "whey protein", "omega 3",
    "probiotics", "prebiotics", "electrolytes",
    // Product categories & generic descriptors
    "sunscreen", "serum", "face serum", "shampoo", "conditioner",
    "moisturizer", "moisturiser", "cleanser", "toner", "face wash",
    "body wash", "body lotion", "lip balm", "hair oil", "hair serum",
    "eye cream", "night cream", "day cream", "face cream", "foundation",
    "concealer", "mascara", "lipstick", "kajal", "perfume", "deodorant",
    "toothpaste", "mouthwash", "face mask", "sheet mask", "scrub",
    "protein powder", "multivitamin", "supplement", "supplements",
    "skincare", "haircare", "makeup", "cosmetics", "beauty", "wellness",
    "organic", "natural", "ayurvedic", "ayurveda", "herbal", "vegan",
    "cruelty free", "dermatologist", "spf",
  ].map((t) => t.toLowerCase())
);

/** Conservative structural patterns for names the lexicon can't enumerate. */
const GENERIC_PATTERNS: RegExp[] = [
  /^vitamin\s+[a-z]\d*$/i, // "Vitamin C", "Vitamin B12"
  /^omega[\s-]*\d+$/i, //     "Omega 3", "Omega-6"
  /^spf\s*\d+$/i, //          "SPF 50"
  /\b(?:acid|extract)$/i, //  "… Acid", "Green Tea Extract"
];

function normalizeTerm(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** True when a detected/suggested "brand" name is almost certainly an
 *  ingredient, category or generic term rather than a company. */
export function isLikelyGenericTerm(name: string): boolean {
  const normalized = normalizeTerm(name);
  if (!normalized) return true; // empty names are never brands
  if (GENERIC_TERMS.has(normalized)) return true;
  return GENERIC_PATTERNS.some((pattern) => pattern.test(normalized));
}

/** True when a suggested competitor's name plausibly matches its domain
 *  (any name token ≥3 chars appears in the domain, or the domain starts
 *  with the name's initials). "Niacinamide" vs theordinary.com fails this;
 *  "The Derma Co" vs thedermaco.com passes. Names too short to judge pass. */
export function nameDomainCoherent(name: string, domain: string): boolean {
  const host = domain
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0]
    .split(".")
    .slice(0, -1) // drop TLD; keeps "thedermaco" from "thedermaco.com"
    .join("");
  if (!host) return false;

  const tokens = normalizeTerm(name).split(" ").filter((t) => t.length >= 3);
  if (tokens.length === 0) return true; // "3M"-style names: can't judge fairly

  if (tokens.some((token) => host.includes(token))) return true;

  // Acronym fallback: "WOW Skin Science" → wss / buywow-style hosts get a
  // last chance via initials of all words (incl. short ones).
  const initials = normalizeTerm(name)
    .split(" ")
    .map((w) => w[0])
    .join("");
  return initials.length >= 3 && host.includes(initials);
}
