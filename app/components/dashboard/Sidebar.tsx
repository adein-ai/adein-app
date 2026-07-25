"use client";

import { NAV_ITEMS } from "@/lib/dashboard-ui";
import Link from "next/link";

interface SidebarProps {
  activeNav: string;
  onNavChange: (id: string) => void;
  onBackToOrbit?: () => void;
  /** Plan block (Turn 8b) — omitted values hide the block/meter. */
  plan?: string;
  promptsUsed?: number | null;
  promptsQuota?: number | null;
  onUpgrade?: () => void;
}

export function Sidebar({
  activeNav,
  onNavChange,
  onBackToOrbit,
  plan,
  promptsUsed,
  promptsQuota,
  onUpgrade,
}: SidebarProps) {
  const planLabel = plan
    ? `${plan.charAt(0).toUpperCase()}${plan.slice(1)} Plan`
    : null;
  const showQuota =
    typeof promptsUsed === "number" &&
    typeof promptsQuota === "number" &&
    promptsQuota > 0;

  return (
    <aside className="dash-side">
      {onBackToOrbit ? (
        <button type="button" className="dash-brand dash-brand-btn" onClick={onBackToOrbit}>
          <div className="dash-logo-mark" aria-hidden>C</div>
          <span className="dash-logo-text">Cler<span className="dash-logo-accent">aEO</span></span>
        </button>
      ) : (
        <Link href="/" className="dash-brand">
          <div className="dash-logo-mark" aria-hidden>C</div>
          <span className="dash-logo-text">Cler<span className="dash-logo-accent">aEO</span></span>
        </Link>
      )}

      <nav className="dash-nav" aria-label="Main navigation">
        {NAV_ITEMS.map((item) =>
          item.soon ? (
            <div key={item.id} className="dash-nav-item soon" aria-disabled="true">
              <i className={`ti ${item.icon}`} aria-hidden="true" />
              {item.label}
              <span className="dash-nav-soon">Soon</span>
            </div>
          ) : (
            <button
              key={item.id}
              type="button"
              className={`dash-nav-item${activeNav === item.id ? " active" : ""}`}
              onClick={() => onNavChange(item.id)}
              aria-current={activeNav === item.id ? "page" : undefined}
            >
              <i className={`ti ${item.icon}`} aria-hidden="true" />
              {item.label}
            </button>
          )
        )}
      </nav>

      {onBackToOrbit ? (
        <button type="button" className="dash-back-orbit" onClick={onBackToOrbit}>
          <i className="ti ti-atom-2" aria-hidden="true" />
          Back to orbit
        </button>
      ) : null}

      {planLabel ? (
        <div className="ov8-plan">
          <div>
            <div className="ov8-plan-label">Your plan</div>
            <div className="ov8-plan-name">{planLabel}</div>
          </div>
          {onUpgrade && plan !== "pro" ? (
            <button type="button" className="ov8-plan-upgrade" onClick={onUpgrade}>
              Upgrade plan
            </button>
          ) : null}
          {showQuota ? (
            <div>
              <div className="ov8-plan-quota-row">
                <span>Prompts</span>
                <span className="ov8-plan-quota-num">
                  {promptsUsed}/{promptsQuota}
                </span>
              </div>
              <div className="ov8-plan-track">
                <div
                  className="ov8-plan-fill"
                  style={{
                    width: `${Math.min(100, Math.round((promptsUsed! / promptsQuota!) * 100))}%`,
                  }}
                />
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </aside>
  );
}
