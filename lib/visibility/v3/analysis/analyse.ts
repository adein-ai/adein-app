// Stage 2 entry point. Reads a stored raw answer and the brand context, never rewrites or regenerates the answer.
import { buildAliasList, isIndeterminateResponse } from "../../parser";
import { canonicalBrandKey, matchesTrackedName } from "../../strings";
import type { AnalysisResult, BrandContext, DetectedBrand, RawAnswerRow } from "../types";
import {
  deterministicMatch,
  domainMatchesAny,
  firstMentionIndex,
  shoppingMatchesAny,
} from "./deterministic";
import { extractBrandsWithLlm, type LlmBrand, type LlmDeps } from "./llm";
import { isMarketplaceEntity } from "./marketplaces";

export type AnalyseInput = Pick<
  RawAnswerRow,
  "status" | "prompt_text" | "answer_text" | "citations" | "shopping" | "ads" | "engine"
>;

export type AnalyseDeps = LlmDeps;

interface Entity {
  name: string;
  aliases: string[];
  isTarget: boolean;
  competitorId: string | null;
  deterministic: boolean;
  llm: LlmBrand | null;
  cardPresence: boolean;
  citationPresence: boolean;
}

function emptyResult(overrides: Partial<AnalysisResult>): AnalysisResult {
  return {
    status: "ok",
    brandMentioned: false,
    brandPosition: null,
    brandSentiment: null,
    proseMention: false,
    cardPresence: false,
    citationPresence: false,
    citationVerified: false,
    indeterminate: false,
    answerType: null,
    brands: [],
    competitorNames: [],
    mentionSpans: [],
    deterministicHits: {},
    model: null,
    inputTokens: null,
    outputTokens: null,
    costUsd: 0,
    error: null,
    ...overrides,
  };
}

function matchesAnyAlias(name: string, aliases: string[]): boolean {
  return aliases.some((alias) => matchesTrackedName(name, alias));
}

/** Cheap citation heuristic for brands we have no domain for: the host label equals the compact brand key. */
function citationLabelMatches(name: string, citations: AnalyseInput["citations"]): boolean {
  const compact = canonicalBrandKey(name).replace(/ /g, "");
  if (compact.length < 3) return false;
  return citations.some((c) => {
    const label = (c.domain ?? "").split(".")[0].replace(/[^a-z0-9]/g, "");
    return label.length > 0 && label === compact;
  });
}

