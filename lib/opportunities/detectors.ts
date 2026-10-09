import type { PageType } from "./cited-pages";
import {
  detectUntrackedBrands,
  eligibleInWindow,
  type TrackedCompetitor,
} from "@/lib/competitor-analysis";
import type { AuditIssue, CannibalPair } from "@/lib/geo-audit/types";
import { getTrackedPlatforms } from "@/lib/platforms";
import { isRetailerName } from "@/lib/source-types";
import { aggregateByPlatform } from "@/lib/visibility/aggregator";
import type { VisibilitySampleInput } from "@/lib/visibility/types";
import {
  DETECTOR_VERSION,
  REC_TYPES,
  type Confidence,
  type GapType,
  type RecType,
} from "./rec-types";

export interface EvidenceRow {
  prompt?: string;
  platform?: string;
  competitor?: string;
  url?: string;
  citation?: string;
  topic?: string;
}

export interface ImpactBreakdown {
  affectedQueries: number;
  competitorDominance: number;
  visibilityGap: number;
  finalImpact: number;
}

export interface OpportunityCandidate {
  recType: RecType;
  gapType: GapType;
  dedupKey: string;
  title: string;
  recommendation: string;
  whyThisExists: string;
  expectedOutcome: string;
  evidence: EvidenceRow[];
  impact: number;
  impactBreakdown: ImpactBreakdown;
  confidence: Confidence;
  confidenceSources: string;
  affectedUrl?: string;
  affectedPlatform?: string;
  affectedCompetitor?: string;
  affectedTopic?: string;
  affectedPrompts: string[];
  /** Cited-page cards only: Peec-style page type of affectedUrl. */
  pageType?: PageType;
  /** Cited-page cards only: every page on that site the brand should be added to. */
  placementUrls?: string[];
  detectorVersion: string;
}

const MAX_CANDIDATES = 25;

// Detector-stage impact (deep-dive 4.2): orders candidates for the cap only.
// The stored impact and the customer label come from ./scoring.ts after grounding
// (Recommendation Quality V1, 2026-10-08); this capped count formula saturated at 100.
function impactOf(aqCount: number, cd: number, vg: number): ImpactBreakdown {
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  const affectedQueries = Math.max(1, Math.round(aqCount));
  const competitorDominance = clamp01(cd);
  const visibilityGap = clamp01(vg);
  const finalImpact = Math.round(
    Math.min(100, affectedQueries * competitorDominance * visibilityGap * 100)
  );
  return { affectedQueries, competitorDominance, visibilityGap, finalImpact };
}

function confidenceOf(sampleCount: number, promptCount: number): Confidence {
  if (sampleCount >= 20 && promptCount >= 3) return "high";
  if (sampleCount >= 8) return "medium";
  return "low";
}

interface DetectorContext {
  samples: VisibilitySampleInput[];
  brandName: string;
  brandWebsiteUrl: string;
  trackedCompetitors: TrackedCompetitor[];
  totalPrompts: number;
  windowDays: number;
  now: Date;
  geo: { issues: AuditIssue[]; cannibalization: CannibalPair[] } | null;
}

export function detectUntracked(ctx: Pick<DetectorContext, "samples" | "brandName" | "trackedCompetitors" | "windowDays" | "now">): OpportunityCandidate[] {
  // Stores (Amazon, Nykaa) are where brands sell, not competitors to track.
  const all = detectUntrackedBrands(
    ctx.samples,
    ctx.brandName,
    ctx.trackedCompetitors,
    ctx.windowDays,
    ctx.now
  ).filter((d) => !isRetailerName(d.name));
  if (all.length === 0) return [];
  // The card names the top 3; the title counts them all.
  const detected = all.slice(0, 3);
  const more = all.length - detected.length;

  const names = detected.map((d) => d.name);
  const totalMentions = detected.reduce((a, d) => a + d.mentions, 0);
  const breakdown = impactOf(names.length, Math.min(1, totalMentions / 10), 0.5);
  return [
    {
      recType: "prompt_recommendation",
      gapType: "citation",
      // One card per workspace: it updates as the names change instead of spawning duplicates.
      dedupKey: "untracked:all",
      title: `${all.length} untracked brand${all.length === 1 ? "" : "s"} appearing in your prompts`,
      recommendation: `Review ${names.join(", ")}${more > 0 ? ` and ${more} more` : ""} and add real competitors to tracking so gaps against them are measured.`,
      whyThisExists: `AI answers mention ${names.join(", ")} (${totalMentions} mentions) but you don't track them as competitors.`,
      expectedOutcome: "Complete competitor coverage in your gap analysis.",
      evidence: detected.map((d) => ({ competitor: d.name, citation: `${d.mentions} mentions` })),
      impact: breakdown.finalImpact,
      impactBreakdown: breakdown,
      confidence: totalMentions >= 6 ? "medium" : "low",
      confidenceSources: `${totalMentions} mentions, ${names.length} brands`,
      affectedPrompts: [],
      detectorVersion: DETECTOR_VERSION,
    },
  ];
}

