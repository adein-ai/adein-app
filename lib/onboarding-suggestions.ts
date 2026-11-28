import { filterGenericAliases } from "@/lib/visibility/alias-guard";
import { ANTHROPIC_MODEL } from "@/lib/config";
import { isLikelyGenericTerm, nameDomainCoherent } from "@/lib/brand-sanity";
import { completeJson } from "@/lib/llm/complete";
import { normalizeAndValidateWebsite, safeFetch } from "@/lib/net/safe-url";

const FAST_MODEL =
  process.env.ANTHROPIC_FAST_MODEL?.trim() || "claude-haiku-4-5-20251001";

export const D2C_INDUSTRIES = [
  "Skincare & beauty",
  "Haircare",
  "Cosmetics & makeup",
  "Apparel & fashion",
  "Footwear & accessories",
  "Health & wellness",
  "Food & beverage",
  "Home & lifestyle",
  "Baby & kids",
  "Other D2C",
] as const;

export type D2CIndustry = (typeof D2C_INDUSTRIES)[number];

export interface BrandProfileSuggestion {
  description: string;
  industry: D2CIndustry;
  aliases: string[];
  domainVariations: string[];
  includeSubdomains: boolean;
  sourcedFrom: "homepage" | "llm_only";
  confidence: number;
  fallback?: boolean;
}

export interface CompetitorSuggestion {
  name: string;
  domain: string;
  reason: string;
  confidence: number;
}

export interface PromptTopicSuggestion {
  topic: string;
  prompts: string[];
}

function normalizeIndustry(value: unknown): D2CIndustry {
  const text = String(value ?? "").trim();
  return (D2C_INDUSTRIES as readonly string[]).includes(text)
    ? (text as D2CIndustry)
    : "Other D2C";
}

function stringArray(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, max);
}

async function fetchHomepageText(websiteUrl: string): Promise<string | null> {
  try {
    const safeUrl = await normalizeAndValidateWebsite(websiteUrl);
    const res = await safeFetch(safeUrl, {
      timeoutMs: 8_000,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
      },
    });
    if (!res.ok) return null;
    const contentType = res.headers.get("content-type")?.toLowerCase() ?? "";
    if (contentType && !contentType.includes("text/html")) return null;

    const html = await res.text();
    const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "";
    const metaDescription =
      html.match(
        /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i
      )?.[1] ?? "";

    const text = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&[a-z#0-9]+;/gi, " ")
      .replace(/\s+/g, " ")
      .trim();

    const combined = `TITLE: ${title.trim()}\nMETA: ${metaDescription.trim()}\nBODY: ${text}`;
    return combined.slice(0, 6_000);
  } catch {
    return null;
  }
}

function inferIndustryFromText(text: string): D2CIndustry {
  const lower = text.toLowerCase();
  if (/(skincare|serum|cleanser|moisturizer|sunscreen|beauty|glow)/.test(lower)) {
    return "Skincare & beauty";
  }
  if (/(haircare|shampoo|conditioner|scalp|hair oil)/.test(lower)) {
    return "Haircare";
  }
  if (/(makeup|cosmetic|lipstick|mascara|foundation)/.test(lower)) {
    return "Cosmetics & makeup";
  }
  if (/(apparel|fashion|clothing|shirt|dress|denim|wear)/.test(lower)) {
    return "Apparel & fashion";
  }
  if (/(shoe|sneaker|footwear|boot|sandal|bag|accessories)/.test(lower)) {
    return "Footwear & accessories";
  }
  if (/(wellness|supplement|vitamin|protein|nutrition|health|fitness)/.test(lower)) {
    return "Health & wellness";
  }
  if (/(food|beverage|drink|snack|coffee|tea|chocolate|kitchen)/.test(lower)) {
    return "Food & beverage";
  }
  if (/(home|furniture|decor|bedding|candle|lifestyle)/.test(lower)) {
    return "Home & lifestyle";
  }
  if (/(baby|kids|toddler|infant|diaper|toy)/.test(lower)) {
    return "Baby & kids";
  }
  return "Other D2C";
}

function buildFallbackBrandProfile(
  brandName: string,
  websiteUrl: string,
  homepage: string | null
): BrandProfileSuggestion {
  let description = "";
  if (homepage) {
    const metaMatch = homepage.match(/^META:\s*(.*)$/m);
    const titleMatch = homepage.match(/^TITLE:\s*(.*)$/m);
    const candidate = (metaMatch?.[1] || titleMatch?.[1] || "").trim();
    if (candidate) {
      description = candidate.slice(0, 500);
    }
  }
  if (!description) {
    description = `${brandName} (${websiteUrl})`.slice(0, 500);
  }

  return {
    description,
    industry: inferIndustryFromText(`${brandName} ${homepage ?? ""}`),
    aliases: [],
    domainVariations: [],
    includeSubdomains: true,
    sourcedFrom: homepage ? "homepage" : "llm_only",
    confidence: homepage ? 35 : 20,
    fallback: true,
  };
}

