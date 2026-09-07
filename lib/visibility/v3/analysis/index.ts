// Stage 2 (analysis) public surface. The only v3 stage that may know the brand.
export { analyseAnswer, type AnalyseDeps, type AnalyseInput } from "./analyse";
export {
  aliasPattern,
  deterministicMatch,
  domainMatchesAny,
  findAliasSpans,
  firstMentionIndex,
  normaliseDomain,
  shoppingMatchesAny,
  type DeterministicInput,
  type DeterministicResult,
} from "./deterministic";
export {
  ANALYSIS_MAX_TOKENS,
  ANALYSIS_SYSTEM_PROMPT,
  extractBrandsWithLlm,
  parseExtraction,
  type LlmAnswerType,
  type LlmBrand,
  type LlmDeps,
  type LlmExtraction,
} from "./llm";
export { isMarketplaceEntity, isMarketplaceName } from "./marketplaces";
