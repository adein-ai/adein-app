// Persistence for the published headline, its verification holds and the smoothing series.
//
// Every write here is idempotent on (workspace_id, batch_key). The uniqueness is enforced by
// the database, not by a read-then-write in the application: two concurrent ticks, a replayed
// webhook and a page refresh must all converge on exactly one published row per batch.
import type { PipelineDeps } from "./deps";

/** The store only ever needs the client. Narrowing it keeps read paths off the full pipeline. */
export type HeadlineDeps = Pick<PipelineDeps, "supabase">;
import { smoothProminence } from "./metrics";
import { StorageUnavailableError, StorageWriteError } from "./runs-store";
import type { CandidateHeadline, HeadlineState, PublishedHeadline } from "./publication";

const HEADLINE_TABLE = "visibility_published_headlines";
const VERIFICATION_TABLE = "visibility_headline_verifications";

const HEADLINE_COLUMNS =
  "id, workspace_id, period_start, period_end, visibility, mentioned_answers, analysed_answers, prominence, prominence_position_unavailable, smoothed_prominence, methodology_version, batch_key, state, verified_at";

interface HeadlineDbRow {
  id: string;
  workspace_id: string;
  period_start: string;
  period_end: string;
  visibility: number | string;
  mentioned_answers: number;
  analysed_answers: number;
  prominence: number | string | null;
  prominence_position_unavailable: number;
  smoothed_prominence: number | string | null;
  methodology_version: string;
  batch_key: string;
  state: HeadlineState | "superseded";
  verified_at: string;
}

/** numeric columns come back as strings from PostgREST; null must survive as null, not 0. */
function num(value: number | string | null): number | null {
  if (value === null) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function toPublishedHeadline(row: HeadlineDbRow): PublishedHeadline & { id: string; positionUnavailable: number } {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    periodStart: row.period_start,
    periodEnd: row.period_end,
    visibility: num(row.visibility) ?? 0,
    mentionedAnswers: row.mentioned_answers,
    analysedAnswers: row.analysed_answers,
    prominence: num(row.prominence),
    positionUnavailable: row.prominence_position_unavailable,
    smoothedProminence: num(row.smoothed_prominence),
    methodologyVersion: row.methodology_version,
    batchKey: row.batch_key,
    state: row.state === "superseded" ? "published" : row.state,
    verifiedAt: row.verified_at,
  };
}

