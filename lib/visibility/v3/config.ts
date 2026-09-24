// Env getters for visibility v3. Keys are read here and nowhere else; values never appear in errors or logs.
import { COLLECTOR_VENDORS, ENGINE_IDS, oxylabsSupportsMarket, type CollectorVendor, type EngineId } from "./constants";
import {
  getAnthropicApiKey as getAnthropicApiKeyChecked,
  getOpenAIApiKey as getOpenAIApiKeyChecked,
} from "@/lib/config";

function trimmed(name: string): string {
  return process.env[name]?.trim() ?? "";
}

function required(name: string, label: string): string {
  const value = trimmed(name);
  if (!value) throw new Error(`${label} is not configured on the server`);
  return value;
}

function parseNumber(name: string, fallback: number, min = 0): number {
  const parsed = Number.parseFloat(trimmed(name));
  return Number.isFinite(parsed) && parsed >= min ? parsed : fallback;
}

function parseBool(name: string, fallback: boolean): boolean {
  const raw = trimmed(name).toLowerCase();
  if (raw === "true" || raw === "1") return true;
  if (raw === "false" || raw === "0") return false;
  return fallback;
}

/** Master flag. Off = legacy scan path; on = v3 pipeline. Per-workspace canary via VISIBILITY_V3_WORKSPACES. */
export function isVisibilityV3Enabled(): boolean {
  return parseBool("VISIBILITY_V3_ENABLED", false);
}

/** Comma-separated workspace ids allowed on v3 while the global flag is off (canary rollout). */
export function v3CanaryWorkspaceIds(): string[] {
  return trimmed("VISIBILITY_V3_WORKSPACES").split(",").map((s) => s.trim()).filter(Boolean);
}

export function isV3EnabledForWorkspace(workspaceId: string): boolean {
  if (isVisibilityV3Enabled()) return true;
  return v3CanaryWorkspaceIds().includes(workspaceId);
}

/** System workspace that owns the daily canary batches. Unset = canary skipped (reported, never fatal). */
export function canaryWorkspaceId(): string | null {
  const value = trimmed("VISIBILITY_CANARY_WORKSPACE_ID");
  return value || null;
}

/** Market the canary prompts are asked in; the five fixed prompts are written for IN. */
export function canaryMarket(): string {
  const value = trimmed("CANARY_MARKET").toUpperCase();
  return /^[A-Z]{2}$/.test(value) ? value : "IN";
}

/** Per-engine kill switch: VISIBILITY_ENGINE_DISABLED=copilot,ai_mode */
export function disabledEngines(): EngineId[] {
  const set = new Set<string>(ENGINE_IDS);
  return trimmed("VISIBILITY_ENGINE_DISABLED")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((s): s is EngineId => set.has(s));
}

/**
 * The collector feature switch. True when collection is enabled AND at least one vendor is
 * credentialed, so a workspace does not lose every collector engine because one vendor's key is
 * missing. Per-vendor readiness is isCollectorVendorConfigured.
 */
export function isCollectorEnabled(): boolean {
  if (!parseBool("VISIBILITY_COLLECTOR_ENABLED", true)) return false;
  return isCollectorVendorConfigured("brightdata") || isCollectorVendorConfigured("oxylabs");
}

export function isCollectorVendorConfigured(vendor: CollectorVendor): boolean {
  if (vendor === "oxylabs") return trimmed("OXYLABS_USERNAME").length > 0 && trimmed("OXYLABS_PASSWORD").length > 0;
  return trimmed("BRIGHT_DATA_API_TOKEN").length > 0;
}

/**
 * Which vendor collects a given engine. Bright Data is the default, so an engine absent from this
 * map keeps its existing behaviour exactly. Oxylabs is 2x faster on ChatGPT and returns citations,
 * shopping products and the model id (measured 2026-09-08), but supports none of the other
 * collector engines, so this map is deliberately narrow.
 */
