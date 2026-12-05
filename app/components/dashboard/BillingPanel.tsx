"use client";

import { apiFetch } from "@/lib/auth-client";
import { AUDIT_RUNS_PER_MONTH, BRIEFS_PER_MONTH, SCORECARD_WEEKLY_OPENS, V3_PLAN_LIMITS, cadenceCopy as cadenceCopyFor } from "@/lib/visibility/v3/plans";
import { useCallback, useEffect, useState } from "react";

/* Billing, redesigned per docs/Dashboard Redesign/CHANGES.md, Section — Settings, S.3 Billing.
   Screenshots approved as drawn 2026-09-22, no changes requested. The plan comparison table is
   always visible (the live page only showed it once unsubscribed, so a subscribed client could
   never compare Standard with Pro) and reads the real limits instead of the stale PLAN_CARDS
   feature-list copy (S.1.5, S.5.1). */

type Provider = "stripe" | "razorpay";

interface PaymentRow {
  provider: Provider;
  status: "succeeded" | "failed" | "pending" | "refunded";
  amountMinor: number | null;
  currency: string | null;
  plan: "standard" | "pro" | null;
  paidAt: string | null;
  createdAt: string;
  failureReason: string | null;
}

interface BillingPayload {
  configured: boolean;
  /** Absent on an older server: treat as Stripe only. */
  providers?: { stripe: boolean; razorpay: boolean };
  /** Null when the ledger can't be read (billing migration not applied yet). */
  payments?: PaymentRow[] | null;
  isBillingAdmin: boolean;
  access: {
    active: boolean;
    accessState: string;
    plan: "standard" | "pro";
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
    weekStart?: string;
    monthStart?: string;
  };
}

// Prices are not derived from a limits table (no per-workspace billing API); confirmed against
// the live PLAN_CARDS copy at code time (S.5.1) — check here first if they ever drift.
const PRICES: Record<"standard" | "pro", { usd: string; inr: string }> = {
  standard: { usd: "$29", inr: "≈₹2,400" },
  pro: { usd: "$59", inr: "≈₹4,900" },
};

const PROVIDER_LABEL: Record<Provider, string> = { stripe: "Card · Stripe", razorpay: "UPI & cards · Razorpay" };

/** Minor units → "₹2,400.00" / "$29.00"; "—" when the amount or currency is unknown (never 0). */
function money(amountMinor: number | null, currency: string | null): string {
  if (amountMinor === null || !currency) return "—";
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(amountMinor / 100);
  } catch {
    return `${(amountMinor / 100).toFixed(2)} ${currency}`;
  }
}

