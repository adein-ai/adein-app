"use client";

import { apiFetch } from "@/lib/auth-client";
import type { V3EngineTileStatus } from "@/lib/types";
import { tileStatusCopy } from "@/lib/visibility/v3/ui-labels";
import { useCallback, useEffect, useState } from "react";

/* Engine status: which engines are live on the server and what your plan covers.
   Moved here from the retired Alerts tab so it sits with Integrations. */

type Availability = "available" | "disabled" | "not_configured";

interface EngineStatus {
  id: string;
  label: string;
  availability: Availability;
}

interface Roster {
  plan: string;
  entitledEngines: string[];
  disabledEngines: string[];
  availableAddons: string[];
  unconfiguredEngines: string[];
  /** Collector-only engines the workspace opted out of: not collected, still on the plan. */
  optedOutEngines?: string[];
}

/* Same words as the roster tiles (tileStatusCopy), so an engine never reads
   "Paused" here and "Coming soon" on the Overview. This page has no
   observations, so an entitled engine is "Entitled", never "Active". */
function tileState(engine: EngineStatus, roster: Roster | null): { text: string; tone: "on" | "off" | "roadmap" } {
  const status: V3EngineTileStatus | null =
    engine.availability === "disabled"
      ? "coming_soon"
      : engine.availability === "not_configured"
        ? "not_configured"
        : roster?.availableAddons.includes(engine.id)
          ? "addon"
          : null;
  if (status) {
    const copy = tileStatusCopy(status, engine.id);
    return { text: copy.label, tone: status === "coming_soon" ? "roadmap" : "off" };
  }
  if (!roster) return { text: "Available", tone: "on" };
  if (roster.entitledEngines.includes(engine.id)) return { text: "Entitled", tone: "on" };
  if ((roster.optedOutEngines ?? []).includes(engine.id)) return { text: "Not collected, collector opt-out", tone: "off" };
  return { text: "Not on your plan", tone: "off" };
}

export function EngineStatusCard() {
  const [engines, setEngines] = useState<EngineStatus[]>([]);
  const [roster, setRoster] = useState<Roster | null>(null);
  const [enginesState, setEngineState] = useState<"loading" | "ready" | "unavailable">("loading");

  const loadEngines = useCallback(async () => {
    try {
      const res = await apiFetch("/api/workspace/engine-status");
      const json = await res.json().catch(() => null);
      if (!res.ok || !json || !Array.isArray(json.engines)) {
        setEngineState("unavailable");
        return;
      }
      setEngines(json.engines as EngineStatus[]);
      setRoster((json.roster as Roster) ?? null);
      setEngineState("ready");
    } catch {
      setEngineState("unavailable");
    }
  }, []);

  useEffect(() => {
    void loadEngines();
  }, [loadEngines]);

  return (
    <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <div className="dash-card-title">Engine status</div>
            <div className="dash-card-sub">Server-wide availability next to what your plan covers.</div>
          </div>
        </div>
        {enginesState === "loading" ? (
          <p className="dash-trend-note">Checking engines...</p>
        ) : enginesState === "unavailable" ? (
          <p className="dash-trend-note">Could not check engine status just now, refresh to try again.</p>
        ) : (
          <div className="int-tiles">
            {engines.map((engine) => {
              const state = tileState(engine, roster);
              return (
                <div
                  key={engine.id}
                  className={`int-tile${state.tone === "on" ? " is-on" : state.tone === "roadmap" ? " is-roadmap" : ""}`}
                >
                  <b>{engine.label}</b>
                  <span className="int-tile-state">{state.text}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
  );
}
