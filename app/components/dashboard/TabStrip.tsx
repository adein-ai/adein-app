"use client";

import type { NavItem } from "@/lib/dashboard-ui";

interface TabStripProps {
  tabs: readonly NavItem[];
  active: string;
  onChange: (id: string) => void;
}

/** Settings' in-page tab strip — the only hub that still has one (every other
 *  hub is one sidebar row per page, per lib/dashboard-ui.ts SIDEBAR_SECTIONS).
 *  Renders the design system's segmented control (.st-seg). */
export function TabStrip({ tabs, active, onChange }: TabStripProps) {
  return (
    <div className="st-seg" role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={active === tab.id}
          aria-pressed={active === tab.id}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
