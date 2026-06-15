"use client";

import { NAV_SECTIONS } from "@/lib/mock-dashboard";
import Link from "next/link";

interface SidebarProps {
  activeNav: string;
  onNavChange: (id: string) => void;
}

export function Sidebar({ activeNav, onNavChange }: SidebarProps) {
  return (
    <aside className="dash-side">
      <Link href="/" className="dash-brand">
        <div className="dash-logo-mark" aria-hidden>
          C
        </div>
        <span className="dash-logo-text">
          Cler<span className="dash-logo-accent">aEO</span>
        </span>
      </Link>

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
    </aside>
  );
}
