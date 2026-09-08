import type {
  CollectionMethod,
  EngineId,
  RawAnswerStatus,
  RunKind,
  RunStatus,
  SearchMode,
  Sentiment,
} from "./constants";

export type { CollectionMethod, EngineId, RawAnswerStatus, RunKind, RunStatus, SearchMode, Sentiment };

/** Exactly what goes to an engine. Built ONLY by request-builder.ts. Never carries brand data. */
export interface NeutralRequest {
  engine: EngineId;
  promptText: string;
  promptHash: string;
  market: string; // ISO 3166-1 alpha-2, uppercase
  language: string; // ISO 639-1, lowercase
  systemLine: string;
  generationVersion: string;
  /** sha256 of the canonical request envelope; proves neutrality in the calibration harness. */
  requestHash: string;
}

export interface CanonicalCitation {
  url: string; // tracking params stripped, fragment dropped
  domain: string; // registrable host, lowercase, no www.
  title: string | null;
  position: number | null; // vendor position when given, else order of appearance
  /** true when the engine itself returned the URL as a citation; false when extracted from text. */
  verified: boolean;
}

export interface ShoppingItem {
  title: string;
  seller: string | null;
  price: number | null;
  currency: string | null;
  link: string | null;
  rating: number | null;
}

export interface AdItem {
  title: string | null;
  url: string | null;
  advertiser: string | null;
}

/** Common envelope every adapter (API or collector) returns for one prompt. */
export interface EngineAnswer {
  status: RawAnswerStatus;
  model: string | null;
  searchUsed: boolean | null;
  searchMode: SearchMode;
  searchQueries: string[];
  citations: CanonicalCitation[];
  sourcesConsulted: CanonicalCitation[];
  shopping: ShoppingItem[];
  ads: AdItem[];
  answerText: string | null;
  answerMarkdown: string | null;
  answerSectionHtml: string | null;
  pageBuildId: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  cachedInputTokens: number | null;
  searchUnits: number | null;
  costUsd: number;
  latencyMs: number | null;
  error: string | null;
  vendorJobId: string | null;
  generatedAt: string; // ISO
}

