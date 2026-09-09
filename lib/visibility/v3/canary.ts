import { paidOperation, analysisCeiling } from "./paid-work";
// Daily canary: the same five fixed prompts go to ChatGPT through BOTH paths (API and browser
// collector) inside a system workspace, and the brand sets named by the two answers are compared.
// A sudden drop in overlap, or a collector page build change, is the earliest signal that one
// series has drifted and customer numbers are about to move for reasons that are not the market.
import { raiseAlert } from "./alerts";
import { canaryMarket, canaryWorkspaceId } from "./config";
import { CANARY_PROMPTS, OPEN_RUN_STATUSES, type CollectionMethod, type RawAnswerStatus } from "./constants";
import type { PipelineDeps } from "./deps";
import { promptHash, utcDay } from "./hash";
import { loadRawAnswersForRun } from "./raw-store";
import { createBatch, isUniqueViolation, StorageUnavailableError, vendorFor } from "./runs-store";
import type { PromptJob, RawAnswerRow, RunRow } from "./types";
import { executeRun } from "./worker";

export const CANARY_ENGINE = "chatgpt" as const;
export const CANARY_LANGUAGE = "en";
/** The canary batch is created on the same 06:00 UTC tick as the customer schedule. */
export const CANARY_HOUR_UTC = 6;
export const CANARY_TRAILING_DAYS = 14;
/** Today's overlap this far below the trailing mean raises canary_drift. */
export const CANARY_DRIFT_THRESHOLD = 0.2;
export const CANARY_METHODS: readonly CollectionMethod[] = ["api", "browser_collector"];

export interface CanaryReport {
  day: string;
  workspaceId: string | null;
  skipped: boolean;
  reason: string | null;
  batchId: string | null;
  runs: number;
  duplicates: number;
  executed: number;
}

export interface CanaryTrailingMean {
  api: number | null;
  browser_collector: number | null;
}

export interface CanaryEvaluation {
  day: string;
  status: "evaluated" | "skipped";
  reason: string | null;
  rowsWritten: number;
  /** Mean Jaccard overlap across the prompts both paths answered today. */
  overlapToday: number | null;
  trailingMean: CanaryTrailingMean;
  pageBuildId: string | null;
  previousPageBuildId: string | null;
  /** Alert kinds raised on this evaluation (deduped rows only). */
  alerts: string[];
}

// ---- pure maths ------------------------------------------------------------------------------

/** Brand identity for overlap: case and whitespace folded so "Dot & Key" and "dot & key" agree. */
export function normaliseBrandName(name: string): string {
  return name.replace(/\s+/g, " ").trim().toLowerCase();
}

/** Jaccard similarity; null when both sets are empty (no evidence either way). */
export function jaccard(a: Iterable<string>, b: Iterable<string>): number | null {
  const left = new Set(a);
  const right = new Set(b);
  if (left.size === 0 && right.size === 0) return null;
  let shared = 0;
  for (const value of left) if (right.has(value)) shared += 1;
  const union = left.size + right.size - shared;
  return union === 0 ? null : shared / union;
}

export function meanOf(values: Array<number | null | undefined>): number | null {
  const present = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (present.length === 0) return null;
  return present.reduce((sum, v) => sum + v, 0) / present.length;
}

export interface CanaryAssessment {
  drift: boolean;
  buildChanged: boolean;
  /** Trailing mean the drift check used (both methods pooled). */
  baseline: number | null;
}

/** The two alert conditions, kept pure so the thresholds are testable without a store. */
export function assessCanary(input: {
  overlapToday: number | null;
  trailingMean: CanaryTrailingMean;
  pageBuildId: string | null;
  previousPageBuildId: string | null;
}): CanaryAssessment {
  const baseline = meanOf([input.trailingMean.api, input.trailingMean.browser_collector]);
  // Rounded to 6 places so 0.9 - 0.7 does not read as "more than 0.2" through float noise.
  const gap = baseline !== null && input.overlapToday !== null ? Math.round((baseline - input.overlapToday) * 1e6) / 1e6 : null;
  const drift = gap !== null && gap > CANARY_DRIFT_THRESHOLD;
  const buildChanged =
    Boolean(input.pageBuildId) && Boolean(input.previousPageBuildId) && input.pageBuildId !== input.previousPageBuildId;
  return { drift, buildChanged, baseline };
}

