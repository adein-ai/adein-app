// One answer set per reporting scope, shared by every surface that prints a visibility number
// (Overview and Visibility page cards, the competitor leaderboard, the Competitors page and
// Insights), so the same formula runs over the same answers everywhere.
//
// - Dry-run (test) workspaces: the newest COMPLETED scan (no run still open), every run kind.
// - Real customers with a published headline: the rows of the current published reporting
//   period, selected by the rule publication itself used (settled scheduled batches, one
//   collection method per engine, branded and indeterminate answers left to the metrics).
// - Real customers with nothing published yet: the rolling plan window of onboarding and settled
//   scheduled answers. This keeps day one visible without allowing a manual fresh check or an
//   in-progress batch to move the primary metric.
//
// Market is not a filter anywhere: a workspace scans one market at a time, and rows from before a
// market change stay in whichever period they fall in.
//
// Publication cohorts are pinned by batch and answer id for rows written after migration
// 20260915120000_visibility_headline_cohort. Older published rows cannot be backfilled reliably;
// they are recomputed, and any mismatch is logged and printed in the scope label.
import type { PipelineDeps } from "./deps";
import { isDryRunWorkspace } from "./dry-run";
import { buildRunSeries, scanBatchRows, settledScheduledBatchRows, toObservations } from "./headline";
import { computeVisibility } from "./metrics";
import { loadHeadlineSeries, type StoredHeadline } from "./headline-store";
import { v3LimitsForPlan } from "./plans";
import {
  isObservedRow,
  isOpenRunStatus,
  loadV3Samples,
  MAX_RAW_ROWS,
  rowToSample,
  splitSeries,
  windowStartFor,
  type SeriesSplit,
  type V3ReadRow,
  type V3SampleSet,
} from "./read-model";
import { loadWorkspaceRoster } from "./roster";
import type { V3PublishedPoint } from "@/lib/types";
import { previousPeriodStart } from "@/lib/period-range";
import type { VisibilitySampleInput } from "@/lib/visibility/types";

export type ReportingScopeMode = "latest_scan" | "published_period" | "rolling_window";

export interface ReportingCohort {
  /** Every stored row in scope, any status. Builders that need observations filter them. */
  rows: V3ReadRow[];
  /** Observed rows split one collection method per engine; `primary` is what the metrics read. */
  series: SeriesSplit;
  /** Every primary-series sample, branded included: the visibility denominator (indeterminate ones are dropped downstream). */
  samples: VisibilitySampleInput[];
  /** Branded primary-series samples, also shown on Brand Battle. */
  brandBattle: VisibilitySampleInput[];
  start: string | null;
  end: string | null;
  batchKey: string | null;
}

/** Published mode only: the recomputed period does not count what the stored figure counted. */
export interface PublishedMismatch {
  publishedMentioned: number;
  publishedAnalysed: number;
  recomputedMentioned: number;
  recomputedAnalysed: number;
}

export interface ReportingScope {
  mode: ReportingScopeMode;
  /** Plain-language name of the period, for the surfaces to print. */
  label: string;
  current: ReportingCohort;
  /** The comparable cohort before this one (previous scan, previous published period, prior window). */
  previous: ReportingCohort | null;
  /** Temporary protection until the publication cohort is stored; null when the counts agree. */
  mismatch: PublishedMismatch | null;
}

/** Builds a cohort from scoped rows. Samples come from the primary series only, like the headline. */
export function cohortFromRows(
  rows: V3ReadRow[],
  topicByPromptId: Map<string, string>,
  meta: { start: string | null; end: string | null; batchKey: string | null }
): ReportingCohort {
  const series = splitSeries(rows.filter(isObservedRow));
  const samples: VisibilitySampleInput[] = [];
  const brandBattle: VisibilitySampleInput[] = [];
  for (const row of series.primary) {
    const topic = (row.raw.prompt_id ? topicByPromptId.get(row.raw.prompt_id) : undefined) ?? "General";
    const sample = rowToSample(row, topic);
    samples.push(sample);
    if (row.raw.is_branded) brandBattle.push(sample);
  }
  return { rows, series, samples, brandBattle, ...meta };
}

/**
 * The builders window samples by (windowDays, now). A cohort is already scoped, so the window
 * they are given must reach back to its oldest sample or it would silently drop answers.
 */
export function coveringWindowDays(samples: VisibilitySampleInput[], now: Date, minimum = 1): number {
  let earliest = now.getTime();
  for (const sample of samples) {
    const ts = new Date(sample.sampledAt).getTime();
    if (Number.isFinite(ts) && ts < earliest) earliest = ts;
  }
  return Math.max(minimum, Math.ceil((now.getTime() - earliest) / 86_400_000) + 1);
}

