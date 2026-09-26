// Which engines a workspace runs, and through which method. Entitlement minus kill switch
// minus "not configured" (no key / no dataset); the method is decided per run kind.
import { collectorVendorFor, disabledEngines, isCollectorEnabled, isV3EnabledForWorkspace } from "./config";
import {
  API_ENGINES,
  COLLECTOR_ONLY_ENGINES,
  COLLECTOR_SCHEDULED_ENGINES,
  type CollectionMethod,
  type EngineId,
  type RunKind,
} from "./constants";
import type { PipelineDeps } from "./deps";
import { entitledEnginesFor, V3_PLAN_LIMITS } from "./plans";
import { StorageUnavailableError, StorageWriteError } from "./runs-store";
import type { RosterMissingReason, WorkspaceRoster } from "./types";

const MARKET_RE = /^[A-Z]{2}$/;
const LANGUAGE_RE = /^[a-z]{2}$/;

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map((v) => (typeof v === "string" ? v.trim() : "")).filter(Boolean) : [];
}

export function isEngineConfigured(engine: EngineId, deps: PipelineDeps): boolean {
  if (COLLECTOR_ONLY_ENGINES.includes(engine)) return deps.isCollectorEngineConfigured(engine);
  return deps.isApiEngineConfigured(engine);
}

export async function loadWorkspaceRoster(workspaceId: string, deps: PipelineDeps): Promise<WorkspaceRoster> {
  if (!deps.supabase) throw new StorageUnavailableError();
  const supabase = deps.supabase;

  const plan = await deps.getWorkspacePlan(workspaceId);
  let addons: string[] = [];
  try {
    const { data } = await supabase.from("entitlements").select("addons").eq("workspace_id", workspaceId).maybeSingle();
    addons = asStringArray(data?.addons);
  } catch {
    // entitlements table or column missing pre-migration: no add-ons
  }

  // brand_profiles.market / markets / language / collector_opt_out arrive with the v3 migration,
  // so the select below only exists for a workspace that is on v3. Same gate as the other v3 call
  // sites (lib/scan-store.ts loadDashboardPayload, lib/workspace-data.ts). Reading those columns on
  // a workspace that is not on v3 errors pre-migration, and the fail-closed throw underneath turns
  // that into a permanent 503 on every read-only surface that asks for a roster.
  //
  // Within v3 a read fault must never be read as "no profile": that would stamp the default market
  // and language onto every row collected today and ignore the collector opt-out, and a later retry
  // cannot correct rows that are already stored. Fail closed instead; both callers handle a throw.
  let brand: Record<string, unknown> | null = null;
  if (isV3EnabledForWorkspace(workspaceId)) {
    const { data, error: brandError } = await supabase
      .from("brand_profiles")
      .select("market, markets, language, collector_opt_out")
      .eq("workspace_id", workspaceId)
      .maybeSingle();
    if (brandError) throw new StorageWriteError("brand_profiles", brandError.code);
    brand = (data as Record<string, unknown> | null) ?? null;
  }
  const marketRaw = String(brand?.market ?? "US").toUpperCase();
  const market = MARKET_RE.test(marketRaw) ? marketRaw : "US";
  const languageRaw = String(brand?.language ?? "en").toLowerCase();
  const language = LANGUAGE_RE.test(languageRaw) ? languageRaw : "en";
  const extraMarkets = asStringArray(brand?.markets).map((m) => m.toUpperCase()).filter((m) => MARKET_RE.test(m));
  const markets = [market, ...extraMarkets.filter((m) => m !== market)];

  const collectorOptOut = Boolean(brand?.collector_opt_out);
  const entitled = entitledEnginesFor(plan, addons);
  const disabled = disabledEngines().filter((e) => entitled.includes(e));
  const unconfigured = entitled.filter((e) => !disabled.includes(e) && !isEngineConfigured(e, deps));
  // Opt-out (U2): collector-only engines have no API, so an opted-out workspace simply does not run them.
  // They are reported as missing, never quietly moved to a different method.
  const optedOut = collectorOptOut
    ? entitled.filter((e) => COLLECTOR_ONLY_ENGINES.includes(e) && !disabled.includes(e) && !unconfigured.includes(e))
    : [];
  const entitledEngines = entitled.filter(
    (e) => !disabled.includes(e) && !unconfigured.includes(e) && !optedOut.includes(e)
  );
  const availableAddons = V3_PLAN_LIMITS[plan].addonEngines.filter((e) => !addons.includes(e));
  const missingReasons: Partial<Record<EngineId, RosterMissingReason>> = {};
  for (const e of disabled) missingReasons[e] = "disabled";
  for (const e of unconfigured) missingReasons[e] = "not_configured";
  for (const e of optedOut) missingReasons[e] = "collector_opt_out";

  return {
    workspaceId,
    plan,
    market,
    markets,
    language,
    collectorOptOut,
    entitledEngines,
    disabledEngines: disabled,
    availableAddons,
    unconfiguredEngines: unconfigured,
    optedOutEngines: optedOut,
    missingReasons,
  };
}

/**
 * Method per engine and run kind. Collector-only engines always queue to the collector (they have
 * no API; an opted-out workspace never has them in `entitledEngines`, see loadWorkspaceRoster).
 * API engines use the collector only on the scheduled path, and only when the collector is
 * enabled and the workspace has not opted out; Claude and Perplexity are always API.
 */
export function methodFor(
  engine: EngineId,
  kind: RunKind,
  roster: Pick<WorkspaceRoster, "collectorOptOut"> & Partial<Pick<WorkspaceRoster, "market">>,
  collectorEnabled: boolean = isCollectorEnabled()
): CollectionMethod {
  if (COLLECTOR_ONLY_ENGINES.includes(engine)) return "browser_collector";
  // Founder call 2026-09-12: ChatGPT is collector-first (Oxylabs) for fresh checks and first scans
  // too, with the OpenAI API only as the fallback. Every other engine
  // keeps its API outside scheduled runs, and canary / shadow runs keep the API because they exist
  // to compare against it. Founder call 2026-09-27: Gemini follows the same rule (Bright Data
  // first, Gemini API as the fallback).
  if (kind !== "scheduled") {
    const collectorFreshCheck = (engine === "chatgpt" || engine === "gemini") && (kind === "on_demand" || kind === "onboarding");
    if (!collectorFreshCheck) return "api";
  }
  if (COLLECTOR_SCHEDULED_ENGINES.includes(engine) && collectorEnabled && !roster.collectorOptOut) {
    // A vendor must actually be able to serve this engine. Routing to the collector when none can
    // sends the run into a submit that throws inside its paid reservation, stranding the budget
    // hold and buying no fallback.
    if (collectorVendorFor(engine, roster.market) !== null) return "browser_collector";
    return "api";
  }
  return "api";
}

export function isApiEngine(engine: EngineId): boolean {
  return API_ENGINES.includes(engine);
}
