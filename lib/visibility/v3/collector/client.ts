// Bright Data browser-collector client. Vendor facts verified 2026-09-07 (see dry-run/cost-probe/bd-run.mjs):
// datasets/v3 trigger -> snapshot id, progress poll, snapshot download; Google AI Overviews ride on the
// synchronous SERP API instead. Tokens are read through config getters and never appear in errors.
import {
  ANSWER_SECTION_HTML_MAX_BYTES,
  COLLECTOR_MAX_RECORD_BYTES,
  COLLECTOR_MAX_RECORDS_PER_JOB,
  COLLECTOR_MAX_SNAPSHOT_BYTES,
  type EngineId,
} from "../constants";
import { canonicalizeCitations } from "../citations";
import { brightDataSerpZone, collectorDatasetId, getBrightDataToken } from "../config";
import { serpRequestCostUsd } from "../pricing";
import { capHtml, cleanAnswerText, extractPageBuildId } from "../text-clean";
import type {
  CollectorJobRecord,
  CollectorProgress,
  CollectorTriggerResult,
  EngineAnswer,
  PromptJob,
} from "../types";
import {
  asArray,
  asRecord,
  asString,
  BODY_READ_TIMEOUT_MS,
  emptyAnswer,
  EngineHttpError,
  errorAnswer,
  fetchWithRetry,
  readJson,
  readText,
  type EngineDeps,
} from "../engines/base";

export const BRIGHT_DATA_API_BASE = "https://api.brightdata.com";
export const BRIGHT_DATA_TRIGGER_URL = `${BRIGHT_DATA_API_BASE}/datasets/v3/trigger`;
export const BRIGHT_DATA_PROGRESS_URL = `${BRIGHT_DATA_API_BASE}/datasets/v3/progress`;
export const BRIGHT_DATA_SNAPSHOT_URL = `${BRIGHT_DATA_API_BASE}/datasets/v3/snapshot`;
export const BRIGHT_DATA_REQUEST_URL = `${BRIGHT_DATA_API_BASE}/request`;

/** Snapshot ids are interpolated into URLs, so they must match the vendor shape exactly. */
export const SNAPSHOT_ID_PATTERN = /^sd_[a-z0-9]{10,32}$/;
export const MARKET_PATTERN = /^[A-Z]{2}$/;
const LANGUAGE_PATTERN = /^[a-z]{2}$/;

/** Start URL the vendor's browser opens for each dataset engine. */
export const COLLECTOR_INPUT_URLS: Partial<Record<EngineId, string>> = {
  chatgpt: "https://chatgpt.com/",
  perplexity: "https://www.perplexity.ai",
  gemini: "https://gemini.google.com",
  copilot: "https://copilot.microsoft.com",
  ai_mode: "https://www.google.com",
};

export { COLLECTOR_MAX_SNAPSHOT_BYTES };

/**
 * Read a body while counting bytes; stops and cancels the stream the moment the ceiling is crossed so an
 * oversized (or chunked, content-length-less) snapshot is never buffered whole (S4). Bounded in time too.
 */
export async function readBodyCapped(response: Response, maxBytes: number, timeoutMs: number = BODY_READ_TIMEOUT_MS): Promise<string> {
  const body = response.body;
  if (!body || typeof body.getReader !== "function") {
    const text = await readText(response, timeoutMs);
    if (Buffer.byteLength(text, "utf8") > maxBytes) throw new EngineHttpError("parse", response.status, false, "snapshot exceeds size ceiling");
    return text;
  }
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const chunks: string[] = [];
  let received = 0;
  const startedAt = Date.now();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeout = () => new EngineHttpError("timeout", response.status, true, "body read timed out");
  // One deadline for the whole body (R2-L6): every read races the time left, so a stream that sends
  // one chunk and then stalls is cancelled instead of holding the worker open.
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(timeout()), timeoutMs);
  });
  deadline.catch(() => undefined);
  try {
    for (;;) {
      if (Date.now() - startedAt > timeoutMs) throw timeout();
      const { done, value } = await Promise.race([reader.read(), deadline]);
      if (done) break;
      received += value.byteLength;
      if (received > maxBytes) throw new EngineHttpError("parse", response.status, false, "snapshot exceeds size ceiling");
      chunks.push(decoder.decode(value, { stream: true }));
    }
    chunks.push(decoder.decode());
    return chunks.join("");
  } catch (err) {
    try {
      await reader.cancel();
    } catch {
      // already closed
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Engine has no dataset or the SERP zone is missing: the caller marks the engine "not configured". */
export class CollectorNotConfiguredError extends Error {
  readonly engine: EngineId;
  constructor(engine: EngineId, reason: string) {
    super(`collector not configured for ${engine}: ${reason}`);
    this.name = "CollectorNotConfiguredError";
    this.engine = engine;
  }
}

/** Input the caller got wrong (market, job count, snapshot id); never retried. */
export class CollectorInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CollectorInputError";
  }
}