export function daysBefore(day: string, days: number): string {
  const [y, m, d] = day.split("-").map((part) => Number.parseInt(part, 10));
  return utcDay(new Date(Date.UTC(y, (m || 1) - 1, (d || 1) - days)));
}

// ---- trigger ---------------------------------------------------------------------------------

function requireDb(deps: PipelineDeps) {
  if (!deps.supabase) throw new StorageUnavailableError();
  return deps.supabase;
}

/**
 * The worker re-reads prompt text from kb_prompts, so the canary prompts must exist as rows in
 * the system workspace. Missing ones are created under a "Canary" category node; existing ones
 * are matched by prompt hash so an edited row is never duplicated.
 */
export async function ensureCanaryPrompts(workspaceId: string, deps: PipelineDeps): Promise<PromptJob[]> {
  const supabase = requireDb(deps);
  const { data } = await supabase.from("kb_prompts").select("id, prompt_text").eq("workspace_id", workspaceId);
  const byHash = new Map<string, string>();
  for (const row of (data ?? []) as Array<{ id: string; prompt_text: string }>) {
    byHash.set(promptHash(String(row.prompt_text ?? "")), String(row.id));
  }

  const missing = CANARY_PROMPTS.filter((text) => !byHash.has(promptHash(text)));
  if (missing.length > 0) {
    let nodeId: string | null = null;
    const { data: node } = await supabase
      .from("kb_nodes")
      .select("id")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    nodeId = node?.id ? String(node.id) : null;
    if (!nodeId) {
      const { data: created, error } = await supabase
        .from("kb_nodes")
        .insert({ workspace_id: workspaceId, node_type: "category", name: "Canary", description: "System prompts for the daily canary" })
        .select("id")
        .single();
      if (error || !created?.id) throw new Error(`kb_nodes insert failed (${error?.code ?? "unknown"})`);
      nodeId = String(created.id);
    }
    for (const text of missing) {
      const { data: inserted, error } = await supabase
        .from("kb_prompts")
        .insert({ workspace_id: workspaceId, kb_node_id: nodeId, prompt_text: text, source: "manual", is_branded: false })
        .select("id")
        .single();
      if (error || !inserted?.id) throw new Error(`kb_prompts insert failed (${error?.code ?? "unknown"})`);
      byHash.set(promptHash(text), String(inserted.id));
    }
  }

  return CANARY_PROMPTS.map((text) => ({
    promptId: byHash.get(promptHash(text)) ?? null,
    promptText: text,
    promptHash: promptHash(text),
    isBranded: false,
  }));
}

async function hasCanaryBatchForDay(workspaceId: string, day: string, deps: PipelineDeps): Promise<boolean> {
  const supabase = requireDb(deps);
  const { data } = await supabase
    .from("visibility_runs")
    .select("id")
    .eq("workspace_id", workspaceId)
    .like("run_key", `canary:${day}:%`)
    .limit(1);
  return Array.isArray(data) && data.length > 0;
}

/**
 * Create and start today's canary batch: one ChatGPT API run and one ChatGPT collector run over
 * the fixed prompts. The collector run is completed by the tick like any other submitted run.
 */
