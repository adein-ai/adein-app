// Oxylabs collector adapter (Push-Pull), used for ChatGPT only.
//
// Bright Data and Oxylabs differ in shape, and the differences are the whole reason this file
// exists rather than a branch inside client.ts:
//
//   Bright Data   one dataset job carries N prompts -> one `sd_...` snapshot id -> NDJSON records
//   Oxylabs       one job per prompt -> N numeric job ids -> one parsed JSON result each
//
// Two consequences the rest of the pipeline must not have to know about:
//
//  1. Records are re-indexed here. `mapSnapshotToJobs` pairs a record to a prompt purely by its
//     1-based submission index, and that mapping is the invariant stopping a prompt from ever
//     receiving another prompt's answer. Oxylabs has no index of its own, so this adapter carries
//     each job's index alongside its id and stamps it back on.
//  2. Field names are translated into the Bright Data vocabulary that ingest.ts reads
//     (answer_text, citations, shopping, country, timestamp...). Ingestion is vendor-neutral in
//     mechanics but Bright-Data-specific in vocabulary, so normalising here keeps one ingest path
//     instead of two.
//
// Verified against the live API on 2026-09-08; a captured response is in
// __fixtures__/collector/oxylabs-chatgpt.json.
import { getOxylabsPassword, getOxylabsUsername, oxylabsPollConcurrency } from "../config";
import type { EngineDeps } from "../engines/base";
import { EngineHttpError, fetchWithRetry, readJson } from "../engines/base";
import { OXYLABS_COUNTRY_NAMES, oxylabsSupportsMarket, type EngineId } from "../constants";
export { oxylabsSupportsMarket };
import type { CollectorJobRecord, PromptJob } from "../types";
import { CollectorInputError, CollectorNotConfiguredError } from "./client";

export const OXYLABS_QUERIES_URL = "https://data.oxylabs.io/v1/queries";

/** ChatGPT is the only Oxylabs target we use. Copilot and AI Overviews are 400 Unsupported there. */
export const OXYLABS_SUPPORTED_ENGINES = ["chatgpt"] as const;

/** Oxylabs job ids are bare decimal strings, e.g. "7503206470301794305". */
const OXYLABS_JOB_ID_PATTERN = /^[0-9]{6,32}$/;

export function isValidOxylabsJobId(value: unknown): value is string {
  return typeof value === "string" && OXYLABS_JOB_ID_PATTERN.test(value);
}

/**
 * Ids are interpolated into a URL path, so this is a guard and not merely a format check.
 * Mirrors assertSnapshotId in client.ts, which rejects anything not shaped like a Bright Data id.
 */
export function assertOxylabsJobId(value: unknown): string {
  if (!isValidOxylabsJobId(value)) throw new CollectorInputError("oxylabs job id is malformed");
  return value;
}

/**
 * ISO alpha-2 to the country NAME Oxylabs expects. Our market column stays ISO everywhere; this
 * translation happens at request-build time only and is never written back.
 */
export function oxylabsCountry(market: string): string {
  const name = OXYLABS_COUNTRY_NAMES[market.toUpperCase()];
  if (!name) throw new CollectorInputError(`no Oxylabs country name for market ${market}`);
  return name;
}

function authHeaders(): Record<string, string> {
  const username = getOxylabsUsername();
  const password = getOxylabsPassword();
  if (!username || !password) throw new CollectorNotConfiguredError("chatgpt", "oxylabs credentials missing");
  return {
    Authorization: `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`,
    "Content-Type": "application/json",
  };
}

export interface OxylabsSubmission {
  /** One id per prompt, in submission order, so index i maps to jobs[i]. */
  jobIds: string[];
  submittedAt: string;
}

/**
 * Submits one job per prompt.
 *
 * maxRetries is 0 per request, matching triggerCollectorJob: a submit is a non-idempotent
 * purchase and a blind retry buys the answer twice. A prompt whose submit fails is returned with
 * an empty id so the caller can decide, rather than failing the whole run.
 */
