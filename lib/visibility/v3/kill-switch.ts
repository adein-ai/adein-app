// One answer per engine for the roster and the admin panel: kill-switched, missing its key or
// dataset, or ready. The kill switch wins over configuration so an operator's decision is visible
// even when the key is present.
import { isCollectorEngineConfigured } from "./collector";
import { disabledEngines } from "./config";
import { COLLECTOR_ONLY_ENGINES, ENGINE_IDS, type EngineId } from "./constants";
import { isApiEngineConfigured } from "./engines";

export type EngineAvailability = "available" | "disabled" | "not_configured";

export interface KillSwitchDeps {
  disabledEngines?: () => EngineId[];
  isApiEngineConfigured?: (engine: EngineId) => boolean;
  isCollectorEngineConfigured?: (engine: EngineId) => boolean;
}

export function engineAvailability(deps: KillSwitchDeps = {}): Record<EngineId, EngineAvailability> {
  const disabled = new Set(deps.disabledEngines ? deps.disabledEngines() : disabledEngines());
  const apiConfigured = deps.isApiEngineConfigured ?? isApiEngineConfigured;
  const collectorConfigured = deps.isCollectorEngineConfigured ?? isCollectorEngineConfigured;
  const out = {} as Record<EngineId, EngineAvailability>;
  for (const engine of ENGINE_IDS) {
    if (disabled.has(engine)) {
      out[engine] = "disabled";
      continue;
    }
    const configured = COLLECTOR_ONLY_ENGINES.includes(engine) ? collectorConfigured(engine) : apiConfigured(engine);
    out[engine] = configured ? "available" : "not_configured";
  }
  return out;
}
