// Stage 2 entry point. Reads a stored raw answer and the brand context, never rewrites or regenerates the answer.
import { buildAliasList, isIndeterminateResponse } from "../../parser";
import { canonicalBrandKey, matchesTrackedName } from "../../strings";
import type { AnalysisResult, BrandContext, DetectedBrand, RawAnswerRow } from "../types";
import {
  deterministicMatch,
  domainMatchesAny,
  findAliasSpans,
  shoppingMatchesAny,
} from "./deterministic";
import { gateSpans, resolvePending, type AcceptedSpan, type GateResult } from "./evidence";
import { extractBrandsWithLlm, type LlmBrand, type LlmDeps, type LlmExtraction } from "./llm";
import { isMarketplaceEntity } from "./marketplaces";

export type AnalyseInput = Pick<
  RawAnswerRow,
  "status" | "prompt_text" | "answer_text" | "citations" | "shopping" | "ads" | "engine"
>;

export type AnalyseDeps = LlmDeps;

/**
 * A stored extraction, reused instead of paying for a new one.
 *
 * The re-analysis path uses this: when detection rules change, the brand-agnostic extraction of
 * an answer has not changed, only what we do with it. Re-running the deterministic half against
 * the stored extraction corrects historical results without a single new vendor call.
 */
export interface StoredExtraction {
  brands: LlmBrand[];
  answerType: LlmExtraction["answerType"];
  model: string | null;
}

interface Entity {
  name: string;
  aliases: string[];
  isTarget: boolean;
  competitorId: string | null;
  /** Raw alias matches before the evidence gate. Diagnostic only. */
  rawHits: number;
  /** Text-only gate verdicts, resolved against answer-level signals below. */
  gate: GateResult;
  /** Spans that cleared the gate. Empty means the brand is not present in the prose. */
  accepted: AcceptedSpan[];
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
  deps: AnalyseDeps = {},
  storedExtraction?: StoredExtraction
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
  const llm: LlmExtraction = storedExtraction
    ? {
        brands: storedExtraction.brands,
        answerType: storedExtraction.answerType,
        complete: null,
        model: storedExtraction.model ?? "",
        inputTokens: null,
        outputTokens: null,
        costUsd: 0,
        status: "ok",
        error: null,
      }
    : await extractBrandsWithLlm({ promptText: raw.prompt_text, answerText }, deps);
  const llmOk = llm.status === "ok";
  const llmBrands = llmOk ? llm.brands : [];

