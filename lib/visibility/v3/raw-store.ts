// visibility_raw_answers + visibility_analyses persistence. Raw rows are written BEFORE any
// brand-aware code runs; (run_id, prompt_hash) is unique so a retried run never double-stores.
import { ANSWER_TEXT_MAX_CHARS, ANSWER_SECTION_HTML_MAX_BYTES } from "./constants";
import type { PipelineDeps } from "./deps";
import { isUniqueViolation, StorageUnavailableError, StorageWriteError } from "./runs-store";
import { capHtml } from "./text-clean";
import type { AnalysisResult, AnalysisRow, EngineAnswer, NeutralRequest, PromptJob, RawAnswerRow, RunRow } from "./types";

export interface RawAnswerInput {
  run: RunRow;
  job: PromptJob;
  request: NeutralRequest;
  answer: EngineAnswer;
}

export interface StoreRawResult {
  inserted: number;
  duplicates: number;
  rows: RawAnswerRow[];
}

function requireDb(deps: PipelineDeps) {
  if (!deps.supabase) throw new StorageUnavailableError();
  return deps.supabase;
}

function capText(text: string | null): string | null {
  if (text === null || text === undefined) return null;
  return text.length > ANSWER_TEXT_MAX_CHARS ? text.slice(0, ANSWER_TEXT_MAX_CHARS) : text;
}

export function rawAnswerRowFor(input: RawAnswerInput): Omit<RawAnswerRow, "id" | "created_at"> {
  const { run, job, request, answer } = input;
  return {
    workspace_id: run.workspace_id,
    run_id: run.id,
    prompt_id: job.promptId,
    prompt_text: job.promptText,
    prompt_hash: job.promptHash,
    is_branded: job.isBranded,
    request_hash: request.requestHash,
    engine: run.engine,
    model: answer.model,
    collection_method: run.collection_method,
    vendor: run.vendor,
    vendor_job_id: answer.vendorJobId ?? run.vendor_job_id,
    market: run.market,
    language: run.language,
    status: answer.status,
    search_used: answer.searchUsed,
    search_mode: answer.searchMode,
    search_queries: answer.searchQueries,
    citations: answer.citations,
    sources_consulted: answer.sourcesConsulted,
    shopping: answer.shopping,
    ads: answer.ads,
    answer_text: capText(answer.answerText),
    answer_markdown: capText(answer.answerMarkdown),
    answer_section_html: capHtml(answer.answerSectionHtml, ANSWER_SECTION_HTML_MAX_BYTES),
    page_build_id: answer.pageBuildId,
    input_tokens: answer.inputTokens,
    output_tokens: answer.outputTokens,
    cached_input_tokens: answer.cachedInputTokens,
    search_units: answer.searchUnits,
    cost_usd: answer.costUsd,
    latency_ms: answer.latencyMs,
    error: answer.error,
    generation_version: request.generationVersion,
    generated_at: answer.generatedAt,
  };
}

/** Insert one row per answer; a (run_id, prompt_hash) duplicate is skipped, never overwritten. */
export async function storeRawAnswers(rows: RawAnswerInput[], deps: PipelineDeps): Promise<StoreRawResult> {
  const supabase = requireDb(deps);
  const result: StoreRawResult = { inserted: 0, duplicates: 0, rows: [] };
  for (const input of rows) {
    const { data, error } = await supabase
      .from("visibility_raw_answers")
      .insert(rawAnswerRowFor(input))
      .select("*")
      .single();
    if (error || !data) {
      if (isUniqueViolation(error)) {
        result.duplicates += 1;
        continue;
      }
      // Retryable (R2-L5): the rows already stored stay, the run stays open and the next tick resumes.
      throw new StorageWriteError("visibility_raw_answers", error?.code);
    }
    result.inserted += 1;
    result.rows.push(data as RawAnswerRow);
  }
  return result;
}

/**
 * Every stored answer of a run. A failed read throws instead of returning [] (R4-L2): the caller uses
 * the zero-row case to decide that nothing was ever asked, and an unreadable table would close a
 * delivered run as no_prompts with delivered_count 0 while paid rows sit in the table. Retryable, like
 * storeRawAnswers, so the run stays open and the next tick resumes it.
 */