function dayLabel(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function scanCohort(rows: V3ReadRow[], point: V3PublishedPoint, topics: Map<string, string>): ReportingCohort {
  return cohortFromRows(scanBatchRows(rows, point.batchKey), topics, {
    start: point.periodStart,
    end: point.periodEnd,
    batchKey: point.batchKey,
  });
}

function publishedCohort(loaded: V3SampleSet, headline: StoredHeadline, topics: Map<string, string>): ReportingCohort {
  const start = new Date(headline.periodStart).getTime();
  const end = new Date(headline.periodEnd).getTime();
  // Mirror publication's read exactly: it fetched runs created from two days before the period and
  // dropped any row whose run fell outside that set. A slice of a wider read applies the same bound,
  // so it can neither add rows publication never saw nor block batches with an older open run.
  const runsSince = start - 2 * 24 * 60 * 60_000;
  const runs = loaded.runs.filter((run) => new Date(run.created_at).getTime() >= runsSince);
  const runIds = new Set(runs.map((run) => run.id));
  const inPeriod = loaded.rows.filter((row) => {
    const ts = new Date(row.raw.generated_at).getTime();
    return ts >= start && ts <= end && runIds.has(row.run.id);
  });
  if (headline.cohortBatchIds?.length && headline.cohortAnswerIds?.length) {
    const batchIds = new Set(headline.cohortBatchIds);
    const answerIds = new Set(headline.cohortAnswerIds);
    const batchRows = inPeriod.filter((row) => batchIds.has(row.run.batch_id));
    const primary = batchRows.filter((row) => answerIds.has(row.raw.id) && isObservedRow(row));
    const samples: VisibilitySampleInput[] = [];
    const brandBattle: VisibilitySampleInput[] = [];
    for (const row of primary) {
      const topic = (row.raw.prompt_id ? topics.get(row.raw.prompt_id) : undefined) ?? "General";
      const sample = rowToSample(row, topic);
      samples.push(sample);
      if (row.raw.is_branded) brandBattle.push(sample);
    }
    return {
      rows: batchRows,
      series: { ...splitSeries(batchRows.filter(isObservedRow)), primary },
      samples,
      brandBattle,
      start: headline.periodStart,
      end: headline.periodEnd,
      batchKey: headline.batchKey,
    };
  }
  return cohortFromRows(settledScheduledBatchRows(inPeriod, runs), topics, {
    start: headline.periodStart,
    end: headline.periodEnd,
    batchKey: headline.batchKey,
  });
}
export { isDryRunWorkspace };

export interface LoadedReportingScope {
  scope: ReportingScope;
  roster: Awaited<ReturnType<typeof loadWorkspaceRoster>>;
  /** Plan reporting window (28 days Standard, 14 Pro), or the length of a range the user chose. */
  windowDays: number;
  windowStart: Date;
  /** Twice the window ending now: live rows for the trend, fresh checks, tile status and prior window. */
  loaded: V3SampleSet;
  inWindowRows: V3ReadRow[];
  priorWindowRows: V3ReadRow[];
  publishedSeries: StoredHeadline[];
  /** Completed scans, oldest first; empty unless this is a dry-run workspace. */
  scanSeries: V3PublishedPoint[];
}

/**
 * Before a first publication, onboarding and settled scheduled answers form the baseline.
 * Manual fresh checks remain a separate diagnostic and an in-flight run cannot move any card.
 */
export function baselineRows(rows: V3ReadRow[]): V3ReadRow[] {
  return rows.filter((row) => row.run.kind !== "on_demand" && !isOpenRunStatus(row.run.status));
}

export async function loadReportingScope(
  workspaceId: string,
  options: {
    deps: PipelineDeps;
    now: Date;
    publishedLimit?: number;
    /**
     * A window the user picked in the dashboard's Period menu. When set, every card reads the
     * answers in [start, end] and compares them with the same length just before; the published
     * period and dry-run scan modes are skipped because they describe a different window.
     * Without it the plan window applies, unchanged.
     */
    range?: { start: Date; end: Date };
  }
): Promise<LoadedReportingScope> {
  const { deps, range } = options;
  const now = range ? range.end : options.now;
  const supabase = deps.supabase;
  if (!supabase) throw new Error("Supabase service is not configured");
  const roster = await loadWorkspaceRoster(workspaceId, deps);
  const rangeDurationMs = range ? range.end.getTime() - range.start.getTime() : null;
  const priorStart = range ? previousPeriodStart(range) : null;
  // The plan window, unless the user picked one: then that range, for every card on the dashboard.
  const windowDays = range
    ? Math.max(1, Math.ceil(rangeDurationMs! / 86_400_000))
    : v3LimitsForPlan(roster.plan).windowDays;
  const windowStart = range ? range.start : windowStartFor(now, windowDays);
  const loadedStart = windowStartFor(now, windowDays * 2);
  const readDeps = { supabase, now: () => now };

  const [loaded, dryRun, publishedSeries] = await Promise.all([
    // Twice the window so the prior window gives an honest comparison.
    loadV3Samples(workspaceId, windowDays * 2, readDeps, priorStart ?? undefined),
    isDryRunWorkspace(supabase, workspaceId),
    loadHeadlineSeries(workspaceId, Math.max(2, options.publishedLimit ?? 2), { supabase }),
  ]);
  const inWindow = (row: V3ReadRow) => new Date(row.raw.generated_at).getTime() >= windowStart.getTime();
  const inWindowRows = loaded.rows.filter(inWindow);
  const priorWindowRows = loaded.rows.filter((row) => {
    const generatedAt = new Date(row.raw.generated_at).getTime();
    return generatedAt < windowStart.getTime() && (priorStart === null || generatedAt >= priorStart.getTime());
  });
  const topics = loaded.topicByPromptId;
  const base = { roster, windowDays, windowStart, loaded, inWindowRows, priorWindowRows, publishedSeries };

  if (range) {
    return {
      ...base,
      scanSeries: [],
      scope: {
        mode: "rolling_window",
        label: `Chosen period, ${dayLabel(windowStart.toISOString())} to ${dayLabel(now.toISOString())}`,
        current: cohortFromRows(baselineRows(inWindowRows), topics, { start: windowStart.toISOString(), end: now.toISOString(), batchKey: null }),
        previous: cohortFromRows(baselineRows(priorWindowRows), topics, { start: null, end: windowStart.toISOString(), batchKey: null }),
        mismatch: null,
      },
    };
  }

  if (dryRun) {
    const scanSeries = buildRunSeries(inWindowRows, loaded.runs);
    const latest = scanSeries.at(-1);
    if (latest) {
      const previous = scanSeries.length > 1 ? scanSeries[scanSeries.length - 2] : null;
      return {
        ...base,
        scanSeries,
        scope: {
          mode: "latest_scan",
          label: `Latest completed scan, ${dayLabel(latest.periodEnd)}`,
          current: scanCohort(inWindowRows, latest, topics),
          previous: previous ? scanCohort(inWindowRows, previous, topics) : null,
          mismatch: null,
        },
      };
    }
  }

  const currentPublished = dryRun ? null : publishedSeries.at(-1) ?? null;
  if (currentPublished) {
    const previousPublished = publishedSeries.length > 1 ? publishedSeries[publishedSeries.length - 2] : null;
    // The same read publication made: period rows plus the runs created from two days before it.
    // A period inside the already-loaded range is sliced from it (its runs are a superset of the
    // period's), so only an older period costs a second read.
    // The wide read stops at MAX_RAW_ROWS (newest first); a truncated read may miss a period's
    // oldest answers, so it is only reused when it holds everything it was asked for.
    const loadedComplete = loaded.rows.length < MAX_RAW_ROWS;
    const loadPeriod = (headline: StoredHeadline) =>
      loadedComplete && new Date(headline.periodStart).getTime() >= loadedStart.getTime()
        ? Promise.resolve(loaded)
        : loadV3Samples(
            workspaceId,
            windowDays,
            { supabase, now: () => new Date(headline.periodEnd) },
            new Date(headline.periodStart)
          );
    const [currentRows, previousRows] = await Promise.all([
      loadPeriod(currentPublished),
      previousPublished ? loadPeriod(previousPublished) : Promise.resolve(null),
    ]);
    const current = publishedCohort(currentRows, currentPublished, topics);
    const recomputed = computeVisibility(toObservations(current.series.primary));
    const mismatch: PublishedMismatch | null =
      recomputed.analysedAnswers !== currentPublished.analysedAnswers ||
      recomputed.mentionedAnswers !== currentPublished.mentionedAnswers
        ? {
            publishedMentioned: currentPublished.mentionedAnswers,
            publishedAnalysed: currentPublished.analysedAnswers,
            recomputedMentioned: recomputed.mentionedAnswers,
            recomputedAnalysed: recomputed.analysedAnswers,
          }
        : null;
    if (mismatch) {
      console.warn(
        `[reporting-scope] workspace ${workspaceId}: published figure counted ${mismatch.publishedMentioned}/${mismatch.publishedAnalysed}, ` +
          `recomputed period has ${mismatch.recomputedMentioned}/${mismatch.recomputedAnalysed}. This legacy publication row has no stored cohort.`
      );
    }
    const periodLabel = `Published period, ${dayLabel(currentPublished.periodStart)} to ${dayLabel(currentPublished.periodEnd)}`;
    return {
      ...base,
      scanSeries: [],
      scope: {
        mode: "published_period",
        label: mismatch
          ? `${periodLabel} (cards recomputed from ${mismatch.recomputedAnalysed} answers; the published figure used ${mismatch.publishedAnalysed})`
          : periodLabel,
        current,
        previous: previousPublished && previousRows ? publishedCohort(previousRows, previousPublished, topics) : null,
        mismatch,
      },
    };
  }

  return {
    ...base,
    scanSeries: [],
    scope: {
      mode: "rolling_window",
      label: `Current baseline, up to ${dayLabel(now.toISOString())}`,
      current: cohortFromRows(baselineRows(inWindowRows), topics, { start: windowStart.toISOString(), end: now.toISOString(), batchKey: null }),
      previous: cohortFromRows(baselineRows(priorWindowRows), topics, { start: null, end: windowStart.toISOString(), batchKey: null }),
      mismatch: null,
    },
  };
}
