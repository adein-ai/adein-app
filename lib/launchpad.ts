import { HUB_TABS, TOP_NAV_IDS } from "@/lib/dashboard-ui";

// Orbit launch-screen node label → top-level nav id. The orbit shows 3 categories, one per
// concentric ring, named like the sidebar groups ("Monitoring" opens the insights hub).
export const LAUNCH_SECTION_TO_NAV: Record<string, string> = {
  Overview: "overview",
  Monitoring: "insights",
  Actions: "actions",
};

const TOP_IDS = new Set<string>(TOP_NAV_IDS);
const ALL_TAB_IDS = new Set<string>(
  Object.values(HUB_TABS).flatMap((tabs) => tabs.map((t) => t.id))
);

export function launchSectionToNavId(section: string): string {
  return LAUNCH_SECTION_TO_NAV[section] ?? "overview";
}

/** A valid top-level destination (the 5 sidebar items). */
export function isDashboardNavId(value: string | null | undefined): value is string {
  return Boolean(value && TOP_IDS.has(value));
}

/** A valid tab id inside any hub (used to validate the ?tab= param loosely). */
export function isKnownTabId(value: string | null | undefined): value is string {
  return Boolean(value && ALL_TAB_IDS.has(value));
}

export function greetingName(brandName: string): string {
  const trimmed = brandName.trim();
  if (!trimmed) return "there";
  return trimmed.split(/\s+/)[0] ?? trimmed;
}
