"use client";

import { apiFetch } from "@/lib/auth-client";
import { fetchWorkspaceMe } from "@/lib/workspace-me-client";
import { isPlatformConnected } from "@/lib/dashboard-ui";
import type { V3EngineTile } from "@/lib/types";
import { ENGINE_IDS, ENGINE_LABELS, type EngineId } from "@/lib/visibility/v3/constants";
import { useCallback, useEffect, useState } from "react";

interface IntegrationsPanelProps {
  /** v3 roster: a tile's status decides Connected/Not connected. Null on a
   *  legacy (non-v3) workspace, where the 4 wired engines fall back to the
   *  key-based /api/workspace/me answer and the rest read Not connected. */
  roster?: V3EngineTile[] | null;
}

type GaState = "loading" | "unavailable" | "not_configured" | "connected";

/* "wired" = Adein holds an API integration for the engine (S.3: 4 wired,
   3 unwired). ENGINE_IDS is already ordered API engines first, so no
   re-sorting is needed. "Connected" = entitled and wired, never "answered
   recently" (S.5.5): a tile that is neither an add-on, kill-switched, nor
   missing a server key counts, even if its last answer is stale. */
function engineConnected(engine: EngineId, roster: V3EngineTile[] | null, activeEngines: string[]): boolean {
  if (roster) {
    const tile = roster.find((t) => t.engine === engine);
    if (!tile) return false;
    return tile.status !== "addon" && tile.status !== "coming_soon" && tile.status !== "not_configured";
  }
  return isPlatformConnected(engine, activeEngines);
}

const ROADMAP = [
  { key: "gsc", label: "Google Search Console" },
  { key: "shopify", label: "Shopify" },
  { key: "slack", label: "Slack" },
  { key: "webhook", label: "Webhooks / API" },
];

function Row({ name, connected, onClick }: { name: string; connected: boolean | null; onClick?: () => void }) {
  const dot = connected === null ? "n" : connected ? "g" : "n";
  const state = connected === null ? "Checking…" : connected ? "Connected" : "Not connected";
  const content = (
    <>
      <span className="st-row-name">{name}</span>
      <span className={`st-row-state${connected ? " is-on" : ""}`}>
        <i className={`rd-dot ${dot}`} aria-hidden="true" />
        {state}
      </span>
    </>
  );
  if (!onClick) return <div className="st-row">{content}</div>;
  return (
    <button type="button" className="st-row is-btn" onClick={onClick}>
      {content}
    </button>
  );
}

export function IntegrationsPanel({ roster = null }: IntegrationsPanelProps) {
  const [activeEngines, setActiveEngines] = useState<string[]>([]);
  const [enginesLoaded, setEnginesLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const [gaState, setGaState] = useState<GaState>("loading");
  const [serviceEmail, setServiceEmail] = useState<string | null>(null);
  const [propertyId, setPropertyId] = useState("");
  const [gaSaving, setGaSaving] = useState(false);
  const [gaMsg, setGaMsg] = useState<string | null>(null);
  const [gaOpen, setGaOpen] = useState(false);

  const loadGa = useCallback(async () => {
    try {
      const res = await apiFetch("/api/workspace/ga4");
      const json = await res.json().catch(() => null);
      if (!res.ok || !json) {
        setGaState("unavailable");
        return;
      }
      setGaState(String(json.state ?? "not_configured") as GaState);
      setServiceEmail(json.serviceEmail ?? null);
    } catch {
      setGaState("unavailable");
    }
  }, []);

  useEffect(() => {
    setLoadError(false);
    setEnginesLoaded(false);
    void loadGa();
    void (async () => {
      try {
        const res = await fetchWorkspaceMe();
        if (!res.ok) {
          setLoadError(true);
          return;
        }
        const json = res.data;
        if (Array.isArray(json.activePlatforms)) {
          setActiveEngines(json.activePlatforms.map((x: unknown) => String(x)));
        }
      } catch {
        setLoadError(true);
      } finally {
        setEnginesLoaded(true);
      }
    })();
  }, [loadGa, attempt]);

  async function connectGa() {
    setGaSaving(true);
    setGaMsg(null);
    try {
      const res = await apiFetch("/api/workspace/ga4", { method: "POST", body: JSON.stringify({ propertyId: propertyId.trim() }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Could not connect");
      setGaState(String(json.state ?? "connected") as GaState);
      setGaMsg("Connected");
    } catch (err) {
      setGaMsg(err instanceof Error ? err.message : "Could not connect");
    } finally {
      setGaSaving(false);
    }
  }

  if (!enginesLoaded || gaState === "loading") {
    return (
      <section className="rd-s" aria-label="Connectors">
        <div className="rd-sh"><div><h2>Connectors</h2></div></div>
        <div className="rd-cd" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 10 }} aria-busy="true">
          {[0, 1, 2, 3].map((i) => <span key={i} className="rd-sk" style={{ width: `${70 - i * 10}%` }} />)}
        </div>
      </section>
    );
  }

  if (loadError) {
    return (
      <section className="rd-s" aria-label="Connectors">
        <div className="rd-sh"><div><h2>Connectors</h2></div></div>
        <div className="rd-cd rd-err">
          <span>Connectors couldn&apos;t load.</span>
          <button type="button" className="rd-btn" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
        </div>
      </section>
    );
  }

  const gaConnected = gaState === "connected";

  return (
    <section className="rd-s" aria-label="Connectors">
      <div className="rd-sh"><div><h2>Connectors</h2></div></div>
      <div className="rd-cd">
        <div className="st-rows">
          {ENGINE_IDS.map((engine) => (
            <Row key={engine} name={ENGINE_LABELS[engine]} connected={engineConnected(engine, roster, activeEngines)} />
          ))}
          <Row
            name="Google Analytics 4"
            connected={gaConnected}
            onClick={!gaConnected ? () => setGaOpen((v) => !v) : undefined}
          />
          <Row name="Reddit signal" connected={false} />
          {ROADMAP.map((item) => (
            <Row key={item.key} name={item.label} connected={false} />
          ))}
        </div>
        {gaOpen && !gaConnected ? (
          <div className="st-expand">
            {gaState === "unavailable" ? (
              <p className="rd-note" style={{ margin: 0 }}>Couldn&apos;t check the GA4 connection just now, refresh to try again.</p>
            ) : gaState === "not_configured" ? (
              <p className="rd-note" style={{ margin: 0 }}>GA4 needs a service account on the server before it can be connected.</p>
            ) : (
              <>
                {serviceEmail ? (
                  <p className="rd-note" style={{ margin: 0 }}>Grant <strong>{serviceEmail}</strong> Viewer access on your GA4 property, then paste the property ID below.</p>
                ) : null}
                <div className="st-addrow">
                  <input
                    className="st-in"
                    placeholder="GA4 property ID (e.g. 123456789)"
                    aria-label="GA4 property ID"
                    value={propertyId}
                    onChange={(e) => setPropertyId(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && propertyId.trim() && !gaSaving) {
                        e.preventDefault();
                        void connectGa();
                      }
                    }}
                  />
                  <button type="button" className="st-btn-p" disabled={gaSaving || !propertyId.trim()} onClick={() => void connectGa()}>
                    {gaSaving ? "Connecting…" : "Connect"}
                  </button>
                </div>
                {gaMsg ? <span className="st-msg" role="status">{gaMsg}</span> : null}
              </>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}
