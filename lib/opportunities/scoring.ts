// Opportunity score (Recommendation Quality V1, founder-approved 2026-10-08).
// Replaces the capped count formula that put almost every card at impact 100.
//
//   prompt value = buying-intent weight × engines lost × size of the gap
//   card score   = (sum of its prompt values ÷ the brand's total prompt value)
//                  × how much the action is in the brand's control × confidence
//
// Scores are then scaled per brand (top card = 100) and shown only as labels:
// Critical (≥ 50, no cap on how many; founder call 2026-10-08), Strategic (≥ 25), Lower impact. Pure functions.

import { eligibleInWindow } from "@/lib/competitor-analysis";
import type { VisibilitySampleInput } from "@/lib/visibility/types";
import type { OpportunityCandidate } from "./detectors";
import type { Grounding } from "./grounding/validate";
import type { DisplayPriority } from "./rec-types";

export const CRITICAL_SHARE = 50; // founder call 2026-10-08, was 60
export const STRATEGIC_SHARE = 25;
/**
 * Team point 13: relative rank never makes a weak card Critical on its own. A Critical card
 * must also be material in absolute terms (at least this share of everything the brand
 * could win back) and have a concrete action with enough evidence.
 */
export const MIN_CRITICAL_SHARE = 0.05;
const CONCRETE_LEGACY: ReadonlySet<string> = new Set(["onpage_rewrite", "schema_fix", "freshness_decay", "cannibalization_fix"]);

/** Topic names come from onboarding (lib/onboarding-suggestions.ts) plus "Your questions". */
const TOPIC_INTENT: Record<string, number> = {
  "buying intent": 1.0,
  recommendations: 0.8,
  alternatives: 0.8,
  comparison: 0.7,
  reviews: 0.7,
  educational: 0.5,
};

const BUYING_RE =
  /\b(buy|purchase|pricing|price|cost|subscribe|sign up|what are my options|should i (get|use|choose|buy)|which .{0,40} should i)\b/i;
const RECOMMEND_RE = /\b(best|top|recommend\w*|good (tools?|options?|platforms?)|alternatives?)\b/i;
const COMPARE_RE = /\b(vs\.?|versus|compare\w*|better than)\b/i;

/** Buying intent 1.0 · recommendation 0.8 · comparison 0.7 · general question 0.5. */
export function intentWeight(prompt: string, topic?: string | null): number {
  const t = (topic ?? "").trim().toLowerCase();
  if (TOPIC_INTENT[t] !== undefined) return TOPIC_INTENT[t];
  if (BUYING_RE.test(prompt)) return 1.0;
  if (RECOMMEND_RE.test(prompt)) return 0.8;
  if (COMPARE_RE.test(prompt)) return 0.7;
  return 0.5;
}

export interface PromptStat {
  prompt: string;
  topic: string;
  weight: number;
  /** Engines where a competitor appears and the brand does not (latest answer per engine). */
  enginesLost: string[];
  /** 0-1 share of answers on this prompt that mention the brand. */
  mentionRate: number;
  /** weight × enginesLost/engineCount × (1 - mentionRate). */
  value: number;
  competitors: string[];
}

export interface PromptStats {
  byPrompt: Map<string, PromptStat>;
  engineCount: number;
  /** Sum of every tracked prompt's intent weight: the most the brand could win back. */
  totalWeight: number;
}

const key = (p: string) => p.trim().toLowerCase();

