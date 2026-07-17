export const ONBOARDING_PROMPT_QUOTA = 20;

export const STORAGE_KEY = "cleraeo.onboarding.v1";

export const GOAL_OPTIONS = [
  "Brand Awareness",
  "More Sales",
  "Reputation Monitoring",
  "Competitor Tracking",
  "SEO/Content Strategy",
] as const;

export type OnboardingGoal = (typeof GOAL_OPTIONS)[number];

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
  goal: OnboardingGoal | null;
  profile: WizardProfile | null;
  competitors: WizardCompetitor[];
  dismissedCompetitors: string[];
  competitorsLoaded: boolean;
  topics: WizardTopic[] | null;
}

export const INITIAL_WIZARD_STATE: WizardState = {
  step: 1,
  brandName: "",
  websiteUrl: "",
  goal: null,
  profile: null,
  competitors: [],
  dismissedCompetitors: [],
  competitorsLoaded: false,
  topics: null,
};

export function loadWizardState(): WizardState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WizardState;
    if (!parsed || typeof parsed !== "object" || !parsed.step) return null;
    return { ...INITIAL_WIZARD_STATE, ...parsed };
  } catch {
    return null;
  }
}

export function saveWizardState(state: WizardState): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // storage full/unavailable — resume is best-effort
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