export async function runDailyCanary(now: Date, deps: PipelineDeps): Promise<CanaryReport> {
  const day = utcDay(now);
  const workspaceId = canaryWorkspaceId();
  const skip = (reason: string): CanaryReport => ({
    day,
    workspaceId,
    skipped: true,
    reason,
    batchId: null,
    runs: 0,
    duplicates: 0,
    executed: 0,
  });
  if (!workspaceId) return skip("no_canary_workspace");
  if (!deps.supabase) return skip("storage_unavailable");
  if (!deps.isApiEngineConfigured(CANARY_ENGINE) || !deps.isCollectorEngineConfigured(CANARY_ENGINE)) {
    return skip("api_or_collector_not_configured");
  }

  // The worker loads a brand context for every run, so the system workspace needs a profile row.
  const { data: profile } = await deps.supabase
    .from("brand_profiles")
    .select("workspace_id")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (!profile) return skip("canary_workspace_missing_brand_profile");
  if (await hasCanaryBatchForDay(workspaceId, day, deps)) return skip("already_created");

  const promptJobs = await ensureCanaryPrompts(workspaceId, deps);
  const created = await createBatch(
    {
      workspaceId,
      kind: "canary",
      engines: CANARY_METHODS.map((collectionMethod) => ({
        engine: CANARY_ENGINE,
        collectionMethod,
        vendor: vendorFor(CANARY_ENGINE, collectionMethod, canaryMarket()),
      })),
      market: canaryMarket(),
      language: CANARY_LANGUAGE,
      scheduledFor: day,
      promptJobs,
      runKeyPrefix: `canary:${day}`,
    },
    deps
  );

  let executed = 0;
  for (const run of created.runs) {
    try {
      await executeRun(run.id, deps);
      executed += 1;
    } catch {
      // the run row records its own failure; the other path still runs
    }
  }
  return {
    day,
    workspaceId,
    skipped: false,
    reason: null,
    batchId: created.batchId,
    runs: created.runs.length,
    duplicates: created.duplicates,
    executed,
  };
}

// ---- evaluation ------------------------------------------------------------------------------

interface CanaryCell {
  method: CollectionMethod;
  promptHash: string;
  rawAnswerId: string | null;
  status: RawAnswerStatus;
  brands: string[];
  pageBuildId: string | null;
  model: string | null;
}

interface TrailingRow {
  canary_date: string;
  collection_method: string;
  brand_overlap: number | string | null;
  page_build_id: string | null;
}

async function loadCanaryRuns(day: string, deps: PipelineDeps): Promise<RunRow[]> {
  const supabase = requireDb(deps);
  const { data } = await supabase
    .from("visibility_runs")
    .select("*")
    .eq("kind", "canary")
    .eq("engine", CANARY_ENGINE)
    .eq("scheduled_for", day)
    .in("collection_method", [...CANARY_METHODS]);
  return (data as RunRow[] | null) ?? [];
}

async function alreadyEvaluated(day: string, deps: PipelineDeps): Promise<boolean> {
  const supabase = requireDb(deps);
  const { data } = await supabase.from("visibility_canary_daily").select("id").eq("canary_date", day).limit(1);
  return Array.isArray(data) && data.length > 0;
}

async function loadTrailing(day: string, deps: PipelineDeps): Promise<TrailingRow[]> {
  const supabase = requireDb(deps);
  const { data } = await supabase
    .from("visibility_canary_daily")
    .select("canary_date, collection_method, brand_overlap, page_build_id")
    .eq("engine", CANARY_ENGINE)
    .gte("canary_date", daysBefore(day, CANARY_TRAILING_DAYS))
    .lt("canary_date", day);
  return (data as TrailingRow[] | null) ?? [];
}