export interface CollectorTriggerInput {
  engine: EngineId;
  jobs: PromptJob[];
  market: string;
  language: string;
  webhook?: { url: string; authHeader: string };
}

export type CollectorDeps = EngineDeps;

export function isValidSnapshotId(value: unknown): value is string {
  return typeof value === "string" && SNAPSHOT_ID_PATTERN.test(value);
}

function assertSnapshotId(vendorJobId: string): string {
  if (!isValidSnapshotId(vendorJobId)) throw new CollectorInputError("invalid snapshot id");
  return vendorJobId;
}

function authHeaders(): Record<string, string> {
  return { Authorization: `Bearer ${getBrightDataToken()}`, "Content-Type": "application/json" };
}

/** Vendor input rows; index is the 1-based job position so snapshot records map back without prompt text. */
export function buildCollectorInputs(input: CollectorTriggerInput): Array<Record<string, unknown>> {
  const url = COLLECTOR_INPUT_URLS[input.engine];
  if (!url) throw new CollectorNotConfiguredError(input.engine, "no collector dataset for this engine");
  return input.jobs.map((job, i) => {
    const row: Record<string, unknown> = { url, prompt: job.promptText, country: input.market, index: i + 1 };
    // Only the ChatGPT dataset exposes the web-search toggle; forcing it on is what makes searchMode "forced".
    if (input.engine === "chatgpt") row.web_search = true;
    return row;
  });
}

// Keep the answer and attribution fields; full browser pages and transport dumps are not scan data.
const SNAPSHOT_FIELDS = [
  "index", "input", "country", "error", "timestamp", "prompt_sent_at", "model",
  "answer_text", "answer_text_raw", "answer_text_markdown", "answer_section_html",
  "citations", "links_attached", "sources", "search_sources", "ads", "shopping", "products",
  "web_search_triggered", "web_search_query",
] as const;

function projectSnapshotRecord(record: Record<string, unknown>): Record<string, unknown> {
  const projected: Record<string, unknown> = {};
  for (const field of SNAPSHOT_FIELDS) {
    if (Object.hasOwn(record, field)) projected[field] = record[field];
  }
  projected.page_build_id = extractPageBuildId(asString(record.answer_html))
    ?? extractPageBuildId(asString(record.answer_section_html));
  if (typeof record.answer_section_html === "string") {
    projected.answer_section_html = capHtml(record.answer_section_html, ANSWER_SECTION_HTML_MAX_BYTES);
  }
  return projected;
}

export function buildTriggerUrl(datasetId: string, webhook?: { url: string; authHeader: string }): string {
  const url = new URL(BRIGHT_DATA_TRIGGER_URL);
  url.searchParams.set("dataset_id", datasetId);
  url.searchParams.set("format", "json");
  url.searchParams.set("include_errors", "true");
  if (webhook) {
    let endpoint: URL;
    try {
      endpoint = new URL(webhook.url);
    } catch {
      throw new CollectorInputError("webhook url is not a valid URL");
    }
    if (endpoint.protocol !== "https:") throw new CollectorInputError("webhook url must be https");
    if (!webhook.authHeader.trim()) throw new CollectorInputError("webhook auth header is empty");
    url.searchParams.set("notify", "true");
    url.searchParams.set("endpoint", endpoint.toString());
    url.searchParams.set("auth_header", webhook.authHeader);
    url.searchParams.set("uncompressed_webhook", "true");
  }
  return url.toString();
}

/**
 * Submit one job (many prompts) to the engine's dataset. Rejects a lowercase market, an empty job list
 * and more than COLLECTOR_MAX_RECORDS_PER_JOB prompts before any network call.
 */
export async function triggerCollectorJob(
  input: CollectorTriggerInput,
  deps: CollectorDeps = {}
): Promise<CollectorTriggerResult> {
  if (!MARKET_PATTERN.test(input.market)) throw new CollectorInputError("market must be uppercase ISO 3166-1 alpha-2");
  if (!LANGUAGE_PATTERN.test(input.language)) throw new CollectorInputError("language must be lowercase ISO 639-1");
  if (input.jobs.length === 0) throw new CollectorInputError("no jobs to submit");
  if (input.jobs.length > COLLECTOR_MAX_RECORDS_PER_JOB) {
    throw new CollectorInputError(`too many jobs: ${input.jobs.length} > ${COLLECTOR_MAX_RECORDS_PER_JOB}`);
  }
  if (input.engine === "ai_overview") {
    throw new CollectorNotConfiguredError(input.engine, "AI Overviews use runSerpAiOverview, not a dataset");
  }
  const datasetId = collectorDatasetId(input.engine);
  if (!datasetId) throw new CollectorNotConfiguredError(input.engine, "no dataset id");
  const inputs = buildCollectorInputs(input);
  const now = deps.now ?? (() => new Date());

  const response = await fetchWithRetry(
    buildTriggerUrl(datasetId, input.webhook),
    { method: "POST", headers: authHeaders(), body: JSON.stringify(inputs) },
    { fetchImpl: deps.fetchImpl, sleepImpl: deps.sleepImpl, maxRetries: 0 }
  );
  const body = await readJson(response);
  const snapshotId = body.snapshot_id;
  if (!isValidSnapshotId(snapshotId)) {
    throw new EngineHttpError("parse", response.status, false, "trigger response carried no snapshot_id");
  }
  return { vendorJobId: snapshotId, submittedAt: now().toISOString() };
}

