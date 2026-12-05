import type { ClassBreakdown, PromptClass } from "@/lib/visibility/prompt-class";
export type Sentiment = "positive" | "neutral" | "mixed" | "negative";

export interface CompetitorDetail {
  name: string;
  position: number | null;
  sentiment: Sentiment;
}

export interface PromptResult {
  prompt: string;
  topic: string;
  mentioned: boolean;
  position: number | null;
  sentiment: Sentiment;
  competitors: string[];
  /** Per-competitor rank + tone within this answer (B1; new scans only). */
  competitorDetails?: CompetitorDetail[];
  answerSummary: string;
  evidence: string;
  citedUrls?: string[];
}

export interface ScoreBreakdown {
  mentionRate: number;
  mentionPoints: number;
  avgPosition: number | null;
  positionPoints: number;
  positionQuality?: number;
  sentimentLabel: string;
  sentimentPoints: number;
  coveragePoints: number;
  llmCoverage?: number;
  totalScore: number;
  scoreVersion?: string;
}

export type ConfidenceTier = "low" | "medium" | "high";

export interface VisibilityConfidence {
  tier: ConfidenceTier;
  message: string | null;
}

export interface VisibilityDelta {
  value: number | null;
  label: "up" | "down" | "flat";
}

export interface OnboardingCompetitorInput {
  companyName: string;
  websiteUrl: string;
}

export interface OnboardingSocialInput {
  platform: "linkedin" | "x" | "instagram" | "youtube" | "other";
  profileUrl: string;
}

export interface OnboardingPromptInput {
  topic: string;
  text: string;
}

export interface OnboardingInput {
  workspaceName: string;
  brandName: string;
  websiteUrl: string;
  primaryIndustry: string;
  goal?: string;
  goals?: string[];
  /** Primary market ("India", "United States"…), stored in brand_profiles.metadata,
   *  shapes competitor/prompt suggestions. See ClayHog teardown 2026-08-09 §4.2. */
  market?: string;
  /** v3 targeting: primary market as uppercase ISO 3166-1 alpha-2 ("IN"); derived from
   *  `market` when absent, "US" when neither resolves. */
  marketCode?: string;
  /** v3 targeting: ISO 639-1 language for prompts ("en" default). */
  language?: string;
  description?: string;
  brandAliases?: string[];
  includeSubdomains?: boolean;
  domainVariations?: string[];
  subdomainUrl?: string;
  socials: OnboardingSocialInput[];
  competitors: OnboardingCompetitorInput[];
  prompts: OnboardingPromptInput[];
}

export interface DashboardTrendPoint {
  date: string;
  label: string;
  score: number;
}

export interface DashboardRankingRow {
  rank: number;
  name: string;
  initials: string;
  color: string;
  /** Index into the dashboard's series palette, so the UI can read a CSS
   *  custom property instead of trusting the stored hex. */
  colorIndex: number;
  mentions: number;
  position: number;
  /** Null until a comparable previous cohort exists for this brand. */
  change: number | null;
  /** null when the row has no scoreable data — never render it as a zero. */
  visibility: number | null;
  /** Share of analysed answers naming this brand first, 0..100, blended by prompt class. Absent on stored legacy rows. */
  firstMentionShare?: number | null;
  sov?: number | null;
  isYou?: boolean;
  /** True until requiredDays of data exist, value shown, flagged as early. */
  insufficientData?: boolean;
  dataDays?: number;
  requiredDays?: number;
}

export interface DashboardTopicRow {
  id: string;
  name: string;
  prompts: number;
  /** null when nothing in the topic could be scored yet. The card prints "not measured yet";
   *  never render a zero where data is missing. */
  score: number | null;
  needsAttention: boolean;
}

export interface DashboardCitationRow {
  id: string;
  domain: string;
  path: string;
  url: string;
  owned: boolean;
  platforms: string[];
  count: number;
}