export async function submitOxylabsJobs(
  jobs: PromptJob[],
  market: string,
  deps: EngineDeps = {},
  engine: EngineId = "chatgpt",
  options: { callbackUrl?: string } = {}
): Promise<OxylabsSubmission> {
  if (jobs.length === 0) throw new CollectorInputError("no jobs to submit");
  // The request body hardcodes source:"chatgpt". Routing an engine here that Oxylabs cannot serve
  // would collect ChatGPT answers and store them under another engine's name.
  if (!(OXYLABS_SUPPORTED_ENGINES as readonly string[]).includes(engine)) {
    throw new CollectorNotConfiguredError(engine, "oxylabs does not serve this engine");
  }
  const headers = authHeaders();
  const geo = oxylabsCountry(market);
  const jobIds: string[] = [];
  let submittedAt: string | null = null;

  for (const job of jobs) {
    try {
      const response = await fetchWithRetry(
        OXYLABS_QUERIES_URL,
        {
          method: "POST",
          headers,
          // callback_url is a wake-up only (see oxylabs-callback.ts): the answer is still fetched
          // with our own credentials, never read from what Oxylabs posts to us.
          body: JSON.stringify({
            source: "chatgpt",
            prompt: job.promptText,
            geo_location: geo,
            search: true,
            parse: true,
            ...(options.callbackUrl ? { callback_url: options.callbackUrl } : {}),
          }),
        },
        { fetchImpl: deps.fetchImpl, sleepImpl: deps.sleepImpl, maxRetries: 0 }
      );
      const body = await readJson(response);
      const id = typeof body?.id === "string" ? body.id : typeof body?.id === "number" ? String(body.id) : null;
      jobIds.push(id && isValidOxylabsJobId(id) ? id : "");
      if (!submittedAt && typeof body?.created_at === "string") submittedAt = body.created_at;
    } catch {
      // One refused prompt must not lose the whole batch, and it must not be retried: a submit is
      // a purchase. The prompt keeps an empty slot so every later id stays aligned with its own
      // prompt — the invariant that stops an answer being stored against the wrong question.
      jobIds.push("");
    }
  }

  // Every submit rejected: treat as an HTTP failure so the caller falls back rather than
  // persisting a submission with no jobs behind it.
  if (jobIds.every((id) => !id)) throw new EngineHttpError("http", null, false, "oxylabs accepted no jobs");
  return { jobIds, submittedAt: submittedAt ?? new Date().toISOString() };
}

/** Bounded-concurrency map that preserves input order, same semantics as worker.ts's pool().
    Duplicated rather than imported: this file is deliberately vendor-adapter-only and
    framework-free so it unit-tests directly, and worker.ts pulls in the whole run lifecycle. */