function detectMatrixGaps(ctx: DetectorContext): OpportunityCandidate[] {
  const eligible = eligibleInWindow(ctx.samples, ctx.windowDays, ctx.now);
  const platforms = [...new Set(eligible.map((s) => s.platform))];
  if (platforms.length < 2) return [];

  const cells = platforms
    .map((platform) => ({
      platform,
      score:
        aggregateByPlatform(ctx.samples, platform, {
          windowDays: ctx.windowDays,
          now: ctx.now,
          allowSliceScore: true,
          trackedPlatforms: getTrackedPlatforms(),
        }).score ?? null,
      count: eligible.filter((s) => s.platform === platform).length,
    }))
    .filter((c) => c.score !== null && c.count >= 4);
  if (cells.length < 2) return [];

  const best = Math.max(...cells.map((c) => c.score as number));
  // Weak cell rule: < 50 AND < 0.7 × best cell.
  return cells
    .filter((c) => (c.score as number) < 50 && (c.score as number) < 0.7 * best)
    .map((cell) => {
      const score = cell.score as number;
      const promptsOnPlatform = new Set(
        eligible
          .filter((s) => s.platform === cell.platform)
          .map((s) => s.prompt.trim().toLowerCase())
      ).size;
      const breakdown = impactOf(
        promptsOnPlatform,
        1 - score / Math.max(1, best),
        (best - score) / 100
      );
      return {
        recType: "per_llm" as const,
        gapType: "llm_matrix" as const,
        dedupKey: `matrix:${cell.platform}`,
        title: `Weak visibility on ${cell.platform}`,
        recommendation: REC_TYPES.per_llm.fixSteps[0],
        whyThisExists: `Your visibility on ${cell.platform} is ${Math.round(score)} vs ${Math.round(best)} on your best platform.`,
        expectedOutcome: `Close the visibility gap on ${cell.platform}.`,
        evidence: [{ platform: cell.platform, citation: `score ${Math.round(score)} vs best ${Math.round(best)}` }],
        impact: breakdown.finalImpact,
        impactBreakdown: breakdown,
        confidence: confidenceOf(cell.count, 3),
        confidenceSources: `${cell.count} samples on ${cell.platform}, ${cells.length} platforms compared`,
        affectedPlatform: cell.platform,
        affectedPrompts: [],
        detectorVersion: DETECTOR_VERSION,
      };
    });
}

function detectFreshnessDecay(ctx: DetectorContext): OpportunityCandidate[] {
  const current = eligibleInWindow(ctx.samples, 7, ctx.now);
  const prior = eligibleInWindow(ctx.samples, 7, shiftDays(ctx.now, 7));

  const byPrompt = new Map<string, { cur: number[]; prev: number[]; label: string }>();
  for (const s of current) {
    const key = s.prompt.trim().toLowerCase();
    const entry = byPrompt.get(key) ?? { cur: [], prev: [], label: s.prompt.trim() };
    entry.cur.push(s.brandMentioned ? 1 : 0);
    byPrompt.set(key, entry);
  }
  for (const s of prior) {
    const key = s.prompt.trim().toLowerCase();
    const entry = byPrompt.get(key) ?? { cur: [], prev: [], label: s.prompt.trim() };
    entry.prev.push(s.brandMentioned ? 1 : 0);
    byPrompt.set(key, entry);
  }

  const candidates: OpportunityCandidate[] = [];
  for (const entry of byPrompt.values()) {
    if (entry.cur.length < 4 || entry.prev.length < 4) continue;
    const curRate = entry.cur.reduce((a, b) => a + b, 0) / entry.cur.length;
    const prevRate = entry.prev.reduce((a, b) => a + b, 0) / entry.prev.length;
    if (prevRate <= 0) continue;
    const relDrop = (prevRate - curRate) / prevRate;
    if (relDrop < 0.3) continue;

    const breakdown = impactOf(
      1,
      0.5, // decay cause unknown, documented fallback
      relDrop
    );
    candidates.push({
      recType: "freshness_decay",
      gapType: "freshness",
      dedupKey: `freshness:${entry.label.toLowerCase()}`,
      title: `Visibility decaying on "${entry.label.slice(0, 60)}"`,
      recommendation: REC_TYPES.freshness_decay.fixSteps[0],
      whyThisExists: `Your mention rate on this prompt dropped from ${Math.round(prevRate * 100)}% to ${Math.round(curRate * 100)}% week-over-week.`,
      expectedOutcome: "Recover mention rate on this prompt.",
      evidence: [{ prompt: entry.label, citation: `${Math.round(prevRate * 100)}% → ${Math.round(curRate * 100)}%` }],
      impact: breakdown.finalImpact,
      impactBreakdown: breakdown,
      confidence: confidenceOf(entry.cur.length + entry.prev.length, 1),
      confidenceSources: `${entry.cur.length + entry.prev.length} samples over 2 weeks`,
      affectedPrompts: [entry.label],
      detectorVersion: DETECTOR_VERSION,
    });
  }
  return candidates.slice(0, 4);
}