export interface RunRow {
  id: string;
  workspace_id: string;
  batch_id: string;
  kind: RunKind;
  /** True for fresh checks and every non-scheduled kind; they never move the published headline. */
  excluded_from_headline: boolean;
  engine: EngineId;
  collection_method: CollectionMethod;
  market: string;
  language: string;
  status: RunStatus;
  run_key: string;
  scheduled_for: string; // YYYY-MM-DD UTC
  vendor: string | null;
  vendor_job_id: string | null;
  /**
   * One vendor job per prompt, in submission order, index-aligned with submitted_jobs.
   * Populated only by vendors that issue a job per prompt (Oxylabs); empty for Bright Data and
   * Claude batches, which have a single vendor_job_id for the whole run.
   */
  vendor_job_ids: string[];
  deadline_at: string | null;
  locked_at: string | null;
  locked_by: string | null;
  attempt: number;
  storage_attempt?: number;
  recovery_attempt?: number;
  recovery_after?: string | null;
  submission_uncertain?: boolean;
  fallback_of: string | null;
  fallback_reason: string | null;
  prompt_ids: string[];
  /**
   * The exact ordered job list handed to an asynchronous vendor (collector job or Claude batch) at
   * submit time (R2-L1). Completion maps vendor records against THIS list, never against a reload of
   * kb_prompts, so a prompt deleted or edited in flight can never receive another prompt's answer.
   * Null for inline runs and for rows created before the column existed.
   */
  submitted_jobs: PromptJob[] | null;
  expected_count: number;
  delivered_count: number;
  ok_count: number;
  no_surface_count: number;
  error_count: number;
  generation_version: string;
  analysis_version: string | null;
  score_version: string;
  cost_usd: number;
  error: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface RawAnswerRow {
  id: string;
  workspace_id: string;
  run_id: string;
  prompt_id: string | null;
  prompt_text: string;
  prompt_hash: string;
  is_branded: boolean;
  request_hash: string;
  engine: EngineId;
  model: string | null;
  collection_method: CollectionMethod;
  vendor: string | null;
  vendor_job_id: string | null;
  market: string;
  language: string;
  status: RawAnswerStatus;
  search_used: boolean | null;
  search_mode: SearchMode;
  search_queries: string[];
  citations: CanonicalCitation[];
  sources_consulted: CanonicalCitation[];
  shopping: ShoppingItem[];
  ads: AdItem[];
  answer_text: string | null;
  answer_markdown: string | null;
  answer_section_html: string | null;
  page_build_id: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  cached_input_tokens: number | null;
  search_units: number | null;
  cost_usd: number;
  latency_ms: number | null;
  error: string | null;
  generation_version: string;
  generated_at: string;
  created_at: string;
}

export interface DetectedBrand {
  name: string;
  position: number | null; // mention order across all detected brands, 1 = first
  sentiment: Sentiment | null;
  /** deterministic = alias/domain match; llm = Haiku extraction; both = agreed. */
  source: "deterministic" | "llm" | "both";
  isTarget: boolean;
  competitorId: string | null;
  cardPresence: boolean;
  citationPresence: boolean;
}

export interface MentionSpan {
  start: number;
  end: number;
  alias: string;
  /**
   * Why this match was counted as a brand mention. Present on every span written after the
   * 2026-09-08 detection fix; absent on rows analysed before it, which is how the read model
   * tells the two analysis versions apart.
   */
  evidence?: import("./analysis/evidence").EvidenceKind;
  /** Surrounding text, so a customer can see the sentence the mention was counted from. */
  snippet?: string;
}

export interface AnalysisResult {
  status: "ok" | "parse_error" | "error" | "skipped";
  brandMentioned: boolean;
  brandPosition: number | null;
  brandSentiment: Sentiment | null;
  proseMention: boolean;
  cardPresence: boolean;
  citationPresence: boolean;
  citationVerified: boolean;
  indeterminate: boolean;
  answerType: "list" | "single" | "explanatory" | "refusal" | "no_surface" | null;
  brands: DetectedBrand[];
  competitorNames: string[];
  mentionSpans: MentionSpan[];
  deterministicHits: Record<string, number>;
  model: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  costUsd: number;
  error: string | null;
}

export interface AnalysisRow extends Omit<AnalysisResult, "brandMentioned" | "brandPosition" | "brandSentiment" | "proseMention" | "cardPresence" | "citationPresence" | "citationVerified" | "competitorNames" | "mentionSpans" | "deterministicHits" | "inputTokens" | "outputTokens" | "costUsd" | "answerType"> {
  id: string;
  workspace_id: string;
  raw_answer_id: string;
  run_id: string;
  analysis_version: string;
  brand_mentioned: boolean;
  brand_position: number | null;
  brand_sentiment: Sentiment | null;
  prose_mention: boolean;
  card_presence: boolean;
  citation_presence: boolean;
  citation_verified: boolean;
  answer_type: string | null;
  competitor_names: string[];
  mention_spans: MentionSpan[];
  deterministic_hits: Record<string, number>;
  input_tokens: number | null;
  output_tokens: number | null;
  cost_usd: number;
  created_at: string;
}

/** Brand context for the analysis stage only. Must never reach request-builder or an engine adapter. */
export interface BrandContext {
  workspaceId: string;
  brandName: string;
  aliases: string[];
  domains: string[];
  competitors: Array<{ id: string; name: string; domain: string | null; aliases?: string[] }>;
  /** True when the customer itself is a marketplace; disables the marketplace exclusion for its own name. */
  isMarketplace: boolean;
}

export interface WorkspaceRoster {
  workspaceId: string;
  plan: "standard" | "pro";
  market: string;
  markets: string[];
  language: string;
  collectorOptOut: boolean;
  /** Engines the workspace is entitled to (plan + addons), minus kill-switched ones. */
  entitledEngines: EngineId[];
  /** Engines hidden by VISIBILITY_ENGINE_DISABLED; shown as "coming soon". */
  disabledEngines: EngineId[];
  /** Engines sold as add-ons but not purchased; shown as upsell tiles. */
  availableAddons: EngineId[];
  /** Entitled engines whose API key or collector dataset is missing; never scheduled, shown as "unavailable". */
  unconfiguredEngines: EngineId[];
  /**
   * Collector-only engines (AI Overviews, AI Mode, Copilot) the workspace is entitled to but opted out of
   * (brand_profiles.collector_opt_out). Never scheduled, never substituted with an API; the read model
   * reports them as status "missing" with reason "collector_opt_out".
   */
  optedOutEngines: EngineId[];
  /** Why an entitled engine is missing from `entitledEngines`; keyed by engine id. */
  missingReasons: Partial<Record<EngineId, RosterMissingReason>>;
}

export type RosterMissingReason = "collector_opt_out" | "not_configured" | "disabled";

export interface SpendEvent {
  workspaceId: string;
  feature: "visibility_v3";
  stage: "generation" | "analysis" | "canary" | "shadow";
  engine: EngineId | "analysis";
  model: string | null;
  vendor: string | null;
  collectionMethod: CollectionMethod | null;
  runId: string | null;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  searchUnits: number;
  costUsd: number;
}

/** A queued unit of work for the worker pool. */
export interface PromptJob {
  promptId: string | null;
  promptText: string;
  promptHash: string;
  isBranded: boolean;
}

export interface CollectorJobRecord {
  /** vendor's per-input index, used to map records back to prompts */
  index: number;
  raw: Record<string, unknown>;
}

export interface CollectorTriggerResult {
  vendorJobId: string;
  submittedAt: string;
}

export interface CollectorProgress {
  status: "running" | "ready" | "failed" | "unknown";
  records: number | null;
  errors: number | null;
  raw: Record<string, unknown>;
}
