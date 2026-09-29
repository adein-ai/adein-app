// Read model for the v3 neutral pipeline: joins visibility_raw_answers with their analyses and
// maps them onto the legacy VisibilitySampleInput shape so scoring, confidence and the dashboard
// builders are reused unchanged. Everything that decides what counts lives here as a pure
// function over in-memory rows; loadV3Samples / loadActiveBatch only fetch.
//
// Counting rules (founder decisions 2026-09-07):
//   - status = 'no_surface' is an observation: mentioned = false, indeterminate = false, but it
//     carries no position and so never enters a position average.
//   - status = 'error' rows and ok rows without an analysis are NOT samples. Missing stays
//     missing; a gap is never rendered as a zero.
//   - Every prompt feeds Visibility, branded included (founder call 2026-09-29). Branded rows
//     also feed Brand Battle.
//   - Series never mix: see splitSeries.
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildCitationUrl, isOwnedDomain } from "@/lib/citations";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import type {
  DashboardCitationRow,
  V3ActiveBatch,
  V3BrandBattle,
  V3Coverage,
  V3DashboardExtras,
  V3EngineTile,
  V3EngineTileStatus,
  V3VerbatimAnswer,
} from "@/lib/types";
import { aggregateByPlatform, aggregateVisibility } from "../aggregator";
import type { VisibilitySampleInput } from "../types";
import { promptClassFromFlag } from "./prompt-classifier";
import { rateOf, weightedByClass } from "../prompt-class";
import {
  ANALYSIS_VERSION,
  COLLECTION_METHOD_LABELS,
  COLLECTION_METHODS,
  COLLECTOR_ONLY_ENGINES,
  ENGINE_IDS,
  ENGINE_LABELS,
  OPEN_RUN_STATUSES,
  feedsPublishedHeadline,
  SCORE_VERSION_V3,
  type CollectionMethod,
  type EngineId,
  type RunKind,
  type RunStatus,
} from "./constants";
import { nextUtcMonthStart, utcDay } from "./hash";
import { cadenceCopy, v3LimitsForPlan } from "./plans";
import { hasVendorJob } from "./worker";
import { methodFor } from "./roster";
import type { AnalysisRow, RawAnswerRow, RunRow, WorkspaceRoster } from "./types";

// ---- shapes ------------------------------------------------------------------------------------

/**
 * Raw answer without the heavy vendor blobs (markdown, html, shopping, ads). answer_text is only
 * loaded for the most recent TEXT_ROWS_CAP ok rows (the verbatim feed and the evidence excerpts);
 * every other row carries null there, which the builders treat as "text not loaded", never as
 * "no answer".
 */
export type V3RawRow = Omit<
  RawAnswerRow,
  "answer_markdown" | "answer_section_html" | "sources_consulted" | "shopping" | "ads" | "search_queries" | "page_build_id"
>;

export type V3RunLite = Pick<
  RunRow,
  | "id"
  | "batch_id"
  | "kind"
  | "status"
  | "engine"
  | "collection_method"
  | "vendor_job_id"
  | "vendor_job_ids"
  | "market"
  | "created_at"
  | "expected_count"
  | "delivered_count"
  | "ok_count"
>;

export interface V3ReadRow {
  raw: V3RawRow;
  analysis: AnalysisRow | null;
  run: V3RunLite;
}

export interface EngineSeries {
  engine: EngineId;
  /** Method whose rows feed the headline for this engine; null when nothing was observed. */
  primaryMethod: CollectionMethod | null;
  primary: V3ReadRow[];
  byMethod: Record<CollectionMethod, V3ReadRow[]>;
}

export interface SeriesSplit {
  byEngine: Map<EngineId, EngineSeries>;
  /** Rows across all engines that feed the headline. */
  primary: V3ReadRow[];
  /** Rows shown in their own labelled series, never merged into the primary trend. */
  secondary: V3ReadRow[];
}

export interface V3PromptCounts {
  unbranded: number;
  branded: number;
}

export interface V3SampleSet {
  samples: VisibilitySampleInput[];
  brandBattle: VisibilitySampleInput[];
  rows: V3ReadRow[];
  series: SeriesSplit;
  runs: V3RunLite[];
  prompts: V3PromptCounts;
  topicByPromptId: Map<string, string>;
}

export interface ReadModelDeps {
  supabase: SupabaseClient | null;
  now: () => Date;
}

/** Run kinds the dashboard reads. Canary and shadow runs are QA-only and never shown. */
export const READ_RUN_KINDS: readonly RunKind[] = ["scheduled", "on_demand", "onboarding"];

// answer_text is deliberately absent: it is up to 40k chars per row and is fetched separately
// for the capped verbatim subset only (S7).
const RAW_COLUMNS = [
  "id", "workspace_id", "run_id", "prompt_id", "prompt_text", "prompt_hash", "is_branded", "request_hash",
  "engine", "model", "collection_method", "vendor", "vendor_job_id", "market", "language", "status",
  "search_used", "search_mode", "citations", "input_tokens", "output_tokens",
  "cached_input_tokens", "search_units", "cost_usd", "latency_ms", "error", "generation_version",
  "generated_at", "created_at",
].join(", ");

const RUN_COLUMNS = [
  // vendor_job_ids as well as vendor_job_id: an Oxylabs run carries its ids in the list column,
  // and the tile status asks whether a vendor job exists in EITHER shape.
  "id", "batch_id", "kind", "status", "engine", "collection_method", "vendor_job_id", "vendor_job_ids", "market", "created_at",
  "expected_count", "delivered_count", "ok_count",
].join(", ");