export async function loadRawAnswersForRun(runId: string, deps: PipelineDeps): Promise<RawAnswerRow[]> {
  const supabase = requireDb(deps);
  const { data, error } = await supabase
    .from("visibility_raw_answers")
    .select("*")
    .eq("run_id", runId)
    .order("created_at", { ascending: true });
  if (error) throw new StorageWriteError("visibility_raw_answers", error.code);
  return (data as RawAnswerRow[] | null) ?? [];
}

/** Raw rows of a run that have no analysis at this version yet (retry-safe analysis). */
export async function loadUnanalysedRawAnswers(
  runId: string,
  analysisVersion: string,
  deps: PipelineDeps
): Promise<RawAnswerRow[]> {
  const supabase = requireDb(deps);
  const raw = await loadRawAnswersForRun(runId, deps);
  if (raw.length === 0) return [];
  const { data, error } = await supabase
    .from("visibility_analyses")
    .select("raw_answer_id, status, error")
    .eq("run_id", runId)
    .eq("analysis_version", analysisVersion);
  // An unreadable analyses table must not read as "nothing analysed yet" (R4-L2): every row would be
  // re-analysed and the Haiku call paid for twice. Retryable; the run stays open.
  if (error) throw new StorageWriteError("visibility_analyses", error.code);
  const done = new Set(((data ?? []) as Array<{ raw_answer_id: string; status: string; error: string | null }>).filter(r => r.status === "ok" && !r.error).map((r) => String(r.raw_answer_id)));
  return raw.filter((row) => !done.has(row.id));
}

export async function storeAnalysis(
  rawAnswerId: string,
  runId: string,
  workspaceId: string,
  result: AnalysisResult,
  analysisVersion: string,
  deps: PipelineDeps
): Promise<{ inserted: boolean; row: AnalysisRow | null }> {
  const supabase = requireDb(deps);
  const row = {
    workspace_id: workspaceId,
    raw_answer_id: rawAnswerId,
    run_id: runId,
    analysis_version: analysisVersion,
    status: result.status,
    brand_mentioned: result.brandMentioned,
    brand_position: result.brandPosition,
    brand_sentiment: result.brandSentiment,
    prose_mention: result.proseMention,
    card_presence: result.cardPresence,
    citation_presence: result.citationPresence,
    citation_verified: result.citationVerified,
    indeterminate: result.indeterminate,
    answer_type: result.answerType,
    brands: result.brands,
    competitor_names: result.competitorNames,
    mention_spans: result.mentionSpans,
    deterministic_hits: result.deterministicHits,
    model: result.model,
    input_tokens: result.inputTokens,
    output_tokens: result.outputTokens,
    cost_usd: result.costUsd,
    error: result.error,
  };
  const { data, error } = await supabase.from("visibility_analyses").insert(row).select("*").single();
  if (error || !data) {
    if (isUniqueViolation(error)) {
      const existing = await supabase.from("visibility_analyses").select("id, status, error")
        .eq("raw_answer_id", rawAnswerId).eq("analysis_version", analysisVersion).single();
      if (existing.error) throw new StorageWriteError("visibility_analyses", existing.error.code);
      if (existing.data.status === "ok" && !existing.data.error) return { inserted: false, row: null };
      const updated = await supabase.from("visibility_analyses").update(row).eq("id", existing.data.id).select("*").single();
      if (updated.error) throw new StorageWriteError("visibility_analyses", updated.error.code);
      return { inserted: false, row: updated.data as AnalysisRow };
    }
    throw new StorageWriteError("visibility_analyses", error?.code);
  }
  return { inserted: true, row: data as AnalysisRow };
}

export async function loadAnalysesForRun(runId: string, deps: PipelineDeps): Promise<AnalysisRow[]> {
  const supabase = requireDb(deps);
  const { data, error } = await supabase.from("visibility_analyses").select("*").eq("run_id", runId);
  // A failed read must not book the run's analysis cost as zero (R4-L2). Retryable.
  if (error) throw new StorageWriteError("visibility_analyses", error.code);
  return (data as AnalysisRow[] | null) ?? [];
}