export interface DashboardPromptAnalysisRow {
  id: string;
  platform: string;
  prompt: string;
  topic: string;
  score: number;
  mentioned: boolean;
  position: number | null;
  sentiment: Sentiment;
  answerSummary: string;
  evidence: string;
  /** false when the stored answer text was not fetched for this view (only the newest rows carry text),
   *  so an empty evidence string is "not loaded", never "no evidence". Absent on legacy rows. */
  textLoaded?: boolean;
  /** true when the engine showed no answer surface for this prompt: a real absence, not an unloaded
   *  answer and not a mention miss inside an answer. Absent on legacy rows. */
  noSurface?: boolean;
  competitors: string[];
  /** v3: Market Visibility class of the prompt. Absent on legacy rows (read as Discovery). */
  promptClass?: PromptClass;
}

export interface DashboardPlatformScore {
  score?: number | null;
  mentionRate: number;
  avgPosition: number | null;
  promptCount: number;
  delta: number;
  /** Required: every producer must state whether the engine actually ran, so
   *  an absent flag can never be read as "it did" and rendered as a zero. */
  hasData: boolean;
  /** false when no previous window score exists, so a 0 delta is "no prior window",
   *  never "steady". Absent on older producers (treated as unknown, shown as a dash). */
  hasPrevious?: boolean;
}

/** Quadrant scatter row: Visibility (x) × position strength (y). Sentiment is
 *  deliberately absent, it is not measurable per entity. Corners read Niche
 *  Players / Leaders / Laggers / Contenders. */
export interface DashboardQuadrantRow {
  name: string;
  visibility: number | null;
  positionStrength: number | null;
  promptCount: number;
  isBrand: boolean;
  colorIndex: number;
}

export interface DashboardMatrixBrandRow {
  name: string;
  initials: string;
  color: string;
  isYou?: boolean;
}

export interface DashboardRadarAxis {
  key: string;
  label: string;
  description: string;
}

export interface DashboardRadarSeries {
  name: string;
  initials: string;
  color: string;
  isYou?: boolean;
  values: Array<number | null>;
}

export interface DashboardRadar {
  axes: DashboardRadarAxis[];
  series: DashboardRadarSeries[];
}

export interface DashboardPayload {
  workspaceSlug: string;
  brandName: string;
  score: number;
  scoreDisplay: number | null;
  confidence: VisibilityConfidence;
  scoreVersion: string;
  delta: number;
  deltaDisplay: VisibilityDelta;
  trend: DashboardTrendPoint[];
  /** Historical mention-rate series per engine. The published headline remains
   * all-engine; these support the Visibility page's explicitly scoped analysis. */
  engineTrends?: Record<string, DashboardTrendPoint[]>;
  matrixReady: boolean;
  ranking: DashboardRankingRow[];
  matrix: {
    platforms: string[];
    brands: DashboardMatrixBrandRow[];
    values: Array<Array<number | null>>;
  };
  topics: DashboardTopicRow[];
  citations: DashboardCitationRow[];
  promptAnalysis: DashboardPromptAnalysisRow[];
  radar: DashboardRadar;
  /** Every tracked competitor plus the brand, uncapped — the radar's top-3
   *  slice is a display cap, the quadrant plots the whole roster. */
  quadrant: DashboardQuadrantRow[];
  activePlatforms: string[];
  platformScores: Record<string, DashboardPlatformScore>;
  lastScanAt: string | null;
  scanCount: number;
  /** Present when the workspace reads the v3 neutral pipeline. */
  v3?: V3DashboardExtras;
}

// ---------------------------------------------------------------------------
// Visibility v3 (neutral two-stage pipeline) dashboard extension. Present only
// when the workspace reads v3 data. Every number carries its sample count;
// null means "not measured", never zero.
// ---------------------------------------------------------------------------
export type V3EngineTileStatus =
  | "active" // has observations in the window
  | "queued" // batch created, results not yet in
  | "pending" // vendor job submitted (collector or Claude batch), waiting
  | "missing" // entitled and configured, but no observation in the window (outage / fallback exhausted)
  | "no_surface" // engine ran, surface absent for every prompt (e.g. no AI Overview shown)
  | "coming_soon" // kill-switched by VISIBILITY_ENGINE_DISABLED
  | "addon" // sold as an add-on, not purchased
  | "not_configured"; // entitled, but the server has no key / dataset / zone for it