function toCount(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export async function fetchCollectorProgress(
  vendorJobId: string,
  deps: CollectorDeps = {}
): Promise<CollectorProgress> {
  const id = assertSnapshotId(vendorJobId);
  const response = await fetchWithRetry(
    `${BRIGHT_DATA_PROGRESS_URL}/${id}`,
    { method: "GET", headers: authHeaders() },
    { fetchImpl: deps.fetchImpl, sleepImpl: deps.sleepImpl }
  );
  const raw = asRecord(await readJson(response));
  const status = raw.status;
  const known = status === "running" || status === "ready" || status === "failed" ? status : "unknown";
  return { status: known, records: toCount(raw.records), errors: toCount(raw.errors), raw };
}

function recordIndex(record: Record<string, unknown>): number {
  const direct = record.index;
  const nested = asRecord(record.input).index;
  const value = typeof direct === "number" ? direct : typeof nested === "number" ? nested : Number(direct ?? nested);
  return Number.isInteger(value) && value > 0 ? value : -1;
}

/**
 * Download a ready snapshot. Returns null while the vendor still answers 202. Every record is size-checked:
 * an oversized record is replaced by an error stub (so the other prompts still map) and a snapshot over the
 * whole-job ceiling is rejected outright. Records without a usable index get index -1 and never map to a job.
 */
export async function fetchCollectorSnapshot(
  vendorJobId: string,
  deps: CollectorDeps = {}
): Promise<CollectorJobRecord[] | null> {
  const id = assertSnapshotId(vendorJobId);
  const response = await fetchWithRetry(
    `${BRIGHT_DATA_SNAPSHOT_URL}/${id}?format=ndjson`,
    { method: "GET", headers: authHeaders() },
    { fetchImpl: deps.fetchImpl, sleepImpl: deps.sleepImpl }
  );
  if (response.status === 202) return null;
  return readSnapshotRecords(response);
}

// Bound wire volume separately from retained data. NDJSON lets us discard browser transport
// fields one record at a time instead of buffering a whole multi-prompt browser snapshot.
export const COLLECTOR_MAX_WIRE_BYTES = 256_000_000;
export async function readSnapshotRecords(response: Response, timeoutMs = BODY_READ_TIMEOUT_MS): Promise<CollectorJobRecord[] | null> {
  const declared = Number.parseInt(response.headers.get("content-length") ?? "", 10);
  const fail = () => new EngineHttpError("parse", response.status, false, "snapshot exceeds size ceiling");
  if (Number.isFinite(declared) && declared > COLLECTOR_MAX_WIRE_BYTES) {
    await response.body?.cancel();
    throw fail();
  }
  const out: CollectorJobRecord[] = [];
  let retained = 0;
  const consume = (line: string) => {
    if (!line.trim()) return;
    let parsed: unknown;
    try { parsed = JSON.parse(line); }
    catch { throw new EngineHttpError("parse", response.status, false, "non-JSON snapshot body"); }
    // Accept the JSON object/array format too for older responses and fixtures.
    for (const item of Array.isArray(parsed) ? parsed : [parsed]) {
      if (!item || typeof item !== "object" || Array.isArray(item)) throw new EngineHttpError("parse", response.status, false, "invalid snapshot record");
      if (out.length >= COLLECTOR_MAX_RECORDS_PER_JOB) throw fail();
      const record = projectSnapshotRecord(asRecord(item));
      const index = recordIndex(record);
      const bytes = Buffer.byteLength(JSON.stringify(record), "utf8");
      const raw = bytes > COLLECTOR_MAX_RECORD_BYTES ? { index, error: "record_too_large", record_bytes: bytes } : record;
      retained += Buffer.byteLength(JSON.stringify(raw), "utf8");
      if (retained > COLLECTOR_MAX_SNAPSHOT_BYTES) throw fail();
      out.push({ index, raw });
    }
  };
  if (!response.body?.getReader) {
    consume(await readBodyCapped(response, COLLECTOR_MAX_SNAPSHOT_BYTES, timeoutMs));
    return out.length ? out : null;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = "", wire = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new EngineHttpError("timeout", response.status, true, "body read timed out")), timeoutMs); });
  deadline.catch(() => undefined);
  try {
    for (;;) {
      const { done, value } = await Promise.race([reader.read(), deadline]);
      if (done) break;
      wire += value.byteLength;
      if (wire > COLLECTOR_MAX_WIRE_BYTES) throw fail();
      pending += decoder.decode(value, { stream: true });
      let newline: number;
      while ((newline = pending.indexOf("\n")) !== -1) {
        const line = pending.slice(0, newline);
        if (Buffer.byteLength(line, "utf8") > COLLECTOR_MAX_SNAPSHOT_BYTES) throw fail();
        consume(line); pending = pending.slice(newline + 1);
      }
      if (Buffer.byteLength(pending, "utf8") > COLLECTOR_MAX_SNAPSHOT_BYTES) throw fail();
    }
    pending += decoder.decode();
    consume(pending);
    return out.length ? out : null;
  } catch (err) {
    try { await reader.cancel(); } catch { /* already closed */ }
    throw err;
  } finally { if (timer) clearTimeout(timer); }
}

