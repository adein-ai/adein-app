import type { SalesChannel } from "@/lib/sales-channels";

export const ONBOARDING_PROMPT_QUOTA = 25;

export const STORAGE_KEY = "adein.onboarding.v1";

// Every goal here must land on a page that already works: the goal is what
// picks the dashboard's first screen, so a goal without a real destination
// turns minute three into a dead end. "AI Crawler Readiness" is absent: it was
// left out while audits required domain verification (no longer the case since
// 2026-10-08); adding it back is a product decision.
export const GOAL_OPTIONS = [
  "Brand Awareness",
  "More Sales",
  "Reputation Monitoring",
  "Competitor Tracking",
  "SEO/Content Strategy",
  "Buyer Questions",
  "Citation Building",
] as const;

export type OnboardingGoal = (typeof GOAL_OPTIONS)[number];

// Primary market, asked in minute one, deliberately. Competitors that skip
// this (ClayHog stores no market at all) default every query to the US and
// mis-detect the competitive set for non-US brands. See the 2026-08-09
// ClayHog teardown, §4.2 "Market-awareness".
export const MARKET_OPTIONS = [
  "India",
  "United States",
  "United Kingdom",
  "Europe",
  "Canada",
  "Australia",
  "Middle East",
  "Southeast Asia",
  "Global",
] as const;

export type OnboardingMarket = (typeof MARKET_OPTIONS)[number];

export interface WizardProfile {
  description: string;
  industry: string;
  aliases: string[];
  domainVariations: string[];
  includeSubdomains: boolean;
  sourcedFrom: "homepage" | "llm_only";
  confidence: number;
}

export interface WizardCompetitor {
  name: string;
  domain: string;
  reason?: string;
  confidence?: number;
  source: "ai" | "manual";
}

export interface WizardPrompt {
  text: string;
  selected: boolean;
}

export interface WizardTopic {
  topic: string;
  prompts: WizardPrompt[];
}

export interface WizardState {
  step: 1 | 2 | 3;
  brandName: string;
  websiteUrl: string;
  goals: OnboardingGoal[];
  market: OnboardingMarket | null;
  profile: WizardProfile | null;
  competitors: WizardCompetitor[];
  dismissedCompetitors: string[];
  competitorsLoaded: boolean;
  topics: WizardTopic[] | null;
  salesChannels: SalesChannel[];
}

export const INITIAL_WIZARD_STATE: WizardState = {
  step: 1,
  brandName: "",
  websiteUrl: "",
  goals: [],
  market: null,
  profile: null,
  competitors: [],
  dismissedCompetitors: [],
  competitorsLoaded: false,
  topics: null,
  salesChannels: [],
};

export function loadWizardState(): WizardState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WizardState & { goal?: OnboardingGoal | null };
    if (!parsed || typeof parsed !== "object" || !parsed.step) return null;
    const goals = Array.isArray(parsed.goals)
      ? parsed.goals
      : parsed.goal
        ? [parsed.goal]
        : [];
    const salesChannels = Array.isArray(parsed.salesChannels) ? parsed.salesChannels : [];
    return { ...INITIAL_WIZARD_STATE, ...parsed, goals, salesChannels };
  } catch {
    return null;
  }
}

export function saveWizardState(state: WizardState): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // storage full/unavailable, resume is best-effort
  }
}

export function clearWizardState(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function selectedPromptCount(topics: WizardTopic[] | null): number {
  if (!topics) return 0;
  return topics.reduce(
    (sum, topic) => sum + topic.prompts.filter((p) => p.selected).length,
    0
  );
}