const PAGE_SIZE = 1000;
/** Hard ceiling on raw rows read per dashboard load (Pro: 80 prompts x 7 engines x 5 markets x ~5 refreshes = 14k). */
export const MAX_RAW_ROWS = 20_000;
/** Analyses are fetched per chunk of raw ids; PostgREST caps a page at 1000, so every chunk is paged too. */
export const ANALYSIS_ID_CHUNK = 200;
/** Ok rows (newest first) whose answer_text is loaded: the verbatim feed plus evidence excerpts. */
export const TEXT_ROWS_CAP = 60;
const VERBATIM_LIMIT = 20;
const EVIDENCE_CHARS = 280;
export const MODEL_NOT_DISCLOSED = "model not disclosed by interface";
export const PREVIEW_LABEL = "preview, API-based";
export const VENDOR_DEFAULT_LOCATION = "vendor default location";
/** Roster reason attached to a missing tile when the workspace opted out of the collector. */
export const REASON_COLLECTOR_OPT_OUT = "collector_opt_out";

function defaultDeps(): ReadModelDeps {
  return { supabase: getSupabaseAdmin(), now: () => new Date() };
}

// ---- pure helpers ------------------------------------------------------------------------------

export function windowStartFor(now: Date, windowDays: number): Date {
  const start = new Date(now);
  start.setUTCDate(start.getUTCDate() - Math.max(1, Math.floor(windowDays)));
  return start;
}

export function isOpenRunStatus(status: string): boolean {
  return OPEN_RUN_STATUSES.includes(status as RunStatus);
}

/** An observation exists when the engine answered (analysed) or showed no surface at all. */
export function isObservedRow(row: Pick<V3ReadRow, "raw" | "analysis">): boolean {
  if (row.raw.status === "no_surface") return true;
  return row.raw.status === "ok" && row.analysis !== null;
}

/** Rows with a chatty-but-unusable analysis (parse_error / error / skipped) are indeterminate, not zero. */
export function analysisIndeterminate(analysis: AnalysisRow | null): boolean {
  if (!analysis) return true;
  return analysis.indeterminate || analysis.status !== "ok";
}

/**
 * Rows the prompt tables may print a verdict for: observed, and either "no surface" (a real
 * absence) or an ok answer whose analysis is usable. An indeterminate analysis is observed for
 * coverage but has no verdict, so it must never reach a table as "Not mentioned" with a score.
 */
export function isVerdictRow(row: Pick<V3ReadRow, "raw" | "analysis">): boolean {
  if (!isObservedRow(row)) return false;
  if (row.raw.status === "no_surface") return true;
  return !analysisIndeterminate(row.analysis);
}

export function rowToSample(row: V3ReadRow, topic: string): VisibilitySampleInput {
  const { raw, analysis } = row;
  const noSurface = raw.status === "no_surface";
  const mentioned = noSurface ? false : Boolean(analysis?.brand_mentioned);
  return {
    platform: raw.engine,
    topic: topic.trim() || "General",
    prompt: raw.prompt_text,
    brandMentioned: mentioned,
    // no_surface carries no position by construction; unmentioned answers likewise.
    position: noSurface || !mentioned ? null : analysis?.brand_position ?? null,
    indeterminate: noSurface ? false : analysisIndeterminate(analysis),
    sampledAt: raw.generated_at,
    citedUrls: (raw.citations ?? []).map((c) => c.url),
    competitorNames: analysis?.competitor_names ?? [],
    // Text positions from the stored analysis, so competitor positions are measured the same way
    // as the brand's (review 2026-09-29: list order had made competitors look first).
    competitorPositions: (analysis?.brands ?? [])
      .filter((b) => !b.isTarget && typeof b.position === "number" && b.position > 0)
      .map((b) => ({ name: b.name, position: b.position as number })),
    collectionMethod: raw.collection_method,
    sourceId: raw.id,
    sentiment: analysis?.brand_sentiment ?? null,
    promptClass: promptClassFromFlag(raw.is_branded, raw.prompt_text),
  };
}

function emptyByMethod(): Record<CollectionMethod, V3ReadRow[]> {
  return { api: [], browser_collector: [], api_fallback: [] };
}

/**
 * Series isolation. Per engine, rows are grouped by collection_method and exactly one method is
 * primary: browser_collector when any collector rows exist (the scheduled path for consumer
 * surfaces), otherwise api (Claude, Perplexity, on-demand and onboarding runs), otherwise
 * api_fallback. Non-primary rows are returned as `secondary` so they can be drawn as their own
 * labelled series; they are never merged into the collector trend, and an engine whose only rows
 * in the window are fallback rows is scored from them and labelled "collected via API". The day is
 * marked, never filled.
 */
export function splitSeries(rows: V3ReadRow[]): SeriesSplit {
  const byEngine = new Map<EngineId, EngineSeries>();
  for (const row of rows) {
    const engine = row.raw.engine;
    const series = byEngine.get(engine) ?? { engine, primaryMethod: null, primary: [], byMethod: emptyByMethod() };
    const method = COLLECTION_METHODS.includes(row.raw.collection_method) ? row.raw.collection_method : "api";
    series.byMethod[method].push(row);
    byEngine.set(engine, series);
  }
  const primary: V3ReadRow[] = [];
  const secondary: V3ReadRow[] = [];
  for (const series of byEngine.values()) {
    const order: CollectionMethod[] = ["browser_collector", "api", "api_fallback"];
    series.primaryMethod = order.find((m) => series.byMethod[m].length > 0) ?? null;
    for (const method of order) {
      if (method === series.primaryMethod) {
        series.primary = series.byMethod[method];
        primary.push(...series.byMethod[method]);
      } else {
        secondary.push(...series.byMethod[method]);
      }
    }
  }
  return { byEngine, primary, secondary };
}

