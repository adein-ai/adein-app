"use client";

import type { NavItem } from "@/lib/dashboard-ui";

interface TabStripProps {
  tabs: readonly NavItem[];
  active: string;
  onChange: (id: string) => void;
  size?: "hub" | "sub";
}

/** In-page tab strip. Reuses the dash-btn / dash-btn-primary active convention. */
export function TabStrip({ tabs, active, onChange, size = "hub" }: TabStripProps) {
  return (
    <div className={`dash-tabstrip${size === "sub" ? " dash-tabstrip-sub" : ""}`}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          className={`dash-tab${active === tab.id ? " active" : ""}`}
          onClick={() => onChange(tab.id)}
          aria-current={active === tab.id ? "page" : undefined}
        >
          <i className={`ti ${tab.icon}`} aria-hidden="true" />
          {tab.label}
        </button>
      ))}
    </div>
  );
}