export interface V3EngineTile {
  engine: string;
  label: string;
  status: V3EngineTileStatus;
  /** api | browser_collector | api_fallback | null when nothing ran */
  method: string | null;
  /** "consumer interface, IN", "API, IN", "collected via API, IN", "vendor default location" */
  methodLabel: string;
  locationLabel: string;
  /** "preview, API-based" for onboarding/on-demand rows shown before the first collector run */
  previewLabel: string | null;
  score: number | null;
  mentionRate: number | null;
  sampleCount: number;
  expectedCount: number;
  lastObservedAt: string | null;
  /** Model id when the vendor disclosed it; "model not disclosed by interface" for collector rows; null when unknown */
  modelLabel: string | null;
  note: string | null;
  /** Why a tile is missing when the roster knows: "collector_opt_out" (collector-only engine, workspace opted out). */
  reason: string | null;
  /**
   * Set only while a scan is running on a workspace whose tiles follow the newest scan:
   * "updated" = this engine already finished in the running scan and the tile shows that result;
   * "updating" = this engine is still running and the tile still shows the previous scan;
   * "no_result" = this engine finished without a usable answer, so the previous figure stays.
   */
  liveState?: "updated" | "updating" | "no_result" | null;
  /** Mention rate per prompt class, 0..100; `score` is their 80 / 10 / 10 blend. Null parts: nothing to measure. */
  byClass?: ClassBreakdown;
}

export interface V3Coverage {
  observed: number;
  /** prompts x entitled engines x scheduled runs in the window */
  expected: number;
  ratio: number | null;
  windowDays: number;
}

export interface V3BrandBattle {
  promptCount: number;
  /** Analysed (non-indeterminate) branded answers; the rows and the mention rate use the same set. */
  sampleCount: number;
  mentionRate: number | null;
  score: number | null;
  rows: Array<{ prompt: string; engine: string; mentioned: boolean; position: number | null; sampledAt: string }>;
}

export interface V3ActiveBatch {
  batchId: string;
  kind: string;
  createdAt: string;
  runs: Array<{ engine: string; status: string; method: string; okCount: number; expectedCount: number; deliveredCount: number }>;
  /** true when every run is in a terminal state */
  settled: boolean;
}

export interface V3VerbatimAnswer {
  rawAnswerId: string;
  engine: string;
  method: string;
  methodLabel: string;
  prompt: string;
  answerText: string;
  citations: Array<{ url: string; domain: string; verified: boolean }>;
  /** null while the analysis is pending or unusable; never coerced to false */
  brandMentioned: boolean | null;
  brandPosition: number | null;
  cardPresence: boolean | null;
  citationPresence: boolean | null;
  sentiment: string | null;
  /** Branded prompt: counted in the Mentions verdict like every prompt, also shown on Brand Battle. */
  isBranded: boolean;
  generatedAt: string;
  /** Why each mention in this answer was counted, so the verdict can be inspected rather than trusted. */
  mentionEvidence?: V3MentionEvidence[];
  /** True when the brand was mentioned but no position could be determined. */
  positionUnavailable?: boolean;
  /** Whether this answer is eligible to feed the published headline, and why not when it is not. */
  headlineEligible?: boolean;
  runKind?: string;
}

/** One counted mention, with the sentence it was counted from. */
export interface V3MentionEvidence {
  /** unambiguous | proper_noun | possessive | brand_marker | list_item | corroborated */
  kind: string;
  /** The matched alias, as it appears in the text. */
  alias: string;
  /** Surrounding sentence, trimmed. */
  snippet: string;
}

