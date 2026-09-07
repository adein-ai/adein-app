// Run execution. Order of operations is the product guarantee: generate -> store raw -> analyse.
// A run is all-collector or all-API; a fallback is a NEW run with its own method, never a merge.
import { raiseAlert } from "./alerts";
import { loadBrandContext } from "./brand-context";
import { fallbackBudgetState } from "./budgets";
import {
  analysisConcurrency,
  appBaseUrl,
  generationConcurrency,
  getBrightDataWebhookSecret,
  hasBrightDataWebhookSecret,
} from "./config";
import {
  ANALYSIS_VERSION,
  API_ENGINES,
  CLAUDE_BATCH_DEADLINE_HOURS,
  COLLECTOR_MIN_DELIVERY_RATIO,
  COLLECTOR_ON_DEMAND_WINDOW_MINUTES,
  COLLECTOR_SCHEDULED_WINDOW_MINUTES,
} from "./constants";
import type { PipelineDeps } from "./deps";
import { utcDay } from "./hash";
import {
  loadAnalysesForRun,
  loadRawAnswersForRun,
  loadUnanalysedRawAnswers,
  storeAnalysis,
  storeRawAnswers,
  type RawAnswerInput,
} from "./raw-store";
import { assertNeutral, buildNeutralRequest } from "./request-builder";
import {
  API_DEADLINE_MINUTES,
  buildRunRow,
  claimRun,
  getRun,
  insertRun,
  listBatchRuns,
  loadPromptJobs,
  markRun,
  releaseRun,
  vendorFor,
} from "./runs-store";
import type { AnalysisResult, BrandContext, EngineAnswer, NeutralRequest, PromptJob, RawAnswerRow, RunRow, SpendEvent } from "./types";

export type FallbackReason =
  | "collector_failed"
  | "collector_trigger_failed"
  | "low_delivery"
  | "deadline"
  | "batch_expired"
  | "batch_submit_failed"
  | "batch_no_results";

export interface FallbackOutcome {
  original: RunRow;
  fallback: RunRow | null;
}

// ---- small helpers ---------------------------------------------------------------------------

