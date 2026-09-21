"use client";

import { apiFetch } from "@/lib/auth-client";
import { EngineLogo } from "@/app/components/dashboard/EngineLogo";
import { EngineStatusCard } from "@/app/components/dashboard/EngineStatusCard";
import { isPlatformConnected, type PlatformFilter } from "@/lib/dashboard-ui";
import type { V3EngineTile } from "@/lib/types";
import { ENGINE_LABELS } from "@/lib/visibility/v3/constants";
import { engineLogoId, observedEngineCount, tileReasonCopy, tileStatusCopy } from "@/lib/visibility/v3/ui-labels";
import { useCallback, useEffect, useState } from "react";

interface IntegrationsPanelProps {
  /** v3 roster: engine tiles read their state from here (active, add-on,
   *  coming soon, not configured) instead of the hardcoded legacy list. */
  roster?: V3EngineTile[] | null;
  cadenceCopy?: string | null;
  onOpenBilling?: () => void;
}

/* `wired` means ClerAEO has a scan integration for that engine today. Only
   those two exist, so an engine without a key reads "Not connected" (fixable)
   while an unbuilt one reads "Coming soon" (not fixable by the customer). */
const ENGINE_TILES: Array<{
  key: Exclude<PlatformFilter, "all">;
  chip: string;
  label: string;
  wired: boolean;
}> = [
  { key: "chatgpt", chip: "GPT", label: ENGINE_LABELS.chatgpt, wired: true },
  { key: "claude", chip: "CLD", label: ENGINE_LABELS.claude, wired: true },
  { key: "perplexity", chip: "PPX", label: ENGINE_LABELS.perplexity, wired: false },
  { key: "gemini", chip: "GEM", label: ENGINE_LABELS.gemini, wired: false },
  { key: "copilot", chip: "COP", label: ENGINE_LABELS.copilot, wired: false },
];

