"use client";

import { apiFetch } from "@/lib/auth-client";
import { useCallback, useEffect, useState } from "react";

export function IntegrationsPanel() {
  const [state, setState] = useState<string>("loading");
  const [activeEngines, setActiveEngines] = useState<string[]>([]);
  const [serviceEmail, setServiceEmail] = useState<string | null>(null);
  const [propertyId, setPropertyId] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch("/api/workspace/ga4");
      const json = await res.json();
      setState(String(json.state ?? "not_configured"));
      setServiceEmail(json.serviceEmail ?? null);
    } catch {
      setState("not_configured");
    }
  }, []);

  useEffect(() => {
    void load();
    void (async () => {
      try {
        const res = await apiFetch("/api/workspace/me");
        if (!res.ok) return;
        const json = await res.json();
        if (Array.isArray(json.activePlatforms)) {
          setActiveEngines(json.activePlatforms.map((x: unknown) => String(x)));
        }
      } catch {
        // tiles fall back to coming-soon state
      }
    })();
  }, [load]);

  async function connect() {
    setSaving(true);
    setMsg(null);
    try {
      const res = await apiFetch("/api/workspace/ga4", {
        method: "POST",
        body: JSON.stringify({ propertyId: propertyId.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Could not connect");
      setState(String(json.state ?? "connected"));
      setMsg("Connected");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Could not connect");
    } finally {
      setSaving(false);
    }
  }

  const connected = state === "connected";

  return (
    <div className="dash-prompts-page">
      <header className="dash-page-header">
        <h1 className="dash-page-title">Integrations</h1>
        <p className="dash-page-sub">Connect data sources to enrich your dashboard.</p>
      </header>

      <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <div className="dash-card-title">AI engines</div>
            <div className="dash-card-sub">Which answer engines your scans cover.</div>
          </div>
        </div>
        <div className="int-tiles">
          {[
            { key: "chatgpt", chip: "GPT", label: "ChatGPT" },
            { key: "claude", chip: "CLD", label: "Claude" },
            { key: "perplexity", chip: "PPX", label: "Perplexity" },
            { key: "gemini", chip: "GEM", label: "Gemini" },
          ].map((engine) => {
            const on = activeEngines.includes(engine.label);
            return (
              <div key={engine.key} className={`int-tile${on ? " is-on" : ""}`}>
                <span className={`pp-echip pp-echip-${engine.key}`}>{engine.chip}</span>
                <b>{engine.label}</b>
                <span className="int-tile-state">{on ? "Scanning" : "Coming soon"}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="dash-card">
        <div className="dash-integration-row">
          <div>
            <div className="dash-card-title">Google Analytics 4</div>
            <div className="dash-card-sub">
              Shows how much traffic AI assistants actually drove to your site
              ("AI drove X visits").
            </div>
          </div>
          <span className={`dash-mention-badge ${connected ? "hit" : "miss"}`}>
            {connected ? "Connected" : "Not connected"}
          </span>
        </div>
        {state === "not_configured" ? (
          <p className="dash-trend-note">
            GA4 needs a service account on the server (env GA4_SERVICE_ACCOUNT_JSON)
            before it can be connected.
          </p>
        ) : (
          <>
            {serviceEmail ? (
              <p className="dash-trend-note">
                Grant <strong>{serviceEmail}</strong> Viewer access on your GA4
                property, then paste the property ID below.
              </p>
            ) : null}
            <div className="dash-task-actions">
              <input
                className="dash-opp-search"
                placeholder="GA4 property ID (e.g. 123456789)"
                value={propertyId}
                onChange={(e) => setPropertyId(e.target.value)}
              />
              <button type="button" className="dash-btn dash-btn-primary" disabled={saving || !propertyId.trim()} onClick={connect}>
                {saving ? "Connecting…" : "Connect"}
              </button>
              {msg ? <span className="dash-cand-quota">{msg}</span> : null}
            </div>
          </>
        )}
      </div>

      <div className="dash-card">
        <div className="dash-integration-row">
          <div>
            <div className="dash-card-title">Reddit</div>
            <div className="dash-card-sub">
              Powers the Reddit signal in Prompt discovery. Set REDDIT_CLIENT_ID
              and REDDIT_CLIENT_SECRET on the server (free script app).
            </div>
          </div>
          <span className="dash-mention-badge miss">Server env</span>
        </div>
      </div>
    </div>
  );
}
