"use client";

import { apiFetch } from "@/lib/auth-client";
import { useCallback, useEffect, useState } from "react";

interface BillingPayload {
  configured: boolean;
  isBillingAdmin: boolean;
  access: {
    active: boolean;
    accessState: string;
    plan: string;
    source: string;
    trialEndsAt: string | null;
    graceEndsAt: string | null;
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
    enforcementAvailable: boolean;
  };
  capabilities: {
    trackedPromptsLimit: number;
    weeklyScorecardOpens: number;
    auditRunsLimit: number;
    briefGenerationsLimit: number;
  };
}

export const PLAN_CARDS = [
  {
    plan: "standard",
    name: "Standard",
    usd: "$29",
    inr: "approximately ₹2,400",
    features: [
      "20 tracked prompts",
      "3 scorecard opens / week",
      "Standard audit & brief limits",
      "All 5 LLMs included",
    ],
  },
  {
    plan: "pro",
    name: "Pro",
    usd: "$59",
    inr: "approximately ₹4,900",
    features: [
      "40 tracked prompts",
      "10 scorecard opens / week",
      "Higher audit & brief limits",
      "All 5 LLMs included",
      "Recommendation engine",
    ],
  },
] as const;

function StateBadge({ state }: { state: string }) {
  const label: Record<string, string> = {
    active: "Active",
    active_with_warning: "Payment issue — grace period",
    active_until_period_end: "Cancels at period end",
    locked: "No active subscription",
  };
  const cls =
    state === "active"
      ? "dash-check-yes"
      : state === "locked"
        ? "dash-check-no"
        : "dash-priority-high";
  return <span className={cls}>{label[state] ?? state}</span>;
}

