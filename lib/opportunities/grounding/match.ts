// Grounding V1: decide whether a content recommendation's subject already has
// a page on the customer's site. Pure functions, no I/O, fixture-tested.
//
// Strong match (changes the rec to "improve"):
//   competitor subject: the competitor's name AND a comparison word appear in
//   the URL slug, title or H1.
//   prompt subject: at least 60% (min 2) of the prompt's significant words
//   appear in the slug, title or H1.
// Weak match: name only, or 40% of prompt words. Logged, never changes a rec.

export type MatchStrength = "strong" | "weak";

export type Subject =
  | { kind: "competitor"; name: string }
  | { kind: "prompt"; text: string };

export interface PageSignals {
  url: string;
  title: string;
  h1: string;
}

export interface PageMatch {
  url: string;
  strength: MatchStrength;
  /** Higher = better primary page. */
  score: number;
  /** Slug words beyond the subject (e.g. "universities"): the general page beats an audience-specific one. */
  qualifiers: number;
}

const COMPARISON_WORDS = new Set([
  "vs",
  "versus",
  "alternative",
  "alternatives",
  "compare",
  "compared",
  "comparison",
  "best",
]);

// Too generic to identify a brand on their own (multi-word names fall back to
// their longest token only when it is not one of these).
const GENERIC_NAME_TOKENS = new Set([
  "google", "microsoft", "forms", "form", "survey", "surveys", "software", "app",
  "apps", "online", "the", "inc", "ltd", "llc", "co", "ai", "io", "hq", "labs",
  "group", "cloud", "pro", "plus", "xm",
]);

const STOPWORDS = new Set([
  "a", "an", "the", "and", "or", "for", "to", "of", "in", "on", "at", "by", "with",
  "from", "that", "this", "these", "those", "is", "are", "be", "can", "do", "does",
  "what", "which", "who", "how", "why", "when", "where", "i", "we", "you", "my",
  "our", "your", "me", "it", "its", "there", "any", "some", "should", "would",
  "could", "will", "need", "want", "get", "use", "using", "good", "best", "top",
  "great", "options", "option", "tool", "tools", "platform", "platforms", "software",
  "app", "apps", "solution", "solutions", "recommend", "recommended", "really",
  "actually", "than", "more", "most", "into", "about", "other", "also", "like",
  "without", "beyond", "basic", "make", "help", "teams", "team",
  "let", "lets", "set", "allow", "allows", "offer", "offers", "provide", "provides",
  "support", "supports", "handle", "handles", "turn", "turns", "create", "creates",
  "run", "running", "build", "find", "choose", "pick", "look", "looking",
]);

export function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/&/g, " and ")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function stem(token: string): string {
  if (token.length > 4 && token.endsWith("ies")) return `${token.slice(0, -3)}y`;
  if (token.length > 3 && token.endsWith("s") && !token.endsWith("ss")) return token.slice(0, -1);
  return token;
}

/** Name without parentheticals ("Alchemer (formerly X)" -> "Alchemer"). */
export function cleanName(name: string): string {
  return name.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
}

function containsSequence(haystack: string[], needle: string[]): boolean {
  if (needle.length === 0 || needle.length > haystack.length) return false;
  outer: for (let i = 0; i <= haystack.length - needle.length; i += 1) {
    for (let j = 0; j < needle.length; j += 1) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return true;
  }
  return false;
}

/** True when the competitor name appears as whole tokens in the field. */
export function nameInTokens(name: string, field: string[]): boolean {
  const nameTokens = tokens(cleanName(name));
  if (nameTokens.length === 0) return false;
  if (containsSequence(field, nameTokens)) return true;
  const joined = nameTokens.join("");
  if (joined.length >= 4 && field.includes(joined)) return true;
  if (nameTokens.length > 1) {
    // "Qualtrics XM" -> "qualtrics"; never a generic word like "google".
    const longest = [...nameTokens].sort((a, b) => b.length - a.length)[0];
    if (longest.length >= 6 && !GENERIC_NAME_TOKENS.has(longest)) {
      return field.includes(longest);
    }
  }
  return false;
}

