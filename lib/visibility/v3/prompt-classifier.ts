// Branded vs unbranded prompt classification. Branded prompts ("is Acme good", "Acme vs Beta")
// feed Brand Battle only; Discovery Visibility is unbranded by definition, so this decision is
// made once at write time and stored on kb_prompts.is_branded.

/** Comparison phrasing that turns a competitor mention into a branded prompt. */
export const COMPARISON_PATTERN = /\bvs\.?\b|\bversus\b|\bcompared? to\b|review of\b/i;

const MARKET_RE = /^[A-Z]{2}$/;
const LANGUAGE_RE = /^[a-z]{2}$/;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Case-insensitive whole-word match; boundaries are "not a letter or digit" so "Acme's" and "(Acme)" still hit. */
export function containsName(text: string, name: string): boolean {
  const needle = name.trim();
  if (!needle) return false;
  const pattern = new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(needle)}(?=$|[^\\p{L}\\p{N}])`, "iu");
  return pattern.test(text);
}

export interface BrandedPromptContext {
  brandName: string;
  aliases?: string[];
  competitorNames?: string[];
}

/**
 * Branded when the prompt names the brand (or an alias), or when it is a comparison that names
 * a tracked competitor. A comparison between two unknown names stays unbranded: it is a
 * discovery question the buyer could ask about anyone.
 */
export function isBrandedPrompt(text: string, context: BrandedPromptContext): boolean {
  const prompt = text.trim();
  if (!prompt) return false;
  const brandNames = [context.brandName, ...(context.aliases ?? [])].map((n) => n.trim()).filter(Boolean);
  if (brandNames.some((name) => containsName(prompt, name))) return true;
  if (!COMPARISON_PATTERN.test(prompt)) return false;
  return (context.competitorNames ?? []).some((name) => containsName(prompt, name));
}

export interface PromptCapInput<T> {
  prompts: T[];
  isBranded: (prompt: T) => boolean;
  brandedLimit: number;
  totalLimit: number;
}

export interface PromptCapResult {
  branded: number;
  unbranded: number;
  overBranded: boolean;
  overTotal: boolean;
}

/** Counts against the plan caps; callers decide whether to reject or trim. */
export function checkPromptCaps<T>(input: PromptCapInput<T>): PromptCapResult {
  const branded = input.prompts.filter(input.isBranded).length;
  const unbranded = input.prompts.length - branded;
  return {
    branded,
    unbranded,
    overBranded: branded > input.brandedLimit,
    overTotal: input.prompts.length > input.totalLimit,
  };
}

/** Free-text market names the onboarding wizard already sends, mapped to a primary country. */
const MARKET_NAME_TO_CODE: Record<string, string> = {
  india: "IN",
  "united states": "US",
  usa: "US",
  "united kingdom": "GB",
  uk: "GB",
  europe: "DE",
  canada: "CA",
  australia: "AU",
  "middle east": "AE",
  "southeast asia": "SG",
  global: "US",
};

/** Uppercase ISO 3166-1 alpha-2, from a code or a known market name; "US" when neither. */
export function resolveMarketCode(value: unknown, fallback = "US"): string {
  const raw = String(value ?? "").trim();
  if (!raw) return fallback;
  const upper = raw.toUpperCase();
  if (MARKET_RE.test(upper)) return upper;
  return MARKET_NAME_TO_CODE[raw.toLowerCase()] ?? fallback;
}

/** Lowercase ISO 639-1; "en" when missing or malformed. */
export function resolveLanguageCode(value: unknown, fallback = "en"): string {
  const raw = String(value ?? "").trim().toLowerCase();
  return LANGUAGE_RE.test(raw) ? raw : fallback;
}

export function isMarketCode(value: unknown): value is string {
  return typeof value === "string" && MARKET_RE.test(value);
}
