// Which engines a workspace runs, and through which method. Entitlement minus kill switch
// minus "not configured" (no key / no dataset); the method is decided per run kind.
import { disabledEngines, isCollectorEnabled } from "./config";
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
import { StorageUnavailableError } from "./runs-store";
import type { WorkspaceRoster } from "./types";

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

  const { data: brand } = await supabase
    .from("brand_profiles")
    .select("market, markets, language, collector_opt_out")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  const marketRaw = String(brand?.market ?? "US").toUpperCase();
  const market = MARKET_RE.test(marketRaw) ? marketRaw : "US";
  const languageRaw = String(brand?.language ?? "en").toLowerCase();
  const language = LANGUAGE_RE.test(languageRaw) ? languageRaw : "en";
  const extraMarkets = asStringArray(brand?.markets).map((m) => m.toUpperCase()).filter((m) => MARKET_RE.test(m));
  const markets = [market, ...extraMarkets.filter((m) => m !== market)];

  const entitled = entitledEnginesFor(plan, addons);
  const disabled = disabledEngines().filter((e) => entitled.includes(e));
  const unconfigured = entitled.filter((e) => !disabled.includes(e) && !isEngineConfigured(e, deps));
  const entitledEngines = entitled.filter((e) => !disabled.includes(e) && !unconfigured.includes(e));
  const availableAddons = V3_PLAN_LIMITS[plan].addonEngines.filter((e) => !addons.includes(e));

  return {
    workspaceId,
    plan,
    market,
    markets,
    language,
    collectorOptOut: Boolean(brand?.collector_opt_out),
    entitledEngines,
    disabledEngines: disabled,
    availableAddons,
    unconfiguredEngines: unconfigured,
  };
}

/**
 * Method per engine and run kind. Collector-only engines always queue to the collector (they have
 * no API). API engines use the collector only on the scheduled path, and only when the collector
 * is enabled and the workspace has not opted out; Claude and Perplexity are always API.
 */
export function methodFor(
  engine: EngineId,
  kind: RunKind,
  roster: Pick<WorkspaceRoster, "collectorOptOut">,
  collectorEnabled: boolean = isCollectorEnabled()
): CollectionMethod {
  if (COLLECTOR_ONLY_ENGINES.includes(engine)) return "browser_collector";
  if (kind !== "scheduled") return "api";
  if (COLLECTOR_SCHEDULED_ENGINES.includes(engine) && collectorEnabled && !roster.collectorOptOut) {
    return "browser_collector";
  }
  return "api";
}

export function isApiEngine(engine: EngineId): boolean {
  return API_ENGINES.includes(engine);
}
