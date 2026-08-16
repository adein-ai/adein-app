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
  usage?: {
    prompts: number | null;
    weeklyOpens: number | null;
    audits: number | null;
    briefs: number | null;
  };
}

/* Usage meters read from the same tables that enforce the quota, so the bar
   can't disagree with what the app allows. Unknown counts render "—". */
function UsageMeter({
  label,
  used,
  limit,
  period,
}: {
  label: string;
  used: number | null | undefined;
  limit: number;
  period: string;
}) {
  const known = typeof used === "number" && Number.isFinite(used);
  const pct = known && limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  const full = known && used >= limit;
  return (
    <div className="bl-meter">
      <div className="bl-meter-head">
        <span className="bl-meter-label">{label}</span>
        <span className={`bl-meter-num${full ? " is-full" : ""}`}>
          {known ? used : "—"}
          <span>/{limit}</span>
        </span>
      </div>
      <div className="bl-meter-track">
        <i
          style={{
            width: `${pct}%`,
            background: full
              ? "linear-gradient(90deg, var(--warn), var(--neg))"
              : "linear-gradient(90deg, var(--accent-deep), var(--accent))",
          }}
        />
      </div>
      <span className="bl-meter-period">
        {known ? period : "count unavailable"}
      </span>
    </div>
  );
}

/* Engine bullets name the engines ClerAEO actually queries. Both plans get
   every engine we run, the price is per workspace rather than per engine, but
   the copy must never bill for engines that are not wired yet. */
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
      "ChatGPT & Claude scans, no per-engine add-ons",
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
      "ChatGPT & Claude scans, no per-engine add-ons",
      "Recommendation engine",
    ],
  },
] as const;

function StateBadge({ state }: { state: string }) {
  const label: Record<string, string> = {
    active: "Active",
    active_with_warning: "Payment issue, grace period",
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
  const [confirmTimedOut, setConfirmTimedOut] = useState(false);

  const load = useCallback(async (sync = false) => {
    try {
      const res = await apiFetch(`/api/workspace/billing${sync ? "?sync=1" : ""}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Billing unavailable");
      setData(json as BillingPayload);
      setError(null);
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
        if (attempts >= 6) {
          window.clearInterval(timer);
          // Never spin forever: say what to do instead.
          setConfirming(false);
          setConfirmTimedOut(true);
        }
      }, 3000);
      return () => window.clearInterval(timer);
    }
    if (params.get("portal") === "return") {
      void load(true);
    }
  }, [load]);

  useEffect(() => {
    if (confirming && data?.access.active) setConfirming(false);
    if (confirmTimedOut && data?.access.active) setConfirmTimedOut(false);
  }, [confirming, confirmTimedOut, data]);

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
        <p className="dash-insight" role="status">
          Confirming your subscription…
        </p>
      ) : null}
      {confirmTimedOut ? (
        <p className="dash-prompts-error" role="status">
          Your payment went through but we haven&apos;t received confirmation
          yet. Refresh in a minute, if the plan still doesn&apos;t appear,
          contact support with your payment receipt and we&apos;ll activate it
          manually. You have not been charged twice.
        </p>
      ) : null}
      {data && !data.access.enforcementAvailable ? (
        <p className="dash-prompts-error">
          Billing enforcement temporarily unavailable, subscription states
          cannot be verified right now.
        </p>
      ) : null}

      {data && access ? (
        <>
          {(() => {
            // Verdict: the one thing the founder needs to know about billing.
            const planName = access.active
              ? access.plan === "pro"
                ? "Pro"
                : "Standard"
              : "No plan";
            const line =
              !access.active
                ? "No active subscription, scans, audits, opportunities and briefs are locked."
                : access.accessState === "active_with_warning"
                  ? `Payment failed, access ends ${access.graceEndsAt ? new Date(access.graceEndsAt).toLocaleDateString() : "soon"} unless it succeeds.`
                  : access.cancelAtPeriodEnd && access.currentPeriodEnd
                    ? `Cancels ${new Date(access.currentPeriodEnd).toLocaleDateString()}, access continues until then.`
                    : access.source === "manual" && access.trialEndsAt
                      ? `Pilot trial, ends ${new Date(access.trialEndsAt).toLocaleDateString()}.`
                      : `Everything is active${access.currentPeriodEnd ? ` · renews ${new Date(access.currentPeriodEnd).toLocaleDateString()}` : ""}.`;
            const good = access.active && access.accessState === "active";
            return (
              <div className="cb-verdict">
                <div className="cb-verdict-main">
                  <span
                    className="cb-verdict-rank"
                    style={{
                      fontSize: 26,
                      color: good ? "var(--pos)" : "var(--warn)",
                    }}
                  >
                    {planName}
                  </span>
                  <span className="cb-verdict-copy">{line}</span>
                </div>
              </div>
            );
          })()}

          <div className="dash-card">
            <div className="dash-card-header has-action">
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
                    ? `Pilot trial, ends ${new Date(access.trialEndsAt).toLocaleDateString()}`
                    : access.cancelAtPeriodEnd && access.currentPeriodEnd
                      ? `Cancels on ${new Date(access.currentPeriodEnd).toLocaleDateString()}, access continues until then`
                      : access.accessState === "active_with_warning" && access.graceEndsAt
                        ? `Payment failed, access ends ${new Date(access.graceEndsAt).toLocaleDateString()} unless payment succeeds`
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
              <div className="bl-meters">
                <UsageMeter
                  label="Tracked prompts"
                  used={data.usage?.prompts}
                  limit={data.capabilities.trackedPromptsLimit}
                  period="slots in use"
                />
                <UsageMeter
                  label="Scorecard opens"
                  used={data.usage?.weeklyOpens}
                  limit={data.capabilities.weeklyScorecardOpens}
                  period="this week · resets Monday"
                />
                <UsageMeter
                  label="Site audits"
                  used={data.usage?.audits}
                  limit={data.capabilities.auditRunsLimit}
                  period="this month"
                />
                <UsageMeter
                  label="Briefs generated"
                  used={data.usage?.briefs}
                  limit={data.capabilities.briefGenerationsLimit}
                  period="this month"
                />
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

          {/* Sits next to a checkout button: it states what the money buys
              today, not what the roadmap hopes for. ClerAEO queries ChatGPT
              and Claude, Perplexity / Google AI Overview / Copilot are not
              wired, so no plan can include them. */}
          <p className="dash-page-sub">
            Pricing is per workspace, not per engine. Every plan scans the
            engines ClerAEO queries today: ChatGPT and Claude. Perplexity,
            Google AI Overview and Copilot are on the roadmap, not live yet,
            and are not sold as add-ons.
            {!data.configured ? " · Billing is not configured yet." : ""}
            {!data.isBillingAdmin ? " · Ask a workspace owner to manage billing." : ""}
          </p>
        </>
      ) : null}
    </div>
  );
}
