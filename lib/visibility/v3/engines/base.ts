// Shared HTTP plumbing for the four API engines. Ports the lib/openai.ts backoff idiom:
// honour Retry-After, cap 30 s, retry 429 / 529 / 5xx / network, never 401 / 402 / 404.
import { round6 } from "../pricing";
import type { EngineAnswer, RawAnswerStatus } from "../types";

export type EngineErrorCode = "auth" | "rate_limit" | "server" | "network" | "timeout" | "http" | "parse";

export interface EngineDeps {
  fetchImpl?: typeof fetch;
  now?: () => Date;
  /** Injected by tests so retries do not wait for real backoff. */
  sleepImpl?: (ms: number) => Promise<void>;
}

export interface FetchWithRetryOptions {
  maxRetries?: number;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
}

export const DEFAULT_MAX_RETRIES = 3;
export const DEFAULT_TIMEOUT_MS = 45_000;
/** Deadline for reading a response body once the headers have arrived (S9: the fetch timeout covers headers only). */
export const BODY_READ_TIMEOUT_MS = 60_000;
const MAX_BACKOFF_MS = 30_000;
const BODY_SNIPPET_CHARS = 200;

/**
 * Sanitized transport error. `bodySnippet` (at most 200 redacted chars) is kept in memory for adapter
 * decisions (Perplexity's user_location retry reads it); the message, which is what gets stored on a raw
 * row, carries the body only for 5xx / 429 / parse failures. A 4xx message is code + status only (S8).
 */
export class EngineHttpError extends Error {
  readonly status: number | null;
  readonly retryable: boolean;
  readonly code: EngineErrorCode;
  readonly bodySnippet: string;

  constructor(code: EngineErrorCode, status: number | null, retryable: boolean, bodySnippet = "") {
    const snippet = sanitizeSnippet(bodySnippet);
    const clientError = status !== null && status >= 400 && status < 500 && status !== 429;
    const shown = clientError ? "" : snippet;
    super(`${code}${status ? ` (${status})` : ""}${shown ? `: ${shown}` : ""}`);
    this.name = "EngineHttpError";
    this.code = code;
    this.status = status;
    this.retryable = retryable;
    this.bodySnippet = snippet;
  }
}

/**
 * Read a body as text with a deadline. On timeout the body stream is cancelled and a retryable
 * timeout error is thrown, so a vendor that stalls mid-body can never hold a worker open.
 */