  const targetAliases = buildAliasList(brand.brandName, brand.aliases);
  const unmatchedLlm: LlmBrand[] = [];
  const target: Entity = {
    name: brand.brandName,
    aliases: targetAliases,
    isTarget: true,
    competitorId: null,
    rawHits: det.targetHits,
    gate: det.targetGate,
    accepted: [],
    deterministic: false,
    llm: null,
    cardPresence: det.cardHits.target,
    citationPresence: det.domainHits.target,
  };
  const competitors: Entity[] = brand.competitors.map((c) => ({
    name: c.name,
    aliases: buildAliasList(c.name, c.aliases ?? []),
    isTarget: false,
    competitorId: c.id,
    rawHits: det.competitorHits[c.id] ?? 0,
    gate: det.competitorGates[c.id] ?? { accepted: [], pending: [], rejected: [] },
    accepted: [],
    deterministic: false,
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

  const discovered: Entity[] = unmatchedLlm.map((b) => {
    const spans = findAliasSpans(answerText, [b.name]);
    return {
      name: b.name,
      aliases: [b.name],
      isTarget: false,
      competitorId: null,
      rawHits: spans.length,
      gate: gateSpans(answerText, spans),
      accepted: [],
      deterministic: false,
      llm: b,
      cardPresence: shoppingMatchesAny(shopping, [b.name]),
      citationPresence: citationLabelMatches(b.name, citations),
    };
  });

  // Answer-level corroboration. A name that is also an ordinary word only counts when an
  // independent signal in the same answer agrees the brand is really there.
  for (const entity of [target, ...competitors, ...discovered]) {
    const resolved = resolvePending(entity.gate, {
      llmNamed: entity.llm !== null,
      domainHit: entity.citationPresence,
      cardHit: entity.cardPresence,
    });
    entity.gate = resolved;
    entity.accepted = resolved.accepted;
    entity.deterministic = resolved.accepted.length > 0;
  }

  // Marketplaces only survive as the target or as a competitor the customer tracks on purpose.
  const detected = [target, ...competitors, ...discovered].filter((entity) => {
    if (!entity.deterministic && !entity.llm) return false;
    // The extractor must not reinstate a name the evidence gate rejected. When the only
    // occurrences in the text are descriptive ("a minimalist formula"), the brand is absent
    // unless its own domain or a product card says otherwise.
    if (entity.rawHits > 0 && entity.accepted.length === 0 && !entity.cardPresence && !entity.citationPresence) {
      return false;
    }
    if (entity.isTarget || entity.competitorId) return true;
    return !isMarketplaceEntity(entity.name, brand);
  });

  // Position = order of first mention in the answer text across all detected brands.
  // Only spans that cleared the evidence gate can set a position: a rejected descriptive use
  // early in the answer must never hand the brand position 1.
  // LLM position is only a fallback for names we cannot locate in the text.
  const located = detected
    .map((entity) => ({ entity, index: entity.accepted.length > 0 ? entity.accepted[0].start : null }))
    .filter((e): e is { entity: Entity; index: number } => e.index !== null)
    .sort((a, b) => a.index - b.index || (a.entity.llm?.position ?? Infinity) - (b.entity.llm?.position ?? Infinity));
  const positions = new Map<Entity, number>();
  located.forEach((e, i) => positions.set(e.entity, i + 1));

  // Position comes only from located, gate-cleared text. An unvalidated position asserted by
  // the extractor is not evidence, so a brand we cannot locate carries a null position, which
  // downstream metrics must flag as unavailable rather than read as absence.
  const brands: DetectedBrand[] = detected.map((entity) => ({
    name: entity.name,
    position: positions.get(entity) ?? null,
    sentiment: entity.llm?.sentiment ?? null,
    source: entity.deterministic && entity.llm ? "both" : entity.deterministic ? "deterministic" : "llm",
    isTarget: entity.isTarget,
    competitorId: entity.competitorId,
    cardPresence: entity.cardPresence,
    citationPresence: entity.citationPresence,
  }));

  const targetDetected = detected.includes(target);
  // A prose mention now requires text evidence that cleared the gate. Card and citation
  // presence remain separate signals and are reported in their own fields.
  const proseMention = target.accepted.length > 0;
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
    target_raw_hits: det.targetHits,
    target_rejected: target.gate.rejected.length,
    llm_brands: llmBrands.length,
  };
  if (!llmOk) deterministicHits.llm_failed = 1;

  return {
    // "ok" is a completeness claim: it says a model read this answer and this is what it found.
    // When the extractor could not run (no key, transport failure) or its reply was unusable, we
    // have no such verdict, only the deterministic half. Reporting "ok" with zero extracted brands
    // made "could not analyse" indistinguishable from "analysed and found nothing", and every
    // consumer counted the answer as an observed non-mention, silently depressing the customer's
    // mention rate with a number no model produced. Carrying the extractor's own failure status
    // through (parse_error / error, both already in the AnalysisResult status enum) makes the
    // answer read as indeterminate downstream, which drops it from the denominator instead of
    // scoring it as an absence. The deterministic evidence below is still stored, so a later
    // re-analysis can settle the answer without re-collecting it.
    status: llmOk ? "ok" : llm.status,
    brandMentioned: proseMention,
    brandPosition: proseMention ? (positions.get(target) ?? null) : null,
    brandSentiment: targetDetected ? (target.llm?.sentiment ?? null) : null,
    proseMention,
    cardPresence: det.cardHits.target,
    citationPresence: det.domainHits.target,
    citationVerified,
    indeterminate,
    answerType: llmOk ? llm.answerType : null,
    brands,
    competitorNames,
    mentionSpans: target.accepted,
    deterministicHits,
    model: llm.model,
    inputTokens: llm.inputTokens,
    outputTokens: llm.outputTokens,
    costUsd: llm.costUsd,
    // LLM failure is recorded with its short code. The deterministic findings are kept as
    // evidence, but the row's status above marks the analysis incomplete, so they are never
    // published as if they were a full verdict.
    error: llmOk ? null : llm.error,
  };
}