export function buildPromptStats(samples: VisibilitySampleInput[], windowDays: number, now: Date): PromptStats {
  const eligible = eligibleInWindow(samples, windowDays, now);
  const engines = new Set(eligible.map((s) => s.platform));
  const engineCount = Math.max(1, engines.size);
  const groups = new Map<string, VisibilitySampleInput[]>();
  for (const s of eligible) {
    const k = key(s.prompt);
    if (!k) continue;
    const list = groups.get(k) ?? [];
    list.push(s);
    groups.set(k, list);
  }
  const byPrompt = new Map<string, PromptStat>();
  let totalWeight = 0;
  for (const [k, list] of groups) {
    const latest = new Map<string, VisibilitySampleInput>();
    for (const s of list) {
      const prev = latest.get(s.platform);
      if (!prev || s.sampledAt > prev.sampledAt) latest.set(s.platform, s);
    }
    const enginesLost = [...latest.values()]
      .filter((s) => !s.brandMentioned && (s.competitorNames ?? []).length > 0)
      .map((s) => s.platform);
    const mentionRate = list.filter((s) => s.brandMentioned).length / list.length;
    const topic = list[0].topic?.trim() || "General";
    const weight = intentWeight(list[0].prompt, topic);
    const competitors = [...new Set(list.flatMap((s) => (s.brandMentioned ? [] : s.competitorNames ?? [])))];
    totalWeight += weight;
    byPrompt.set(k, {
      prompt: list[0].prompt.trim(),
      topic,
      weight,
      enginesLost,
      mentionRate,
      value: weight * (enginesLost.length / engineCount) * (1 - mentionRate),
      competitors,
    });
  }
  return { byPrompt, engineCount, totalWeight };
}

/** How much of the outcome is in the brand's own hands. A competitor's site is 0 and never a card. */
export function controlFactor(c: OpportunityCandidate, g: Grounding | undefined): number {
  if (g?.competitorSite) return 0;
  // A roundup a competitor publishes: they may list you, but they decide.
  if (g?.hostedBy) return 0.35;
  switch (c.recType) {
    case "prompt_recommendation":
      return 0; // setup, outside the ranking
    case "citation_win":
      return 0.7; // listing optimization
    case "offsite_action":
      return 0.5; // community participation
    case "content_gap":
      if (c.gapType === "citation") return 0.5; // earned media
      return g?.mode === "improve" || g?.mode === "consolidate" ? 1 : 0.85;
    case "competitor_prompt_mining":
    case "prompt_winback":
      return g?.mode === "create" ? 0.85 : 1;
    case "per_llm":
      return 0.6;
    default:
      return 1; // on-site improvements to an existing page
  }
}

const CONFIDENCE_FACTOR = { high: 1, medium: 0.8, low: 0.6 } as const;
/** An early signal counts half: shown, ranked below verified work of the same size. */
const EARLY_SIGNAL_FACTOR = 0.5;

export interface ScoredCandidate {
  impact: number;
  priority: DisplayPriority;
  /** Raw share before per-brand scaling, kept for the breakdown. */
  share: number;
}

/**
 * Score every candidate. Prompts claimed by a higher card count at half value on
 * lower cards, so the same prompts never pad several cards at the top.
 */