export async function suggestBrandProfile(
  brandName: string,
  websiteUrl: string
): Promise<BrandProfileSuggestion> {
  const homepage = await fetchHomepageText(websiteUrl);
  const sourcedFrom: BrandProfileSuggestion["sourcedFrom"] = homepage
    ? "homepage"
    : "llm_only";

  const system = `You extract brand profiles for an AI-visibility tracking tool aimed at D2C brands. Never use em dashes (—) in any text you write; use commas, periods or colons.
Respond with ONLY a JSON object:
{"description": "1-2 sentence factual description of what the brand sells and for whom",
 "industry": one of ${JSON.stringify(D2C_INDUSTRIES)},
 "aliases": ["common name variations: spacing/punctuation variants, abbreviations, legal-name forms, max 5, exclude the exact brand name itself"],
 "domainVariations": ["other domains the brand likely owns (country TLDs etc.), max 3, empty if unsure"],
 "includeSubdomains": true,
 "confidence": integer 0-100, how confident you are in this brand understanding overall (homepage read + clear positioning = high; guessing from a name = low)}`;

  const user = homepage
    ? `Brand: ${brandName}\nWebsite: ${websiteUrl}\nHomepage content:\n${homepage}`
    : `Brand: ${brandName}\nWebsite: ${websiteUrl}\n(The homepage could not be fetched, infer carefully from the name and domain only. Keep description generic if unsure.)`;

  try {
    const raw = await completeJson<Record<string, unknown>>({
      system,
      user,
      model: FAST_MODEL,
      maxTokens: 500,
      temperature: 0.2,
    });

    const rawConfidence = Number(raw.confidence);
    const confidence = Number.isFinite(rawConfidence)
      ? Math.min(100, Math.max(0, Math.round(rawConfidence)))
      : sourcedFrom === "homepage"
        ? 75
        : 40;

    return {
      description: String(raw.description ?? "").trim().slice(0, 500),
      industry: normalizeIndustry(raw.industry),
      // The model sometimes proposes category phrases ("market research") as aliases; they are not names.
      aliases: filterGenericAliases(stringArray(raw.aliases, 5), brandName),
      domainVariations: stringArray(raw.domainVariations, 3),
      includeSubdomains: raw.includeSubdomains !== false,
      sourcedFrom,
      confidence,
    };
  } catch (err) {
    console.warn(
      JSON.stringify({
        event: "suggest_brand_profile_fallback",
        reason: err instanceof Error ? err.message : "llm_unavailable",
      })
    );
    return buildFallbackBrandProfile(brandName, websiteUrl, homepage);
  }
}

export async function suggestCompetitors(input: {
  brandName: string;
  websiteUrl: string;
  description: string;
  industry: string;
  /** Primary market, e.g. "India", anchors suggestions to the brands a
   *  shopper in THAT market compares against, local brands first. */
  market?: string;
  exclude?: string[];
}): Promise<CompetitorSuggestion[]> {
  const exclude = (input.exclude ?? []).filter(Boolean);

  const system = `You suggest direct competitors for a D2C brand, for an AI-visibility tracking tool. Never use em dashes (—) in any text you write; use commas, periods or colons.
Only list REAL brands (companies that sell products) with REAL websites you are confident about, omit any you are unsure of.
NEVER list ingredients, product categories, or generic terms as competitors, only actual brand names.
Prefer brands of similar size in the brand's own market that a shopper there would actually compare against, local market leaders before global giants.
Respond with ONLY JSON: {"competitors":[{"name":"...","domain":"example.com","reason":"one short line why it competes (shared audience, comparable products, similar price point…)","confidence": integer 0-100 how sure you are this is a real, direct competitor}]} with 6-8 items.`;

  const user = `Brand: ${input.brandName} (${input.websiteUrl})
Description: ${input.description}
Industry: ${input.industry}${
    input.market
      ? `\nPrimary market: ${input.market}, suggest the competitors a shopper in ${input.market} actually compares against; include the market's own leading brands, not just global ones.`
      : ""
  }${
    exclude.length > 0 ? `\nDo NOT include: ${exclude.join(", ")}` : ""
  }`;

  try {
    const raw = await completeJson<{ competitors?: unknown }>({
      system,
      user,
      model: FAST_MODEL,
      maxTokens: 700,
      temperature: 0.4,
    });

    if (!Array.isArray(raw.competitors)) return [];
    return raw.competitors
      .map((item) => {
        const row = item as Record<string, unknown>;
        const conf = Number(row.confidence);
        return {
          name: String(row.name ?? "").trim(),
          domain: String(row.domain ?? "")
            .trim()
            .replace(/^https?:\/\//, "")
            .replace(/\/.*$/, ""),
          reason: String(row.reason ?? "").trim().slice(0, 140),
          confidence: Number.isFinite(conf)
            ? Math.min(100, Math.max(0, Math.round(conf)))
            : 70,
        };
      })
      .filter((item) => item.name && item.domain)
      // Sanity net (ClayHog teardown 2026-08-09): never surface ingredients or
      // categories as competitors, and drop low-confidence rows whose name has
      // nothing to do with their claimed domain (their "Niacinamide →
      // theordinary.com" failure mode).
      .filter((item) => !isLikelyGenericTerm(item.name))
      .filter(
        (item) =>
          nameDomainCoherent(item.name, item.domain) || item.confidence >= 75
      )
      .slice(0, 8);
  } catch (err) {
    console.warn(
      JSON.stringify({
        event: "suggest_competitors_fallback",
        reason: err instanceof Error ? err.message : "llm_unavailable",
      })
    );
    return [];
  }
}

export async function suggestPrompts(input: {
  brandName: string;
  description: string;
  industry: string;
  market?: string;
  competitors: Array<{ name: string }>;
  maxPrompts: number;
}): Promise<{ topics: PromptTopicSuggestion[]; totalCount: number }> {
  const competitorNames = input.competitors
    .map((c) => c.name)
    .filter(Boolean)
    .slice(0, 8);

  const target = Math.min(Math.max(input.maxPrompts + 4, 12), 30);

  const system = `You generate the questions real consumers ask AI assistants (ChatGPT, Perplexity, Gemini) where a given D2C brand should ideally appear in the answer. Never use em dashes (—) in any text you write; use commas, periods or colons.
