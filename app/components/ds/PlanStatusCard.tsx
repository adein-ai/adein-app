"use client";

// Free trial / plan status for a workspace without an active subscription. Replaces the old
// full-screen paywall overlay (G2): data stays readable on every page, paid actions stay gated on the
// server, and this card says what is free, when, and how to upgrade.
import type { FreeScanSummary } from "@/lib/billing/free-scans";
import { freeScanAllowance, freeScanStepLabel } from "@/lib/billing/free-scans-ui";
import { Icon } from "./Icon";

export interface PlanStatusAccess {
  accessState: string;
  source: string;
  trialEndsAt: string | null;
  freeScans?: FreeScanSummary | null;
}

function isTrial(access: PlanStatusAccess): boolean {
  return Boolean(access.freeScans?.eligible);
}

/** Full card at the top of each section. */
export function PlanStatusCard({
  access,
  busy,
  onUpgrade,
  onRunFreeScan,
}: {
  access: PlanStatusAccess;
  /** A scan is starting or running: the run button waits. */
  busy: boolean;
  onUpgrade: () => void;
  onRunFreeScan: () => void;
}) {
  const trial = isTrial(access);
  const summary = access.freeScans ?? null;
  const allowance = freeScanAllowance(summary);
  const canRun = trial && summary?.next != null && !busy;
  const pilotEnded = access.source === "manual" && access.trialEndsAt !== null;

  return (
    <section className="ds-card ds-plan" aria-label={trial ? "Free trial" : "Subscription"}>
      <div className="ds-plan__body">
        <div className="ds-plan__titles">
          <span className="ds-plan__eyebrow">{trial ? "Free trial" : pilotEnded ? "Pilot ended" : "Subscription inactive"}</span>
          <h2 className="ds-plan__title">
            {trial && summary ? `${summary.used} of ${summary.total} free scans used` : "Your data stays readable"}
          </h2>
          <p className="ds-plan__sub" title="Subscribing unlocks fresh checks, site audits, recommendations and briefs.">
            {allowance.text}
          </p>
        </div>

        {trial && summary ? (
          <ol className="ds-plan__steps" aria-label="Free scans">
            <li className={`ds-plan__step is-${summary.first.state}`}>
              <span className="ds-plan__dot" aria-hidden="true">
                {summary.first.state === "done" ? <Icon name="check" size={12} strokeWidth={2.25} /> : "1"}
              </span>
              <span className="ds-plan__step-text">
                <span className="ds-plan__step-name">First scan</span>
                <span className="ds-plan__step-state">{freeScanStepLabel(summary.first.state)}</span>
              </span>
            </li>
            <li className="ds-plan__rail" aria-hidden="true" />
            <li className={`ds-plan__step is-${summary.recheck.state}`}>
              <span className="ds-plan__dot" aria-hidden="true">
                {summary.recheck.state === "done" ? <Icon name="check" size={12} strokeWidth={2.25} /> : "2"}
              </span>
              <span className="ds-plan__step-text">
                <span className="ds-plan__step-name">Day-7 scan</span>
                <span className="ds-plan__step-state">
                  {freeScanStepLabel(summary.recheck.state, summary.recheck.availableAt)}
                </span>
              </span>
            </li>
          </ol>
        ) : null}

        <div className="ds-plan__actions">
          {canRun ? (
            <button type="button" className="ds-btn ds-btn--sm" onClick={onRunFreeScan}>
              <Icon name="refresh" size={15} />
              Run free scan
            </button>
          ) : null}
          <button type="button" className="ds-cta ds-plan__cta" onClick={onUpgrade} aria-label="View plans and subscribe">
            <Icon name="upgrade" size={15} />
            <span>View plans</span>
          </button>
        </div>
      </div>
    </section>
  );
}

/** Compact status at the sidebar foot, so the trial state is visible from every section. */
export function PlanStatusMini({
  access,
  collapsed,
  onUpgrade,
}: {
  access: PlanStatusAccess;
  collapsed: boolean;
  onUpgrade: () => void;
}) {
  const summary = access.freeScans ?? null;
  const trial = isTrial(access);
  const label = trial && summary ? `Free trial · ${summary.used}/${summary.total} scans` : "Subscription inactive";
  return (
    <button
      type="button"
      className="ds-nav-item ds-plan-mini"
      onClick={onUpgrade}
      title={collapsed ? label : freeScanAllowance(summary).text}
      aria-label={`${label}. View plans`}
    >
      <Icon name="upgrade" />
      <span className="ds-nav-item__label ds-plan-mini__text">
        <span className="ds-plan-mini__name">{trial ? "Free trial" : "Upgrade plan"}</span>
        {trial && summary ? (
          <span className="ds-plan-mini__meter" aria-hidden="true">
            {Array.from({ length: summary.total }, (_, i) => (
              <span key={i} className={`ds-plan-mini__pip${i < summary.used ? " is-used" : ""}`} />
            ))}
          </span>
        ) : null}
      </span>
    </button>
  );
}