export async function analyseAnswer(
  raw: AnalyseInput,
  brand: BrandContext,
  deps: AnalyseDeps = {}
): Promise<AnalysisResult> {
  if (raw.status === "no_surface") {
    return emptyResult({ answerType: "no_surface" });
  }
  const answerText = (raw.answer_text ?? "").trim();
  if (raw.status === "error") {
    return emptyResult({ status: "skipped", error: "raw_answer_error" });
  }
  if (!answerText) {
    return emptyResult({ status: "skipped", error: "empty_answer" });
  }

  const citations = raw.citations ?? [];
  const shopping = raw.shopping ?? [];
  const det = deterministicMatch({ answerText, citations, shopping }, brand);
  const llm = await extractBrandsWithLlm({ promptText: raw.prompt_text, answerText }, deps);
  const llmOk = llm.status === "ok";
  const llmBrands = llmOk ? llm.brands : [];

  const targetAliases = buildAliasList(brand.brandName, brand.aliases);
  const unmatchedLlm: LlmBrand[] = [];
  const target: Entity = {
    name: brand.brandName,
    aliases: targetAliases,
    isTarget: true,
    competitorId: null,
    deterministic: det.targetHits > 0,
    llm: null,
    cardPresence: det.cardHits.target,
    citationPresence: det.domainHits.target,
  };
  const competitors: Entity[] = brand.competitors.map((c) => ({
    name: c.name,
    aliases: buildAliasList(c.name),
    isTarget: false,
    competitorId: c.id,
    deterministic: (det.competitorHits[c.id] ?? 0) > 0,
    llm: null,
    cardPresence: det.cardHits.competitors.includes(c.id),
    citationPresence: det.domainHits.competitors.includes(c.id),
  }));

  // Map each LLM brand onto the target, a tracked competitor, or keep it as a discovery.
  for (const llmBrand of llmBrands) {
    if (matchesAnyAlias(llmBrand.name, targetAliases)) {
      if (!target.llm) target.llm = llmBrand;
      continue;
    }
    const competitor = competitors.find((c) => matchesAnyAlias(llmBrand.name, c.aliases));
    if (competitor) {
      if (!competitor.llm) competitor.llm = llmBrand;
      continue;
    }
    if (unmatchedLlm.some((u) => matchesTrackedName(u.name, llmBrand.name))) continue;
    unmatchedLlm.push(llmBrand);
  }

  const discovered: Entity[] = unmatchedLlm.map((b) => ({
    name: b.name,
    aliases: [b.name],
    isTarget: false,
    competitorId: null,
    deterministic: false,
    llm: b,
    cardPresence: shoppingMatchesAny(shopping, [b.name]),
    citationPresence: citationLabelMatches(b.name, citations),
  }));

  // Marketplaces only survive as the target or as a competitor the customer tracks on purpose.
  const detected = [target, ...competitors, ...discovered].filter((entity) => {
    if (!entity.deterministic && !entity.llm) return false;
    if (entity.isTarget || entity.competitorId) return true;
    return !isMarketplaceEntity(entity.name, brand);
  });

  // Position = order of first mention in the answer text across all detected brands.
  // LLM position is only a fallback for names we cannot locate in the text.
  const located = detected
    .map((entity) => ({ entity, index: firstMentionIndex(answerText, entity.aliases) }))
    .filter((e): e is { entity: Entity; index: number } => e.index !== null)
    .sort((a, b) => a.index - b.index || (a.entity.llm?.position ?? Infinity) - (b.entity.llm?.position ?? Infinity));
  const positions = new Map<Entity, number>();
  located.forEach((e, i) => positions.set(e.entity, i + 1));

  const brands: DetectedBrand[] = detected.map((entity) => ({
    name: entity.name,
    position: positions.get(entity) ?? entity.llm?.position ?? null,
    sentiment: entity.llm?.sentiment ?? null,
    source: entity.deterministic && entity.llm ? "both" : entity.deterministic ? "deterministic" : "llm",
    isTarget: entity.isTarget,
    competitorId: entity.competitorId,
    cardPresence: entity.cardPresence,
    citationPresence: entity.citationPresence,
  }));

  const targetDetected = detected.includes(target);
  const proseMention = targetDetected;
  const citationVerified =
    det.domainHits.target && citations.some((c) => c.verified && domainMatchesAny(c.domain, brand.domains));
  const indeterminate = detected.length === 0 && isIndeterminateResponse(answerText);

  const competitorNames: string[] = [];
  for (const entity of detected) {
    if (entity.isTarget) continue;
    if (!competitorNames.some((n) => matchesTrackedName(n, entity.name))) competitorNames.push(entity.name);
  }

  const deterministicHits: Record<string, number> = {
    target: det.targetHits,
    target_domain: det.domainHits.target ? 1 : 0,
    target_card: det.cardHits.target ? 1 : 0,
    ...det.competitorHits,
    llm_brands: llmBrands.length,
  };
  if (!llmOk) deterministicHits.llm_failed = 1;

  return {
    status: "ok",
    brandMentioned: proseMention,
    brandPosition: targetDetected ? (positions.get(target) ?? target.llm?.position ?? null) : null,
    brandSentiment: targetDetected ? (target.llm?.sentiment ?? null) : null,
    proseMention,
    cardPresence: det.cardHits.target,
    citationPresence: det.domainHits.target,
    citationVerified,
    indeterminate,
    answerType: llmOk ? llm.answerType : null,
    brands,
    competitorNames,
    mentionSpans: det.targetSpans,
    deterministicHits,
    model: llm.model,
    inputTokens: llm.inputTokens,
    outputTokens: llm.outputTokens,
    costUsd: llm.costUsd,
    // LLM failure is recorded, not fatal: the deterministic result still stands.
    error: llmOk ? null : llm.error,
  };
}