const DEFAULT_COLLECTOR_VENDOR_BY_ENGINE: Partial<Record<EngineId, CollectorVendor>> = {
  chatgpt: "oxylabs",
};

/**
 * The vendor this engine WOULD use, ignoring readiness. Routing must not use this directly:
 * see collectorVendorFor, which will not hand work to a vendor that cannot do it.
 */
export function preferredCollectorVendorFor(engine: EngineId): CollectorVendor {
  const override = trimmed(`VISIBILITY_COLLECTOR_VENDOR_${engine.toUpperCase()}`).toLowerCase();
  if (override && (COLLECTOR_VENDORS as readonly string[]).includes(override)) return override as CollectorVendor;
  return DEFAULT_COLLECTOR_VENDOR_BY_ENGINE[engine] ?? "brightdata";
}

/**
 * The vendor that will actually serve this engine, in this market.
 *
 * Falls back to Bright Data when the preferred vendor is not credentialed, cannot serve the
 * engine, or has no country name for the market. Without this, an environment missing
 * OXYLABS_USERNAME/PASSWORD routes ChatGPT to Oxylabs anyway, the submit throws INSIDE the paid
 * reservation, the budget hold is stranded, no API fallback is bought, and the engine silently
 * produces nothing. Returning null means no collector vendor can serve it at all.
 */
export function collectorVendorFor(engine: EngineId, market?: string): CollectorVendor | null {
  const preferred = preferredCollectorVendorFor(engine);
  if (canCollectorVendorServe(preferred, engine, market)) return preferred;
  const other: CollectorVendor = preferred === "oxylabs" ? "brightdata" : "oxylabs";
  if (canCollectorVendorServe(other, engine, market)) return other;
  return null;
}

/** Credentials, engine support and market support, in one place. */
export function canCollectorVendorServe(vendor: CollectorVendor, engine: EngineId, market?: string): boolean {
  if (!isCollectorVendorConfigured(vendor)) return false;
  if (vendor === "oxylabs") {
    // Oxylabs serves ChatGPT only; copilot, ai_overview and ai_mode all 400 there.
    if (engine !== "chatgpt") return false;
    return market === undefined || oxylabsSupportsMarket(market);
  }
  // Bright Data needs a dataset for the engine, or a SERP zone for AI Overviews.
  return engine === "ai_overview" ? brightDataSerpZone() !== null : collectorDatasetId(engine) !== null;
}

/** Oxylabs authenticates with an API user, not a key: HTTP Basic username + password. */
export function getOxylabsUsername(): string {
  return trimmed("OXYLABS_USERNAME");
}
export function getOxylabsPassword(): string {
  return trimmed("OXYLABS_PASSWORD");
}

export function getBrightDataToken(): string {
  return required("BRIGHT_DATA_API_TOKEN", "Bright Data API token");
}

/** Dataset ids per collector engine. Captured from the Bright Data marketplace 2026-09-07. */
export const DEFAULT_COLLECTOR_DATASETS: Record<string, string> = {
  chatgpt: "gd_m7aof0k82r803d5bjm",
  perplexity: "gd_m7dhdot1vw9a7gc1n",
  gemini: "gd_mbz66arm2mf9cu856y",
  copilot: "gd_m7di5jy6s9geokz8w",
  ai_mode: "gd_mcswdt6z2elth3zqr2",
};

export function collectorDatasetId(engine: EngineId): string | null {
  const override = trimmed(`BRIGHT_DATA_DATASET_${engine.toUpperCase()}`);
  if (override) return override;
  return DEFAULT_COLLECTOR_DATASETS[engine] ?? null;
}

/** Google AI Overviews ride on the SERP API and need a zone name; without it the engine is "not configured". */
export function brightDataSerpZone(): string | null {
  const zone = trimmed("BRIGHT_DATA_SERP_ZONE");
  return zone || null;
}

export function getBrightDataWebhookSecret(): string {
  return required("BRIGHT_DATA_WEBHOOK_SECRET", "Bright Data webhook secret");
}