async function pool<T, R>(items: T[], concurrency: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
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

export interface OxylabsProgress {
  done: number;
  pending: number;
  faulted: number;
}

type JobState = "done" | "faulted" | "pending";

/** Status for every submitted job. An empty id counts as faulted: it was never accepted.
    Reads run concurrently (2026-09-13): one job's status no longer waits behind another's. */
export async function fetchOxylabsProgress(jobIds: string[], deps: EngineDeps = {}): Promise<OxylabsProgress> {
  const headers = authHeaders();
  const states = await pool<string, JobState>(jobIds, oxylabsPollConcurrency(), async (id) => {
    if (!id) return "faulted";
    const response = await fetchWithRetry(
      `${OXYLABS_QUERIES_URL}/${assertOxylabsJobId(id)}`,
      { method: "GET", headers },
      { fetchImpl: deps.fetchImpl, sleepImpl: deps.sleepImpl }
    );
    const body = await readJson(response);
    const status = typeof body?.status === "string" ? body.status : "";
    return status === "done" ? "done" : status === "faulted" ? "faulted" : "pending";
  });
  let done = 0;
  let pending = 0;
  let faulted = 0;
  for (const state of states) {
    if (state === "done") done += 1;
    else if (state === "faulted") faulted += 1;
    else pending += 1;
  }
  return { done, pending, faulted };
}

/**
 * Fetches every finished job and returns Bright-Data-shaped records.
 *
 * Returns null while any job is still running, matching fetchCollectorSnapshot: null means "poll
 * again", whereas an empty array means "delivered nothing" and turns every prompt into a missing
 * answer. Getting that distinction wrong buys a fallback run for a snapshot that simply was not
 * ready yet.
 */
export async function fetchOxylabsRecords(
  jobIds: string[],
  market: string,
  deps: EngineDeps = {},
  options: { allowPartial?: boolean } = {}
): Promise<CollectorJobRecord[] | null> {
  const headers = authHeaders();

  // Reads run concurrently (2026-09-13): job 14's status/result no longer waits behind job 2's.
  // Each worker returns its own outcome rather than mutating shared state, so completion order
  // never matters; `index` (the submission position, not the loop position) is what
  // mapSnapshotToJobs pairs an answer back to its prompt on.
  type JobOutcome = { kind: "record"; record: CollectorJobRecord } | { kind: "pending" } | { kind: "skip" };
  const outcomes = await pool<string, JobOutcome>(jobIds, oxylabsPollConcurrency(), async (id, i) => {
    if (!id) return { kind: "skip" };
    try {
      const status = await fetchWithRetry(
        `${OXYLABS_QUERIES_URL}/${assertOxylabsJobId(id)}`,
        { method: "GET", headers },
        { fetchImpl: deps.fetchImpl, sleepImpl: deps.sleepImpl }
      );
      const statusBody = await readJson(status);
      const state = typeof statusBody?.status === "string" ? statusBody.status : "";
      if (state !== "done" && state !== "faulted") return { kind: "pending" };
      if (state === "faulted") return { kind: "skip" };

      const result = await fetchWithRetry(
        `${OXYLABS_QUERIES_URL}/${assertOxylabsJobId(id)}/results`,
        { method: "GET", headers },
        { fetchImpl: deps.fetchImpl, sleepImpl: deps.sleepImpl }
      );
      const body = await readJson(result);
      const results = Array.isArray((body as { results?: unknown[] })?.results) ? (body as { results: unknown[] }).results : [];
      const content = (results[0] as { content?: unknown } | undefined)?.content;
      if (content && typeof content === "object") {
        return { kind: "record", record: { index: i + 1, raw: toBrightDataShape(content as Record<string, unknown>, market, id) } };
      }
      return { kind: "skip" };
    } catch {
      // A transport/read failure does not establish a vendor failure. Keep polling until the
      // deadline; otherwise a temporary outage buys a fallback while the paid job still exists.
      return { kind: "pending" };
    }
  });

  const records: CollectorJobRecord[] = [];
  let pending = false;
  for (const outcome of outcomes) {
    if (outcome.kind === "record") records.push(outcome.record);
    else if (outcome.kind === "pending") pending = true;
  }

  // allowPartial is passed once the run is past its deadline: taking the answers we have beats
  // throwing away paid work and buying the whole run again on the API.
  if (pending && !options.allowPartial) return null;
  return records;
}

/**
 * Translates one Oxylabs `content` object into the field names ingest.recordToAnswer reads.
 *
 * `country` is deliberately the ISO market, not the country name we sent: recordToAnswer compares
 * it against context.market and marks a country_mismatch error otherwise.
 */
export function toBrightDataShape(
  content: Record<string, unknown>,
  market: string,
  jobId: string
): Record<string, unknown> {
  const queries = Array.isArray(content.search_queries) ? content.search_queries : [];
  const firstQuery = queries.find((q) => typeof q === "string" && q.trim().length > 0);
  return {
    // recordToAnswer reads these names; Oxylabs uses its own, so the translation lives here.
    answer_text: typeof content.response_text === "string" ? content.response_text : null,
    answer_text_markdown: typeof content.markdown_text === "string" ? content.markdown_text : null,
    model: typeof content.llm_model === "string" ? content.llm_model : null,
    country: market.toUpperCase(),
    // We always submit search:true, so the search flag is known rather than inferred.
    web_search_triggered: true,
    web_search_query: typeof firstQuery === "string" ? firstQuery : null,
    citations: (Array.isArray(content.citations) ? content.citations : []).map((raw, i) => {
      const c = (raw ?? {}) as Record<string, unknown>;
      // Oxylabs citations carry no position, so order of appearance is the position.
      return { url: c.url, title: c.title, position: i + 1 };
    }),
    shopping: Array.isArray(content.shopping_products) ? content.shopping_products : [],
    ads: Array.isArray(content.ads) ? content.ads : [],
    oxylabs_job_id: jobId,
  };
}