/** The figure currently on the customer's screen: the newest published period. */
export async function loadCurrentHeadline(
  workspaceId: string,
  deps: HeadlineDeps
): Promise<(PublishedHeadline & { id: string; positionUnavailable: number }) | null> {
  if (!deps.supabase) throw new StorageUnavailableError();
  const { data, error } = await deps.supabase
    .from(HEADLINE_TABLE)
    .select(HEADLINE_COLUMNS)
    .eq("workspace_id", workspaceId)
    .eq("state", "published")
    .order("period_end", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new StorageWriteError(HEADLINE_TABLE, error.code);
  return data ? toPublishedHeadline(data as HeadlineDbRow) : null;
}

/** The published period before the current one, for the change indicator. */
export async function loadPreviousHeadline(
  workspaceId: string,
  deps: HeadlineDeps
): Promise<(PublishedHeadline & { id: string; positionUnavailable: number }) | null> {
  if (!deps.supabase) throw new StorageUnavailableError();
  const { data, error } = await deps.supabase
    .from(HEADLINE_TABLE)
    .select(HEADLINE_COLUMNS)
    .eq("workspace_id", workspaceId)
    .eq("state", "published")
    .order("period_end", { ascending: false })
    .range(1, 1);
  if (error) throw new StorageWriteError(HEADLINE_TABLE, error.code);
  const rows = (data ?? []) as HeadlineDbRow[];
  return rows.length > 0 ? toPublishedHeadline(rows[0]) : null;
}

export interface PublishResult {
  /** False when the batch was already published; nothing was written and nothing advanced. */
  written: boolean;
  smoothedProminence: number | null;
}

/**
 * Writes one published headline.
 *
 * The smoothed prominence is derived here, from the previous published row, so that the trend
 * can only advance when a row is actually inserted. A refresh, a replayed webhook or a second
 * tick hits the unique index, writes nothing, and leaves the trend where it was.
 */
export async function publishHeadline(
  headline: PublishedHeadline,
  positionUnavailable: number,
  deps: HeadlineDeps
): Promise<PublishResult> {
  if (!deps.supabase) throw new StorageUnavailableError();
  const previous = await loadCurrentHeadline(headline.workspaceId, deps);

  // Smoothing only carries forward within one methodology. Across a methodology change the
  // series restarts rather than blending two incompatible definitions into one line.
  const carry =
    previous && previous.methodologyVersion === headline.methodologyVersion ? previous.smoothedProminence : null;
  const smoothedProminence =
    headline.prominence === null ? carry : smoothProminence(headline.prominence, carry);

  const { data, error } = await deps.supabase
    .from(HEADLINE_TABLE)
    .upsert(
      {
        workspace_id: headline.workspaceId,
        period_start: headline.periodStart,
        period_end: headline.periodEnd,
        visibility: headline.visibility,
        mentioned_answers: headline.mentionedAnswers,
        analysed_answers: headline.analysedAnswers,
        prominence: headline.prominence,
        prominence_position_unavailable: positionUnavailable,
        smoothed_prominence: smoothedProminence,
        methodology_version: headline.methodologyVersion,
        batch_key: headline.batchKey,
        state: headline.state,
        verified_at: headline.verifiedAt,
      },
      { onConflict: "workspace_id,batch_key", ignoreDuplicates: true }
    )
    .select("id");
  if (error) throw new StorageWriteError(HEADLINE_TABLE, error.code);

  const written = Array.isArray(data) && data.length > 0;
  return { written, smoothedProminence: written ? smoothedProminence : carry };
}

export interface OpenVerificationInput {
  candidate: CandidateHeadline;
  deltaPoints: number;
  retainedHeadlineId: string | null;
  /** End of the reporting cycle by which this hold must be resolved. */
  dueAt: Date;
}

/**
 * Opens a verification hold. Idempotent on (workspace_id, batch_key), so repeated ticks over
 * the same candidate do not open a second check or re-notify.
 */
export async function openVerification(input: OpenVerificationInput, deps: HeadlineDeps): Promise<{ opened: boolean }> {
  if (!deps.supabase) throw new StorageUnavailableError();
  const { candidate } = input;
  const { data, error } = await deps.supabase
    .from(VERIFICATION_TABLE)
    .upsert(
      {
        workspace_id: candidate.workspaceId,
        batch_key: candidate.batchKey,
        candidate_visibility: candidate.visibility,
        candidate_mentioned_answers: candidate.mentionedAnswers,
        candidate_analysed_answers: candidate.analysedAnswers,
        candidate_prominence: candidate.prominence,
        candidate_period_start: candidate.periodStart,
        candidate_period_end: candidate.periodEnd,
        methodology_version: candidate.methodologyVersion,
        delta_points: input.deltaPoints,
        retained_headline_id: input.retainedHeadlineId,
        state: "open",
        due_at: input.dueAt.toISOString(),
      },
      { onConflict: "workspace_id,batch_key", ignoreDuplicates: true }
    )
    .select("id");
  if (error) throw new StorageWriteError(VERIFICATION_TABLE, error.code);
  return { opened: Array.isArray(data) && data.length > 0 };
}

export interface OpenVerificationRow {
  id: string;
  workspaceId: string;
  batchKey: string;
  deltaPoints: number;
  dueAt: string;
  openedAt: string;
  candidate: CandidateHeadline;
}

export async function loadOpenVerification(
  workspaceId: string,
  deps: HeadlineDeps
): Promise<OpenVerificationRow | null> {
  if (!deps.supabase) throw new StorageUnavailableError();
  const { data, error } = await deps.supabase
    .from(VERIFICATION_TABLE)
    .select(
      "id, workspace_id, batch_key, candidate_visibility, candidate_mentioned_answers, candidate_analysed_answers, candidate_prominence, candidate_period_start, candidate_period_end, methodology_version, delta_points, due_at, opened_at"
    )
    .eq("workspace_id", workspaceId)
    .eq("state", "open")
    .order("opened_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new StorageWriteError(VERIFICATION_TABLE, error.code);
  if (!data) return null;
  const row = data as Record<string, string | number | null>;
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    batchKey: String(row.batch_key),
    deltaPoints: num(row.delta_points as number | string) ?? 0,
    dueAt: String(row.due_at),
    openedAt: String(row.opened_at),
    candidate: {
      workspaceId: String(row.workspace_id),
      periodStart: String(row.candidate_period_start),
      periodEnd: String(row.candidate_period_end),
      visibility: num(row.candidate_visibility as number | string) ?? 0,
      mentionedAnswers: Number(row.candidate_mentioned_answers ?? 0),
      analysedAnswers: Number(row.candidate_analysed_answers ?? 0),
      prominence: num(row.candidate_prominence as number | string | null),
      methodologyVersion: String(row.methodology_version),
      batchKey: String(row.batch_key),
      batchComplete: true,
      observedAt: String(row.opened_at),
    },
  };
}

export async function closeVerification(
  id: string,
  state: "published" | "explained",
  resolution: string,
  checks: unknown,
  resolvedAt: Date,
  deps: HeadlineDeps
): Promise<void> {
  if (!deps.supabase) throw new StorageUnavailableError();
  const { error } = await deps.supabase
    .from(VERIFICATION_TABLE)
    .update({
      state,
      resolution,
      checks: checks ?? {},
      resolved_at: resolvedAt.toISOString(),
    })
    .eq("id", id)
    .eq("state", "open");
  if (error) throw new StorageWriteError(VERIFICATION_TABLE, error.code);
}

/** Holds past their reporting cycle. A headline may not sit in verification indefinitely. */
export async function loadOverdueVerifications(now: Date, deps: HeadlineDeps): Promise<OpenVerificationRow[]> {
  if (!deps.supabase) throw new StorageUnavailableError();
  const { data, error } = await deps.supabase
    .from(VERIFICATION_TABLE)
    .select("id, workspace_id, batch_key, delta_points, due_at, opened_at")
    .eq("state", "open")
    .lte("due_at", now.toISOString())
    .order("due_at", { ascending: true })
    .limit(100);
  if (error) throw new StorageWriteError(VERIFICATION_TABLE, error.code);
  const rows = (data ?? []) as Array<Record<string, string | number>>;
  return rows.map((row) => ({
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    batchKey: String(row.batch_key),
    deltaPoints: num(row.delta_points as number | string) ?? 0,
    dueAt: String(row.due_at),
    openedAt: String(row.opened_at),
    candidate: {
      workspaceId: String(row.workspace_id),
      periodStart: "",
      periodEnd: "",
      visibility: 0,
      mentionedAnswers: 0,
      analysedAnswers: 0,
      prominence: null,
      methodologyVersion: "",
      batchKey: String(row.batch_key),
      batchComplete: true,
      observedAt: String(row.opened_at),
    },
  }));
}

/**
 * The published history, oldest first. This is the chart's own data: one point per published
 * period, not per day, so the line only ever moves when something was actually published.
 */
export async function loadHeadlineSeries(
  workspaceId: string,
  limit: number,
  deps: HeadlineDeps
): Promise<Array<PublishedHeadline & { id: string; positionUnavailable: number }>> {
  if (!deps.supabase) throw new StorageUnavailableError();
  const { data, error } = await deps.supabase
    .from(HEADLINE_TABLE)
    .select(HEADLINE_COLUMNS)
    .eq("workspace_id", workspaceId)
    .eq("state", "published")
    .order("period_end", { ascending: false })
    .limit(limit);
  if (error) throw new StorageWriteError(HEADLINE_TABLE, error.code);
  const rows = ((data ?? []) as HeadlineDbRow[]).map(toPublishedHeadline);
  return rows.reverse();
}
