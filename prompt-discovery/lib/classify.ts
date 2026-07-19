import { completeJson } from "@/lib/llm/complete";

// One batched Haiku call classifies every candidate at once: brand relevance
// (+ reason), intent, funnel stage, category, core entity, modifiers.
// Deterministic keyword fallback keeps the run alive when the call fails —
// the pipeline degrades, it never dies.

const FAST_MODEL =
  process.env.ANTHROPIC_FAST_MODEL?.trim() || "claude-haiku-4-5-20251001";

export type Intent =
  | "informational"
  | "commercial"
  | "comparison"
  | "transactional"
  | "navigational"
  | "support";
export type FunnelStage = "awareness" | "consideration" | "decision" | "retention";
export type Category =
  | "Competitor Gaps"
  | "Demand Signals"
  | "Emerging Topics"
  | "Community Questions"
  | "Content Opportunities"
  | "AI-Brainstormed Ideas";

export interface Classification {
  brandRelevance: number; // 0–1
  brandRelevanceReason: string;
  intent: Intent;
  funnelStage: FunnelStage;
  category: Category;
  coreEntity: string | null;
  modifiers: string[];
}

export interface BrandContext {
  brandName: string;
  industry: string;
  productTerms: string[];
  audience: string;
}

const INTENTS: Intent[] = [
  "informational", "commercial", "comparison", "transactional", "navigational", "support",
];
const STAGES: FunnelStage[] = ["awareness", "consideration", "decision", "retention"];
const CATEGORIES: Category[] = [
  "Competitor Gaps", "Demand Signals", "Emerging Topics",
  "Community Questions", "Content Opportunities", "AI-Brainstormed Ideas",
];

export async function classifyCandidates(
  prompts: string[],
  brand: BrandContext
): Promise<Map<string, Classification>> {
  if (prompts.length === 0) return new Map();
  try {
    const response = await completeJson<{
      candidates: Array<{
        prompt: string;
        relevance: number;
        reason: string;
        intent: string;
        stage: string;
        category: string;
        entity: string | null;
        modifiers: string[];
      }>;
    }>({
      model: FAST_MODEL,
      maxTokens: 4000,
      temperature: 0,
      system:
        "You classify search/AI prompts for a brand-visibility tool. Respond with strict JSON only.",
      user: [
        `Brand: ${brand.brandName} — industry: ${brand.industry || "unknown"}; products/terms: ${brand.productTerms.join(", ") || "unknown"}; audience: ${brand.audience || "general consumers"}.`,
        "",
        "For EACH prompt below, return an object with:",
        `- prompt: the exact prompt text`,
        `- relevance: 0-1 — how relevant this prompt is to the brand's products, category, or buyers (0 = unrelated, 1 = core)`,
        `- reason: one short sentence for the relevance score`,
        `- intent: one of ${INTENTS.join("|")}`,
        `- stage: one of ${STAGES.join("|")}`,
        `- category: one of ${CATEGORIES.join("|")}`,
        `- entity: the core product/topic entity (or null)`,
        `- modifiers: meaning-bearing modifiers (audience, geography, product variant, skin type, price tier…) as short strings`,
        "",
        `Return JSON: {"candidates": [...]} with one entry per prompt, same order.`,
        "",
        "Prompts:",
        ...prompts.map((p, i) => `${i + 1}. ${p}`),
      ].join("\n"),
    });

    const map = new Map<string, Classification>();
    for (const item of response.candidates ?? []) {
      if (!item?.prompt) continue;
      map.set(String(item.prompt), {
        brandRelevance: clamp01(Number(item.relevance)),
        brandRelevanceReason: String(item.reason ?? "").slice(0, 300),
        intent: (INTENTS as string[]).includes(item.intent)
          ? (item.intent as Intent)
          : heuristicIntent(String(item.prompt)),
        funnelStage: (STAGES as string[]).includes(item.stage)
          ? (item.stage as FunnelStage)
          : "consideration",
        category: (CATEGORIES as string[]).includes(item.category)
          ? (item.category as Category)
          : "Demand Signals",
        coreEntity: item.entity ? String(item.entity) : null,
        modifiers: Array.isArray(item.modifiers) ? item.modifiers.map(String).slice(0, 6) : [],
      });
    }
    // Any prompt the model skipped falls back to heuristics.
    for (const prompt of prompts) {
      if (!map.has(prompt)) map.set(prompt, heuristicClassification(prompt, brand));
    }
    return map;
  } catch {
    return new Map(prompts.map((p) => [p, heuristicClassification(p, brand)]));
  }
}

export function heuristicIntent(prompt: string): Intent {
  const p = prompt.toLowerCase();
  if (/\bvs\b|\bversus\b|\bcompared?\b|\balternative/.test(p)) return "comparison";
  if (/\bbuy\b|\bprice\b|\bdiscount\b|\bcoupon\b|\border\b/.test(p)) return "transactional";
  if (/\bbest\b|\btop\b|\breview/.test(p)) return "commercial";
  if (/\bhow to\b|\bwhat is\b|\bwhy\b|\bguide\b/.test(p)) return "informational";
  if (/\blogin\b|\bwebsite\b|\bcontact\b/.test(p)) return "navigational";
  return "informational";
}

export function heuristicClassification(
  prompt: string,
  brand: BrandContext
): Classification {
  const p = prompt.toLowerCase();
  const terms = [brand.brandName, brand.industry, ...brand.productTerms]
    .filter(Boolean)
    .map((t) => t.toLowerCase());
  const hits = terms.filter((t) => t.length >= 3 && p.includes(t)).length;
  const relevance = terms.length > 0 ? Math.min(1, 0.35 + hits * 0.3) : 0.5;
  const intent = heuristicIntent(prompt);
  return {
    brandRelevance: Math.round(relevance * 100) / 100,
    brandRelevanceReason: "Heuristic estimate — AI classification unavailable this run.",
    intent,
    funnelStage: intent === "transactional" || intent === "comparison" ? "decision" : "consideration",
    category: "Demand Signals",
    coreEntity: null,
    modifiers: [],
  };
}

function clamp01(v: number): number {
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.5;
}
