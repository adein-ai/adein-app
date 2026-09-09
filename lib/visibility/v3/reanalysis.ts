// Re-analysing stored answers when the detection rules change.
//
// Bumping ANALYSIS_VERSION preserves history, which is what rule 1 asks for: previous analyses
// stay exactly as they were. But the read model only reads the current version, so without this
// job a version bump empties every reporting window on deploy day and each dashboard would take
// a full window to refill, reading "not measured yet" in the meantime.
//
// The correction is free. The brand-agnostic extraction of an answer does not change when our
// detection rules change, only what we do with it, so the stored extraction is reused and the
// deterministic half is re-run. No new vendor call, no new spend.
import { analyseAnswer, type StoredExtraction } from "./analysis";
import { ANALYSIS_VERSION } from "./constants";
import type { PipelineDeps } from "./deps";
import { loadBrandContext } from "./brand-context";
import { StorageUnavailableError } from "./runs-store";
import type { AnalysisRow, DetectedBrand, RawAnswerRow } from "./types";

/** Answers re-analysed in one tick. Bounded so a backfill cannot monopolise the tick budget. */
export const REANALYSIS_BATCH_SIZE = 50;

export interface ReanalysisReport {
  examined: number;
  rewritten: number;
  skipped: number;
}

/**
 * Turns a stored analysis row back into the extraction it came from.
 *
 * `brands` holds every entity the extractor named, including the ones the deterministic half
 * matched. Entities that were only ever deterministic carry no extractor opinion, so they are
 * dropped rather than fabricated into one.
 */
export function extractionFromRow(row: Pick<AnalysisRow, "brands" | "answer_type" | "model">): StoredExtraction {
  const brands = (row.brands ?? []) as DetectedBrand[];
  return {
    brands: brands
      .filter((brand) => brand.source === "llm" || brand.source === "both")
      .map((brand) => ({ name: brand.name, position: brand.position, sentiment: brand.sentiment })),
    answerType: (row.answer_type ?? null) as StoredExtraction["answerType"],
    model: row.model ?? null,
  };
}

interface StaleAnswer {
  raw: RawAnswerRow;
  previous: AnalysisRow;
}

/**
 * Answers inside the reporting window whose newest analysis predates the current version.
 *
 * Only answers that were analysed successfully before are candidates: one that failed
 * analysis is the worker's job to retry, not this job's to rewrite.
 */
export async function findStaleAnalyses(
  workspaceId: string,
  since: Date,
  limit: number,
  deps: PipelineDeps
): Promise<StaleAnswer[]> {
  if (!deps.supabase) throw new StorageUnavailableError();
  const out: StaleAnswer[] = [];
  const seen = new Set<string>();
  const pageSize = Math.max(100, limit * 2);
  // Historical rows remain after correction. Page past them instead of repeatedly selecting
  // the same already-corrected prefix and starving the rest of the reporting window.
  for (let from = 0; out.length < limit; from += pageSize) {
    const { data: stale, error } = await deps.supabase
      .from("visibility_analyses")
      .select("id, raw_answer_id, run_id, analysis_version, status, brands, answer_type, model")
      .eq("workspace_id", workspaceId)
      .neq("analysis_version", ANALYSIS_VERSION)
      .eq("status", "ok")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + pageSize - 1);
    if (error) throw new Error("Unable to read stale visibility analyses");
    const rows = (stale ?? []) as unknown as AnalysisRow[];
    const rawIds = [...new Set(rows.map((r) => r.raw_answer_id))].filter((id) => !seen.has(id));
    for (const id of rawIds) seen.add(id);
    if (rawIds.length > 0) {
      const { data: current, error: currentError } = await deps.supabase
        .from("visibility_analyses").select("raw_answer_id")
        .eq("workspace_id", workspaceId).eq("analysis_version", ANALYSIS_VERSION)
        .in("raw_answer_id", rawIds);
      if (currentError) throw new Error("Unable to read current visibility analyses");
      const done = new Set(((current ?? []) as Array<{ raw_answer_id: string }>).map((r) => r.raw_answer_id));
      const wanted = rawIds.filter((id) => !done.has(id));
      if (wanted.length > 0) {
        const { data: raws, error: rawError } = await deps.supabase
          .from("visibility_raw_answers")
          .select("id, run_id, workspace_id, engine, status, prompt_text, prompt_id, prompt_hash, answer_text, citations, shopping, ads, collection_method, generated_at, is_branded")
          .eq("workspace_id", workspaceId).in("id", wanted)
          .gte("generated_at", since.toISOString());
        if (rawError) throw new Error("Unable to read stored visibility answers");
        const rawById = new Map(((raws ?? []) as unknown as RawAnswerRow[]).map((r) => [r.id, r]));
        for (const id of wanted) {
          const raw = rawById.get(id);
          const previous = rows.find((r) => r.raw_answer_id === id);
          if (raw && previous) out.push({ raw, previous });
          if (out.length === limit) break;
        }
      }
    }
    if (rows.length < pageSize) break;
  }
  return out;
}