export function BillingPanel() {
  const [data, setData] = useState<BillingPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const load = useCallback(async (sync = false) => {
    try {
      const res = await apiFetch(`/api/workspace/billing${sync ? "?sync=1" : ""}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Billing unavailable");
      setData(json as BillingPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Billing unavailable");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    // Checkout return: poll until the webhook lands.
    const params = new URLSearchParams(window.location.search);
    if (params.get("checkout") === "success") {
      setConfirming(true);
      let attempts = 0;
      const timer = window.setInterval(async () => {
        attempts += 1;
        await load(attempts === 3); // one sync attempt mid-poll
        attempts >= 6 && window.clearInterval(timer);
      }, 3000);
      return () => window.clearInterval(timer);
    }
    if (params.get("portal") === "return") {
      void load(true);
    }
  }, [load]);

  useEffect(() => {
    if (confirming && data?.access.active) setConfirming(false);
  }, [confirming, data]);

  async function startCheckout(plan: string) {
    setBusy(plan);
    setError(null);
    try {
      const res = await apiFetch("/api/billing/checkout", {
        method: "POST",
        body: JSON.stringify({ plan }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Checkout could not be created");
      window.location.href = json.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout could not be created");
      setBusy(null);
    }
  }

  async function openPortal() {
    setBusy("portal");
    setError(null);
    try {
      const res = await apiFetch("/api/billing/portal", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Portal unavailable");
      window.location.href = json.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Portal unavailable");
      setBusy(null);
    }
  }

  const access = data?.access;

  return (
    <div className="dash-prompts-page">
      <header className="dash-page-header">
        <h1 className="dash-page-title">Billing</h1>
        <p className="dash-page-sub">Manage your plan and subscription.</p>
      </header>

      {error ? <p className="dash-prompts-error">{error}</p> : null}
      {loading ? <p className="dash-page-sub">Loading billing…</p> : null}
      {confirming ? (
        <p className="dash-insight">
          Confirming your subscription… If this takes more than a minute, use
          Sync billing below or contact support.
        </p>
      ) : null}
      {data && !data.access.enforcementAvailable ? (
        <p className="dash-prompts-error">
          Billing enforcement temporarily unavailable — subscription states
          cannot be verified right now.
        </p>
      ) : null}

      {data && access ? (
        <>
          <div className="dash-card">
            <div className="dash-card-header">
              <div>
                <div className="dash-card-title">
                  Current plan:{" "}
                  {access.active
                    ? access.plan === "pro"
                      ? "Pro"
                      : "Standard"
                    : "None"}{" "}
                  <StateBadge state={access.accessState} />
                </div>
                <div className="dash-card-sub">
                  {access.source === "manual" && access.trialEndsAt
                    ? `Pilot trial — ends ${new Date(access.trialEndsAt).toLocaleDateString()}`
                    : access.cancelAtPeriodEnd && access.currentPeriodEnd
                      ? `Cancels on ${new Date(access.currentPeriodEnd).toLocaleDateString()} — access continues until then`
                      : access.accessState === "active_with_warning" && access.graceEndsAt
                        ? `Payment failed — access ends ${new Date(access.graceEndsAt).toLocaleDateString()} unless payment succeeds`
                        : access.currentPeriodEnd
                          ? `Renews ${new Date(access.currentPeriodEnd).toLocaleDateString()}`
                          : "Subscribe to unlock scans, audits, opportunities and briefs."}
                </div>
              </div>
              <div className="dash-window-toggle">
                {data.isBillingAdmin && access.source === "stripe" ? (
                  <>
                    <button
                      type="button"
                      className="dash-btn"
                      onClick={() => void load(true)}
                    >
                      Sync billing
                    </button>
                    <button
                      type="button"
                      className="dash-btn dash-btn-primary"
                      onClick={() => void openPortal()}
                      disabled={busy === "portal"}
                    >
                      Manage in Stripe
                    </button>
                  </>
                ) : null}
              </div>
            </div>
            {access.active ? (
              <div className="dash-summary-stats">
                <div>
                  <strong>{data.capabilities.trackedPromptsLimit}</strong>
                  <span>tracked prompts</span>
                </div>
                <div>
                  <strong>{data.capabilities.weeklyScorecardOpens}/wk</strong>
                  <span>scorecard opens</span>
                </div>
                <div>
                  <strong>{data.capabilities.auditRunsLimit}/mo</strong>
                  <span>site audits</span>
                </div>
                <div>
                  <strong>{data.capabilities.briefGenerationsLimit}/mo</strong>
                  <span>briefs</span>
                </div>
              </div>
            ) : null}
          </div>

          {!access.active || access.accessState !== "active" ? (
            <div className="dash-plan-cards">
              {PLAN_CARDS.map((card) => (
                <div key={card.plan} className="dash-plan-card">
                  <h3>{card.name}</h3>
                  <p className="dash-plan-price">
                    {card.usd}
                    <span>/month</span>
                  </p>
                  <p className="dash-page-sub">{card.inr}/month for eligible India billing</p>
                  <ul>
                    {card.features.map((feature) => (
                      <li key={feature}>✓ {feature}</li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    className="dash-btn dash-btn-primary"
                    onClick={() => void startCheckout(card.plan)}
                    disabled={busy !== null || !data.configured || !data.isBillingAdmin}
                  >
                    {busy === card.plan ? "Opening checkout…" : `Subscribe to ${card.name}`}
                  </button>
                </div>
              ))}
              <div className="dash-plan-card dash-plan-contact">
                <h3>Studio & Agency</h3>
                <p className="dash-plan-price">5–10 brands</p>
                <ul>
                  <li>✓ Multiple brands per account</li>
                  <li>✓ Everything in Pro, per brand</li>
                </ul>
                <a className="dash-btn" href="mailto:hello@cleraeo.com?subject=Studio%2FAgency%20plan">
                  Contact us
                </a>
              </div>
            </div>
          ) : null}

          <p className="dash-page-sub">
            No per-LLM add-ons — all 5 AI platforms are always included.
            {!data.configured ? " · Billing is not configured yet." : ""}
            {!data.isBillingAdmin ? " · Ask a workspace owner to manage billing." : ""}
          </p>
        </>
      ) : null}
    </div>
  );
}
