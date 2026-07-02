"use client";

import { NAV_SECTIONS } from "@/lib/dashboard-ui";
import Link from "next/link";

interface SidebarProps {
  activeNav: string;
  onNavChange: (id: string) => void;
  onBackToOrbit?: () => void;
}

export function Sidebar({ activeNav, onNavChange, onBackToOrbit }: SidebarProps) {
  return (
    <aside className="dash-side">
      {onBackToOrbit ? (
        <button type="button" className="dash-brand dash-brand-btn" onClick={onBackToOrbit}>
          <div className="dash-logo-mark" aria-hidden>
            C
          </div>
          <span className="dash-logo-text">
            Cler<span className="dash-logo-accent">aEO</span>
          </span>
        </button>
      ) : (
        <Link href="/" className="dash-brand">
          <div className="dash-logo-mark" aria-hidden>
            C
          </div>
          <span className="dash-logo-text">
            Cler<span className="dash-logo-accent">aEO</span>
          </span>
        </Link>
      )}

      <nav className="dash-nav" aria-label="Main navigation">
        {NAV_SECTIONS.map((section) => (
          <div key={section.label ?? "core"} className="dash-nav-section">
            {section.label ? (
              <div className="dash-nav-label">{section.label}</div>
            ) : null}
            {section.items.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`dash-nav-item${activeNav === item.id ? " active" : ""}`}
                onClick={() => onNavChange(item.id)}
                aria-current={activeNav === item.id ? "page" : undefined}
              >
                {item.label}
              </button>
            ))}
          </div>
        ))}
      </nav>

      {onBackToOrbit ? (
        <button type="button" className="dash-back-orbit" onClick={onBackToOrbit}>
          <i className="ti ti-atom-2" aria-hidden="true" />
          Back to orbit
        </button>
      ) : null}
    </aside>
  );
}