export function hasBrightDataWebhookSecret(): boolean {
  return trimmed("BRIGHT_DATA_WEBHOOK_SECRET").length >= 16;
}

/** Public base URL used to build the webhook callback. */
export function appBaseUrl(): string | null {
  const raw = trimmed("NEXT_PUBLIC_APP_URL");
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.hostname !== "localhost") return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function getGeminiApiKey(): string {
  return required("GEMINI_API_KEY", "Gemini API key");
}
export function getPerplexityApiKey(): string {
  return required("PERPLEXITY_API_KEY", "Perplexity API key");
}
export function hasGeminiApiKey(): boolean {
  return trimmed("GEMINI_API_KEY").length > 0;
}
export function hasPerplexityApiKey(): boolean {
  return trimmed("PERPLEXITY_API_KEY").length > 0;
}
export function hasOpenAIApiKey(): boolean {
  return trimmed("OPENAI_API_KEY").length > 0;
}
export function hasAnthropicApiKey(): boolean {
  return trimmed("ANTHROPIC_API_KEY").length > 0;
}
/** OpenAI / Anthropic keys delegate to lib/config so the format checks live in one place. */
export function getOpenAIApiKey(): string {
  return getOpenAIApiKeyChecked();
}
export function getAnthropicApiKey(): string {
  return getAnthropicApiKeyChecked();
}

/** Model ids are configuration, never literals in adapters. Defaults = benchmark set of 2026-09-06. */
export function openAIVisibilityModel(): string {
  return trimmed("VISIBILITY_OPENAI_MODEL") || "gpt-5.4-mini";
}
export function anthropicVisibilityModel(): string {
  return trimmed("VISIBILITY_ANTHROPIC_MODEL") || "claude-sonnet-5";
}
export function geminiVisibilityModel(): string {
  return trimmed("VISIBILITY_GEMINI_MODEL") || "gemini-3.8-flash";
}
export function perplexityVisibilityModel(): string {
  return trimmed("VISIBILITY_PERPLEXITY_MODEL") || "sonar";
}
export function analysisModel(): string {
  return trimmed("VISIBILITY_ANALYSIS_MODEL") || "claude-haiku-4-5";
}

export function generationConcurrency(): number {
  return Math.max(1, Math.floor(parseNumber("VISIBILITY_GENERATION_CONCURRENCY", 4, 1)));
}

/**
 * Per-engine ceiling on concurrent generation.
 *
 * Vendors do not share a rate limit. A single global knob set for the fastest engine will
 * always shred the slowest: at concurrency 10 a 40-prompt run lost 21 of 40 Perplexity answers
 * to `429 request_rate_limit_exceeded`, while ChatGPT, Gemini and Claude all delivered 40/40.
 * The effective concurrency is the lower of the global setting and the engine's own cap, so
 * raising the global knob speeds up the engines that can take it without breaking the others.
 */
const ENGINE_CONCURRENCY_CAP: Partial<Record<string, number>> = {
  // Read from the vendors' own rate-limit headers on 2026-09-08, not inferred from failures.
  //
  // Perplexity's header says `x-ratelimit-limit: 1`, and a burst of 8 returned 7x 429. But the
  // retry layer recovers into that limit, so 4 is the better operating point: measured over a
  // 40-prompt sweep it delivered 39/40 in 84.2s with 1 rate-limited answer, where 10 delivered
  // 17/40 and 40 delivered 6/40. Dropping to 1 would roughly triple the wall clock to recover a
  // single answer. Truly lossless needs a plan upgrade, not a config change.
  perplexity: 4,
  // OpenAI returns 500 requests/min but only 200,000 TOKENS/min. A 40-prompt run is nowhere near
  // the request limit, but grounded answers are long, so the token rate is the binding
  // constraint: 10 concurrent lost 15 of 40 to "Rate limit reached for gpt-5.4-mini".
  // Only the API path is affected. The Oxylabs collector does not touch this quota at all.
  chatgpt: 4,
  // Anthropic reports 10,000 requests and 12M tokens per window, and Gemini delivered 40/40 at
  // 10 concurrent twice, so neither is capped.
};