async function extractCell(run: RunRow, row: RawAnswerRow | undefined, hash: string, deps: PipelineDeps): Promise<CanaryCell> {
  const method = run.collection_method;
  if (!row) return { method, promptHash: hash, rawAnswerId: null, status: "error", brands: [], pageBuildId: null, model: null };
  const cell: CanaryCell = {
    method,
    promptHash: hash,
    rawAnswerId: row.id,
    status: row.status,
    brands: [],
    pageBuildId: row.page_build_id,
    model: row.model,
  };
  if (row.status !== "ok" || !row.answer_text || !deps.extractBrands) return cell;
  const extract = deps.extractBrands;
  const extraction = await paidOperation(run, `canary-analysis:${row.id}`, analysisCeiling(row.answer_text), null,
    () => extract({ promptText: row.prompt_text, answerText: row.answer_text! }),
    result => ({ workspaceId: run.workspace_id, feature: "visibility_v3", stage: "canary", engine: "analysis",
      model: result.model, vendor: "anthropic", collectionMethod: null, runId: run.id,
      inputTokens: result.inputTokens ?? 0, outputTokens: result.outputTokens ?? 0,
      cacheReadTokens: 0, searchUnits: 0, costUsd: result.costUsd }), deps);
  if (extraction.status !== "ok") {
    cell.status = "error";
    return cell;
  }
  cell.brands = [...new Set(extraction.brands.map((b) => normaliseBrandName(b.name)).filter(Boolean))];
  return cell;
}

/**
 * Once both of today's canary runs are closed: extract brand sets per prompt per path, store one
 * visibility_canary_daily row per cell, and raise the drift / build-change alerts. Idempotent:
 * a day with rows already written is skipped, and the unique index swallows a racing writer.
 */