export function IntegrationsPanel({ roster = null, cadenceCopy = null, onOpenBilling }: IntegrationsPanelProps) {
  const [state, setState] = useState<string>("loading");
  const [activeEngines, setActiveEngines] = useState<string[]>([]);
  const [enginesLoaded, setEnginesLoaded] = useState(false);
  const [serviceEmail, setServiceEmail] = useState<string | null>(null);
  const [propertyId, setPropertyId] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch("/api/workspace/ga4");
      const json = await res.json().catch(() => null);
      if (!res.ok || !json) {
        // An outage is not a configuration fact, never claim the server is
        // missing a service account when we simply couldn't ask.
        setState("unavailable");
        return;
      }
      setState(String(json.state ?? "not_configured"));
      setServiceEmail(json.serviceEmail ?? null);
    } catch {
      setState("unavailable");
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
        // tiles fall back to their not-connected / coming-soon states
      } finally {
        setEnginesLoaded(true);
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

  // With the v3 roster, a connected engine is one that contributed at least one stored answer in
  // the window: the same observedEngineCount the hero and overview print, so the three never
  // disagree. The legacy count comes from the key-based /api/workspace/me answer.
  const engineCount = roster ? observedEngineCount(roster) : activeEngines.length;

  return (
    <div className="dash-prompts-page">
      <header className="dash-page-header">
        <h1 className="dash-page-title">Integrations</h1>
        <p className="dash-page-sub">Connect data sources to enrich your dashboard.</p>
      </header>

      <EngineStatusCard />

      {state !== "loading" && enginesLoaded ? (
        (() => {
          const total = engineCount + (connected ? 1 : 0);
          return (
            <div className="cb-verdict">
              <div className="cb-verdict-main">
                <span
                  className="cb-verdict-rank"
                  style={{ color: connected ? "var(--pos)" : "var(--warn)" }}
                >
                  {total}
                </span>
                <span className="cb-verdict-copy">
                  {`data source${total === 1 ? "" : "s"} connected`}
                  {engineCount > 0
                    ? `, ${engineCount} AI engine${engineCount === 1 ? "" : "s"} ${roster ? "collecting" : "scanning"}`
                    : ""}
                  {connected
                    ? " and GA4 attributing real traffic."
                    : state === "unavailable"
                      ? " · GA4 status couldn't be checked just now."
                      : " · connect GA4 to see the traffic AI actually sends you."}
                </span>
              </div>
            </div>
          );
        })()
      ) : null}

      <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <div className="dash-card-title">AI engines</div>
            <div className="dash-card-sub">
              {roster
                ? `Which answer engines your workspace collects from${cadenceCopy ? `, ${cadenceCopy}` : ""}.`
                : "Which answer engines your scans cover."}
            </div>
          </div>
        </div>
        <div className="int-tiles">
          {roster
            ? roster.map((tile) => {
                const copy = tileStatusCopy(tile.status, tile.engine);
                const on = copy.tone === "on" || copy.tone === "wait";
                return (
                  <div
                    key={tile.engine}
                    className={`int-tile${on ? " is-on" : copy.showsData ? "" : " is-roadmap"}`}
                  >
                    <span className="int-tile-logo">
                      <EngineLogo id={engineLogoId(tile.engine)} size={14} tone="mono" />
                    </span>
                    <span>
                      <b>{tile.label}</b>
                      <span className="int-tile-why">
                        {tileReasonCopy(tile.reason) ?? (copy.showsData ? tile.methodLabel : copy.detail)}
                      </span>
                    </span>
                    {tile.status === "addon" && onOpenBilling ? (
                      <button type="button" className="dash-btn int-tile-add" aria-label={`Add ${tile.label}`} onClick={onOpenBilling}>
                        Add
                      </button>
                    ) : (
                      <span className="int-tile-state">{copy.label}</span>
                    )}
                  </div>
                );
              })
            : ENGINE_TILES.map((engine) => {
            // Three states, never two: an engine we query and it is running,
            // an engine we query that this server has no key for, and one that
            // is not built yet. Collapsing the last two into "Coming soon"
            // hides a fixable config problem behind a roadmap promise.
            const on = isPlatformConnected(engine.key, activeEngines);
            const state = on
              ? "Scanning"
              : engine.wired
                ? "Not connected"
                : "Coming soon";
            return (
              <div
                key={engine.key}
                className={`int-tile${on ? " is-on" : engine.wired ? "" : " is-roadmap"}`}
              >
                <span className={`pp-echip pp-echip-${engine.key}`}>{engine.chip}</span>
                <b>{engine.label}</b>
                <span className="int-tile-state">{state}</span>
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
          <span
            className={`dash-mention-badge ${connected ? "hit" : "miss"}`}
          >
            {connected
              ? "Connected"
              : state === "unavailable"
                ? "Status unknown"
                : "Not connected"}
          </span>
        </div>
        {state === "loading" ? (
          <p className="dash-trend-note">Checking GA4 connection…</p>
        ) : state === "unavailable" ? (
          <p className="dash-trend-note">
            Couldn&apos;t check the GA4 connection just now, refresh to try
            again.
          </p>
        ) : state === "not_configured" ? (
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
                aria-label="GA4 property ID"
                value={propertyId}
                onChange={(e) => setPropertyId(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && propertyId.trim() && !saving) {
                    e.preventDefault();
                    void connect();
                  }
                }}
              />
              <button type="button" className="dash-btn dash-btn-primary" disabled={saving || !propertyId.trim()} onClick={connect}>
                {saving ? "Connecting…" : "Connect"}
              </button>
              {msg ? <span className="dash-cand-quota" role="status">{msg}</span> : null}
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

      <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <div className="dash-card-title">On the roadmap</div>
            <div className="dash-card-sub">
              Not built yet, listed so you know what is and isn&apos;t
              available today
            </div>
          </div>
        </div>
        <div className="int-tiles">
          {[
            {
              key: "gsc",
              label: "Google Search Console",
              why: "Compare AI answers with classic search demand",
            },
            {
              key: "shopify",
              label: "Shopify",
              why: "Pull product pages straight into audits and briefs",
            },
            {
              key: "slack",
              label: "Slack",
              why: "Send visibility alerts where your team already works",
            },
            {
              key: "webhook",
              label: "Webhooks / API",
              why: "Push your visibility data into your own stack",
            },
          ].map((item) => (
            <div key={item.key} className="int-tile is-roadmap">
              <b>{item.label}</b>
              <span className="int-tile-why">{item.why}</span>
              <span className="int-tile-state">Roadmap</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