/**
 * Per-engine default width for engines whose vendor limits sit far above the global knob. At the
 * global 4, Claude spent 1m48s on 16 prompts (2026-09-24) and set the pace of every fresh check.
 * Gemini's figure is its own measured clean ceiling (40/40 at 10 concurrent).
 */
const ENGINE_CONCURRENCY_DEFAULT: Partial<Record<string, number>> = {
  claude: 16,
  gemini: 10,
};

export function engineGenerationConcurrency(engine: string): number {
  const global = generationConcurrency();
  const cap = ENGINE_CONCURRENCY_CAP[engine];
  const override = parseNumber(`VISIBILITY_GENERATION_CONCURRENCY_${engine.toUpperCase()}`, 0, 0);
  if (override > 0) return Math.max(1, Math.floor(override));
  // An operator who sets the global knob explicitly (e.g. to throttle everything) is obeyed.
  const width = trimmed("VISIBILITY_GENERATION_CONCURRENCY") ? global : Math.max(global, ENGINE_CONCURRENCY_DEFAULT[engine] ?? 0);
  return cap ? Math.min(width, cap) : width;
}
export function analysisConcurrency(): number {
  return Math.max(1, Math.floor(parseNumber("VISIBILITY_ANALYSIS_CONCURRENCY", 6, 1)));
}

// Oxylabs (ChatGPT) status/result reads, measured live on 2026-09-13 with 16 Dot & Key prompts:
// never rate limited at 8 concurrent, and a 16-job sweep drops from about 2.9s to about 0.7s.
// Submissions have no such knob on purpose: at 2+ concurrent the account's submit rate limit
// (about 10/s) answered 429 to 3-6 of 16 prompts, so the worker always submits one at a time.
export function oxylabsPollConcurrency(): number {
  return Math.max(1, Math.floor(parseNumber("VISIBILITY_OXYLABS_POLL_CONCURRENCY", 8, 1)));
}

/** Secret for Oxylabs job callbacks. Never sent to Oxylabs: each callback URL carries only an
    HMAC of its run id. Unset (or under 16 chars) = no callback_url is sent; polling alone. */
export function getOxylabsCallbackSecret(): string | null {
  const value = trimmed("OXYLABS_CALLBACK_SECRET");
  return value.length >= 16 ? value : null;
}

/** Fallback spend guards (USD, UTC month). */
export function fallbackBudgetPerWorkspaceUsd(): number {
  return parseNumber("VISIBILITY_FALLBACK_BUDGET_WORKSPACE_USD", 20);
}
export function fallbackBudgetGlobalUsd(): number {
  return parseNumber("VISIBILITY_FALLBACK_BUDGET_GLOBAL_USD", 300);
}
/** Hard monthly guard on all v3 generation + analysis spend (USD). */
export function globalMonthlySpendGuardUsd(): number {
  return parseNumber("VISIBILITY_MONTHLY_SPEND_GUARD_USD", 1500);
}

export function alertWebhookUrl(): string | null {
  const raw = trimmed("ALERT_WEBHOOK_URL");
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function cronSecret(): string {
  return trimmed("VISIBILITY_CRON_SECRET") || trimmed("CRON_SECRET");
}

/** Every secret the tick route accepts: Vercel's scheduler sends CRON_SECRET, manual callers VISIBILITY_CRON_SECRET (S15). */
export function cronSecrets(): string[] {
  return [...new Set([trimmed("VISIBILITY_CRON_SECRET"), trimmed("CRON_SECRET")].filter(Boolean))];
}

/**
 * Operator allowlist for fleet-scoped (global) alerts: comma-separated auth user ids. Empty = nobody.
 * A workspace role is never enough to see other tenants' alerts (S2).
 */
export function getOperatorUserIds(): string[] {
  return trimmed("VISIBILITY_OPERATOR_USER_IDS").split(",").map((s) => s.trim()).filter(Boolean);
}