/** Observed primary-series rows: every one is a visibility sample; branded ones also feed Brand Battle. */
export function mapRowsToSamples(
  rows: V3ReadRow[],
  topicByPromptId: Map<string, string>
): { samples: VisibilitySampleInput[]; brandBattle: VisibilitySampleInput[]; series: SeriesSplit } {
  const observed = rows.filter(isObservedRow);
  const series = splitSeries(observed);
  const topicOf = (row: V3ReadRow) => (row.raw.prompt_id ? topicByPromptId.get(row.raw.prompt_id) : undefined) ?? "General";
  const samples: VisibilitySampleInput[] = [];
  const brandBattle: VisibilitySampleInput[] = [];
  for (const row of series.primary) {
    const sample = rowToSample(row, topicOf(row));
    samples.push(sample);
    if (row.raw.is_branded) brandBattle.push(sample);
  }
  return { samples, brandBattle, series };
}

/** Scheduled refreshes a prompt gets inside the window; at least one so a short window is not "expected 0". */
export function scheduledRunsInWindow(windowDays: number, cadenceDays: number): number {
  return Math.max(1, Math.floor(windowDays / Math.max(1, cadenceDays)));
}

/** Plan-capped prompt counts, mirroring the scheduler's applyPromptCaps. */
export function cappedPromptCounts(prompts: V3PromptCounts, plan: string): V3PromptCounts {
  const limits = v3LimitsForPlan(plan);
  const branded = Math.min(Math.max(0, prompts.branded), limits.prompts);
  const unbranded = Math.min(Math.max(0, prompts.unbranded), Math.max(0, limits.prompts - branded));
  return { branded, unbranded };
}

export function buildCoverage(input: {
  rows: V3ReadRow[];
  entitledEngines: readonly EngineId[];
  prompts: V3PromptCounts;
  plan: string;
  windowDays: number;
}): V3Coverage {
  const limits = v3LimitsForPlan(input.plan);
  const counts = cappedPromptCounts(input.prompts, input.plan);
  const runs = scheduledRunsInWindow(input.windowDays, limits.cadenceDays);
  const expected = (counts.unbranded + counts.branded) * input.entitledEngines.length * runs;
  const entitled = new Set<string>(input.entitledEngines);
  // One observation per engine x prompt x UTC day, so a collector row and its same-day fallback
  // never count twice.
  const seen = new Set<string>();
  for (const row of input.rows) {
    if (!isObservedRow(row) || !entitled.has(row.raw.engine)) continue;
    seen.add(`${row.raw.engine}|${row.raw.prompt_hash}|${utcDay(new Date(row.raw.generated_at))}`);
  }
  const observed = seen.size;
  return {
    observed,
    expected,
    ratio: expected > 0 ? Math.min(1, observed / expected) : null,
    windowDays: input.windowDays,
  };
}

function latestBy<T>(items: T[], at: (item: T) => string): T | null {
  let best: T | null = null;
  let bestTs = Number.NEGATIVE_INFINITY;
  for (const item of items) {
    const ts = new Date(at(item)).getTime();
    if (Number.isFinite(ts) && ts > bestTs) {
      best = item;
      bestTs = ts;
    }
  }
  return best;
}

export interface TileInput {
  roster: WorkspaceRoster;
  rows: V3ReadRow[];
  series: SeriesSplit;
  samples: VisibilitySampleInput[];
  runs: V3RunLite[];
  prompts: V3PromptCounts;
  windowDays: number;
  /** Window the per-engine null gate uses; must reach the oldest sample of a pre-scoped cohort. */
  sliceWindowDays?: number;
  now: Date;
}

/**
 * Why an engine is not collected. The roster's `missingReasons` (built by loadWorkspaceRoster) is
 * authoritative; when it is absent (an older roster shape) the one reason the UI can derive on its
 * own is the collector opt-out: a collector-only engine has no API, so an opted-out workspace never
 * sees it. Missing stays missing, with the reason printed, never substituted.
 */
export function missingReasonFor(
  engine: EngineId,
  roster: Pick<WorkspaceRoster, "collectorOptOut"> & { missingReasons?: Partial<Record<string, string>> }
): string | null {
  const explicit = roster.missingReasons?.[engine];
  if (typeof explicit === "string" && explicit.trim()) return explicit.trim();
  if (roster.collectorOptOut && COLLECTOR_ONLY_ENGINES.includes(engine)) return REASON_COLLECTOR_OPT_OUT;
  return null;
}

/** Entitled engines that can actually be scheduled: an opted-out workspace loses the collector-only ones. */
export function collectableEngines(
  roster: Pick<WorkspaceRoster, "entitledEngines" | "collectorOptOut"> & { missingReasons?: Partial<Record<string, string>> }
): EngineId[] {
  return roster.entitledEngines.filter((engine) => missingReasonFor(engine, roster) === null);
}

/** Purchased engines stay in coverage when an operator disables or unconfigures them. */
export function coverageEngines(roster: WorkspaceRoster): EngineId[] {
  return [...new Set([...collectableEngines(roster), ...roster.disabledEngines, ...roster.unconfiguredEngines])];
}

/** "preview, API-based" / "preview, consumer interface": the label names the method the rows really used. */
export function previewLabelFor(method: CollectionMethod | null): string {
  if (method === "browser_collector") return "preview, consumer interface";
  if (method === "api_fallback") return "preview, collected via API";
  return PREVIEW_LABEL;
}

/**
 * Tile status. Observations win: an engine with data in the window is active (or no_surface when
 * every observation was "surface absent"); only an engine with nothing observed yet reports the
 * queued / pending state of its open run, and missing when nothing is queued either.
 */