export async function evaluateCanary(day: string, deps: PipelineDeps): Promise<CanaryEvaluation> {
  const base: CanaryEvaluation = {
    day,
    status: "skipped",
    reason: null,
    rowsWritten: 0,
    overlapToday: null,
    trailingMean: { api: null, browser_collector: null },
    pageBuildId: null,
    previousPageBuildId: null,
    alerts: [],
  };
  if (!deps.supabase) return { ...base, reason: "storage_unavailable" };
  if (!deps.extractBrands) return { ...base, reason: "no_extractor" };

  const runs = await loadCanaryRuns(day, deps);
  if (runs.length === 0) return { ...base, reason: "no_canary_runs" };
  if (runs.some((run) => OPEN_RUN_STATUSES.includes(run.status))) return { ...base, reason: "runs_open" };
  if (await alreadyEvaluated(day, deps)) return { ...base, reason: "already_evaluated" };

  // One run per method; a duplicate (retried) run would share the run key, so first wins.
  const runByMethod = new Map<CollectionMethod, RunRow>();
  for (const run of runs) if (!runByMethod.has(run.collection_method)) runByMethod.set(run.collection_method, run);

  const rowsByMethod = new Map<CollectionMethod, Map<string, RawAnswerRow>>();
  const hashes = new Set<string>(CANARY_PROMPTS.map(promptHash));
  for (const [method, run] of runByMethod) {
    const rows = await loadRawAnswersForRun(run.id, deps);
    const byHash = new Map<string, RawAnswerRow>();
    for (const row of rows) {
      if (!byHash.has(row.prompt_hash)) byHash.set(row.prompt_hash, row);
      hashes.add(row.prompt_hash);
    }
    rowsByMethod.set(method, byHash);
  }

  const cells: CanaryCell[] = [];
  const overlapByHash = new Map<string, number | null>();
  for (const hash of hashes) {
    const perMethod = new Map<CollectionMethod, CanaryCell>();
    for (const [method, run] of runByMethod) {
      const cell = await extractCell(run, rowsByMethod.get(method)?.get(hash), hash, deps);
      perMethod.set(method, cell);
      cells.push(cell);
    }
    const api = perMethod.get("api");
    const collector = perMethod.get("browser_collector");
    const comparable = api?.status === "ok" && collector?.status === "ok";
    overlapByHash.set(hash, comparable ? jaccard(api.brands, collector.brands) : null);
  }

  const overlapToday = meanOf([...overlapByHash.values()]);
  const trailing = await loadTrailing(day, deps);
  const trailingMean: CanaryTrailingMean = {
    api: meanOf(trailing.filter((r) => r.collection_method === "api").map((r) => numberOrNull(r.brand_overlap))),
    browser_collector: meanOf(
      trailing.filter((r) => r.collection_method === "browser_collector").map((r) => numberOrNull(r.brand_overlap))
    ),
  };
  const pageBuildId = cells.find((c) => c.method === "browser_collector" && c.pageBuildId)?.pageBuildId ?? null;
  const previousPageBuildId =
    trailing
      .filter((r) => r.collection_method === "browser_collector" && r.page_build_id)
      .sort((a, b) => (a.canary_date < b.canary_date ? 1 : a.canary_date > b.canary_date ? -1 : 0))[0]?.page_build_id ?? null;

  const supabase = deps.supabase;
  let rowsWritten = 0;
  for (const cell of cells) {
    const { error } = await supabase.from("visibility_canary_daily").insert({
      canary_date: day,
      engine: CANARY_ENGINE,
      collection_method: cell.method,
      prompt_hash: cell.promptHash,
      raw_answer_id: cell.rawAnswerId,
      brands: cell.brands,
      brand_overlap: overlapByHash.get(cell.promptHash) ?? null,
      page_build_id: cell.pageBuildId,
      model: cell.model,
      status: cell.status,
    });
    if (error && !isUniqueViolation(error)) throw new Error(`visibility_canary_daily insert failed (${error.code ?? "unknown"})`);
    if (!error) rowsWritten += 1;
  }

  const assessment = assessCanary({ overlapToday, trailingMean, pageBuildId, previousPageBuildId });
  const alerts: string[] = [];
  if (assessment.drift) {
    const raised = await raiseAlert(
      {
        workspaceId: null,
        kind: "canary_drift",
        severity: "warning",
        message: `Canary overlap between API and collector fell to ${pct(overlapToday)} against a ${CANARY_TRAILING_DAYS}-day mean of ${pct(assessment.baseline)}.`,
        context: { day, overlapToday, trailingMean, baseline: assessment.baseline, threshold: CANARY_DRIFT_THRESHOLD },
        dedupeKey: `canary_drift:${day}`,
      },
      deps
    );
    if (raised) alerts.push("canary_drift");
  }
  if (assessment.buildChanged) {
    const raised = await raiseAlert(
      {
        workspaceId: null,
        kind: "collector_build_changed",
        severity: "warning",
        message: `ChatGPT collector page build changed from ${previousPageBuildId} to ${pageBuildId}; consumer-interface series may shift.`,
        context: { day, pageBuildId, previousPageBuildId },
        dedupeKey: `collector_build_changed:${day}`,
      },
      deps
    );
    if (raised) alerts.push("collector_build_changed");
  }

  return {
    day,
    status: "evaluated",
    reason: null,
    rowsWritten,
    overlapToday,
    trailingMean,
    pageBuildId,
    previousPageBuildId,
    alerts,
  };
}

function numberOrNull(value: number | string | null): number | null {
  if (value === null || value === undefined) return null;
  const n = typeof value === "number" ? value : Number.parseFloat(value);
  return Number.isFinite(n) ? n : null;
}

function pct(value: number | null): string {
  return value === null ? "n/a" : `${(value * 100).toFixed(0)}%`;
}

// ---- tick wiring -----------------------------------------------------------------------------

/** Two jobs for deps.extraTickJobs: trigger once a day on the 06:00 tick, evaluate on every tick. */
export function canaryTickJobs(deps: PipelineDeps): Array<(now: Date) => Promise<void>> {
  return [
    async (now) => {
      if (now.getUTCHours() !== CANARY_HOUR_UTC) return;
      await runDailyCanary(now, deps);
    },
    async (now) => {
      // No system workspace means no canary runs: skip before touching the store.
      if (!canaryWorkspaceId()) return;
      await evaluateCanary(utcDay(now), deps);
    },
  ];
}