export interface SerpAiOverviewInput {
  promptText: string;
  market: string;
  language: string;
}

export function buildSerpUrl(input: SerpAiOverviewInput): string {
  if (!MARKET_PATTERN.test(input.market)) throw new CollectorInputError("market must be uppercase ISO 3166-1 alpha-2");
  if (!LANGUAGE_PATTERN.test(input.language)) throw new CollectorInputError("language must be lowercase ISO 639-1");
  const url = new URL("https://www.google.com/search");
  url.searchParams.set("q", input.promptText);
  url.searchParams.set("gl", input.market.toLowerCase());
  url.searchParams.set("hl", input.language);
  url.searchParams.set("brd_json", "1");
  url.searchParams.set("brd_ai_overview", "2");
  return url.toString();
}

const NO_OVERVIEW_WARNING = /ai overview did not appear/i;

/**
 * Google AI Overviews through the SERP API (synchronous, one request per prompt, no snapshot).
 * Absence of an overview is a valid "no_surface" observation, never an error.
 */
export async function runSerpAiOverview(input: SerpAiOverviewInput, deps: CollectorDeps = {}): Promise<EngineAnswer> {
  const zone = brightDataSerpZone();
  if (!zone) throw new CollectorNotConfiguredError("ai_overview", "BRIGHT_DATA_SERP_ZONE is not set");
  const now = deps.now ?? (() => new Date());
  const startedAt = now();
  const serpUrl = buildSerpUrl(input);
  try {
    const response = await fetchWithRetry(
      BRIGHT_DATA_REQUEST_URL,
      { method: "POST", headers: authHeaders(), body: JSON.stringify({ zone, url: serpUrl, format: "raw" }) },
      { fetchImpl: deps.fetchImpl, sleepImpl: deps.sleepImpl }
    );
    const warning = response.headers.get("x-brd-warning") ?? "";
    const body = asRecord(await readJson(response));
    const finished = now();
    const answer = parseSerpAiOverview(body, NO_OVERVIEW_WARNING.test(warning), finished);
    answer.latencyMs = Math.max(0, finished.getTime() - startedAt.getTime());
    return answer;
  } catch (err) {
    return errorAnswer(err, null, startedAt, now);
  }
}

export function parseSerpAiOverview(body: Record<string, unknown>, warned: boolean, generatedAt: Date): EngineAnswer {
  const overview = body.ai_overview && typeof body.ai_overview === "object" ? asRecord(body.ai_overview) : null;
  const answer = emptyAnswer("ok", null, generatedAt);
  answer.costUsd = serpRequestCostUsd();
  answer.searchUsed = true;
  answer.searchMode = "vendor_default";
  if (warned || !overview) {
    answer.status = "no_surface";
    answer.searchUsed = null;
    answer.searchMode = "none";
    return answer;
  }
  const snippets = asArray(overview.texts)
    .map((t) => asString(asRecord(t).snippet))
    .filter((s): s is string => Boolean(s && s.trim()));
  const text = cleanAnswerText(snippets.join("\n\n"));
  if (!text) {
    // The key was present but carried no readable text: still "no surface", not a failure.
    answer.status = "no_surface";
    answer.searchUsed = null;
    answer.searchMode = "none";
    return answer;
  }
  answer.answerText = text;
  answer.citations = canonicalizeCitations(
    asArray(overview.references).map((r) => {
      const ref = asRecord(r);
      // Vendor reference indexes are not documented as 0- or 1-based; order of appearance is the position.
      return { url: asString(ref.href) ?? asString(ref.url), title: asString(ref.title), position: null };
    }),
    true
  );
  return answer;
}
