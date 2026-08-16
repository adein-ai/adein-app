"use client";

import { OrbitMark } from "@/app/components/OrbitMark";
import { HUB_TABS, NAV_ITEMS } from "@/lib/dashboard-ui";
import Link from "next/link";

interface SidebarProps {
  activeNav: string;
  activeTab?: string;
  onNavChange: (id: string) => void;
  onOpenTab?: (hubId: string, tabId: string) => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onBackToOrbit?: () => void;
  /** Plan block (Turn 8b), omitted values hide the block/meter. */
  plan?: string;
  promptsUsed?: number | null;
  promptsQuota?: number | null;
  onUpgrade?: () => void;
}

export function Sidebar({
  activeNav,
  activeTab,
  onNavChange,
  onOpenTab,
  collapsed,
  onToggleCollapse,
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
    <aside className="dash-side" aria-hidden={collapsed || undefined}>
      <div className="dash-side-head">
        {/* The orbital mark, same logo as the site nav and the launch stage.
            Static here: the spin is what tells the user we're working. */}
        {onBackToOrbit ? (
          <button type="button" className="dash-brand dash-brand-btn" onClick={onBackToOrbit}>
            <OrbitMark size={24} spin={false} />
            <span className="dash-logo-text">Cler<span className="dash-logo-accent">AEO</span></span>
          </button>
        ) : (
          <Link href="/" className="dash-brand">
            <OrbitMark size={24} spin={false} />
            <span className="dash-logo-text">Cler<span className="dash-logo-accent">AEO</span></span>
          </Link>
        )}
        {onToggleCollapse ? (
          <button
            type="button"
            className="dash-side-collapse"
            onClick={onToggleCollapse}
            aria-label="Hide sidebar"
            title="Hide sidebar"
          >
            <i className="ti ti-layout-sidebar-left-collapse" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <nav className="dash-nav" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const subs = HUB_TABS[item.id];
          const isActive = activeNav === item.id;
          if (item.soon) {
            return (
              <div key={item.id} className="dash-nav-item soon" aria-disabled="true">
                <i className={`ti ${item.icon}`} aria-hidden="true" />
                {item.label}
                <span className="dash-nav-soon">Soon</span>
              </div>
            );
          }
          return (
            <div key={item.id} className="dash-nav-group">
              <button
                type="button"
                className={`dash-nav-item${isActive ? " active" : ""}`}
                onClick={() => onNavChange(item.id)}
                aria-current={isActive ? "page" : undefined}
              >
                <i className={`ti ${item.icon}`} aria-hidden="true" />
                {item.label}
              </button>
              {subs ? (
                <div className="dash-nav-subs">
                  {subs.map((sub) => {
                    const subActive = isActive && activeTab === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        className={`dash-nav-sub${subActive ? " active" : ""}`}
                        onClick={() =>
                          onOpenTab ? onOpenTab(item.id, sub.id) : onNavChange(item.id)
                        }
                        aria-current={subActive ? "page" : undefined}
                      >
                        <span className="dash-nav-sub-plus" aria-hidden>
                          +
                        </span>
                        {sub.label}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}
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