export function tileStatusFor(input: {
  engine: EngineId;
  roster: Pick<WorkspaceRoster, "entitledEngines" | "disabledEngines" | "availableAddons" | "unconfiguredEngines">;
  observed: V3ReadRow[];
  openRuns: V3RunLite[];
}): V3EngineTileStatus {
  const { engine, roster } = input;
  if (roster.availableAddons.includes(engine)) return "addon";
  if (roster.disabledEngines.includes(engine)) return "coming_soon";
  if (roster.unconfiguredEngines.includes(engine)) return "not_configured";
  if (input.observed.length > 0) {
    return input.observed.every((row) => row.raw.status === "no_surface") ? "no_surface" : "active";
  }
  // A vendor job exists in either shape: one id (Bright Data, Claude batches) or a list of them
  // (Oxylabs). Testing only the singular column left an in-flight Oxylabs run reading "Queued"
  // for its entire collection window.
  if (input.openRuns.some((run) => hasVendorJob(run))) return "pending";
  if (input.openRuns.length > 0) return "queued";
  return "missing";
}

export function buildEngineTiles(input: TileInput): V3EngineTile[] {
  const { roster } = input;
  const limits = v3LimitsForPlan(roster.plan);
  const counts = cappedPromptCounts(input.prompts, roster.plan);
  const expectedPerEngine = (counts.unbranded + counts.branded) * scheduledRunsInWindow(input.windowDays, limits.cadenceDays);
  const collectable = new Set<EngineId>(coverageEngines(roster));
  // Engines the roster dropped from entitlement for a stated reason (collector opt-out) still get
  // a tile, shown as missing with that reason; the tile is the explanation.
  const reasoned = Object.keys(roster.missingReasons ?? {}).filter((engine): engine is EngineId =>
    (ENGINE_IDS as readonly string[]).includes(engine)
  );
  const shown = new Set<EngineId>([
    ...roster.entitledEngines,
    ...roster.unconfiguredEngines,
    ...roster.disabledEngines,
    ...roster.availableAddons,
    ...reasoned,
  ]);
  const openRuns = input.runs.filter((run) => isOpenRunStatus(run.status));

  return ENGINE_IDS.filter((engine) => shown.has(engine)).map((engine) => {
    const series = input.series.byEngine.get(engine);
    const observed = input.rows.filter((row) => row.raw.engine === engine && isObservedRow(row));
    const primaryRows = series?.primary ?? [];
    const status = tileStatusFor({ engine, roster, observed, openRuns: openRuns.filter((r) => r.engine === engine) });
    const latest = latestBy(primaryRows, (row) => row.raw.generated_at);
    const method: CollectionMethod | null = series?.primaryMethod ?? null;
    const plannedMethod = method ?? methodFor(engine, "scheduled", roster);
    const locationLabel =
      engine === "copilot" ? VENDOR_DEFAULT_LOCATION : (latest?.raw.market ?? roster.market);
    const methodLabel = `${COLLECTION_METHOD_LABELS[plannedMethod]}, ${locationLabel}`;
    // Preview rows are labelled by the method they were collected with, not by the run kind: an
    // on-demand batch for a collector-only engine goes through the collector and must not read
    // "API-based".
    const previewLabel =
      observed.length > 0 && observed.every((row) => row.run.kind !== "scheduled") ? previewLabelFor(method) : null;
    const modelLabel = latest
      ? latest.raw.model ?? (latest.raw.collection_method === "browser_collector" ? MODEL_NOT_DISCLOSED : null)
      : null;
    const reason = status === "missing" ? missingReasonFor(engine, roster) : null;

    const engineSamples = input.samples.filter((s) => s.platform === engine);
    const eligible = engineSamples.filter((s) => !s.indeterminate);
    const aggregate =
      eligible.length > 0
        ? aggregateByPlatform(input.samples, engine, {
            windowDays: input.sliceWindowDays ?? input.windowDays,
            trackedPlatforms: [engine],
            allowSliceScore: true,
            now: input.now,
          })
        : null;
    // Market Visibility: each prompt class's mention rate, blended 80 / 10 / 10 (2026-09-29).
    const weighted = weightedByClass(eligible, (s) => s.promptClass, (group) => rateOf(group, (s) => s.brandMentioned));
    const mentionRate = eligible.length > 0 && weighted.value !== null ? weighted.value / 100 : null;

    // Founder ruling: the customer-visible visibility number IS the mention rate. The tile used to
    // print the retired composite (0.5*mentionRate + 0.3*positionQuality + 0.2*llmCoverage) as its
    // headline while the same tile's footer printed this engine's mention rate, so one engine
    // showed two different unlabelled numbers in one view. The headline is now the same quantity
    // as the footer, expressed 0..100, computed from the same `eligible` set so the two can never
    // drift apart. The aggregate is still consulted for its null gate only: when it declines to
    // score (too little data to stand behind), the headline stays "not measured yet" rather than
    // printing a rate we would not publish. Prominence stays out of this number entirely.
    const headlineRate =
      aggregate !== null && aggregate.score !== null && mentionRate !== null ? mentionRate * 100 : null;

    const fallbackCount = series?.byMethod.api_fallback.length ?? 0;
    const note =
      method === "browser_collector" && fallbackCount > 0
        ? `${fallbackCount} answer${fallbackCount === 1 ? "" : "s"} collected via API while the consumer interface was unavailable; shown as a separate series.`
        : method === "api_fallback"
          ? "Consumer interface unavailable in this window; these answers were collected via API."
          : null;

    return {
      engine,
      label: ENGINE_LABELS[engine],
      status,
      method,
      methodLabel,
      locationLabel,
      previewLabel,
      score: headlineRate,
      mentionRate,
      byClass: weighted.byClass,
      sampleCount: primaryRows.length,
      expectedCount: collectable.has(engine) ? expectedPerEngine : 0,
      lastObservedAt: latest?.raw.generated_at ?? null,
      modelLabel,
      note,
      reason,
    };
  });
}

