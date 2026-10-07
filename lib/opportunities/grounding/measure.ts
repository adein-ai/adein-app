// Grounding V1: every recommendation names how its result is measured and
// the value today. Source is ClerAEO's own scan samples. A metric that cannot
// be computed returns baseline null; it is never estimated.

import { ENGINE_LABELS } from "@/lib/visibility/v3/constants";
import type { VisibilitySampleInput } from "@/lib/visibility/types";
import type { OpportunityCandidate } from "../detectors";

export interface Metric {
  name: string;
  baseline: number | null;
  unit: "percent" | "count";
  source: "scan";
  sampleCount: number;
}

function inWindow(samples: VisibilitySampleInput[], windowDays: number, now: Date) {
  const from = now.getTime() - windowDays * 86_400_000;
  return samples.filter((s) => {
    if (s.indeterminate) return false;
    const t = new Date(s.sampledAt).getTime();
    return Number.isFinite(t) && t >= from && t <= now.getTime();
  });
}

function mentionRate(rows: VisibilitySampleInput[]): number | null {
  if (rows.length === 0) return null;
  return Math.round((rows.filter((s) => s.brandMentioned).length / rows.length) * 1000) / 10;
}

function sameUrl(a: string, b: string): boolean {
  const norm = (u: string) => {
    try {
      const x = new URL(u);
      return `${x.hostname.replace(/^www\./, "")}${x.pathname.replace(/\/$/, "")}`.toLowerCase();
    } catch {
      return u.toLowerCase().replace(/\/$/, "");
    }
  };
  return norm(a) === norm(b);
}

function citationsTo(rows: VisibilitySampleInput[], urls: string[]): number {
  return rows.filter((s) => (s.citedUrls ?? []).some((c) => urls.some((u) => sameUrl(c, u)))).length;
}

export function metricFor(
  candidate: OpportunityCandidate,
  ctx: {
    samples: VisibilitySampleInput[];
    windowDays: number;
    now: Date;
    trackedCompetitorCount: number;
    matchedUrls?: string[];
  }
): Metric {
  // Samples are already scoped to the reporting window by the caller; the extra
  // window filter is a guard. If it leaves nothing for a prompt, use all samples
  // given rather than report a missing baseline for data we do have.
  const windowed = inWindow(ctx.samples, ctx.windowDays, ctx.now);
  const all = ctx.samples.filter((s) => !s.indeterminate);

  if (candidate.recType === "prompt_recommendation") {
    return {
      name: "Competitors tracked",
      baseline: ctx.trackedCompetitorCount,
      unit: "count",
      source: "scan",
      sampleCount: 0,
    };
  }

  const prompts = new Set(candidate.affectedPrompts.map((p) => p.trim().toLowerCase()));
  if (prompts.size > 0) {
    const pick = (list: VisibilitySampleInput[]) => list.filter((s) => prompts.has(s.prompt.trim().toLowerCase()));
    const affected = pick(windowed).length > 0 ? pick(windowed) : pick(all);
    return {
      name: `Mention rate on the ${prompts.size} affected prompt${prompts.size === 1 ? "" : "s"}`,
      baseline: mentionRate(affected),
      unit: "percent",
      source: "scan",
      sampleCount: affected.length,
    };
  }

  if (candidate.affectedTopic) {
    const topic = candidate.affectedTopic.trim().toLowerCase();
    const pick = (list: VisibilitySampleInput[]) => list.filter((s) => s.topic.trim().toLowerCase() === topic);
    const affected = pick(windowed).length > 0 ? pick(windowed) : pick(all);
    return {
      name: `Mention rate on the "${candidate.affectedTopic}" topic`,
      baseline: mentionRate(affected),
      unit: "percent",
      source: "scan",
      sampleCount: affected.length,
    };
  }

  if (candidate.affectedPlatform) {
    const pick = (list: VisibilitySampleInput[]) => list.filter((s) => s.platform === candidate.affectedPlatform);
    const affected = pick(windowed).length > 0 ? pick(windowed) : pick(all);
    return {
      name: `Mention rate on ${(ENGINE_LABELS as Record<string, string>)[candidate.affectedPlatform] ?? candidate.affectedPlatform}`,
      baseline: mentionRate(affected),
      unit: "percent",
      source: "scan",
      sampleCount: affected.length,
    };
  }

  const urls = [
    ...(ctx.matchedUrls ?? []),
    ...(candidate.affectedUrl && /^https?:\/\//i.test(candidate.affectedUrl) ? [candidate.affectedUrl] : []),
    ...candidate.evidence.map((e) => e.url).filter((u): u is string => Boolean(u && /^https?:\/\//i.test(u))),
  ];
  if (urls.length > 0) {
    return {
      name: urls.length === 1 ? "AI answers citing this page" : "AI answers citing these pages",
      baseline: (windowed.length > 0 ? windowed : all).length > 0 ? citationsTo(windowed.length > 0 ? windowed : all, [...new Set(urls)]) : null,
      unit: "count",
      source: "scan",
      sampleCount: (windowed.length > 0 ? windowed : all).length,
    };
  }

  const base = windowed.length > 0 ? windowed : all;
  return { name: "Overall mention rate", baseline: mentionRate(base), unit: "percent", source: "scan", sampleCount: base.length };
}