/**
 * Re-analyses one workspace's stale answers under the current rules.
 *
 * Writes a NEW row per answer rather than updating the old one, so the previous result survives
 * and the two versions can be compared. The unique index on (raw_answer_id, analysis_version)
 * makes a repeated run a no-op.
 */
export async function reanalyseWorkspace(
  workspaceId: string,
  since: Date,
  deps: PipelineDeps,
  limit = REANALYSIS_BATCH_SIZE
): Promise<ReanalysisReport> {
  const report: ReanalysisReport = { examined: 0, rewritten: 0, skipped: 0 };
  if (!deps.supabase) return report;

  const stale = await findStaleAnalyses(workspaceId, since, limit, deps);
  if (stale.length === 0) return report;

  const brand = await loadBrandContext(workspaceId, deps);

  for (const { raw, previous } of stale) {
    report.examined += 1;
    const result = await analyseAnswer(
      {
        status: raw.status,
        prompt_text: raw.prompt_text,
        answer_text: raw.answer_text,
        citations: raw.citations ?? [],
        shopping: raw.shopping ?? [],
        ads: raw.ads ?? [],
        engine: raw.engine,
      },
      brand,
      {},
      extractionFromRow(previous)
    );

    const { error } = await deps.supabase.from("visibility_analyses").insert({
      workspace_id: workspaceId,
      raw_answer_id: raw.id,
      run_id: raw.run_id,
      analysis_version: ANALYSIS_VERSION,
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
      deterministic_hits: { ...result.deterministicHits, reanalysed: 1 },
      model: result.model,
      input_tokens: null,
      output_tokens: null,
      // Reused extraction: this correction costs nothing, and the ledger must not imply it did.
      cost_usd: 0,
      error: result.error,
    });
    if (error) report.skipped += 1;
    else report.rewritten += 1;
  }
  return report;
}

/** Workspaces re-analysed per tick. Small, because this runs alongside everything else. */
export const REANALYSIS_WORKSPACES_PER_TICK = 3;

/**
 * One bounded pass of the backfill across whichever workspaces still hold stale rows.
 *
 * Runs before publication in the tick, so a batch that completes mid-backfill is scored on
 * corrected data rather than publishing a figure that the next tick would contradict.
 */
export async function runReanalysisPass(
  now: Date,
  windowDays: number,
  deps: PipelineDeps,
  workspaceLimit = REANALYSIS_WORKSPACES_PER_TICK
): Promise<ReanalysisReport> {
  const total: ReanalysisReport = { examined: 0, rewritten: 0, skipped: 0 };
  if (!deps.supabase) return total;

  const since = new Date(now.getTime() - windowDays * 86_400_000);
  const seen = new Set<string>();
  let attempted = 0;
  // Discover workspaces from in-window answers, paging beyond completed workspaces.
  for (let from = 0; attempted < workspaceLimit; from += 500) {
    const { data, error } = await deps.supabase.from("visibility_raw_answers")
      .select("id, workspace_id").gte("generated_at", since.toISOString())
      .order("id", { ascending: true }).range(from, from + 499);
    if (error) throw new Error("Unable to discover visibility reanalysis workspaces");
    const rows = (data ?? []) as Array<{ workspace_id: string }>;
    for (const row of rows) {
      const workspaceId = row.workspace_id;
      if (seen.has(workspaceId)) continue;
      seen.add(workspaceId);
      try {
        // Already-corrected workspaces do not consume the work budget.
        if ((await findStaleAnalyses(workspaceId, since, 1, deps)).length === 0) continue;
        attempted += 1;
        const report = await reanalyseWorkspace(workspaceId, since, deps);
        total.examined += report.examined;
        total.rewritten += report.rewritten;
        total.skipped += report.skipped;
      } catch {
        total.skipped += 1;
      }
      if (attempted >= workspaceLimit) break;
    }
    if (rows.length < 500) break;
  }
  return total;
}