export interface V3DashboardExtras {
  pipeline: "v3";
  /**
   * Overview engine cards only, and only while a scan is running: the roster with each finished
   * engine's result from that scan. Every other surface keeps reading `roster`, which stays on the
   * same answers as the headline. Null when no scan is running.
   */
  liveRoster?: V3EngineTile[] | null;
  /** All configured prompts, including branded prompts and those without answers. */
  configuredPromptCount?: number;
  /** Totals before the displayed source list is capped. */
  citationSummary?: {
    /** Citation occurrences pointing to any source in the reporting cohort. */
    totalCount: number;
    /** Distinct cited URLs/domains after canonicalisation. */
    sourceCount: number;
    /** Citation occurrences pointing to the workspace's own domain. */
    ownedCount: number;
    /** Distinct cited URLs/domains owned by the workspace. */
    ownedSourceCount: number;
  };
  market: string;
  language: string;
  plan: "standard" | "pro";
  /** "monitored daily, every prompt refreshed weekly" etc. Never "daily scan". */
  cadenceCopy: string;
  windowDays: number;
  /** The one answer set every number on the page is computed from (lib/visibility/v3/reporting-scope.ts). */
  reportingScope?: {
    mode: "latest_scan" | "published_period" | "rolling_window";
    label: string;
    start: string | null;
    end: string | null;
    /** Temporary: recomputed published period does not match the stored figure (cohort not stored yet). */
    mismatch: {
      publishedMentioned: number;
      publishedAnalysed: number;
      recomputedMentioned: number;
      recomputedAnalysed: number;
    } | null;
  };
  sampleCount: number;
  coverage: V3Coverage;
  /** Set client-side when the dashboard is filtered to one engine: the sample line beneath a
   *  per-engine headline must name that engine's own sample, never the all-engine total. */
  engineFilter?: { engine: string; label: string; sampleCount: number };
  /** Discovery / Comparison / Branded mention rates behind the headline Visibility, 0..100. */
  visibilityByClass?: ClassBreakdown;
  /** Next dates (YYYY-MM-DD, UTC) a new trend reading is due, soonest first; empty when none is scheduled. */
  upcomingReadings?: string[];
  roster: V3EngineTile[];
  brandBattle: V3BrandBattle | null;
  activeBatch: V3ActiveBatch | null;
  /** Timeline markers where an engine's collection method changed within the window */
  methodChanges: Array<{ date: string; engine: string; from: string; to: string }>;
  /** Most recent verbatim answers for the Mentions page (never summaries) */
  verbatim: V3VerbatimAnswer[];
  /** Stored answers (status ok) in the window across every series, the denominator behind `verbatim` */
  verbatimTotal: number;
  onDemand: { used: number; limit: number; resetsOn: string };
  /** Shown while only preview (onboarding / on-demand API) rows exist */
  previewNotice: string | null;
  /** Published rolling headlines, oldest first. One point per published period, never per day. */
  publishedSeries?: V3PublishedPoint[];
  /** How the published headline changed, worded for display. Never says "significant". */
  publishedChange?: V3PublishedChange;
  /** Set while a completed batch is being checked before it may be published. */
  headlineVerifying?: boolean;
  /**
   * True when the headline on screen is the published figure. False means nothing has been
   * published yet and the number is the window so far, which must be labelled as such.
   */
  headlineIsPublished?: boolean;
  /** The most recent manual fresh check. Reported on its own, never merged into the headline. */
  latestFreshCheck?: V3FreshCheck | null;
}

/** One published period. The unit the charts and the change indicators are built from. */
export interface V3PublishedPoint {
  periodStart: string;
  periodEnd: string;
  visibility: number;
  mentionedAnswers: number;
  analysedAnswers: number;
  prominence: number | null;
  smoothedProminence: number | null;
  /** Mentions in this period whose position could not be determined. */
  positionUnavailable: number;
  methodologyVersion: string;
  batchKey: string;
  verifiedAt: string;
  /** Per-class mention rates behind `visibility`. Set on scan points built from stored answers; absent on stored publications. */
  byClass?: ClassBreakdown;
}

export interface V3PublishedChange {
  /** Percentage points. Always available, even when the direction is not asserted. */
  deltaPoints: number | null;
  confirmed: boolean;
  label: string;
  detail: string;
}

/** A manual run. Its own result, its own timestamp, no effect on the published figure. */
export interface V3FreshCheck {
  observedAt: string;
  visibility: number | null;
  mentionedAnswers: number;
  analysedAnswers: number;
  prominence: number | null;
  positionUnavailable: number;
}