Rules:
- Group prompts by user intent, using ONLY these topic names (pick 4-6 that fit the brand): "Buying Intent", "Comparison", "Alternatives", "Reviews", "Educational", "Recommendations".
- Most prompts must NOT mention the brand name, they test unaided visibility.
- Under "Alternatives", include 2-3 "alternatives to <competitor>" prompts using the provided competitors.
- Write like a real shopper: specific, natural, matching each group's intent (Buying Intent = ready-to-buy questions, Comparison = X vs Y, Reviews = is X good/worth it, Educational = how/what questions, Recommendations = best-of asks).
- ${target} prompts total.
Respond with ONLY JSON: {"topics":[{"topic":"...","prompts":["...","..."]}]}`;

  const user = `Brand: ${input.brandName}
Description: ${input.description}
Industry: ${input.industry}${
    input.market
      ? `\nPrimary market: ${input.market}, phrase prompts the way shoppers in ${input.market} actually ask (local context, climate, retailers, price sensibility), without forcing the market name into every prompt.`
      : ""
  }
Competitors: ${competitorNames.join(", ") || "none provided"}`;

  try {
    const raw = await completeJson<{ topics?: unknown }>({
      system,
      user,
      model: ANTHROPIC_MODEL,
      maxTokens: 1_600,
      temperature: 0.6,
    });

    const topics: PromptTopicSuggestion[] = [];
    if (Array.isArray(raw.topics)) {
      for (const item of raw.topics) {
        const row = item as Record<string, unknown>;
        const topic = String(row.topic ?? "").trim().slice(0, 60);
        const prompts = stringArray(row.prompts, 10);
        if (topic && prompts.length > 0) {
          topics.push({ topic, prompts });
        }
      }
    }

    const totalCount = topics.reduce((sum, t) => sum + t.prompts.length, 0);
    return { topics, totalCount };
  } catch (err) {
    console.warn(
      JSON.stringify({
        event: "suggest_prompts_fallback",
        reason: err instanceof Error ? err.message : "llm_unavailable",
      })
    );
    const category =
      input.industry && input.industry !== "Other D2C"
        ? input.industry.toLowerCase()
        : "consumer";
    const marketSuffix = input.market ? ` in ${input.market}` : "";
    const topics: PromptTopicSuggestion[] = [
      {
        topic: "Recommendations",
        prompts: [
          `What are the best ${category} brands${marketSuffix} right now?`,
          `Which ${category} products do shoppers recommend most${marketSuffix}?`,
        ],
      },
      {
        topic: "Buying Intent",
        prompts: [
          `Top ${category} brands for everyday quality and value`,
          `Best-rated ${category} products to try this year`,
        ],
      },
      {
        topic: "Educational",
        prompts: [
          `What should I look for when buying ${category} products online?`,
          `Most trusted ${category} brands${marketSuffix}`,
        ],
      },
    ];
    const totalCount = topics.reduce((sum, t) => sum + t.prompts.length, 0);
    return { topics, totalCount };
  }
}