export function buildBrandBattle(
  brandBattle: VisibilitySampleInput[],
  entitledEngines: readonly string[],
  windowDays: number,
  now: Date
): V3BrandBattle | null {
  if (brandBattle.length === 0) return null;
  // One eligibility rule for every number on the card: indeterminate rows (analysis pending or
  // unusable) are neither counted, listed nor rated. promptCount still names every branded prompt
  // that produced a stored answer, so "3 prompts, 0 samples" reads as "not analysed yet".
  const eligible = brandBattle.filter((s) => !s.indeterminate);
  const aggregate = aggregateVisibility(eligible, {
    windowDays,
    trackedPlatforms: [...entitledEngines],
    allowSliceScore: true,
    now,
  });
  return {
    promptCount: new Set(brandBattle.map((s) => s.prompt)).size,
    sampleCount: eligible.length,
    mentionRate: eligible.length > 0 ? eligible.filter((s) => s.brandMentioned).length / eligible.length : null,
    score: eligible.length > 0 ? aggregate.score : null,
    rows: eligible
      .slice()
      .sort((a, b) => b.sampledAt.localeCompare(a.sampledAt))
      .map((s) => ({
        prompt: s.prompt,
        engine: String(s.platform),
        mentioned: s.brandMentioned,
        position: s.position,
        sampledAt: s.sampledAt,
      })),
  };
}

/** Dominant method per engine per UTC day; a change between consecutive observed days is a marker. */
export function detectMethodChanges(rows: V3ReadRow[]): V3DashboardExtras["methodChanges"] {
  const perEngineDay = new Map<EngineId, Map<string, Record<CollectionMethod, number>>>();
  for (const row of rows) {
    if (!isObservedRow(row)) continue;
    const day = utcDay(new Date(row.raw.generated_at));
    const days = perEngineDay.get(row.raw.engine) ?? new Map();
    const counts = days.get(day) ?? { api: 0, browser_collector: 0, api_fallback: 0 };
    counts[row.raw.collection_method] = (counts[row.raw.collection_method] ?? 0) + 1;
    days.set(day, counts);
    perEngineDay.set(row.raw.engine, days);
  }
  const changes: V3DashboardExtras["methodChanges"] = [];
  const order: CollectionMethod[] = ["browser_collector", "api", "api_fallback"];
  for (const [engine, days] of perEngineDay) {
    const sortedDays = [...days.keys()].sort();
    let previous: CollectionMethod | null = null;
    for (const day of sortedDays) {
      const counts = days.get(day)!;
      // Ties resolve toward the scheduled method so a same-day fallback does not read as a switch.
      const dominant = order.reduce((best, m) => (counts[m] > counts[best] ? m : best), order[0]);
      if (previous && previous !== dominant) changes.push({ date: day, engine, from: previous, to: dominant });
      previous = dominant;
    }
  }
  return changes.sort((a, b) => a.date.localeCompare(b.date) || a.engine.localeCompare(b.engine));
}

export const CITATION_ROWS_LIMIT = 8;

/**
 * Citation rows straight from the stored canonical URLs; no invented sources.
 *
 * The source set is every OBSERVED row in the primary series, branded included, NOT the verdict rows the
 * prompt tables use. A citation is a fact about the answer, not about the analysis: an answer whose
 * analysis came back parse_error still cited the domains it cited. Counting only verdict rows
 * silently undercounted the Citations KPI and could drop whole domains with nothing on the card to
 * explain the gap (R4-U1).
 */
export function buildCitationSummary(input: {
  rows: readonly V3ReadRow[];
  /** Ids of the primary-series rows; secondary series are drawn separately and never merged. */
  primaryIds: ReadonlySet<string>;
  brandWebsiteUrl?: string;
  /** Engine label for the platform chip; defaults to the engine's display label. */
  chipFor?: (engine: EngineId) => string;
  limit?: number;
}): { rows: DashboardCitationRow[]; totalCount: number; sourceCount: number; ownedCount: number; ownedSourceCount: number } {
  const chipFor = input.chipFor ?? ((engine: EngineId) => ENGINE_LABELS[engine] ?? engine);
  const citationMap = new Map<string, DashboardCitationRow>();

  for (const row of input.rows) {
    if (!input.primaryIds.has(row.raw.id) || !isObservedRow(row)) continue;
    for (const citation of row.raw.citations ?? []) {
      const domain = String(citation.domain ?? "").trim();
      if (!domain) continue;
      let path = "/";
      try {
        path = new URL(citation.url).pathname || "/";
      } catch {
        // keep "/"
      }
      const key = `${domain}|${path}`;
      const chip = chipFor(row.raw.engine);
      const existing = citationMap.get(key) ?? {
        id: `${row.raw.id}:${citationMap.size}`,
        domain,
        path,
        url: buildCitationUrl(domain, path),
        owned: isOwnedDomain(domain, input.brandWebsiteUrl),
        platforms: [],
        count: 0,
      };
      if (!existing.platforms.includes(chip)) existing.platforms.push(chip);
      existing.count += 1;
      citationMap.set(key, existing);
    }
  }

  const all = [...citationMap.values()].sort((a, b) => b.count - a.count);
  return {
    rows: all.slice(0, input.limit ?? CITATION_ROWS_LIMIT),
    totalCount: all.reduce((sum, row) => sum + row.count, 0),
    sourceCount: all.length,
    ownedCount: all.filter((row) => row.owned).reduce((sum, row) => sum + row.count, 0),
    ownedSourceCount: all.filter((row) => row.owned).length,
  };
}

export function buildCitationRows(input: Parameters<typeof buildCitationSummary>[0]): DashboardCitationRow[] {
  return buildCitationSummary(input).rows;
}