function pathTokens(url: string): string[] {
  try {
    return tokens(decodeURIComponent(new URL(url).pathname));
  } catch {
    return [];
  }
}

export function significantTokens(text: string): string[] {
  return [
    ...new Set(
      tokens(text)
        .filter((t) => t.length >= 3 && !STOPWORDS.has(t) && !/^\d+$/.test(t))
        .map(stem)
    ),
  ];
}

/** Slug-only pre-filter: which inventory URLs are worth fetching for this subject. */
/**
 * Words in more than 20% of a site's URLs say nothing about one page
 * ("survey" on a survey company's blog). Prompt matching ignores them.
 */
export function frequentSlugTokens(urls: string[]): Set<string> {
  const counts = new Map<string, number>();
  for (const url of urls) {
    for (const t of new Set(pathTokens(url).map(stem))) counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  const limit = Math.max(3, urls.length * 0.2);
  return new Set([...counts].filter(([, n]) => n > limit).map(([t]) => t));
}

function promptWords(text: string, brandName: string, frequent: ReadonlySet<string>): string[] {
  const brand = brandTokens(brandName);
  return significantTokens(text).filter((t) => !brand.has(t) && !frequent.has(t));
}

export function slugCandidate(
  subject: Subject,
  url: string,
  brandName: string,
  frequent: ReadonlySet<string> = new Set()
): boolean {
  const path = pathTokens(url);
  if (path.length === 0) return false;
  if (subject.kind === "competitor") return nameInTokens(subject.name, path);
  const words = promptWords(subject.text, brandName, frequent);
  if (words.length < 2) return false;
  const stems = new Set(path.map(stem));
  return words.filter((w) => stems.has(w)).length >= 2;
}

function brandTokens(brandName: string): Set<string> {
  return new Set(tokens(cleanName(brandName)).map(stem));
}

export function matchPage(
  subject: Subject,
  page: PageSignals,
  brandName: string,
  frequent: ReadonlySet<string> = new Set()
): PageMatch | null {
  const fields = [pathTokens(page.url), tokens(page.title), tokens(page.h1)];

  if (subject.kind === "competitor") {
    const nameHits = fields.filter((f) => nameInTokens(subject.name, f)).length;
    if (nameHits === 0) return null;
    const compHits = fields.filter((f) => f.some((t) => COMPARISON_WORDS.has(t))).length;
    const strength: MatchStrength = compHits > 0 ? "strong" : "weak";
    const nameToks = new Set(tokens(cleanName(subject.name)));
    const brand = brandTokens(brandName);
    const qualifiers = fields[0].filter(
      (t) => !nameToks.has(t) && !COMPARISON_WORDS.has(t) && !STOPWORDS.has(t) && !brand.has(stem(t)) && !/^\d+$/.test(t)
    ).length;
    return { url: page.url, strength, score: nameHits * 10 + compHits, qualifiers };
  }

  const words = promptWords(subject.text, brandName, frequent);
  if (words.length < 2) return null;
  const pageStems = new Set(fields.flat().map(stem));
  const hits = words.filter((w) => pageStems.has(w)).length;
  const coverage = hits / words.length;
  if (hits >= 2 && coverage >= 0.6) {
    return { url: page.url, strength: "strong", score: Math.round(coverage * 100), qualifiers: 0 };
  }
  if (hits >= 2 && coverage >= 0.4) {
    return { url: page.url, strength: "weak", score: Math.round(coverage * 100), qualifiers: 0 };
  }
  return null;
}

/** Strong matches first (best primary first), then weak. Ties: shorter path wins. */
export function rankMatches(matches: PageMatch[], wordCounts: Record<string, number> = {}): PageMatch[] {
  const pathLen = (u: string) => {
    try {
      return new URL(u).pathname.length;
    } catch {
      return u.length;
    }
  };
  return [...matches].sort(
    (a, b) =>
      Number(b.strength === "strong") - Number(a.strength === "strong") ||
      b.score - a.score ||
      a.qualifiers - b.qualifiers ||
      (wordCounts[b.url] ?? 0) - (wordCounts[a.url] ?? 0) ||
      pathLen(a.url) - pathLen(b.url) ||
      a.url.localeCompare(b.url)
  );
}
