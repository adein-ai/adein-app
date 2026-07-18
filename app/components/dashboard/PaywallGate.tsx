"use client";

interface PaywallGateProps {
  accessState: string;
  trialEndsAt: string | null;
  graceEndsAt: string | null;
  onOpenBilling: () => void;
}

export function PaywallGate({
  accessState,
  trialEndsAt,
  graceEndsAt,
  onOpenBilling,
}: PaywallGateProps) {
  if (accessState === "active") return null;

  // Non-blocking banners for warning states; full gate only when locked.
  if (accessState === "active_with_warning") {
    return (
      <div className="dash-paywall-banner warn">
        Payment issue — your access continues until{" "}
        {graceEndsAt ? new Date(graceEndsAt).toLocaleDateString() : "the grace period ends"}.{" "}
        <button type="button" className="dash-btn" onClick={onOpenBilling}>
          Fix payment
        </button>
      </div>
    );
  }
  if (accessState === "active_until_period_end") {
    return (
      <div className="dash-paywall-banner">
        Your subscription is set to cancel — access continues until the period
        ends.{" "}
        <button type="button" className="dash-btn" onClick={onOpenBilling}>
          Reactivate
        </button>
      </div>
    );
  }

  return (
    <div className="dash-paywall">
      <div className="dash-paywall-card">
        <h2>Subscribe to activate your workspace</h2>
        <p>
          Your setup is saved. A subscription unlocks daily AI visibility
          scans, site audits, opportunities and briefs. Your data and history
          stay readable either way.
        </p>
        {trialEndsAt && new Date(trialEndsAt) < new Date() ? (
          <p className="dash-page-sub">Your pilot trial has ended.</p>
        ) : null}
        <button
          type="button"
          className="dash-btn dash-btn-primary"
          onClick={onOpenBilling}
        >
          View plans — from $29/month (≈₹2,400)
        </button>
      </div>
    </div>
  );
}