/** Analysis flag as the UI must read it: null while pending or unusable, never coerced to false. */
function analysedFlag(analysis: AnalysisRow | null, pick: (a: AnalysisRow) => boolean): boolean | null {
  if (analysisIndeterminate(analysis)) return null;
  return pick(analysis as AnalysisRow);
}

/** Stored answers (status ok) in the window across every series: the "of N" behind the verbatim feed. */
export function countStoredAnswers(rows: V3ReadRow[]): number {
  return rows.filter((row) => row.raw.status === "ok").length;
}

/**
 * Latest answers with their text, verbatim. Never a summary: the UI quotes the engine. Branded rows
 * are included for reading and tagged so the Mentions verdict can leave them to Brand Battle; rows
 * whose analysis is pending carry null flags, never a "no brand hit".
 */
export function buildVerbatim(rows: V3ReadRow[], limit = VERBATIM_LIMIT): V3VerbatimAnswer[] {
  return rows
    .filter((row) => row.raw.status === "ok" && typeof row.raw.answer_text === "string" && row.raw.answer_text.trim().length > 0)
    .sort((a, b) => b.raw.generated_at.localeCompare(a.raw.generated_at))
    .slice(0, limit)
    .map((row) => {
      const mentioned = analysedFlag(row.analysis, (a) => a.brand_mentioned);
      return {
        rawAnswerId: row.raw.id,
        engine: row.raw.engine,
        method: row.raw.collection_method,
        methodLabel: COLLECTION_METHOD_LABELS[row.raw.collection_method] ?? row.raw.collection_method,
        prompt: row.raw.prompt_text,
        answerText: row.raw.answer_text as string,
        citations: (row.raw.citations ?? []).map((c) => ({ url: c.url, domain: c.domain, verified: c.verified })),
        brandMentioned: mentioned,
        brandPosition: mentioned ? row.analysis?.brand_position ?? null : null,
        cardPresence: analysedFlag(row.analysis, (a) => a.card_presence),
        citationPresence: analysedFlag(row.analysis, (a) => a.citation_presence),
        sentiment: mentioned ? row.analysis?.brand_sentiment ?? null : null,
        isBranded: Boolean(row.raw.is_branded),
        generatedAt: row.raw.generated_at,
        // The evidence behind the verdict, so a customer can check it rather than trust it.
        // Rows analysed before the 2026-09-08 detection fix carry spans without an evidence
        // kind; those are surfaced as "legacy" rather than dressed up as verified.
        mentionEvidence: (row.analysis?.mention_spans ?? []).map((span) => ({
          kind: span.evidence ?? "legacy",
          alias: span.alias,
          snippet: span.snippet ?? "",
        })),
        positionUnavailable: mentioned === true && (row.analysis?.brand_position ?? null) === null,
        headlineEligible: feedsPublishedHeadline(row.run.kind),
        runKind: row.run.kind,
      };
    });
}

/** Whether the row's answer text was fetched for this view (only the newest TEXT_ROWS_CAP ok rows are). */
export function answerTextLoaded(row: V3ReadRow): boolean {
  return typeof row.raw.answer_text === "string";
}

/**
 * Text state for a prompt-table row. A no_surface row has no answer text to load (the engine showed
 * no surface), so it is "loaded" with an empty excerpt and flagged noSurface; only an ok row whose
 * text was not fetched reads "not loaded".
 */
export function promptRowTextState(row: V3ReadRow): { textLoaded: boolean; noSurface: boolean } {
  const noSurface = row.raw.status === "no_surface";
  return { textLoaded: noSurface || row.raw.status !== "ok" ? true : answerTextLoaded(row), noSurface };
}

