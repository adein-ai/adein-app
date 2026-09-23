// Plan limits for the v3 pipeline (Pricing Discussion §9 + founder corrections 2026-09-07).
import type { WorkspacePlan } from "@/lib/plan";
import type { EngineId } from "./constants";

export interface V3PlanLimits {
  prompts: number;
  brandedPrompts: number;
  /** Every prompt refreshed once per this many days (rolling daily slices). */
  cadenceDays: number;
  /** Rolling window the dashboard reads. */
  windowDays: number;
  markets: number; // 1 = single country
  onDemandRunsPerMonth: number;
  includedEngines: EngineId[];
  addonEngines: EngineId[];
}

export const V3_PLAN_LIMITS: Record<WorkspacePlan, V3PlanLimits> = {
  standard: {
    prompts: 30,
    brandedPrompts: 6,
    cadenceDays: 7,
    windowDays: 28,
    markets: 1,
    onDemandRunsPerMonth: 4,
    includedEngines: ["chatgpt", "gemini", "perplexity"],
    addonEngines: ["claude"],
  },
  pro: {
    prompts: 80,
    brandedPrompts: 12,
    cadenceDays: 3,
    windowDays: 14,
    markets: 5,
    onDemandRunsPerMonth: 8,
    includedEngines: ["chatgpt", "gemini", "perplexity", "claude"],
    addonEngines: ["ai_overview", "ai_mode", "copilot"],
  },
};

// Weekly scorecard-open limits (Recommendation Engine), reset Monday UTC.
export const SCORECARD_WEEKLY_OPENS: Record<WorkspacePlan, number> = {
  standard: 3,
  pro: 10,
};

// Monthly limits enforced in lib/billing/entitlements.ts; declared here so the
// client-safe plan comparison table (Settings > Billing) can read the same
// numbers without importing that Stripe-backed module.
export const AUDIT_RUNS_PER_MONTH: Record<WorkspacePlan, number> = { standard: 10, pro: 30 };
export const BRIEFS_PER_MONTH: Record<WorkspacePlan, number> = { standard: 30, pro: 80 };

export const ADDON_LABELS: Record<EngineId, string> = {
  chatgpt: "ChatGPT",
  gemini: "Gemini",
  perplexity: "Perplexity",
  claude: "Claude (grounded)",
  ai_overview: "Google AI Overviews",
  ai_mode: "Google AI Mode",
  copilot: "Copilot",
};

export function v3LimitsForPlan(plan: string): V3PlanLimits {
  return plan === "pro" ? V3_PLAN_LIMITS.pro : V3_PLAN_LIMITS.standard;
}

/** Entitled engines = included + purchased add-ons that the plan actually sells. Order = display order. */
export function entitledEnginesFor(plan: WorkspacePlan, addons: readonly string[]): EngineId[] {
  const limits = V3_PLAN_LIMITS[plan];
  const bought = limits.addonEngines.filter((e) => addons.includes(e));
  return [...limits.includedEngines, ...bought];
}

/** Human copy rule: never "daily scan". */
export function cadenceCopy(plan: WorkspacePlan): string {
  const days = V3_PLAN_LIMITS[plan].cadenceDays;
  return days === 7 ? "monitored daily, every prompt refreshed weekly" : `monitored daily, every prompt refreshed every ${days} days`;
}
