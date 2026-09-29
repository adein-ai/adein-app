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

/**
 * Prompts per model call. One call for 45+ candidates ran past the output token cap, the JSON came
 * back cut off, and every prompt fell to the keyword fallback, which rejects anything without a brand
 * or product word (d'you, 2026-09-29: 45 collected, 1 kept). Small batches keep each answer whole.
 */
export const CLASSIFY_BATCH_SIZE = 15;

export interface ClassificationResult {
  classifications: Map<string, Classification>;
  /** Prompts scored by the keyword fallback because their model call failed. */
  fallbackCount: number;
}

/** Classifies in batches; a failed batch falls back to heuristics on its own, the rest keep the model's scores. */
export async function classifyCandidatesDetailed(
  prompts: string[],
  brand: BrandContext,
  classifyBatch: (batch: string[], brand: BrandContext) => Promise<Map<string, Classification> | null> = classifyBatchWithModel
): Promise<ClassificationResult> {
  const classifications = new Map<string, Classification>();
  let fallbackCount = 0;
  for (let i = 0; i < prompts.length; i += CLASSIFY_BATCH_SIZE) {
    const batch = prompts.slice(i, i + CLASSIFY_BATCH_SIZE);
    const result = await classifyBatch(batch, brand);
    for (const prompt of batch) {
      const modelled = result?.get(prompt);
      if (modelled) {
        classifications.set(prompt, modelled);
      } else {
        classifications.set(prompt, heuristicClassification(prompt, brand));
        fallbackCount += 1;
      }
    }
  }
  return { classifications, fallbackCount };
}

export async function classifyCandidates(
  prompts: string[],
  brand: BrandContext
): Promise<Map<string, Classification>> {
  return (await classifyCandidatesDetailed(prompts, brand)).classifications;
}

/** One model call; null when it fails, so the caller falls back for this batch only. */
async function classifyBatchWithModel(
  prompts: string[],
  brand: BrandContext
): Promise<Map<string, Classification> | null> {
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
        `Brand: ${brand.brandName}, industry: ${brand.industry || "unknown"}; products/terms: ${brand.productTerms.join(", ") || "unknown"}; audience: ${brand.audience || "general consumers"}.`,
        "",
        "For EACH prompt below, return an object with:",
        `- prompt: the exact prompt text`,
        `- relevance: 0-1, how relevant this prompt is to the brand's products, category, or buyers (0 = unrelated, 1 = core)`,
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
    // A prompt the model skipped is left out, so the caller falls back for it and counts it.
    return map;
  } catch {
    return null;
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
    brandRelevanceReason: "Heuristic estimate, AI classification unavailable this run.",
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