export function scoreCandidates<T extends OpportunityCandidate & { grounding?: Grounding }>(
  candidates: T[],
  stats: PromptStats
): Map<T, ScoredCandidate> {
  const total = stats.totalWeight > 0 ? stats.totalWeight : 1;
  const promptsOf = (c: T): string[] => {
    if (c.recType === "per_llm" && c.affectedPlatform) {
      return [...stats.byPrompt.entries()]
        .filter(([, s]) => s.enginesLost.includes(c.affectedPlatform as string))
        .map(([k]) => k);
    }
    return [...new Set(c.affectedPrompts.map(key))].filter((k) => stats.byPrompt.has(k));
  };
  const valueOf = (c: T, k: string) => {
    const s = stats.byPrompt.get(k)!;
    // An engine card only wins back its own engine.
    if (c.recType === "per_llm") return s.weight * (1 / stats.engineCount) * (1 - s.mentionRate);
    return s.value;
  };
  // Failed checks are early signals: shown, ranked below verified work, and never
  // allowed to take prompts from verified cards.
  const early = (c: T) => Boolean(c.grounding?.earlySignal) || c.grounding?.validation?.passed === false;
  const multiplier = (c: T) =>
    controlFactor(c, c.grounding) * (CONFIDENCE_FACTOR[c.confidence] ?? 0.8) * (early(c) ? EARLY_SIGNAL_FACTOR : 1);
  const eligible = (c: T) =>
    !early(c) &&
    (c.grounding?.criticalEligible === true ||
      (c.grounding?.criticalEligible === undefined && CONCRETE_LEGACY.has(c.recType) && promptsOf(c).length >= 2));

  // First pass without overlap decides the order in which prompts are claimed.
  const raw = candidates.map((c) => ({
    c,
    prompts: promptsOf(c),
    first: (promptsOf(c).reduce((a, k) => a + valueOf(c, k), 0) / total) * multiplier(c),
  }));
  raw.sort((a, b) => b.first - a.first);
  const claimed = new Set<string>();
  const shares = new Map<T, number>();
  for (const r of raw) {
    let sum = 0;
    for (const k of r.prompts) {
      sum += claimed.has(k) ? valueOf(r.c, k) / 2 : valueOf(r.c, k);
    }
    if (!early(r.c)) for (const k of r.prompts) claimed.add(k);
    shares.set(r.c, (sum / total) * multiplier(r.c));
  }

  const max = Math.max(0, ...shares.values());
  const ordered = [...shares.entries()].sort((a, b) => b[1] - a[1]);
  const out = new Map<T, ScoredCandidate>();
  for (const [c, share] of ordered) {
    const impact = max > 0 ? Math.round((share / max) * 100) : 0;
    let priority: DisplayPriority = "Lower impact";
    if (early(c)) {
      priority = "Early signal";
    } else if (share >= MIN_CRITICAL_SHARE && impact >= CRITICAL_SHARE && eligible(c)) {
      priority = "Critical";
    } else if (share > 0 && impact >= STRATEGIC_SHARE) {
      priority = "Strategic";
    }
    out.set(c, { impact, priority, share: Math.round(share * 10000) / 10000 });
  }
  return out;
}

/** The topic a card is about: the most common topic among its prompts. */
export function topicOf(prompts: string[], stats: PromptStats): string | undefined {
  const counts = new Map<string, number>();
  for (const p of prompts) {
    const s = stats.byPrompt.get(key(p));
    if (s) counts.set(s.topic, (counts.get(s.topic) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/** Readable names for internal topic labels. */
export function topicLabel(topic: string): string {
  return topic.trim().toLowerCase() === "your questions" ? "Questions you added" : topic;
}

export interface TopicOpportunity {
  topic: string;
  label: string;
  /** Rounded 0-100 mention rate across the topic's answers. */
  mentionRate: number;
  promptCount: number;
  /** Prompts where competitors appear and the brand does not, highest value first (max 5). */
  prompts: Array<{ prompt: string; engines: string[]; competitors: string[] }>;
}

export function buildTopicOpportunities(stats: PromptStats): TopicOpportunity[] {
  const byTopic = new Map<string, PromptStat[]>();
  for (const s of stats.byPrompt.values()) {
    const list = byTopic.get(s.topic) ?? [];
    list.push(s);
    byTopic.set(s.topic, list);
  }
  return [...byTopic.entries()]
    .map(([topic, list]) => ({
      topic,
      label: topicLabel(topic),
      mentionRate: Math.round((list.reduce((a, s) => a + s.mentionRate, 0) / list.length) * 100),
      promptCount: list.length,
      prompts: list
        .filter((s) => s.enginesLost.length > 0)
        .sort((a, b) => b.value - a.value)
        .slice(0, 5)
        .map((s) => ({ prompt: s.prompt, engines: s.enginesLost, competitors: s.competitors.slice(0, 3) })),
    }))
    .sort((a, b) => a.mentionRate - b.mentionRate || b.promptCount - a.promptCount);
}