/** Short verbatim excerpt for legacy prompt-analysis rows (an excerpt, still not a summary); "" when the text is not loaded. */
export function evidenceExcerpt(row: V3ReadRow): string {
  const text = (row.raw.answer_text ?? "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  const span = row.analysis?.mention_spans?.[0];
  if (span && span.start >= 0 && span.end > span.start && span.end <= text.length) {
    const start = Math.max(0, span.start - Math.floor(EVIDENCE_CHARS / 3));
    const excerpt = text.slice(start, start + EVIDENCE_CHARS);
    return `${start > 0 ? "..." : ""}${excerpt}${start + EVIDENCE_CHARS < text.length ? "..." : ""}`;
  }
  return text.length > EVIDENCE_CHARS ? `${text.slice(0, EVIDENCE_CHARS)}...` : text;
}

export function buildPreviewNotice(rows: V3ReadRow[]): string | null {
  const observed = rows.filter(isObservedRow);
  if (observed.some((row) => row.run.kind === "scheduled")) return null;
  if (observed.length > 0) {
    return "Preview results from API-based scans. Scheduled monitoring through the consumer interfaces starts with your first refresh.";
  }
  return "Your first scan is queued. Results appear here as each engine answers.";
}

/** Most recent batch created within 24 h that still has a non-terminal run. */
export function pickActiveBatch(runs: V3RunLite[], now: Date): V3ActiveBatch | null {
  const since = now.getTime() - 24 * 60 * 60_000;
  const batches = new Map<string, V3RunLite[]>();
  for (const run of runs) {
    if (!READ_RUN_KINDS.includes(run.kind)) continue;
    const created = new Date(run.created_at).getTime();
    if (!Number.isFinite(created) || created < since) continue;
    batches.set(run.batch_id, [...(batches.get(run.batch_id) ?? []), run]);
  }
  let chosen: V3RunLite[] | null = null;
  let chosenAt = Number.NEGATIVE_INFINITY;
  for (const batchRuns of batches.values()) {
    if (!batchRuns.some((run) => isOpenRunStatus(run.status))) continue;
    const createdAt = Math.max(...batchRuns.map((run) => new Date(run.created_at).getTime()));
    if (createdAt > chosenAt) {
      chosen = batchRuns;
      chosenAt = createdAt;
    }
  }
  if (!chosen) return null;
  return {
    batchId: chosen[0].batch_id,
    kind: chosen[0].kind,
    createdAt: new Date(chosenAt).toISOString(),
    runs: chosen.map((run) => ({
      engine: run.engine,
      status: run.status,
      method: run.collection_method,
      okCount: run.ok_count ?? 0,
      expectedCount: run.expected_count ?? 0,
      deliveredCount: run.delivered_count ?? 0,
    })),
    settled: chosen.every((run) => !isOpenRunStatus(run.status)),
  };
}

export interface BuildExtrasInput {
  workspaceId: string;
  roster: WorkspaceRoster;
  plan: "standard" | "pro";
  windowDays: number;
  /** Window for aggregates over a pre-scoped cohort (reporting scope); defaults to windowDays. */
  sliceWindowDays?: number;
  /** Rows inside the window (all statuses; the builders filter). */
  rows: V3ReadRow[];
  /** Runs in and around the window, open ones included (drives queued / pending tiles). */
  runs: V3RunLite[];
  samples: VisibilitySampleInput[];
  brandBattle: VisibilitySampleInput[];
  series: SeriesSplit;
  prompts: V3PromptCounts;
  activeBatch: V3ActiveBatch | null;
  onDemand: { used: number; limit: number };
  now: Date;
}

export function buildV3Extras(input: BuildExtrasInput): V3DashboardExtras {
  const { roster, plan, windowDays, now } = input;
  return {
    pipeline: "v3",
    configuredPromptCount: input.prompts.unbranded + input.prompts.branded,
    market: roster.market,
    language: roster.language,
    plan,
    cadenceCopy: cadenceCopy(plan),
    windowDays,
    sampleCount: input.samples.length,
    coverage: buildCoverage({
      rows: input.rows,
      // An opted-out workspace cannot collect the collector-only engines, so they never inflate the
      // denominator; their tiles still show as missing with the reason.
      entitledEngines: coverageEngines(roster),
      prompts: input.prompts,
      plan,
      windowDays,
    }),
    roster: buildEngineTiles({
      roster,
      rows: input.rows,
      series: input.series,
      samples: input.samples,
      runs: input.runs,
      prompts: input.prompts,
      windowDays,
      sliceWindowDays: input.sliceWindowDays,
      now,
    }),
    brandBattle: buildBrandBattle(input.brandBattle, roster.entitledEngines, input.sliceWindowDays ?? windowDays, now),
    activeBatch: input.activeBatch,
    methodChanges: detectMethodChanges(input.rows),
    verbatim: buildVerbatim(input.rows),
    verbatimTotal: countStoredAnswers(input.rows),
    onDemand: { used: input.onDemand.used, limit: input.onDemand.limit, resetsOn: nextUtcMonthStart(now) },
    previewNotice: buildPreviewNotice(input.rows),
  };
}

/** Headline as it would have read at the end of each observed UTC day (trailing window). */
export function buildTrendPoints(
  samples: VisibilitySampleInput[],
  windowDays: number,
  trackedPlatforms: readonly string[],
  now: Date
): Array<{ date: string; label: string; score: number }> {
  const days = [...new Set(samples.map((s) => utcDay(new Date(s.sampledAt))))].sort();
  const points: Array<{ date: string; label: string; score: number }> = [];
  for (const day of days) {
    const endOfDay = new Date(`${day}T23:59:59.999Z`);
    const at = endOfDay.getTime() < now.getTime() ? endOfDay : now;
    const aggregate = aggregateVisibility(samples, {
      windowDays,
      trackedPlatforms: [...trackedPlatforms],
      allowSliceScore: true,
      now: at,
    });
    if (aggregate.score === null) continue;
    points.push({
      date: day,
      label: new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
      // Mention rate, the same definition as the headline. Plotting the old composite here made
      // the sparkline fall on a day the headline rose.
      score: aggregate.components.mentionRate,
    });
  }
  return points;
}

// ---- loaders -----------------------------------------------------------------------------------

/** Page through a PostgREST query (1000-row cap per response) up to `max` rows. */
export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>,
  max = MAX_RAW_ROWS
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < max; from += PAGE_SIZE) {
    const to = Math.min(from + PAGE_SIZE, max) - 1;
    const { data, error } = await page(from, to);
    if (error) throw new Error("visibility read failed");
    const rows = (data as T[] | null) ?? [];
    out.push(...rows);
    if (rows.length < to - from + 1) break;
  }
  return out;
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

async function loadTopics(
  supabase: SupabaseClient,
  workspaceId: string
): Promise<{ topicByPromptId: Map<string, string>; prompts: V3PromptCounts }> {
  const [{ data: nodes }, promptsRes] = await Promise.all([
    supabase.from("kb_nodes").select("id, name").eq("workspace_id", workspaceId),
    supabase.from("kb_prompts").select("id, kb_node_id, is_branded").eq("workspace_id", workspaceId),
  ]);
  // Pre-migration (no is_branded column): every prompt is unbranded.
  const promptRows = promptsRes.error
    ? ((await supabase.from("kb_prompts").select("id, kb_node_id").eq("workspace_id", workspaceId)).data ?? []).map(
        (row) => ({ ...(row as { id: string; kb_node_id: string | null }), is_branded: false })
      )
    : ((promptsRes.data ?? []) as Array<{ id: string; kb_node_id: string | null; is_branded: boolean | null }>);
  const nameByNode = new Map<string, string>(
    ((nodes ?? []) as Array<{ id: string; name: string }>).map((n) => [String(n.id), String(n.name ?? "")])
  );
  const topicByPromptId = new Map<string, string>();
  let branded = 0;
  for (const row of promptRows) {
    topicByPromptId.set(String(row.id), (row.kb_node_id && nameByNode.get(String(row.kb_node_id))) || "General");
    if (row.is_branded) branded += 1;
  }
  return { topicByPromptId, prompts: { branded, unbranded: promptRows.length - branded } };
}