function shortDate(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  return new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function nextMonday(weekStartIso: string): string {
  const t = Date.parse(weekStartIso);
  if (!Number.isFinite(t)) return "";
  const d = new Date(t);
  d.setUTCDate(d.getUTCDate() + 7);
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

function nextMonthStart(monthStartIso: string): string {
  const t = Date.parse(monthStartIso);
  if (!Number.isFinite(t)) return "";
  const d = new Date(t);
  d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

function UsageMeter({
  label,
  used,
  limit,
  reset,
}: {
  label: string;
  used: number | null | undefined;
  limit: number;
  reset: string;
}) {
  const known = typeof used === "number" && Number.isFinite(used);
  const pct = known && limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  const full = known && used >= limit;
  return (
    <div className="st-meter">
      <div className="st-mhead">
        <span>{label}</span>
        <span className={`st-mnum${full ? " is-warn" : ""}`}>{known ? used : "—"} of {limit}</span>
      </div>
      <div className="st-mtrack"><i className={full ? "is-warn" : ""} style={{ width: `${pct}%` }} /></div>
      <p className="st-mreset">{known ? reset : "count unavailable"}</p>
    </div>
  );
}

export function BillingPanel() {
  const [data, setData] = useState<BillingPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [confirmTimedOut, setConfirmTimedOut] = useState(false);
  const [provider, setProvider] = useState<Provider | null>(null);

  const load = useCallback(async (sync = false) => {
    try {
      const res = await apiFetch(`/api/workspace/billing${sync ? "?sync=1" : ""}`);
      const json = await res.json().catch(() => ({}));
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
    const params = new URLSearchParams(window.location.search);
    if (params.get("checkout") === "success") {
      setConfirming(true);
      let attempts = 0;
      const timer = window.setInterval(async () => {
        attempts += 1;
        await load(attempts === 3);
        if (attempts >= 6) {
          window.clearInterval(timer);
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
        body: JSON.stringify({ plan, provider: chosenProvider }),
      });
      const json = await res.json().catch(() => ({}));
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
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Portal unavailable");
      window.location.href = json.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Portal unavailable");
      setBusy(null);
    }
  }

  async function cancelRazorpay() {
    if (!window.confirm("Cancel at the end of this billing period? Your access continues until then.")) return;
    setBusy("cancel");
    setError(null);
    try {
      const res = await apiFetch("/api/billing/cancel", { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Cancellation failed");
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cancellation failed");
    } finally {
      setBusy(null);
    }
  }

  // Which providers can take a payment right now; an older server reports Stripe only.
  const providers: Record<Provider, boolean> = data?.providers ?? { stripe: Boolean(data?.configured), razorpay: false };
  const available = (Object.keys(providers) as Provider[]).filter((key) => providers[key]);
  const chosenProvider: Provider = provider && providers[provider] ? provider : available[0] ?? "stripe";

  if (loading) {
    return (
      <section className="rd-s" aria-label="Current plan">
        <div className="rd-sh"><div><h2>Current plan</h2></div></div>
        <div className="rd-cd" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 10 }} aria-busy="true">
          <span className="rd-sk" style={{ width: "30%", height: 28 }} />
          <span className="rd-sk" style={{ width: "60%" }} />
        </div>
      </section>
    );
  }

  const access = data?.access;

  if (error && !data) {
    return (
      <>
        {confirming ? <p className="rd-note">Confirming your subscription…</p> : null}
        <section className="rd-s" aria-label="Current plan">
          <div className="rd-sh"><div><h2>Current plan</h2></div></div>
          <div className="rd-cd rd-err">
            <span>Billing couldn&apos;t load.</span>
            <button type="button" className="rd-btn" onClick={() => void load()}>Try again</button>
          </div>
        </section>
      </>
    );
  }

  if (!data || !access) return null;

  const planName = access.active ? (access.plan === "pro" ? "Pro" : "Standard") : "No plan";
  const dot = !access.active ? "n" : access.accessState === "active" ? "g" : access.accessState === "active_with_warning" ? "w" : "w";
  const line = !access.active
    ? "No active subscription, scans, audits, opportunities and briefs are locked."
    : access.accessState === "active_with_warning"
      ? `Payment failed · access ends ${access.graceEndsAt ? shortDate(access.graceEndsAt) : "soon"} unless it succeeds.`
      : access.cancelAtPeriodEnd && access.currentPeriodEnd
        ? `Cancels ${shortDate(access.currentPeriodEnd)} · access continues until then.`
        : access.source === "manual" && access.trialEndsAt
          ? `Pilot trial · ends ${shortDate(access.trialEndsAt)}.`
          : `Renews${access.currentPeriodEnd ? ` ${shortDate(access.currentPeriodEnd)}` : ""}.`;

  const rows: { label: string; cell: (p: "standard" | "pro") => string }[] = [
    { label: "Price", cell: (p) => `${PRICES[p].usd}/mo` },
    { label: "Tracked prompts", cell: (p) => String(V3_PLAN_LIMITS[p].prompts) },
    { label: "Refresh cadence", cell: (p) => cadenceCopyFor(p) },
    { label: "Markets", cell: (p) => String(V3_PLAN_LIMITS[p].markets) },
    { label: "Fresh checks", cell: (p) => `${V3_PLAN_LIMITS[p].onDemandRunsPerMonth}/month` },
    { label: "Scorecard opens", cell: (p) => `${SCORECARD_WEEKLY_OPENS[p]}/week` },
    { label: "Site audits", cell: (p) => `${AUDIT_RUNS_PER_MONTH[p]}/month` },
    { label: "Briefs", cell: (p) => `${BRIEFS_PER_MONTH[p]}/month` },
  ];
  const locked = !access.active;

  return (
    <>
      {confirming ? <p className="rd-note">Confirming your subscription…</p> : null}
      {confirmTimedOut ? (
        <p className="rd-note" role="status">
          Your payment went through but we haven&apos;t received confirmation yet. Refresh in a minute, if the plan still
          doesn&apos;t appear, contact support with your payment receipt, you have not been charged twice.
        </p>
      ) : null}
      {error ? <p className="st-msg is-err">{error}</p> : null}
      {!access.enforcementAvailable ? (
        <p className="st-msg is-err">Billing enforcement temporarily unavailable, subscription states cannot be verified right now.</p>
      ) : null}

      <section className="rd-s" aria-label="Current plan">
        <div className="rd-sh"><div><h2>Current plan</h2></div></div>
        <div className="rd-cd">
          <div className="st-plan">
            <div className="st-phead">
              <div>
                <div className="st-pname">{planName}</div>
                <div className="st-pstatus">
                  <i className={`rd-dot ${dot}`} aria-hidden="true" />
                  {access.accessState === "active" ? "Active" : access.accessState === "active_with_warning" ? "Payment issue, grace period" : access.accessState === "active_until_period_end" ? "Cancels at period end" : "No active subscription"}
                </div>
                <p className="st-pline">{line}</p>
              </div>
              {data.isBillingAdmin && access.source === "stripe" ? (
                <div className="st-pacts">
                  <button type="button" className="st-btn" onClick={() => void load(true)}>Sync billing</button>
                  <button type="button" className="st-btn-p" disabled={busy === "portal"} onClick={() => void openPortal()}>Manage in Stripe</button>
                </div>
              ) : data.isBillingAdmin && access.source === "razorpay" ? (
                <div className="st-pacts">
                  <button type="button" className="st-btn" onClick={() => void load(true)}>Sync billing</button>
                  {access.active && !access.cancelAtPeriodEnd ? (
                    <button type="button" className="st-btn" disabled={busy === "cancel"} onClick={() => void cancelRazorpay()}>
                      {busy === "cancel" ? "Cancelling…" : "Cancel subscription"}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
          {access.active ? (
            <div className="st-meters">
              <UsageMeter
                label="Tracked prompts"
                used={data.usage?.prompts}
                limit={data.capabilities.trackedPromptsLimit}
                reset="slots in use"
              />
              <UsageMeter
                label="Scorecard opens"
                used={data.usage?.weeklyOpens}
                limit={data.capabilities.weeklyScorecardOpens}
                reset={data.usage?.weekStart ? `this week · resets ${nextMonday(data.usage.weekStart)}` : "this week"}
              />
              <UsageMeter
                label="Site audits"
                used={data.usage?.audits}
                limit={data.capabilities.auditRunsLimit}
                reset={data.usage?.monthStart ? `this month · resets ${nextMonthStart(data.usage.monthStart)}` : "this month"}
              />
              <UsageMeter
                label="Briefs generated"
                used={data.usage?.briefs}
                limit={data.capabilities.briefGenerationsLimit}
                reset={data.usage?.monthStart ? `this month · resets ${nextMonthStart(data.usage.monthStart)}` : "this month"}
              />
            </div>
          ) : null}
        </div>
      </section>

      <section className="rd-s" aria-label="Plans">
        <div className="rd-sh"><div><h2>Plans</h2></div></div>
        <div className="rd-cd st-plantbl">
          <table>
            <thead>
              <tr>
                <th />
                <th className={access.active && access.plan === "standard" ? "st-yourplan" : undefined}>
                  Standard{access.active && access.plan === "standard" ? <span className="st-tag">your plan</span> : null}
                </th>
                <th className={access.active && access.plan === "pro" ? "st-yourplan" : undefined}>
                  Pro{access.active && access.plan === "pro" ? <span className="st-tag">your plan</span> : null}
                </th>
                <th>Studio &amp; Agency</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label}>
                  <td>{row.label}</td>
                  <td className={access.active && access.plan === "standard" ? "st-yourplan" : undefined}>{row.cell("standard")}</td>
                  <td className={access.active && access.plan === "pro" ? "st-yourplan" : undefined}>{row.cell("pro")}</td>
                  <td>Contact us</td>
                </tr>
              ))}
              {locked && available.length > 1 ? (
                <tr>
                  <td>Pay with</td>
                  <td colSpan={3}>
                    <div className="st-seg" style={{ marginTop: 0 }} role="group" aria-label="Payment method">
                      {available.map((key) => (
                        <button
                          key={key}
                          type="button"
                          aria-pressed={chosenProvider === key}
                          onClick={() => setProvider(key)}
                        >
                          {PROVIDER_LABEL[key]}
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              ) : null}
              {locked ? (
                <tr>
                  <td />
                  <td>
                    <button type="button" className="st-btn-p" disabled={busy !== null || !providers[chosenProvider] || !data.isBillingAdmin} onClick={() => void startCheckout("standard")}>
                      {busy === "standard" ? "Opening…" : "Subscribe"}
                    </button>
                  </td>
                  <td>
                    <button type="button" className="st-btn-p" disabled={busy !== null || !providers[chosenProvider] || !data.isBillingAdmin} onClick={() => void startCheckout("pro")}>
                      {busy === "pro" ? "Opening…" : "Subscribe"}
                    </button>
                  </td>
                  <td>
                    <a className="st-btn" href="mailto:hello@adein.ai?subject=Studio%2FAgency%20plan">Contact us</a>
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <p className="rd-note">
          Prices in India billing are approximate, converted at checkout.
          {!data.configured ? " Plan changes open once billing is configured." : ""}
          {!data.isBillingAdmin ? " Ask a workspace owner to manage billing." : ""}
          {locked && chosenProvider === "razorpay" && providers.razorpay
            ? " After paying on Razorpay, come back here; your plan activates once Razorpay confirms."
            : ""}
        </p>
      </section>

      <section className="rd-s" aria-label="Payments">
        <div className="rd-sh"><div><h2>Payments</h2></div></div>
        <div className="rd-cd st-plantbl">
          {data.payments === null || data.payments === undefined ? (
            <p className="rd-note" style={{ padding: 16 }}>Payment history unavailable.</p>
          ) : data.payments.length === 0 ? (
            <p className="rd-note" style={{ padding: 16 }}>No payments yet.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Plan</th>
                  <th>Method</th>
                  <th>Status</th>
                  <th style={{ textAlign: "right" }}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {data.payments.map((payment, index) => (
                  <tr key={`${payment.createdAt}-${index}`}>
                    <td>{shortDate(payment.paidAt ?? payment.createdAt) || "—"}</td>
                    <td>{payment.plan === "pro" ? "Pro" : payment.plan === "standard" ? "Standard" : "—"}</td>
                    <td>{payment.provider === "razorpay" ? "Razorpay" : "Stripe"}</td>
                    <td title={payment.failureReason ?? undefined}>
                      {payment.status === "succeeded" ? "Paid" : payment.status === "failed" ? "Failed" : payment.status === "refunded" ? "Refunded" : "Pending"}
                    </td>
                    <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{money(payment.amountMinor, payment.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </>
  );
}