const GEO_IMPACT: Record<string, number> = {
  "Very High": 85,
  High: 65,
  Medium: 45,
  Low: 25,
};

function detectGeoIssues(ctx: DetectorContext): OpportunityCandidate[] {
  if (!ctx.geo) return [];
  const candidates: OpportunityCandidate[] = [];

  const seen = new Set<string>();
  for (const issue of ctx.geo.issues) {
    const isSchema = issue.ruleId.startsWith("schema.");
    const isOnpage =
      ["structure", "authority", "entity"].includes(issue.dimension) && issue.isCited;
    if (!isSchema && !isOnpage) continue;
    const recType: RecType = isSchema ? "schema_fix" : "onpage_rewrite";
    const dedupKey = `geo:${isSchema ? "schema" : "onpage"}:${issue.url}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    const impact = Math.min(
      100,
      GEO_IMPACT[issue.estimatedImpact] + (issue.isCited ? 10 : 0)
    );
    candidates.push({
      recType,
      gapType: "geo_issue",
      dedupKey,
      title: `${issue.issue}, ${shortUrl(issue.url)}`,
      recommendation: issue.recommendation,
      whyThisExists: issue.whyThisMatters,
      expectedOutcome: `Improve AI readability of ${shortUrl(issue.url)}.`,
      evidence: [{ url: issue.url, citation: issue.evidence }],
      impact,
      impactBreakdown: {
        affectedQueries: issue.isCited ? 1 : 0.3,
        competitorDominance: 0.5,
        visibilityGap: impact / 100,
        finalImpact: impact,
      },
      confidence: issue.severity === "high" ? "high" : "medium",
      confidenceSources: `Site audit rule ${issue.ruleId}${issue.isCited ? ", cited page" : ""}`,
      affectedUrl: issue.url,
      affectedPrompts: [],
      detectorVersion: DETECTOR_VERSION,
    });
  }

  for (const pair of ctx.geo.cannibalization) {
    const key = [pair.urlA, pair.urlB].sort().join("|");
    candidates.push({
      recType: "cannibalization_fix",
      gapType: "cannibalization",
      dedupKey: `cannibal:${key}`,
      title: `Two pages competing: ${shortUrl(pair.urlA)} vs ${shortUrl(pair.urlB)}`,
      recommendation: REC_TYPES.cannibalization_fix.fixSteps.join(" · "),
      whyThisExists:
        pair.trigger === "citation"
          ? `Both pages are cited for the same prompt${pair.prompt ? ` ("${pair.prompt}")` : ""}, they split your citation strength.`
          : `These pages are ${Math.round((pair.similarity ?? 0.85) * 100)}% similar in content, AI can't tell which to cite.`,
      expectedOutcome: "One authoritative page instead of two competing ones.",
      evidence: [
        { url: pair.urlA, prompt: pair.prompt },
        { url: pair.urlB, prompt: pair.prompt },
      ],
      impact: pair.trigger === "citation" ? 62 : 55,
      impactBreakdown: {
        affectedQueries: 0.3,
        competitorDominance: 0.5,
        visibilityGap: 0.6,
        finalImpact: pair.trigger === "citation" ? 62 : 55,
      },
      confidence: pair.trigger === "citation" ? "high" : "medium",
      confidenceSources:
        pair.trigger === "citation"
          ? "Citation overlap on a tracked prompt"
          : `Content similarity ${Math.round((pair.similarity ?? 0.85) * 100)}%`,
      affectedUrl: pair.urlA,
      affectedPrompts: pair.prompt ? [pair.prompt] : [],
      detectorVersion: DETECTOR_VERSION,
    });
  }

  return candidates;
}

function shortUrl(url: string): string {
  try {
    const u = new URL(url);
    return u.pathname === "/" ? u.hostname : u.pathname;
  } catch {
    return url.slice(0, 50);
  }
}

function shiftDays(now: Date, days: number): Date {
  const d = new Date(now);
  d.setUTCDate(d.getUTCDate() - days);
  return d;
}

export function runDetectors(ctx: DetectorContext): {
  candidates: OpportunityCandidate[];
  dropped: number;
  notes: string[];
} {
  const notes: string[] = [];
  if (!ctx.geo) {
    notes.push("Site-audit detectors skipped, no stored audit found. Run an audit from Site Health.");
  }
  // Content work (improve or create a page, get added to a cited page) comes from
  // ./work.ts, where competitor wins are evidence for a card rather than a card.
  const all = [
    ...detectUntracked(ctx),
    ...detectMatrixGaps(ctx),
    ...detectFreshnessDecay(ctx),
    ...detectGeoIssues(ctx),
  ].sort((a, b) => b.impact - a.impact);

  const dropped = Math.max(0, all.length - MAX_CANDIDATES);
  if (dropped > 0) {
    notes.push(`${dropped} lower-impact candidates dropped this refresh (cap ${MAX_CANDIDATES}).`);
  }
  return { candidates: all.slice(0, MAX_CANDIDATES), dropped, notes };
}
