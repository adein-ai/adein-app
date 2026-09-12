"use client";

import { OrbitMark } from "@/app/components/OrbitMark";
import {
  SIDEBAR_SECTIONS,
  SIDEBAR_SETTINGS_ITEM,
  type SidebarItem,
} from "@/lib/dashboard-ui";
import Link from "next/link";

interface SidebarProps {
  activeNav: string;
  activeTab?: string;
  onNavChange: (id: string) => void;
  onOpenTab?: (hubId: string, tabId: string) => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  /** When set, the logo returns to the orbit launch screen. */
  onBackToOrbit?: () => void;
  /** Brand shown in the card under the logo; empty hides the card. */
  brandName?: string;
  /** Signed-in user's email; empty hides the user row (no invented names). */
  userEmail?: string;
  plan?: string;
  onUpgrade?: () => void;
}

/** A tab row is active on its exact hub + tab; a hub row on any tab of its hub. */
function isItemActive(item: SidebarItem, activeNav: string, activeTab?: string): boolean {
  if (activeNav !== item.hub) return false;
  return item.tab ? activeTab === item.tab : true;
}

export function Sidebar({
  activeNav,
  activeTab,
  onNavChange,
  onOpenTab,
  collapsed,
  onToggleCollapse,
  onBackToOrbit,
  brandName,
  userEmail,
  plan,
  onUpgrade,
}: SidebarProps) {
  const brand = brandName?.trim() ?? "";
  const userName = userEmail?.split("@")[0]?.trim() ?? "";
  const planLabel = plan ? `${plan.charAt(0).toUpperCase()}${plan.slice(1)} plan` : null;

  const renderItem = (item: SidebarItem) => {
    const active = isItemActive(item, activeNav, activeTab);
    const tab = item.tab;
    return (
      <button
        key={`${item.hub}:${tab ?? ""}`}
        type="button"
        className={`dash-nav-item${active ? " active" : ""}`}
        onClick={() => (tab && onOpenTab ? onOpenTab(item.hub, tab) : onNavChange(item.hub))}
        aria-current={active ? "page" : undefined}
      >
        <i className={`ti ${item.icon}`} aria-hidden="true" />
        <span className="dash-nav-text">{item.label}</span>
      </button>
    );
  };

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

      {brand ? (
        <div className="dash-side-brand" title={brand}>
          <span className="dash-side-brand-avatar" aria-hidden="true">
            {brand.charAt(0).toUpperCase()}
          </span>
          <span className="dash-side-brand-name">{brand}</span>
        </div>
      ) : null}

      <nav className="dash-nav" aria-label="Main navigation">
        {SIDEBAR_SECTIONS.map((section) => (
          <div
            key={section.id}
            className="dash-nav-section"
            role={section.label ? "group" : undefined}
            aria-labelledby={section.label ? `dash-nav-label-${section.id}` : undefined}
          >
            {section.label ? (
              <div id={`dash-nav-label-${section.id}`} className="dash-nav-label">
                {section.label}
              </div>
            ) : null}
            {section.items.map(renderItem)}
          </div>
        ))}
      </nav>

      <div className="dash-side-foot">
        {renderItem(SIDEBAR_SETTINGS_ITEM)}
        {onUpgrade && plan !== "pro" ? (
          <button type="button" className="dash-side-upgrade" onClick={onUpgrade}>
            <i className="ti ti-sparkles" aria-hidden="true" />
            Upgrade
          </button>
        ) : null}
        {userName ? (
          <div className="dash-side-user" title={userEmail}>
            <span className="dash-side-user-avatar" aria-hidden="true">
              {userName.slice(0, 2).toUpperCase()}
            </span>
            <span className="dash-side-user-meta">
              <span className="dash-side-user-name">{userName}</span>
              {planLabel ? <span className="dash-side-user-plan">{planLabel}</span> : null}
            </span>
          </div>
        ) : null}
      </div>
    </aside>
  );
}
