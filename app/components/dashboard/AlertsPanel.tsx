"use client";

import { apiFetch } from "@/lib/auth-client";
import type { V3EngineTileStatus } from "@/lib/types";
import { tileStatusCopy } from "@/lib/visibility/v3/ui-labels";
import { useCallback, useEffect, useState } from "react";

/* Alerts + engine status for the Workspace hub. Every colour is a token so the
   pills read correctly in both themes; severity never falls back to a literal. */

type Severity = "info" | "warning" | "critical";

interface AlertItem {
  id: string;
  workspace_id: string | null;
  kind: string;
  severity: Severity;
  message: string;
  created_at: string;
}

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

const SEVERITY_STYLE: Record<Severity, { background: string; color: string }> = {
  info: { background: "var(--accent-soft)", color: "var(--accent-on-soft)" },
  warning: { background: "var(--warn-bg)", color: "var(--warn-on-soft)" },
  // Raw --neg on --neg-bg computes 4.4997:1 in dark, under AA. --neg-on-soft is the AA-safe pair
  // and is what every other chip on a --neg-bg ground now uses (R4-U6).
  critical: { background: "var(--neg-bg)", color: "var(--neg-on-soft)" },
};

const SEVERITY_LABEL: Record<Severity, string> = { info: "Info", warning: "Warning", critical: "Critical" };

function kindLabel(kind: string): string {
  return kind.replace(/_/g, " ");
}

function relativeTime(iso: string, now: number): string {
  const at = new Date(iso).getTime();
  if (!Number.isFinite(at)) return "";
  const minutes = Math.max(0, Math.round((now - at) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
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

export function AlertsPanel() {
  const [alerts, setAlerts] = useState<AlertItem[] | null>(null);
  const [alertsState, setAlertsState] = useState<"loading" | "ready" | "unavailable">("loading");
  const [includesGlobal, setIncludesGlobal] = useState(false);
  const [engines, setEngines] = useState<EngineStatus[]>([]);
  const [roster, setRoster] = useState<Roster | null>(null);
  const [enginesState, setEngineState] = useState<"loading" | "ready" | "unavailable">("loading");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const loadAlerts = useCallback(async () => {
    try {
      const res = await apiFetch("/api/workspace/alerts");
      const json = await res.json().catch(() => null);
      if (!res.ok || !json || !Array.isArray(json.alerts)) {
        setAlertsState("unavailable");
        return;
      }
      setAlerts(json.alerts as AlertItem[]);
      setIncludesGlobal(Boolean(json.includesGlobal));
      setAlertsState("ready");
      setNow(Date.now());
    } catch {
      setAlertsState("unavailable");
    }
  }, []);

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
    void loadAlerts();
    void loadEngines();
  }, [loadAlerts, loadEngines]);

  async function acknowledge(alertId: string) {
    setBusyId(alertId);
    setMsg(null);
    try {
      const res = await apiFetch("/api/workspace/alerts", {
        method: "POST",
        body: JSON.stringify({ alertId }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error ?? "Could not acknowledge");
      setAlerts((current) => (current ?? []).filter((a) => a.id !== alertId));
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Could not acknowledge");
    } finally {
      setBusyId(null);
    }
  }

  const openCount = alerts?.length ?? 0;

  return (
    <div className="dash-prompts-page">
      <header className="dash-page-header">
        <h1 className="dash-page-title">Alerts</h1>
        <p className="dash-page-sub">Operational signals from the scan pipeline, and which engines are live.</p>
      </header>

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

      <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <div className="dash-card-title">Open alerts</div>
            <div className="dash-card-sub">
              {includesGlobal
                ? "Workspace and fleet-level alerts. Acknowledge one once it has been handled."
                : "Alerts raised for this workspace. Acknowledge one once it has been handled."}
            </div>
          </div>
          {alertsState === "ready" ? (
            <span className={`dash-mention-badge ${openCount > 0 ? "miss" : "hit"}`}>
              {openCount === 0 ? "All clear" : `${openCount} open`}
            </span>
          ) : null}
        </div>

        {alertsState === "loading" ? (
          <p className="dash-trend-note">Loading alerts...</p>
        ) : alertsState === "unavailable" ? (
          <p className="dash-trend-note">Could not load alerts just now, refresh to try again.</p>
        ) : openCount === 0 ? (
          <div className="dash-empty-state">
            <p className="dash-empty-copy">No open alerts. The pipeline has nothing to flag.</p>
          </div>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10 }}>
            {(alerts ?? []).map((alert) => {
              const style = SEVERITY_STYLE[alert.severity] ?? SEVERITY_STYLE.warning;
              return (
                <li
                  key={alert.id}
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    justifyContent: "space-between",
                    gap: 12,
                    padding: "10px 12px",
                    border: "1px solid var(--ink-200)",
                    borderRadius: 10,
                    background: "var(--ink-50)",
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span className="dash-mention-badge" style={style}>
                        {SEVERITY_LABEL[alert.severity] ?? "Warning"}
                      </span>
                      <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink-900)" }}>
                        {kindLabel(alert.kind)}
                      </span>
                      {alert.workspace_id === null ? (
                        <span style={{ fontSize: 11.5, color: "var(--ink-500)" }}>fleet</span>
                      ) : null}
                      <span style={{ fontSize: 11.5, color: "var(--ink-500)" }}>{relativeTime(alert.created_at, now)}</span>
                    </div>
                    <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--ink-700)", overflowWrap: "anywhere" }}>
                      {alert.message}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="dash-btn"
                    disabled={busyId === alert.id}
                    onClick={() => void acknowledge(alert.id)}
                  >
                    {busyId === alert.id ? "Saving" : "Acknowledge"}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {msg ? <p className="dash-trend-note">{msg}</p> : null}
      </div>
    </div>
  );
}