/** Bounded-concurrency map that preserves input order. */
export async function pool<T, R>(items: T[], concurrency: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const width = Math.max(1, Math.min(concurrency, items.length));
  const workers = Array.from({ length: width }, async () => {
    for (;;) {
      const i = next++;
      if (i >= items.length) return;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}

/** Error-path envelope built locally so this file never imports an engine adapter. */
export function blankAnswer(status: "error" | "no_surface", error: string | null, generatedAt: Date): EngineAnswer {
  return {
    status,
    model: null,
    searchUsed: null,
    searchMode: "none",
    searchQueries: [],
    citations: [],
    sourcesConsulted: [],
    shopping: [],
    ads: [],
    answerText: null,
    answerMarkdown: null,
    answerSectionHtml: null,
    pageBuildId: null,
    inputTokens: null,
    outputTokens: null,
    cachedInputTokens: null,
    searchUnits: null,
    costUsd: 0,
    latencyMs: null,
    error,
    vendorJobId: null,
    generatedAt: generatedAt.toISOString(),
  };
}

/** Only the error class or the adapter's "<code>: ..." prefix; never a body, prompt or answer. */
export function safeErrorMessage(err: unknown): string {
  if (err instanceof Error) {
    const code = err.message.match(/^(auth|rate_limit|server|network|timeout|http|parse)\b/);
    if (code) return code[1];
    return err.name === "Error" ? "error" : err.name;
  }
  return "error";
}

export function isAuthError(answer: Pick<EngineAnswer, "error">): boolean {
  return /^auth\b/.test(answer.error ?? "");
}

export function isPastDeadline(run: Pick<RunRow, "deadline_at">, now: Date): boolean {
  return Boolean(run.deadline_at) && new Date(run.deadline_at as string).getTime() <= now.getTime();
}

/** Anthropic custom_id: hex only, well under the 64 char cap. */
export function batchCustomId(runId: string, promptHashValue: string): string {
  return `${runId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8)}-${promptHashValue.slice(0, 16)}`;
}

function stageFor(kind: RunRow["kind"]): SpendEvent["stage"] {
  if (kind === "canary") return "canary";
  if (kind === "shadow") return "shadow";
  return "generation";
}

async function recordGenerationSpend(run: RunRow, inputs: RawAnswerInput[], deps: PipelineDeps): Promise<void> {
  for (const { answer } of inputs) {
    const hasUsage = (answer.inputTokens ?? 0) > 0 || (answer.outputTokens ?? 0) > 0 || (answer.searchUnits ?? 0) > 0;
    if (answer.costUsd <= 0 && !hasUsage) continue;
    await deps.recordSpend({
      workspaceId: run.workspace_id,
      feature: "visibility_v3",
      stage: stageFor(run.kind),
      engine: run.engine,
      model: answer.model,
      vendor: run.vendor,
      collectionMethod: run.collection_method,
      runId: run.id,
      inputTokens: answer.inputTokens ?? 0,
      outputTokens: answer.outputTokens ?? 0,
      cacheReadTokens: answer.cachedInputTokens ?? 0,
      searchUnits: answer.searchUnits ?? 0,
      costUsd: answer.costUsd,
    });
  }
}

function countRows(rows: Array<Pick<RawAnswerRow, "status" | "cost_usd">>) {
  let ok = 0;
  let noSurface = 0;
  let errors = 0;
  let cost = 0;
  for (const row of rows) {
    if (row.status === "ok") ok += 1;
    else if (row.status === "no_surface") noSurface += 1;
    else errors += 1;
    cost += Number(row.cost_usd) || 0;
  }
  return { ok, noSurface, errors, cost, delivered: ok + noSurface };
}

function requestFor(run: RunRow, job: PromptJob): NeutralRequest {
  return buildNeutralRequest({ engine: run.engine, promptText: job.promptText, market: run.market, language: run.language });
}

function forbiddenFor(brand: BrandContext): string[] {
  return [brand.brandName, ...brand.aliases, ...brand.domains];
}

async function current(run: RunRow, deps: PipelineDeps): Promise<RunRow> {
  return (await getRun(run.id, deps)) ?? run;
}

// ---- stage 2 + finish ------------------------------------------------------------------------

function errorAnalysis(err: unknown): AnalysisResult {
  return {
    status: "error",
    brandMentioned: false,
    brandPosition: null,
    brandSentiment: null,
    proseMention: false,
    cardPresence: false,
    citationPresence: false,
    citationVerified: false,
    indeterminate: true,
    answerType: null,
    brands: [],
    competitorNames: [],
    mentionSpans: [],
    deterministicHits: {},
    model: null,
    inputTokens: null,
    outputTokens: null,
    costUsd: 0,
    error: safeErrorMessage(err),
  };
}

/** Analyse every stored raw answer that lacks an analysis, then close the run with counts. */
export async function finishRun(run: RunRow, brand: BrandContext, deps: PipelineDeps): Promise<RunRow> {
  await markRun(run.id, { status: "analysing" }, deps);
  const pending = (await loadUnanalysedRawAnswers(run.id, ANALYSIS_VERSION, deps)).filter((row) => row.status !== "error");
  await pool(pending, analysisConcurrency(), async (row) => {
    let result: AnalysisResult;
    try {
      result = await deps.analyseAnswer(row, brand);
    } catch (err) {
      result = errorAnalysis(err);
    }
    await storeAnalysis(row.id, run.id, run.workspace_id, result, ANALYSIS_VERSION, deps);
    if (result.costUsd > 0 || (result.inputTokens ?? 0) > 0) {
      await deps.recordSpend({
        workspaceId: run.workspace_id,
        feature: "visibility_v3",
        stage: "analysis",
        engine: "analysis",
        model: result.model,
        vendor: "anthropic",
        collectionMethod: run.collection_method,
        runId: run.id,
        inputTokens: result.inputTokens ?? 0,
        outputTokens: result.outputTokens ?? 0,
        cacheReadTokens: 0,
        searchUnits: 0,
        costUsd: result.costUsd,
      });
    }
  });

  const rows = await loadRawAnswersForRun(run.id, deps);
  const counts = countRows(rows);
  const analyses = await loadAnalysesForRun(run.id, deps);
  const analysisCost = analyses.reduce((sum, a) => sum + (Number(a.cost_usd) || 0), 0);
  const status: RunRow["status"] = counts.errors === 0 ? "completed" : counts.delivered > 0 ? "partial" : "failed";
  await releaseRun(
    run.id,
    {
      status,
      delivered_count: counts.delivered,
      ok_count: counts.ok,
      no_surface_count: counts.noSurface,
      error_count: counts.errors,
      cost_usd: Math.round((counts.cost + analysisCost) * 1e6) / 1e6,
      analysis_version: ANALYSIS_VERSION,
      completed_at: deps.now().toISOString(),
    },
    deps
  );
  return current(run, deps);
}

// ---- inline (API, api_fallback, SERP AI Overviews) -------------------------------------------

type Generator = (request: NeutralRequest, job: PromptJob) => Promise<EngineAnswer>;

async function runInline(run: RunRow, jobs: PromptJob[], deps: PipelineDeps, generate: Generator): Promise<RunRow> {
  await markRun(run.id, { status: "running", started_at: deps.now().toISOString() }, deps);
  const brand = await loadBrandContext(run.workspace_id, deps);
  const forbidden = forbiddenFor(brand);

  const generateOne = async (job: PromptJob): Promise<RawAnswerInput> => {
    const request = requestFor(run, job);
    try {
      assertNeutral(request, forbidden, { allowInPrompt: job.isBranded });
    } catch {
      return { run, job, request, answer: blankAnswer("error", "neutrality_violation", deps.now()) };
    }
    let answer: EngineAnswer;
    try {
      answer = await generate(request, job);
    } catch (err) {
      answer = blankAnswer("error", safeErrorMessage(err), deps.now());
    }
    return { run, job, request, answer };
  };

  // The first prompt runs alone: an auth failure there stops the run before more paid calls.
  const first = await generateOne(jobs[0]);
  const inputs: RawAnswerInput[] = [first];
  const authStop = isAuthError(first.answer);
  if (!authStop && jobs.length > 1) {
    inputs.push(...(await pool(jobs.slice(1), generationConcurrency(), generateOne)));
  }

  // Raw answers land BEFORE anything brand-aware touches them.
  await storeRawAnswers(inputs, deps);
  await recordGenerationSpend(run, inputs, deps);

  if (authStop) {
    const counts = countRows(inputs.map((i) => ({ status: i.answer.status, cost_usd: i.answer.costUsd })));
    await releaseRun(
      run.id,
      {
        status: "failed",
        error: "auth",
        delivered_count: counts.delivered,
        ok_count: counts.ok,
        no_surface_count: counts.noSurface,
        error_count: counts.errors,
        completed_at: deps.now().toISOString(),
      },
      deps
    );
    return current(run, deps);
  }
  return finishRun(run, brand, deps);
}

// ---- collector submit + complete --------------------------------------------------------------

function collectorWindowMinutes(kind: RunRow["kind"]): number {
  return kind === "scheduled" ? COLLECTOR_SCHEDULED_WINDOW_MINUTES : COLLECTOR_ON_DEMAND_WINDOW_MINUTES;
}

async function submitCollector(run: RunRow, jobs: PromptJob[], deps: PipelineDeps): Promise<RunRow> {
  const base = appBaseUrl();
  const webhook =
    base && hasBrightDataWebhookSecret()
      ? { url: `${base}/api/webhooks/brightdata`, authHeader: `Bearer ${getBrightDataWebhookSecret()}` }
      : undefined;
  try {
    const trigger = await deps.triggerCollectorJob({ engine: run.engine, jobs, market: run.market, language: run.language, webhook });
    const now = deps.now();
    await releaseRun(
      run.id,
      {
        status: "submitted",
        vendor: "brightdata",
        vendor_job_id: trigger.vendorJobId,
        started_at: trigger.submittedAt,
        deadline_at: new Date(now.getTime() + collectorWindowMinutes(run.kind) * 60_000).toISOString(),
      },
      deps
    );
    return current(run, deps);
  } catch {
    return (await triggerFallback(run, "collector_trigger_failed", deps)).original;
  }
}

async function completeCollector(run: RunRow, deps: PipelineDeps): Promise<RunRow> {
  const vendorJobId = run.vendor_job_id;
  if (!vendorJobId) return (await triggerFallback(run, "collector_failed", deps)).original;

  const progress = await deps.fetchCollectorProgress(vendorJobId);
  if (progress.status === "failed") return (await triggerFallback(run, "collector_failed", deps)).original;
  if (progress.status !== "ready") {
    if (isPastDeadline(run, deps.now())) return (await triggerFallback(run, "deadline", deps)).original;
    await releaseRun(run.id, {}, deps);
    return current(run, deps);
  }

  const jobs = await loadPromptJobs(run.workspace_id, run.prompt_ids, deps);
  const records = (await deps.fetchCollectorSnapshot(vendorJobId)) ?? [];
  const mapped = deps.mapSnapshotToJobs(records, jobs, {
    engine: run.engine,
    market: run.market,
    language: run.language,
    vendorJobId,
  });
  const now = deps.now();
  // Missing prompts become error rows on THIS run; they are never filled from the API.
  const inputs: RawAnswerInput[] = mapped.map(({ job, answer }) => ({
    run,
    job,
    request: requestFor(run, job),
    answer: answer ?? blankAnswer("error", "collector_missing", now),
  }));
  await storeRawAnswers(inputs, deps);
  await recordGenerationSpend(run, inputs, deps);

  const expected = Math.max(1, run.expected_count || jobs.length);
  const delivered = inputs.filter((i) => i.answer.status !== "error").length;
  if (delivered / expected < COLLECTOR_MIN_DELIVERY_RATIO) {
    return (await triggerFallback(run, "low_delivery", deps)).original;
  }
  const brand = await loadBrandContext(run.workspace_id, deps);
  return finishRun(run, brand, deps);
}

// ---- Claude batch submit + complete ------------------------------------------------------------

async function submitClaudeBatch(run: RunRow, jobs: PromptJob[], deps: PipelineDeps): Promise<RunRow> {
  const brand = await loadBrandContext(run.workspace_id, deps);
  const forbidden = forbiddenFor(brand);
  const violations: RawAnswerInput[] = [];
  const items = [];
  for (const job of jobs) {
    const request = requestFor(run, job);
    try {
      assertNeutral(request, forbidden, { allowInPrompt: job.isBranded });
    } catch {
      violations.push({ run, job, request, answer: blankAnswer("error", "neutrality_violation", deps.now()) });
      continue;
    }
    items.push(deps.buildBatchRequest(request, batchCustomId(run.id, job.promptHash)));
  }
  if (violations.length > 0) await storeRawAnswers(violations, deps);
  if (items.length === 0) {
    await releaseRun(run.id, { status: "failed", error: "neutrality_violation", completed_at: deps.now().toISOString() }, deps);
    return current(run, deps);
  }
  try {
    const { batchId } = await deps.submitBatch(items);
    const now = deps.now();
    await releaseRun(
      run.id,
      {
        status: "submitted",
        vendor: "anthropic",
        vendor_job_id: batchId,
        started_at: now.toISOString(),
        deadline_at: new Date(now.getTime() + CLAUDE_BATCH_DEADLINE_HOURS * 3_600_000).toISOString(),
      },
      deps
    );
    return current(run, deps);
  } catch {
    return (await triggerFallback(run, "batch_submit_failed", deps)).original;
  }
}

async function completeClaudeBatch(run: RunRow, deps: PipelineDeps): Promise<RunRow> {
  const batchId = run.vendor_job_id;
  if (!batchId) return (await triggerFallback(run, "batch_no_results", deps)).original;
  const status = await deps.fetchBatchStatus(batchId);
  if (status.processingStatus !== "ended") {
    if (isPastDeadline(run, deps.now())) return (await triggerFallback(run, "batch_expired", deps)).original;
    await releaseRun(run.id, {}, deps);
    return current(run, deps);
  }
  if (!status.resultsUrl) return (await triggerFallback(run, "batch_no_results", deps)).original;

  const results = await deps.fetchBatchResults(status.resultsUrl, batchId);
  const byCustomId = new Map(results.map((item) => [item.customId, item.answer]));
  const jobs = await loadPromptJobs(run.workspace_id, run.prompt_ids, deps);
  const now = deps.now();
  const inputs: RawAnswerInput[] = jobs.map((job) => ({
    run,
    job,
    request: requestFor(run, job),
    answer: byCustomId.get(batchCustomId(run.id, job.promptHash)) ?? blankAnswer("error", "batch_missing", now),
  }));
  await storeRawAnswers(inputs, deps);
  await recordGenerationSpend(run, inputs, deps);
  const brand = await loadBrandContext(run.workspace_id, deps);
  return finishRun(run, brand, deps);
}

// ---- fallback --------------------------------------------------------------------------------

/**
 * Collector -> API fallback. Only API engines can fall back and only inside budget; the original
 * run is always closed as failed so its rows stay a separate series from the fallback run's.
 */
export async function triggerFallback(run: RunRow, reason: FallbackReason, deps: PipelineDeps): Promise<FallbackOutcome> {
  const now = deps.now();
  const closeOriginal = async (error: string) => {
    await releaseRun(run.id, { status: "failed", error, fallback_reason: reason, completed_at: now.toISOString() }, deps);
  };

  if (!API_ENGINES.includes(run.engine)) {
    // No API exists for this engine: mark missing, never substitute.
    await closeOriginal("collector_unavailable");
    return { original: await current(run, deps), fallback: null };
  }

  const budget = await fallbackBudgetState(run.workspace_id, deps);
  if (!budget.allowed) {
    await raiseAlert(
      {
        workspaceId: run.workspace_id,
        kind: "fallback_budget_exhausted",
        severity: "critical",
        message: `Fallback budget exhausted (${budget.reason}); run ${run.id} for ${run.engine} left failed.`,
        context: { runId: run.id, engine: run.engine, reason, ratio: budget.ratio, scope: budget.reason },
        dedupeKey: `fallback_budget:${budget.reason === "global" ? "global" : run.workspace_id}:${utcDay(now)}`,
      },
      deps
    );
    await closeOriginal(reason);
    return { original: await current(run, deps), fallback: null };
  }

  const { run: fallback, duplicate } = await insertRun(
    buildRunRow({
      workspaceId: run.workspace_id,
      batchId: run.batch_id,
      kind: run.kind,
      engine: run.engine,
      collectionMethod: "api_fallback",
      vendor: vendorFor(run.engine, "api_fallback"),
      market: run.market,
      language: run.language,
      scheduledFor: run.scheduled_for,
      runKey: `${run.run_key}:fallback`,
      promptIds: run.prompt_ids,
      expectedCount: run.expected_count,
      deadlineAt: new Date(now.getTime() + API_DEADLINE_MINUTES * 60_000).toISOString(),
      attempt: run.attempt + 1,
      fallbackOf: run.id,
      fallbackReason: reason,
    }),
    deps
  );
  await closeOriginal(reason);
  if (duplicate || !fallback) return { original: await current(run, deps), fallback: null };

  let executed: RunRow | null = null;
  try {
    executed = await executeRun(fallback.id, deps);
  } catch {
    executed = await getRun(fallback.id, deps);
  }
  return { original: await current(run, deps), fallback: executed };
}

// ---- entry points ----------------------------------------------------------------------------

/** Execute a queued run end to end (or submit it when the method is asynchronous). */
export async function executeRun(runId: string, deps: PipelineDeps): Promise<RunRow | null> {
  const claimed = await claimRun(runId, deps.runnerId ?? "runner", deps);
  const run = await getRun(runId, deps);
  if (!run) return null;
  if (!claimed) return run;
  if (run.status !== "queued") {
    await releaseRun(run.id, {}, deps);
    return run;
  }

  try {
    const jobs = await loadPromptJobs(run.workspace_id, run.prompt_ids, deps);
    if (jobs.length === 0) {
      await releaseRun(run.id, { status: "failed", error: "no_prompts", completed_at: deps.now().toISOString() }, deps);
      return current(run, deps);
    }
    if (run.collection_method === "browser_collector") {
      if (run.engine === "ai_overview") {
        // SERP AI Overviews are synchronous per prompt; same inline loop, collector series label.
        return await runInline(run, jobs, deps, (request) =>
          deps.runSerpAiOverview({ promptText: request.promptText, market: request.market, language: request.language })
        );
      }
      return await submitCollector(run, jobs, deps);
    }
    if (run.collection_method === "api" && run.engine === "claude" && run.kind === "scheduled") {
      return await submitClaudeBatch(run, jobs, deps);
    }
    return await runInline(run, jobs, deps, (request) => deps.generateAnswer(request));
  } catch (err) {
    await releaseRun(run.id, { status: "failed", error: safeErrorMessage(err), completed_at: deps.now().toISOString() }, deps).catch(
      () => undefined
    );
    return current(run, deps);
  }
}

/**
 * Poll a submitted run (collector job or Claude batch) and finish it when the vendor is done.
 * `deps` is optional so the Bright Data webhook can call `completeRun(runId)`; the production
 * wiring is loaded lazily to keep this module free of sibling imports.
 */
export async function completeRun(runId: string, deps?: PipelineDeps): Promise<RunRow | null> {
  if (!deps) deps = (await import("./deps")).defaultDeps();
  const claimed = await claimRun(runId, deps.runnerId ?? "runner", deps);
  const run = await getRun(runId, deps);
  if (!run) return null;
  if (!claimed) return run;
  if (run.status !== "submitted") {
    await releaseRun(run.id, {}, deps);
    return run;
  }
  try {
    if (run.vendor === "anthropic") return await completeClaudeBatch(run, deps);
    if (run.vendor === "brightdata") return await completeCollector(run, deps);
    await releaseRun(run.id, { status: "failed", error: "unknown_vendor", completed_at: deps.now().toISOString() }, deps);
    return current(run, deps);
  } catch (err) {
    await releaseRun(run.id, { status: "failed", error: safeErrorMessage(err), completed_at: deps.now().toISOString() }, deps).catch(
      () => undefined
    );
    return current(run, deps);
  }
}

/**
 * A run past its deadline whose worker died (stale lock). Collector runs may still fall back;
 * an inline run that died keeps whatever it stored and is closed as expired.
 */
export async function expireRun(runId: string, deps: PipelineDeps): Promise<RunRow | null> {
  const claimed = await claimRun(runId, deps.runnerId ?? "runner", deps);
  const run = await getRun(runId, deps);
  if (!run || !claimed) return run;
  if (run.status === "submitted") {
    await releaseRun(run.id, {}, deps);
    return completeRun(runId, deps);
  }
  if (run.collection_method === "browser_collector") {
    return (await triggerFallback(run, "deadline", deps)).original;
  }
  await releaseRun(run.id, { status: "expired", error: "deadline", completed_at: deps.now().toISOString() }, deps);
  return current(run, deps);
}

/** Execute every queued run of a batch: collector triggers first (fast), then inline API runs. */
export async function executeBatchRuns(batchId: string, deps: PipelineDeps): Promise<number> {
  const runs = await listBatchRuns(batchId, deps);
  const weight = (run: RunRow) => (run.collection_method === "browser_collector" && run.engine !== "ai_overview" ? 0 : 1);
  let executed = 0;
  for (const run of [...runs].sort((a, b) => weight(a) - weight(b))) {
    if (run.status !== "queued") continue;
    try {
      await executeRun(run.id, deps);
      executed += 1;
    } catch {
      // the run's own row carries the failure; keep going with the rest of the batch
    }
  }
  return executed;
}
