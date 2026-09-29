import { paidOperation, generationCeiling, analysisCeiling, SpendBlockedError } from "./paid-work";
import { collectorRecordCostUsd } from "./pricing";
// Run execution. Order of operations is the product guarantee: generate -> store raw -> analyse.
// A run is all-collector or all-API; a fallback is a NEW run with its own method, never a merge.
import { raiseAlert } from "./alerts";
import { loadBrandContext } from "./brand-context";
import { fallbackBudgetState, globalSpendGuard } from "./budgets";
import {
  analysisConcurrency,
  appBaseUrl,
  engineGenerationConcurrency,
  collectorVendorFor,
  getBrightDataWebhookSecret,
  hasBrightDataWebhookSecret,
  getOxylabsCallbackSecret,
} from "./config";
import { buildOxylabsCallbackUrl } from "./collector/oxylabs-callback-url";
import {
  ANALYSIS_VERSION,
  API_ENGINES,
  CLAUDE_BATCH_DEADLINE_HOURS,
  COLLECTOR_MIN_DELIVERY_RATIO,
  COLLECTOR_ON_DEMAND_WINDOW_MINUTES,
  COLLECTOR_SCHEDULED_WINDOW_MINUTES,
  MAX_RUN_ATTEMPTS,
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
  type StoreRawResult,
} from "./raw-store";
import { assertNeutral, buildNeutralRequest } from "./request-builder";
import {
  buildRunRow,
  claimRun,
  deadlineFor,
  getRun,
  insertRun,
  isStorageError,
  StorageUnavailableError,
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
  let failure: unknown;
  let failed = false;
  const workers = Array.from({ length: width }, async () => {
    for (;;) {
      if (failed) return;
      const i = next++;
      if (i >= items.length) return;
      try { results[i] = await fn(items[i], i); }
      catch (err) { if (!failed) failure = err; failed = true; return; }
    }
  });
  await Promise.all(workers);
  if (failed) throw failure;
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

/** Accounting is journalled before raw persistence, so storage retries never re-buy answers. */
async function storeAndRecord(_run: RunRow, inputs: RawAnswerInput[], deps: PipelineDeps): Promise<StoreRawResult> {
  return storeRawAnswers(inputs, deps);
}

function generationEvent(run: RunRow, answers: EngineAnswer[]): SpendEvent {
  return { workspaceId: run.workspace_id, feature: "visibility_v3", stage: stageFor(run.kind),
    engine: run.engine, model: answers[0]?.model ?? null, vendor: run.vendor,
    collectionMethod: run.collection_method, runId: run.id,
    inputTokens: answers.reduce((s,a) => s + (a.inputTokens ?? 0), 0),
    outputTokens: answers.reduce((s,a) => s + (a.outputTokens ?? 0), 0),
    cacheReadTokens: answers.reduce((s,a) => s + (a.cachedInputTokens ?? 0), 0),
    searchUnits: answers.reduce((s,a) => s + (a.searchUnits ?? 0), 0),
    costUsd: answers.reduce((s,a) => s + a.costUsd, 0) };
}

async function accountSubmission(run: RunRow, answers: EngineAnswer[], deps: PipelineDeps): Promise<void> {
  // Rows created before paid journalling (including fixtures) may have no journal. New submissions
  // always have submitted_jobs and a reservation; their accounting is mandatory.
  if (!run.submission_uncertain) return;
  if (run.vendor === "oxylabs" && !await deps.paidJournal.read(`${run.id}:submission`)) {
    for (const [index, job] of (run.submitted_jobs ?? []).entries()) {
      const id = run.vendor_job_ids?.[index];
      const answer = id ? answers.find((answer) => answer.vendorJobId === id) : undefined;
      // Missing/unreadable jobs keep their full holds until their vendor charge is reconciled.
      if (answer) await deps.paidJournal.save(`${run.id}:submission:${job.promptHash}`, null, generationEvent(run, [answer]));
    }
  } else {
    await deps.paidJournal.save(`${run.id}:submission`, null, generationEvent(run, answers));
  }
  try { await deps.paidJournal.flush(); }
  catch { await raiseAlert({ workspaceId: run.workspace_id, kind: "spend_accounting_pending", severity: "critical",
    message: "Vendor results retained; spend export awaits reconciliation.", context: { runId: run.id },
    dedupeKey: `spend_pending:${run.id}` }, deps); }
}

async function persistSubmission(run: RunRow, patch: Parameters<typeof releaseRun>[1], deps: PipelineDeps): Promise<void> {
  try { await releaseRun(run.id, patch, deps); }
  catch { await releaseRun(run.id, patch, deps); }
}

/**
 * The one brand load in this module. Only a genuine "profile not found" maps to null (R3-L4): a storage
 * fault is rethrown so the caller leaves the run open for the next tick instead of running with the
 * neutrality gate and the branded classifier silently disabled. Null is never a licence to run anyway:
 * every caller closes the run (before any spend where it still can, R4-L3), because stage 2 is
 * brand-aware and a run that cannot be analysed is not worth buying.
 */
async function brandOrNull(workspaceId: string, deps: PipelineDeps): Promise<BrandContext | null> {
  try {
    return await loadBrandContext(workspaceId, deps);
  } catch (err) {
    if (isStorageError(err)) throw err;
    return null;
  }
}

/** Duck-typed: engine adapters throw EngineHttpError with `retryable`; this module never imports them. */
function isRetryableError(err: unknown): boolean {
  if (isStorageError(err)) return true;
  if (!(err instanceof Error)) return false;
  return (err as { retryable?: unknown }).retryable === true;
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

/** Storage retries never consume the generation retry budget. */
async function releaseAfterStorageFault(run: RunRow, deps: PipelineDeps): Promise<RunRow> {
  const attempts = (run.storage_attempt ?? 0) + 1;
  if (attempts < MAX_RUN_ATTEMPTS) {
    await releaseRun(run.id, { storage_attempt: attempts }, deps).catch(() => undefined);
    return current(run, deps);
  }
  // Counts are best-effort only here: an analyses-table fault can leave raw storage readable.
  let counts: Partial<RunRow> = {};
  try {
    const c = countRows(await loadRawAnswersForRun(run.id, deps));
    counts = { delivered_count: c.delivered, ok_count: c.ok, no_surface_count: c.noSurface, error_count: c.errors };
  } catch { /* retain last known counts */ }
  await raiseAlert({ workspaceId: run.workspace_id, kind: "run_storage_failed", severity: "critical",
    message: `Run ${run.id} needs storage recovery. Paid answers are retained.`,
    context: { runId: run.id, attempts }, dedupeKey: `run_storage:${run.id}` }, deps);
  await releaseRun(run.id, { ...counts, status: "failed", error: "storage", storage_attempt: attempts,
    recovery_after: new Date(deps.now().getTime() + 300_000).toISOString(),
    completed_at: deps.now().toISOString() }, deps).catch(() => undefined);
  return current(run, deps);
}

/**
 * A spend block is transient, not a verdict on the run: the guard failed closed and bought nothing,
 * but whatever was already paid for is stored and must still be finishable. The run is closed with
 * its real counts and, when the block landed in stage 2 (status `analysing`), a `recovery_after` so
 * recoverClosedRuns re-runs the analysis once the reservation window reopens. Without it, answers
 * that are already paid for, collected and stored would never be analysed by anything.
 * Every path that can surface a SpendBlockedError closes through here, so the convention is one.
 */
async function closeAfterSpendBlock(run: RunRow, deps: PipelineDeps): Promise<RunRow> {
  const latest = await current(run, deps);
  const c = countRows(await loadRawAnswersForRun(run.id, deps));
  await releaseRun(run.id, { status: c.delivered ? "partial" : "failed", error: "spend_guard",
    delivered_count: c.delivered, ok_count: c.ok, no_surface_count: c.noSurface,
    recovery_after: latest.status === "analysing" ? new Date(deps.now().getTime() + 3_600_000).toISOString() : null,
    completed_at: deps.now().toISOString() }, deps);
  return current(run, deps);
}

/**
 * Close a run whose vendor answers are stored but cannot be analysed: the workspace has no brand
 * profile (deleted between submit and completion, R4-L3). Stage 2 is brand-aware, so the run ends here
 * rather than being analysed against nothing, and no fallback is bought: a missing profile is ours, not
 * the vendor's. Every paid row stays in the table and its spend is already recorded.
 */
async function closeWithoutBrand(run: RunRow, deps: PipelineDeps): Promise<RunRow> {
  const counts = countRows(await loadRawAnswersForRun(run.id, deps));
  await releaseRun(
    run.id,
    {
      status: "failed",
      error: "no_brand_profile",
      recovery_after: new Date(deps.now().getTime() + 300_000).toISOString(),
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

/**
 * A run needs a brand profile: stage 2 cannot run without one, and the asynchronous paths would buy a
 * vendor job whose answers are then discarded (R4-L3). Close before the spend, with a legible error
 * (canary.ts already refuses to create runs for a system workspace with no profile, for the same reason).
 */
async function closeMissingBrand(run: RunRow, deps: PipelineDeps): Promise<RunRow> {
  return closeWithoutBrand(run, deps);
}

/**
 * True for a run whose stage 1 is a paid vendor job we wait on (collector snapshot or Claude batch).
 * Re-executing such a run would buy the job again (R2-L2), so it is never requeued; the inline
 * methods (API, api_fallback, SERP AI Overviews) resume from their stored rows instead.
 */
/**
 * True when a vendor job exists for this run, whichever shape it takes.
 *
 * Recovery turns on this: a false negative re-submits a run whose jobs are already bought, which
 * is a double spend, and a false positive expires a run that could still be polled. Oxylabs fills
 * vendor_job_ids and leaves vendor_job_id null, so checking only the singular column is wrong.
 */
export function hasVendorJob(run: Pick<RunRow, "vendor_job_id" | "vendor_job_ids">): boolean {
  if (run.vendor_job_id) return true;
  return (run.vendor_job_ids ?? []).some((id) => Boolean(id));
}

export function isAsyncSubmission(run: Pick<RunRow, "collection_method" | "engine" | "kind">): boolean {
  if (run.collection_method === "browser_collector") return run.engine !== "ai_overview";
  return run.collection_method === "api" && run.engine === "claude" && run.kind === "scheduled";
}

/**
 * The job list a vendor answer maps against (R2-L1): the list persisted at submit time, in submit
 * order. A prompt deleted since submit drops out (its record is never re-attributed to another
 * prompt); an edited prompt keeps the text that was actually asked. Runs from before the column
 * existed fall back to a reload by id.
 */
async function submittedJobsFor(
  run: RunRow,
  brand: BrandContext | null,
  deps: PipelineDeps
): Promise<{ submitted: PromptJob[]; kept: PromptJob[] }> {
  const live = await loadPromptJobs(run.workspace_id, run.prompt_ids, deps, brand);
  if (!Array.isArray(run.submitted_jobs) || run.submitted_jobs.length === 0) return { submitted: live, kept: live };
  const liveById = new Map(live.filter((j) => j.promptId).map((j) => [j.promptId as string, j]));
  const liveByHash = new Map(live.map((j) => [j.promptHash, j]));
  const submitted: PromptJob[] = run.submitted_jobs.map((j) => ({
    promptId: j.promptId ?? null,
    promptText: String(j.promptText),
    promptHash: String(j.promptHash),
    isBranded: Boolean(j.isBranded),
  }));
  const kept: PromptJob[] = [];
  for (const job of submitted) {
    if (job.promptId && liveById.has(job.promptId)) {
      kept.push(job);
      continue;
    }
    // The id is gone but the same text still exists under another prompt: attribute to that row.
    const sameText = liveByHash.get(job.promptHash);
    if (sameText) kept.push({ ...job, promptId: sameText.promptId });
  }
  return { submitted, kept };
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
    const analyse = async () => {
      try { return await deps.analyseAnswer(row, brand); }
      catch (err) { return errorAnalysis(err); }
    };
    const result = row.status === "no_surface" ? await analyse() : await paidOperation(
      run, `analysis:${row.id}:${ANALYSIS_VERSION}:${run.recovery_attempt ?? 0}`,
      analysisCeiling(row.answer_text ?? ""), null, analyse,
      result => ({ workspaceId: run.workspace_id, feature: "visibility_v3", stage: "analysis", engine: "analysis",
        model: result.model, vendor: "anthropic", collectionMethod: null, runId: run.id,
        inputTokens: result.inputTokens ?? 0, outputTokens: result.outputTokens ?? 0,
        cacheReadTokens: 0, searchUnits: 0, costUsd: result.costUsd }), deps);
    await storeAnalysis(row.id, run.id, run.workspace_id, result, ANALYSIS_VERSION, deps);
  });

  const rows = await loadRawAnswersForRun(run.id, deps);
  if (rows.length === 0) {
    // Nothing was asked and nothing was stored (every submitted prompt deleted in flight, R3-L3): a run
    // with no rows is not a delivered batch, so it never finishes as completed. No counts are written here:
    // nothing was observed, and hasCompletedV3Batch / the read model must not see a delivered batch.
    await releaseRun(run.id, { status: "failed", error: "no_prompts", completed_at: deps.now().toISOString() }, deps);
    return current(run, deps);
  }
  const counts = countRows(rows);
  const analyses = await loadAnalysesForRun(run.id, deps);
  const analysisCost = analyses.reduce((sum, a) => sum + (Number(a.cost_usd) || 0), 0);
  const jobs = await loadPromptJobs(run.workspace_id, run.prompt_ids, deps, brand);
  const storedIds = new Set(rows.map(r => r.prompt_id).filter(Boolean));
  const storedHashes = new Set(rows.map(r => r.prompt_hash));
  const missing = jobs.filter(j => !(j.promptId && storedIds.has(j.promptId)) && !storedHashes.has(j.promptHash)).length;
  const analysisPending = analyses.some(a => a.status !== "ok" || Boolean(a.error));
  const status: RunRow["status"] = counts.errors + missing === 0 ? "completed" : counts.delivered > 0 ? "partial" : "failed";
  await releaseRun(
    run.id,
    {
      status,
      delivered_count: counts.delivered,
      ok_count: counts.ok,
      no_surface_count: counts.noSurface,
      error_count: counts.errors + missing,
      error: missing ? "incomplete" : analysisPending ? "analysis_pending" : null,
      recovery_after: analysisPending ? new Date(deps.now().getTime() + 300_000).toISOString() : null,
      storage_attempt: 0,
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
  const startedAt = deps.now();
  // The deadline starts with the work, not with the batch row (L2).
  await markRun(
    run.id,
    {
      status: "running",
      started_at: startedAt.toISOString(),
      deadline_at: deadlineFor(run.engine, run.collection_method, run.kind, startedAt),
    },
    deps
  );
  // Stage 2 needs the profile, so a run without one closes here, before the first paid call (R4-L3).
  const brand = await brandOrNull(run.workspace_id, deps);
  if (!brand) return closeMissingBrand(run, deps);
  const forbidden = forbiddenFor(brand);

  // A requeued attempt (worker died mid-run) keeps what it already paid for and only asks for the rest (L5).
  const already = new Set((await loadRawAnswersForRun(run.id, deps)).map((row) => row.prompt_hash));
  const pending = jobs.filter((job) => !already.has(job.promptHash));

  // Each answer lands in visibility_raw_answers the moment it arrives (L5): a killed function keeps
  // every paid answer, and nothing brand-aware has run yet.
  const generateOne = async (job: PromptJob): Promise<RawAnswerInput> => {
    const request = requestFor(run, job);
    let neutral = true;
    try { assertNeutral(request, forbidden, { allowInPrompt: job.isBranded }); }
    catch { neutral = false; }
    const answer = neutral ? await paidOperation(run, `generation:${job.promptHash}`,
      generationCeiling(job.promptText), run.collection_method, async () => {
        try { return await generate(request, job); }
        catch (err) { return blankAnswer("error", safeErrorMessage(err), deps.now()); }
      }, answer => generationEvent(run, [answer]), deps)
      : blankAnswer("error", "neutrality_violation", deps.now());
    const input: RawAnswerInput = { run, job, request, answer };
    await storeAndRecord(run, [input], deps);
    return input;
  };

  let authStop = false;
  if (pending.length > 0) {
    // The first prompt runs alone: an auth failure there stops the run before more paid calls.
    const first = await generateOne(pending[0]);
    authStop = isAuthError(first.answer);
    if (!authStop && pending.length > 1) {
      await pool(pending.slice(1), engineGenerationConcurrency(run.engine), generateOne);
    }
  }

  if (authStop) {
    const counts = countRows(await loadRawAnswersForRun(run.id, deps));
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

/**
 * Neutrality gate shared by both asynchronous submit paths (R2-L9): a prompt that names the brand
 * without being flagged branded is stored as a neutrality_violation error row and never sent.
 */
async function splitNeutral(run: RunRow, jobs: PromptJob[], brand: BrandContext | null, deps: PipelineDeps): Promise<PromptJob[]> {
  const forbidden = brand ? forbiddenFor(brand) : [];
  const violations: RawAnswerInput[] = [];
  const clean: PromptJob[] = [];
  for (const job of jobs) {
    const request = requestFor(run, job);
    try {
      assertNeutral(request, forbidden, { allowInPrompt: job.isBranded });
      clean.push(job);
    } catch {
      violations.push({ run, job, request, answer: blankAnswer("error", "neutrality_violation", deps.now()) });
    }
  }
  if (violations.length > 0) await storeRawAnswers(violations, deps);
  return clean;
}

async function submitCollector(run: RunRow, jobs: PromptJob[], deps: PipelineDeps): Promise<RunRow> {
  // Completion is brand-aware, so a workspace without a profile would pay Bright Data for a snapshot
  // that is then discarded (R4-L3). Fail before the spend, as the Claude batch path does.
  const brand = await brandOrNull(run.workspace_id, deps);
  if (!brand) return closeMissingBrand(run, deps);
  const vendor = collectorVendorFor(run.engine, run.market);
  const base = appBaseUrl();
  // Bright Data's callback URL and secret must never be handed to another vendor. Oxylabs is
  // polled by the tick instead, which is why it gets no webhook at all.
  const webhook =
    vendor === "brightdata" && base && hasBrightDataWebhookSecret()
      ? { url: `${base}/api/webhooks/brightdata`, authHeader: `Bearer ${getBrightDataWebhookSecret()}` }
      : undefined;
  const clean = run.submission_uncertain && run.submitted_jobs ? run.submitted_jobs : await splitNeutral(run, jobs, brand, deps);
  if (clean.length === 0) {
    await releaseRun(run.id, { status: "failed", error: "neutrality_violation", completed_at: deps.now().toISOString() }, deps);
    return current(run, deps);
  }
  try {
    await markRun(run.id, { status: "running", submission_uncertain: true, submitted_jobs: clean }, deps);
    // Old runs may already own a bulk reservation. Never replace an uncertain old purchase.
    const legacy = vendor === "oxylabs" ? await deps.paidJournal.read(`${run.id}:submission`) : null;
    let submission: { vendorJobId: string | null; vendorJobIds: string[]; submittedAt: string };
    if (vendor === "oxylabs" && !legacy) {
      // Oxylabs calls this URL as each job finishes, so the run completes seconds after its last answer
      // instead of on the next tick. Submissions stay one at a time: at 2+ concurrent the account's
      // rate limit answered 429 to 3-6 of 16 prompts (measured 2026-09-13).
      const callbackUrl = buildOxylabsCallbackUrl(base, run.id, getOxylabsCallbackSecret()) ?? undefined;
      const ids: string[] = [];
      for (const job of clean) {
        try {
          // Each accepted id is durable before the next POST. Recovery replays this journal,
          // while a lost response keeps its own reservation and never repeats its purchase.
          const result = await paidOperation(run, `submission:${job.promptHash}`, collectorRecordCostUsd(),
            run.collection_method, () => deps.submitOxylabsJobs([job], run.market, callbackUrl), () => null, deps);
          ids.push(result.jobIds[0] ?? "");
        } catch (error) {
          if (!isStorageError(error) && !(error instanceof SpendBlockedError)) throw error;
          ids.push("");
        }
      }
      if (!ids.some(Boolean)) throw new StorageUnavailableError("Collector submissions require reconciliation");
      submission = { vendorJobId: null, vendorJobIds: ids, submittedAt: deps.now().toISOString() };
    } else {
      submission = await paidOperation(run, "submission", clean.length * collectorRecordCostUsd(), run.collection_method,
        async () => {
          const trigger = await deps.triggerCollectorJob({ engine: run.engine, jobs: clean, market: run.market, language: run.language, webhook });
          return { vendorJobId: trigger.vendorJobId, vendorJobIds: [] as string[], submittedAt: trigger.submittedAt };
        }, () => null, deps);
    }
    const now = deps.now();
    await persistSubmission(
      run,
      {
        status: "submitted",
        vendor,
        // Single-job vendors fill vendor_job_id; one-job-per-prompt vendors fill vendor_job_ids.
        // Exactly one of the two is populated, so neither reader has to guess.
        vendor_job_id: submission.vendorJobId,
        vendor_job_ids: submission.vendorJobIds,
        // The list the vendor indexes against, persisted (R2-L1): completion never re-reads prompts for mapping.
        submitted_jobs: clean,
        started_at: submission.submittedAt,
        deadline_at: new Date(now.getTime() + collectorWindowMinutes(run.kind) * 60_000).toISOString(),
      },
      deps
    );
    return current(run, deps);
  } catch (err) {
    if (isStorageError(err) || err instanceof SpendBlockedError) throw err;
    return (await triggerFallback(run, "collector_trigger_failed", deps)).original;
  }
}

async function completeCollector(run: RunRow, deps: PipelineDeps): Promise<RunRow> {
  const oxylabs = run.vendor === "oxylabs";
  const jobIds = run.vendor_job_ids ?? [];
  // Identifies the run to the vendor, and the label stamped on stored answers.
  const vendorJobId = oxylabs ? (jobIds.find((id) => id) ?? null) : run.vendor_job_id;
  if (!vendorJobId) return (await triggerFallback(run, "collector_failed", deps)).original;

  // Bright Data reports one snapshot's readiness; Oxylabs has no aggregate progress endpoint, so
  // readiness is decided by fetching, which returns null while any job is still running.
  if (!oxylabs) {
    const progress = await deps.fetchCollectorProgress(vendorJobId);
    if (progress.status === "failed") return (await triggerFallback(run, "collector_failed", deps)).original;
    if (progress.status !== "ready") {
      if (isPastDeadline(run, deps.now())) return (await triggerFallback(run, "deadline", deps)).original;
      await releaseRun(run.id, {}, deps);
      return current(run, deps);
    }
  }

  // The profile can be deleted between submit and completion (R4-L3): the snapshot is paid for, so it is
  // stored first and the run is closed below rather than discarded here.
  const brand = await brandOrNull(run.workspace_id, deps);
  const { submitted, kept } = await submittedJobsFor(run, brand, deps);
  const keptKeys = new Set(kept.map((job) => job.promptHash));
  // Past the deadline an Oxylabs run takes whatever finished rather than discarding every answer
  // already bought and re-buying the whole run on the API. The delivery ratio below still decides
  // whether what arrived is enough.
  const pastDeadline = isPastDeadline(run, deps.now());
  // Straggler rule (founder call 2026-09-29, raised from 3 to 5 minutes the same day): 5 minutes after
  // submission an Oxylabs run stops waiting for its last few jobs and scores what has arrived; the
  // rest are missing for this run. At 3 minutes it dropped 7, 9 and 11 of 20 ChatGPT answers on the
  // Dermalist, d'you and AMINU first scans, jobs Oxylabs was still finishing.
  // One job hanging inside Oxylabs had held a whole Run Now at 0/20 for 6.5 minutes. Bright Data
  // is excluded: its snapshot is all-or-nothing and routinely takes about 3 minutes.
  // Fresh checks only (review 2026-09-29): a scheduled run has no one waiting and a 30-minute
  // window, so closing it at 3 minutes would only throw away answers that are still coming.
  const pastStragglerCutoff = oxylabs && run.kind !== "scheduled" && isPastStragglerCutoff(run, deps.now());
  const records = oxylabs
    ? await deps.fetchOxylabsRecords(jobIds, run.market, { allowPartial: pastDeadline || pastStragglerCutoff })
    : await deps.fetchCollectorSnapshot(vendorJobId);
  const stragglerClose = pastStragglerCutoff && !pastDeadline;
  if (records === null) {
    // The vendor answers 202 while the snapshot is still being written (L3): poll again, this is not
    // a missing delivery. Only the deadline turns a slow snapshot into a fallback.
    if (isPastDeadline(run, deps.now())) return (await triggerFallback(run, "deadline", deps)).original;
    await releaseRun(run.id, {}, deps);
    return current(run, deps);
  }
  // Records are mapped by the position we SUBMITTED (R2-L1); a record whose prompt has since been
  // deleted is dropped here, never stored under another prompt.
  const mapped = deps
    .mapSnapshotToJobs(records, submitted, { engine: run.engine, market: run.market, language: run.language, vendorJobId })
    .filter(({ job }) => keptKeys.has(job.promptHash))
    .map(({ job, answer }) => ({ job: kept.find((k) => k.promptHash === job.promptHash) ?? job, answer }));
  // At the cutoff with no usable answer yet there is nothing to score: keep polling until the
  // deadline rather than closing the run (which would rebuy all of it on the API). A job that came
  // back failed is not a usable answer (review 2026-09-29).
  if (stragglerClose && !mapped.some(({ answer }) => answer && answer.status !== "error")) {
    await releaseRun(run.id, {}, deps);
    return current(run, deps);
  }

  const now = deps.now();
  // Missing prompts become error rows on THIS run; they are never filled from the API.
  // Oxylabs buys one job per prompt, so each answer carries its OWN vendor job id. Without this
  // every row is labelled with the run's first id and a single answer cannot be traced back to
  // the job that produced it.
  const jobIdByIndex = new Map<number, string>();
  if (oxylabs) {
    for (const record of records) {
      const id = (record.raw as { oxylabs_job_id?: unknown }).oxylabs_job_id;
      if (typeof id === "string" && id) jobIdByIndex.set(record.index, id);
    }
  }
  const billed = deps.mapSnapshotToJobs(records, submitted, { engine: run.engine, market: run.market, language: run.language, vendorJobId });
  await accountSubmission(run, billed.flatMap(({ answer }, index) => {
    if (!answer) return [];
    if (oxylabs) answer.vendorJobId = run.vendor_job_ids?.[index] ?? null;
    return [answer];
  }), deps);
  const submittedIndex = new Map(submitted.map((j, i) => [j.promptHash, i + 1]));
  const inputs: RawAnswerInput[] = mapped.map(({ job, answer }) => {
    const resolved = answer ?? blankAnswer("error", "collector_missing", now);
    if (oxylabs && answer) {
      const perJobId = jobIdByIndex.get(submittedIndex.get(job.promptHash) ?? -1);
      if (perJobId) resolved.vendorJobId = perJobId;
    }
    return { run, job, request: requestFor(run, job), answer: resolved };
  });
  await storeAndRecord(run, inputs, deps);
  if (!brand) return closeWithoutBrand(run, deps);

  // Delivery is judged against the prompts that still exist (R2-L3), not the creation-time count.
  const expected = Math.max(1, kept.length);
  const delivered = inputs.filter((i) => i.answer.status !== "error").length;
  // Straggler close: the founder's rule is to score what arrived, not to rebuy the run on the API.
  if (delivered / expected < COLLECTOR_MIN_DELIVERY_RATIO && !(stragglerClose && delivered > 0)) {
    if (oxylabs && jobIds.some((id) => !id)) {
      // An empty slot may be a paid POST with a lost response. Never buy a replacement for
      // those unresolved purchases; their individual journal holds remain available to operators.
      await releaseRun(run.id, { status: "failed", error: "submission_reconciliation_required",
        completed_at: deps.now().toISOString() }, deps);
      return current(run, deps);
    }
    return (await triggerFallback(run, "low_delivery", deps)).original;
  }
  return finishRun(run, brand, deps);
}

export const OXYLABS_STRAGGLER_CUTOFF_MS = 5 * 60_000;

/** Measured from the run's start (its submission), falling back to creation for older rows. */
export function isPastStragglerCutoff(run: Pick<RunRow, "started_at" | "created_at">, now: Date): boolean {
  const from = Date.parse(String(run.started_at ?? run.created_at ?? ""));
  return Number.isFinite(from) && now.getTime() - from >= OXYLABS_STRAGGLER_CUTOFF_MS;
}

// ---- Claude batch submit + complete ------------------------------------------------------------

async function submitClaudeBatch(run: RunRow, jobs: PromptJob[], deps: PipelineDeps): Promise<RunRow> {
  // Same rule as the collector path (R4-L3): no profile, no batch bought.
  const brand = await brandOrNull(run.workspace_id, deps);
  if (!brand) return closeMissingBrand(run, deps);
  const clean = run.submission_uncertain && run.submitted_jobs ? run.submitted_jobs : await splitNeutral(run, jobs, brand, deps);
  const items = clean.map((job) => deps.buildBatchRequest(requestFor(run, job), batchCustomId(run.id, job.promptHash)));
  if (items.length === 0) {
    await releaseRun(run.id, { status: "failed", error: "neutrality_violation", completed_at: deps.now().toISOString() }, deps);
    return current(run, deps);
  }
  try {
    await markRun(run.id, { status: "running", submission_uncertain: true, submitted_jobs: clean }, deps);
    const { batchId } = await paidOperation(run, "submission", clean.reduce((sum,j) => sum + generationCeiling(j.promptText),0),
      run.collection_method, () => deps.submitBatch(items), () => null, deps);
    const now = deps.now();
    await persistSubmission(
      run,
      {
        status: "submitted",
        vendor: "anthropic",
        vendor_job_id: batchId,
        submitted_jobs: clean,
        started_at: now.toISOString(),
        deadline_at: new Date(now.getTime() + CLAUDE_BATCH_DEADLINE_HOURS * 3_600_000).toISOString(),
      },
      deps
    );
    return current(run, deps);
  } catch (err) {
    if (isStorageError(err) || err instanceof SpendBlockedError) throw err;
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
  await accountSubmission(run, results.map(r => r.answer), deps);
  const byCustomId = new Map(results.map((item) => [item.customId, item.answer]));
  // A profile deleted between submit and completion (R4-L3): the batch is paid for, so its results are
  // stored below before the run closes.
  const brand = await brandOrNull(run.workspace_id, deps);
  // Results are keyed by the hash we submitted (R2-L1); a prompt deleted in flight drops out.
  const { kept } = await submittedJobsFor(run, brand, deps);
  const now = deps.now();
  const inputs: RawAnswerInput[] = kept.map((job) => ({
    run,
    job,
    request: requestFor(run, job),
    answer: byCustomId.get(batchCustomId(run.id, job.promptHash)) ?? blankAnswer("error", "batch_missing", now),
  }));
  await storeAndRecord(run, inputs, deps);
  if (!brand) return closeWithoutBrand(run, deps);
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
    if (run.submission_uncertain) {
      await raiseAlert({ workspaceId: run.workspace_id, kind: "vendor_job_reconciliation", severity: "warning",
        message: "A vendor job ended without complete delivery. Check its final vendor charge against the paid-operation journal.",
        context: { runId: run.id }, dedupeKey: `vendor_reconcile:${run.id}` }, deps);
    }
    await releaseRun(run.id, { status: "failed", error, fallback_reason: reason, completed_at: now.toISOString() }, deps);
  };

  if (!API_ENGINES.includes(run.engine)) {
    // No API exists for this engine: mark missing, never substitute.
    await closeOriginal("collector_unavailable");
    return { original: await current(run, deps), fallback: null };
  }

  const budget = await fallbackBudgetState(run.workspace_id, deps);
  if (!budget.allowed) {
    // A global exhaustion is a fleet alert: no workspace id, no per-tenant spend in its context (S2).
    const globalScope = budget.reason === "global" || budget.reason === "unknown";
    await raiseAlert(
      {
        workspaceId: globalScope ? null : run.workspace_id,
        kind: "fallback_budget_exhausted",
        severity: "critical",
        message: `Fallback budget exhausted (${budget.reason}); run ${run.id} for ${run.engine} left failed.`,
        context: { runId: run.id, engine: run.engine, reason, ratio: budget.ratio, scope: budget.reason },
        dedupeKey: `fallback_budget:${globalScope ? "global" : run.workspace_id}:${utcDay(now)}`,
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
      attempt: 1,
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
    // Fleet-wide monthly spend guard (L4 / S6): an unreadable ledger blocks paid work rather than
    // letting it run unmetered. The run is closed, never left queued to retry into the same wall.
    const guard = await globalSpendGuard(deps);
    if (!guard.allowed && run.attempt === 1 && !run.submission_uncertain) {
      await raiseAlert(
        {
          workspaceId: null,
          kind: "spend_guard_blocked",
          severity: "critical",
          message: `Monthly spend guard blocked run ${run.id} (${run.engine}); ratio ${guard.ratio.toFixed(2)}.`,
          context: { runId: run.id, engine: run.engine, ratio: guard.ratio, totalUsd: guard.totalUsd },
          dedupeKey: `spend_guard:${utcDay(deps.now())}`,
        },
        deps
      );
      await releaseRun(run.id, { status: "failed", error: "spend_guard", completed_at: deps.now().toISOString() }, deps);
      return current(run, deps);
    }
    const brand = await brandOrNull(run.workspace_id, deps);
    const jobs = await loadPromptJobs(run.workspace_id, run.prompt_ids, deps, brand);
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
    if (err instanceof SpendBlockedError) return closeAfterSpendBlock(run, deps);
    if (isRetryableError(err)) {
      // A transient storage fault (R2-L5) leaves the run where it is (queued or running) with the lock
      // dropped; the tick resumes it from its stored rows. Nothing paid for is discarded.
      if (isStorageError(err)) return releaseAfterStorageFault(run, deps);
      await releaseRun(run.id, {}, deps).catch(() => undefined);
      return current(run, deps);
    }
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
    if (run.vendor === "oxylabs") return await completeCollector(run, deps);
    if (run.vendor === "brightdata") return await completeCollector(run, deps);
    await releaseRun(run.id, { status: "failed", error: "unknown_vendor", completed_at: deps.now().toISOString() }, deps);
    return current(run, deps);
  } catch (err) {
    // The vendor job is delivered and stored by the time stage 2 runs, so a spend block here is a
    // transient budget state, never a failed delivery: it closes with counts and a recovery window
    // (never a fallback purchase, which would rebuy answers we already hold). Without this branch the
    // run fell through to the permanent-failure close below with no recovery_after, orphaning paid
    // answers that were collected but never analysed.
    if (err instanceof SpendBlockedError) return await closeAfterSpendBlock(run, deps);
    // A storage fault (R3-L1) is ours, not the vendor's: the job is paid for and its rows are stored, so
    // the run is left where it is with the lock dropped, deadline or not. Buying a fallback for a failed
    // insert would discard delivered answers and spend the fallback budget on nothing. The retry is
    // bounded (R4-L1) so a fault that never clears closes the run instead of re-polling forever.
    if (isStorageError(err)) return await releaseAfterStorageFault(run, deps);
    // A transient snapshot / results download failure (L15) releases the lock and re-polls on the
    // next tick; only the deadline ends the wait. Anything else closes the run.
    if (isRetryableError(err)) {
      if (!isPastDeadline(run, deps.now())) {
        await releaseRun(run.id, {}, deps).catch(() => undefined);
        return current(run, deps);
      }
      const reason: FallbackReason = run.vendor === "anthropic" ? "batch_no_results" : "collector_failed";
      return (await triggerFallback(run, reason, deps)).original;
    }
    await releaseRun(run.id, { status: "failed", error: safeErrorMessage(err), completed_at: deps.now().toISOString() }, deps).catch(
      () => undefined
    );
    return current(run, deps);
  }
}

/**
 * Resume a running / analysing run whose worker died (stale lock), whether or not its deadline has
 * passed (R2-L4). A queued run is left alone (R4-L4: it never started, so there is nothing to resume
 * and nothing to expire). A submitted run is simply polled (the vendor decides). A collector or Claude-batch
 * run is never requeued (R2-L2: executing it again would buy the vendor job again): its stored rows
 * are analysed and the run finished, and with no rows at all it goes back to polling the job it
 * already paid for. An inline run that died (L5 / L12) is requeued while prompts are still missing,
 * up to MAX_RUN_ATTEMPTS, then finished from what it has or closed as expired. Paid answers are
 * never discarded.
 */
export async function expireRun(runId: string, deps: PipelineDeps): Promise<RunRow | null> {
  const claimed = await claimRun(runId, deps.runnerId ?? "runner", deps);
  const run = await getRun(runId, deps);
  if (!run || !claimed) return run;
  if (run.status === "queued") {
    // Overlapping ticks are expected, so a run read as running can be queued by the time it is claimed
    // (R4-L4). A queued run has not started: it is neither resumed (there is nothing to resume, and the
    // requeue would burn an attempt) nor expired (a collector run would be killed before it ever
    // submits). Drop the lock and leave it for executeRun.
    await releaseRun(run.id, {}, deps);
    return current(run, deps);
  }
  if (run.status === "submitted") {
    await releaseRun(run.id, {}, deps);
    return completeRun(runId, deps);
  }
  try {
    return await resumeRun(run, deps);
  } catch (err) {
    // Resuming re-enters stage 2, so it can be spend-blocked exactly like completeRun. Rethrowing
    // left the run in `analysing` with its lock still held: the tick only counted an error, and the
    // stored answers waited on a stale-lock resume that would block again. Close it the same way,
    // so recoverClosedRuns owns the retry and the lock is not held across ticks.
    if (err instanceof SpendBlockedError) return await closeAfterSpendBlock(run, deps);
    // A storage fault while resuming (R3-L4) drops the lock and leaves the run for the next tick, with
    // the same bounded retry as completeRun (R4-L1).
    if (isStorageError(err)) return await releaseAfterStorageFault(run, deps);
    if (isRetryableError(err)) {
      await releaseRun(run.id, {}, deps).catch(() => undefined);
      return current(run, deps);
    }
    throw err;
  }
}

async function resumeRun(run: RunRow, deps: PipelineDeps): Promise<RunRow | null> {
  const runId = run.id;
  const rows = await loadRawAnswersForRun(run.id, deps);
  const brand = await brandOrNull(run.workspace_id, deps);
  if (!brand && rows.length > 0) return closeWithoutBrand(run, deps);

  if (isAsyncSubmission(run)) {
    if (!hasVendorJob(run) && run.submission_uncertain) {
      const jobs = run.submitted_jobs ?? await loadPromptJobs(run.workspace_id, run.prompt_ids, deps, brand);
      return run.vendor === "anthropic" ? submitClaudeBatch(run, jobs, deps) : submitCollector(run, jobs, deps);
    }
    if (rows.length > 0 && brand) return finishRun(run, brand, deps);
    if (hasVendorJob(run)) {
      // Analysing with nothing stored: the snapshot / batch was paid for, so poll it again rather than buy it twice.
      await releaseRun(run.id, { status: "submitted" }, deps);
      return completeRun(runId, deps);
    }
    await releaseRun(run.id, { status: "expired", error: "deadline", completed_at: deps.now().toISOString() }, deps);
    return current(run, deps);
  }

  // Inline: "complete" means every prompt that still exists has a stored row (R2-L3), not the creation-time count.
  const jobs = await loadPromptJobs(run.workspace_id, run.prompt_ids, deps, brand);
  const stored = new Set(rows.map((row) => row.prompt_hash));
  const missing = jobs.filter((job) => !stored.has(job.promptHash)).length;
  if (missing > 0 && run.attempt < MAX_RUN_ATTEMPTS) {
    // Requeue: the next attempt keeps every stored row and only asks for the prompts still missing.
    await releaseRun(
      run.id,
      { status: "queued", attempt: run.attempt + 1, started_at: null, deadline_at: null, error: null },
      deps
    );
    return current(run, deps);
  }
  if (rows.length > 0 && brand) return finishRun(run, brand, deps);
  await releaseRun(run.id, { status: "expired", error: "deadline", completed_at: deps.now().toISOString() }, deps);
  return current(run, deps);
}

/** Execute every queued run of a batch: collector triggers first (fast), then inline API runs. */
export async function executeBatchRuns(batchId: string, deps: PipelineDeps): Promise<number> {
  const runs = await listBatchRuns(batchId, deps);
  // Engines share no vendor and no rate limit, so they run side by side: the batch takes as long
  // as its slowest engine, not the sum of all of them (measured 2026-09-24: 3m18s sequential for
  // 16 prompts on 4 engines, where the slowest engine alone took 1m48s). Each run is claimed
  // atomically and spend reservations serialise on an advisory lock, so concurrency is safe.
  const outcomes = await Promise.allSettled(
    runs.filter((run) => run.status === "queued").map((run) => executeRun(run.id, deps))
  );
  // A rejected run's own row carries the failure; the rest of the batch is unaffected.
  return outcomes.filter((outcome) => outcome.status === "fulfilled").length;
}

/** Bounded analysis-only recovery. Never rebuys generation for a terminal run. */
export async function recoverClosedRuns(deps: PipelineDeps, deadlineMs = Date.now() + 20_000): Promise<number> {
  if (!deps.supabase) return 0;
  const { data, error } = await deps.supabase.from("visibility_runs").select("*")
    .in("status", ["failed", "expired", "partial", "completed"])
    .lte("recovery_after", deps.now().toISOString()).lt("recovery_attempt", MAX_RUN_ATTEMPTS)
    .order("recovery_after", { ascending: true }).limit(3);
  if (error) throw new Error("Recovery storage unavailable");
  let recovered = 0;
  for (const run of (data ?? []) as RunRow[]) {
    if (Date.now() >= deadlineMs) break;
    if (!(await claimRun(run.id, deps.runnerId ?? "recovery", deps, ["failed", "expired", "partial", "completed"]))) continue;
    try {
      const brand = await brandOrNull(run.workspace_id, deps);
      if (!brand) {
        await releaseRun(run.id, { recovery_after: new Date(deps.now().getTime() + 3_600_000).toISOString() }, deps);
        continue;
      }
      const attempts = (run.recovery_attempt ?? 0) + 1;
      await markRun(run.id, { recovery_attempt: attempts }, deps);
      await finishRun({ ...run, recovery_attempt: attempts }, brand, deps);
      recovered++;
    } catch {
      await releaseRun(run.id, { status: run.status, error: run.error,
        recovery_after: new Date(deps.now().getTime() + 3_600_000).toISOString() }, deps).catch(() => undefined);
    }
  }
  return recovered;
}
