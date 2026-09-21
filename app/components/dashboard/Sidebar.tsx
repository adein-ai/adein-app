"use client";

import { OrbitMark } from "@/app/components/OrbitMark";
import { BrandSwitcher } from "@/app/components/dashboard/BrandSwitcher";
import {
  SIDEBAR_SECTIONS,
  SIDEBAR_SETTINGS_ITEM,
  type SidebarItem,
} from "@/lib/dashboard-ui";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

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
  onLogout?: () => void;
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
  onLogout,
}: SidebarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const brand = brandName?.trim() ?? "";
  const emailName = userEmail?.split("@")[0]?.trim() ?? "";
  // The signed-in row is named for the brand, not the email. The email stays as a quiet subtitle in the menu.
  const userName = brand || emailName;
  const planLabel = plan ? `${plan.charAt(0).toUpperCase()}${plan.slice(1)} plan` : null;

  const renderItem = (item: SidebarItem) => {
    const active = isItemActive(item, activeNav, activeTab);
    const tab = item.tab;
    return (
      <button
        key={`${item.hub}:${tab ?? ""}`}
        type="button"
        className={`dash-nav-item${active ? " active" : ""}${item.hub === "overview" ? "" : " dash-nav-item-plain"}`}
        onClick={() => (tab && onOpenTab ? onOpenTab(item.hub, tab) : onNavChange(item.hub))}
        aria-current={active ? "page" : undefined}
      >
        {/* Only Overview keeps its icon; every other row is text-only, aligned to the same text column. */}
        {item.hub === "overview" ? <i className={`ti ${item.icon}`} aria-hidden="true" /> : null}
        <span className="dash-nav-text">{item.label}</span>
      </button>
    );
  };

  return (
    <aside className="dash-side" aria-hidden={collapsed || undefined}>
      <div className="dash-side-head">
        {/* The orbital mark, same logo as the site nav and the launch stage, turning at the
            site's calm 9s nav pace (founder call 2026-09-12). */}
        {onBackToOrbit ? (
          <button type="button" className="dash-brand dash-brand-btn" onClick={onBackToOrbit}>
            <OrbitMark size={24} />
            <span className="dash-logo-text">Cler<span className="dash-logo-accent">AEO</span></span>
          </button>
        ) : (
          <Link href="/" className="dash-brand">
            <OrbitMark size={24} />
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
        <div className="dash-side-switch">
          <BrandSwitcher brandName={brand} plan={plan ?? "standard"} />
        </div>
      ) : null}

      <nav className="dash-nav" aria-label="Main navigation">
        <div className="dash-nav-section">
          {[...SIDEBAR_SECTIONS.flatMap((section) => section.items), SIDEBAR_SETTINGS_ITEM].map(renderItem)}
        </div>
      </nav>

      <div className="dash-side-foot">
        {onUpgrade && plan !== "pro" ? (
          <button type="button" className="dash-side-upgrade" onClick={onUpgrade}>
            <i className="ti ti-sparkles" aria-hidden="true" />
            Upgrade
          </button>
        ) : null}
        {userName ? (
          <div className="dash-usermenu-wrap" ref={menuRef}>
            {menuOpen ? (
              <div className="dash-usermenu" role="menu">
                <div className="dash-usermenu-head">
                  <span className="dash-usermenu-name">{userName}</span>
                  <span className="dash-usermenu-email">{userEmail}</span>
                  {planLabel ? <span className="dash-usermenu-plan">{planLabel}</span> : null}
                </div>
                <button
                  type="button"
                  role="menuitem"
                  className="dash-usermenu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    onNavChange("profile");
                  }}
                >
                  My profile
                </button>
                {onLogout ? (
                  <button
                    type="button"
                    role="menuitem"
                    className="dash-usermenu-item"
                    onClick={() => {
                      setMenuOpen(false);
                      onLogout();
                    }}
                  >
                    Log out
                  </button>
                ) : null}
              </div>
            ) : null}
            <button
              type="button"
              className="dash-side-user"
              title={userEmail || undefined}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
            >
              <span className="dash-side-user-avatar" aria-hidden="true">
                {userName
                  .split(/\s+/)
                  .filter((w) => /[\p{L}\p{N}]/u.test(w))
                  .slice(0, 2)
                  .map((w) => (w.match(/[\p{L}\p{N}]/u)?.[0] ?? "").toUpperCase())
                  .join("")}
              </span>
              <span className="dash-side-user-meta">
                <span className="dash-side-user-name">{userName}</span>
                {planLabel ? <span className="dash-side-user-plan">{planLabel}</span> : null}
              </span>
            </button>
          </div>
        ) : null}
      </div>
    </aside>
  );
}