export async function readText(response: Response, timeoutMs: number = BODY_READ_TIMEOUT_MS): Promise<string> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new EngineHttpError("timeout", response.status || null, true, "body read timed out")), timeoutMs);
  });
  try {
    return await Promise.race([response.text(), deadline]);
  } catch (err) {
    if (err instanceof EngineHttpError) {
      try {
        await response.body?.cancel();
      } catch {
        // stream already closed
      }
      throw err;
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Strip anything that looks like a credential before a body fragment can reach a stored error. */
export function sanitizeSnippet(text: string): string {
  return text
    .replace(/\s+/g, " ")
    .replace(/sk-[A-Za-z0-9_-]{6,}/g, "[redacted]")
    .replace(/AIza[A-Za-z0-9_-]{10,}/g, "[redacted]")
    .replace(/pplx-[A-Za-z0-9_-]{6,}/g, "[redacted]")
    .replace(/Bearer\s+[A-Za-z0-9._-]{6,}/gi, "Bearer [redacted]")
    .trim()
    .slice(0, BODY_SNIPPET_CHARS);
}

export function retryDelayMs(attempt: number, retryAfterHeader: string | null): number {
  const retryAfterSeconds = Number.parseInt(retryAfterHeader ?? "", 10);
  if (Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
    return Math.min(MAX_BACKOFF_MS, retryAfterSeconds * 1000);
  }
  return Math.min(MAX_BACKOFF_MS, 1_000 * 2 ** attempt);
}

function classifyStatus(status: number): { code: EngineErrorCode; retryable: boolean } {
  if (status === 401 || status === 402) return { code: "auth", retryable: false };
  if (status === 429) return { code: "rate_limit", retryable: true };
  if (status === 529 || status >= 500) return { code: "server", retryable: true };
  return { code: "http", retryable: false };
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * fetch with timeout + backoff. Resolves with the first 2xx Response; throws EngineHttpError
 * once a non-retryable status arrives or retries are exhausted. Never throws a raw fetch error.
 */
export async function fetchWithRetry(
  url: string,
  init: RequestInit,
  opts: FetchWithRetryOptions = {}
): Promise<Response> {
  const maxRetries = Math.max(0, opts.maxRetries ?? DEFAULT_MAX_RETRIES);
  const timeoutMs = Math.max(1, opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const fetchImpl = opts.fetchImpl ?? fetch;
  const sleep = opts.sleepImpl ?? defaultSleep;

  let lastError: EngineHttpError | null = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response: Response;
    try {
      response = await fetchImpl(url, { ...init, signal: controller.signal });
    } catch (err) {
      clearTimeout(timer);
      const aborted = controller.signal.aborted || (err instanceof Error && err.name === "AbortError");
      lastError = new EngineHttpError(aborted ? "timeout" : "network", null, true, aborted ? "" : errorName(err));
      if (attempt < maxRetries) {
        await sleep(retryDelayMs(attempt, null));
        continue;
      }
      throw lastError;
    }
    clearTimeout(timer);

    if (response.ok) return response;

    const { code, retryable } = classifyStatus(response.status);
    let body = "";
    try {
      body = await readText(response);
    } catch {
      // body unreadable; the status alone is enough for the error
    }
    lastError = new EngineHttpError(code, response.status, retryable, body);
    if (!retryable || attempt >= maxRetries) throw lastError;
    await sleep(retryDelayMs(attempt, response.headers.get("retry-after")));
  }
  // Unreachable: every loop exit either returns or throws.
  throw lastError ?? new EngineHttpError("network", null, true);
}

function errorName(err: unknown): string {
  // Only the error class name: fetch failure messages can echo the request URL, never the body.
  return err instanceof Error ? err.name : "Error";
}

/** A missing or malformed key is an auth stop, not a transport error: the worker halts the engine. */
export function resolveApiKey(getter: () => string): string {
  try {
    return getter();
  } catch (err) {
    throw new EngineHttpError("auth", null, false, err instanceof Error ? err.message : "key not configured");
  }
}

/** Parse a JSON body; a malformed body becomes a non-retryable parse error rather than a crash. */
export async function readJson<T = Record<string, unknown>>(response: Response): Promise<T> {
  const text = await readText(response);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new EngineHttpError("parse", response.status, false, "non-JSON response body");
  }
}

export function emptyAnswer(status: RawAnswerStatus, error: string | null, generatedAt: Date = new Date()): EngineAnswer {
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

/** Error string convention: "<code>: <detail>". The worker reads the code with errorCodeOf(). */
export function formatEngineError(err: unknown): string {
  if (err instanceof EngineHttpError) return err.message;
  if (err instanceof Error) return `${err.name === "AbortError" ? "timeout" : "http"}: ${sanitizeSnippet(err.message)}`;
  return "http: unknown error";
}

export function errorCodeOf(answer: Pick<EngineAnswer, "error">): EngineErrorCode | null {
  const m = answer.error?.match(/^(auth|rate_limit|server|network|timeout|http|parse)\b/);
  return m ? (m[1] as EngineErrorCode) : null;
}

/** Build the error-path EngineAnswer an adapter returns instead of throwing. */
export function errorAnswer(err: unknown, model: string | null, startedAt: Date, now: () => Date): EngineAnswer {
  const finished = now();
  const answer = emptyAnswer("error", formatEngineError(err), finished);
  answer.model = model;
  answer.latencyMs = Math.max(0, finished.getTime() - startedAt.getTime());
  return answer;
}

export function toInt(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.round(value)) : null;
}

export function toCost(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? round6(value) : null;
}

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function asString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}