/**
 * Join raw answers, analyses (current ANALYSIS_VERSION) and runs for the window. Runs are read
 * from a little before the window so an on-demand batch that straddles the boundary still
 * resolves; rows are windowed on generated_at.
 */
export async function loadV3Samples(
  workspaceId: string,
  windowDays: number,
  deps: ReadModelDeps = defaultDeps(),
  periodStart?: Date
): Promise<V3SampleSet> {
  const empty: V3SampleSet = {
    samples: [],
    brandBattle: [],
    rows: [],
    series: splitSeries([]),
    runs: [],
    prompts: { unbranded: 0, branded: 0 },
    topicByPromptId: new Map(),
  };
  const supabase = deps.supabase;
  if (!supabase) return empty;
  const now = deps.now();
  const start = periodStart ?? windowStartFor(now, windowDays);
  const runsSince = new Date(start.getTime() - 2 * 24 * 60 * 60_000).toISOString();

  const runs = await fetchAll<V3RunLite>((from, to) =>
    supabase
      .from("visibility_runs")
      .select(RUN_COLUMNS)
      .eq("workspace_id", workspaceId)
      .eq("score_version", SCORE_VERSION_V3)
      .in("kind", [...READ_RUN_KINDS])
      .gte("created_at", runsSince)
      .order("created_at", { ascending: false })
      .range(from, to)
  );
  const runById = new Map(runs.map((run) => [run.id, run]));

  const rawRows = (
    await fetchAll<V3RawRow>((from, to) =>
      supabase
        .from("visibility_raw_answers")
        .select(RAW_COLUMNS)
        .eq("workspace_id", workspaceId)
        .gte("generated_at", start.toISOString())
        .lte("generated_at", now.toISOString())
        .order("generated_at", { ascending: false })
        .range(from, to)
    )
  ).filter((raw) => runById.has(raw.run_id));

  const analysisByRaw = await loadAnalysesForRawIds(
    supabase,
    workspaceId,
    rawRows.map((raw) => raw.id)
  );
  const textById = await loadAnswerTextForRows(supabase, workspaceId, rawRows);

  const { topicByPromptId, prompts } = await loadTopics(supabase, workspaceId);
  const rows: V3ReadRow[] = rawRows.map((raw) => ({
    raw: { ...raw, answer_text: textById.get(raw.id) ?? null },
    analysis: analysisByRaw.get(raw.id) ?? null,
    run: runById.get(raw.run_id)!,
  }));
  const mapped = mapRowsToSamples(rows, topicByPromptId);
  return { ...mapped, rows, runs, prompts, topicByPromptId };
}

/**
 * Analyses keyed by raw_answer_id. Chunked by raw id (never by run id: one run holds up to 80
 * rows and 100 runs blew past the 1000-row page, so ok answers looked unanalysed) and every chunk
 * is paged, so a window of any size resolves every analysis it has.
 */
export async function loadAnalysesForRawIds(
  supabase: SupabaseClient,
  workspaceId: string,
  rawIds: string[]
): Promise<Map<string, AnalysisRow>> {
  const analysisByRaw = new Map<string, AnalysisRow>();
  for (const ids of chunk([...new Set(rawIds)], ANALYSIS_ID_CHUNK)) {
    const rows = await fetchAll<AnalysisRow>((from, to) =>
      supabase
        .from("visibility_analyses")
        .select("*")
        .eq("workspace_id", workspaceId)
        .eq("analysis_version", ANALYSIS_VERSION)
        .in("raw_answer_id", ids)
        .order("id", { ascending: true })
        .range(from, to)
    );
    for (const row of rows) analysisByRaw.set(row.raw_answer_id, row);
  }
  return analysisByRaw;
}

/** Answer text for the newest TEXT_ROWS_CAP ok rows only; everything older stays text-less (S7). */
export async function loadAnswerTextForRows(
  supabase: SupabaseClient,
  workspaceId: string,
  rawRows: ReadonlyArray<Pick<V3RawRow, "id" | "status" | "generated_at">>,
  cap = TEXT_ROWS_CAP
): Promise<Map<string, string | null>> {
  const ids = rawRows
    .filter((raw) => raw.status === "ok")
    .sort((a, b) => b.generated_at.localeCompare(a.generated_at))
    .slice(0, cap)
    .map((raw) => raw.id);
  const out = new Map<string, string | null>();
  if (ids.length === 0) return out;
  const { data, error } = await supabase
    .from("visibility_raw_answers")
    .select("id, answer_text")
    .eq("workspace_id", workspaceId)
    .in("id", ids);
  if (error) throw new Error("visibility read failed");
  for (const row of (data ?? []) as Array<{ id: string; answer_text: string | null }>) {
    out.set(String(row.id), typeof row.answer_text === "string" ? row.answer_text : null);
  }
  return out;
}

export async function loadActiveBatch(workspaceId: string, deps: ReadModelDeps = defaultDeps()): Promise<V3ActiveBatch | null> {
  const supabase = deps.supabase;
  if (!supabase) return null;
  const now = deps.now();
  const since = new Date(now.getTime() - 24 * 60 * 60_000).toISOString();
  const { data, error } = await supabase
    .from("visibility_runs")
    .select(RUN_COLUMNS)
    .eq("workspace_id", workspaceId)
    .in("kind", [...READ_RUN_KINDS])
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) return null;
  return pickActiveBatch(((data ?? []) as unknown) as V3RunLite[], now);
}
