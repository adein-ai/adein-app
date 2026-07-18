export const LAUNCH_SECTION_TO_NAV: Record<string, string> = {
  Overview: "overview",
  Agent: "agent",
  Tasks: "tasks",
  Visibility: "visibility",
  "AI Insights": "insights",
  Competitors: "competitors",
  Mentions: "mentions",
  Sources: "sources",
  Traffic: "traffic",
  "Your Prompts": "your-prompts",
  "Prompt Research": "prompt-research",
  Opportunities: "opportunities",
  Articles: "articles",
  "Site Health": "site-health",
  Issues: "issues",
  Billing: "billing",
};

const NAV_IDS = new Set(Object.values(LAUNCH_SECTION_TO_NAV));

export function launchSectionToNavId(section: string): string {
  return LAUNCH_SECTION_TO_NAV[section] ?? "visibility";
}

export function isDashboardNavId(value: string | null | undefined): value is string {
  return Boolean(value && NAV_IDS.has(value));
}

export function greetingName(brandName: string): string {
  const trimmed = brandName.trim();
  if (!trimmed) return "there";
  return trimmed.split(/\s+/)[0] ?? trimmed;
}
