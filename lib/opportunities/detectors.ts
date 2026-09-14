import { buildCitationGap } from "@/lib/citation-analysis";
import {
  buildGapSignal,
  detectUntrackedBrands,
  eligibleInWindow,
  matchesTrackedName,
  type TrackedCompetitor,
} from "@/lib/competitor-analysis";
import type { AuditIssue, CannibalPair } from "@/lib/geo-audit/types";
import { getTrackedPlatforms } from "@/lib/platforms";
import { aggregateByPlatform } from "@/lib/visibility/aggregator";
import { buildTopicsFromSamples } from "@/lib/visibility/dashboard-builder";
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
  detectorVersion: string;
}

const MAX_CANDIDATES = 25;
const MAX_PER_COMPETITOR = 5;

// Locked formula (deep-dive 4.2): impact = affected_queries(count) ×
// competitor_dominance(0-1) × visibility_gap(0-1) × 100, clamped to 100.
// Worked example: 4 × 1.0 × 0.305 × 100 = 122 → 100.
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

function brandMentionRate(eligible: VisibilitySampleInput[]): number {
  if (eligible.length === 0) return 0;
  return eligible.filter((s) => s.brandMentioned).length / eligible.length;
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

function detectCitationGaps(ctx: DetectorContext): OpportunityCandidate[] {
  const rows = buildCitationGap(
    ctx.samples,
    ctx.brandName,
    ctx.trackedCompetitors,
    ctx.brandWebsiteUrl,
    ctx.windowDays,
    ctx.now
  ).filter((row) => row.displayed);

  const eligible = eligibleInWindow(ctx.samples, ctx.windowDays, ctx.now);
  const mentionRate = brandMentionRate(eligible);

  return rows.slice(0, 8).map((row) => {
    const breakdown = impactOf(
      row.uniquePromptCount,
      row.competitorCitations / Math.max(1, row.brandCitations + row.competitorCitations),
      1 - mentionRate
    );
    // The fix differs by source class: listings/reviews are a placement
    // battle (citation_win), community threads are participation
    // (offsite_action), editorial stays a content play (content_gap).
    const recType: RecType =
      row.sourceType === "marketplace" || row.sourceType === "review"
        ? "citation_win"
        : row.sourceType === "ugc"
          ? "offsite_action"
          : "content_gap";
    return {
      recType,
      gapType: "citation" as const,
      dedupKey: `citation:${recType}:${row.domain}`,
      title:
        recType === "citation_win"
          ? `Get listed on ${row.domain}`
          : recType === "offsite_action"
            ? `Join the conversation on ${row.domain}`
            : `Get cited on ${row.domain}`,
      recommendation: row.action,
      whyThisExists: `${row.competitors.join(", ")} ${row.competitors.length === 1 ? "is" : "are"} cited on ${row.domain} across ${row.uniquePromptCount} prompt${row.uniquePromptCount === 1 ? "" : "s"} while your brand is never cited there.`,
      expectedOutcome: `Increase citations from ${row.domain} for your tracked prompts.`,
      evidence: row.examplePrompts.map((e) => ({
        prompt: e.prompt,
        platform: e.platform,
        competitor: row.competitors[0],
        citation: row.domain,
      })),
      impact: breakdown.finalImpact,
      impactBreakdown: breakdown,
      confidence: confidenceOf(eligible.length, row.uniquePromptCount),
      confidenceSources: `${row.uniquePromptCount} prompts, ${row.competitorCount} competitors, ${row.platformCount} AI platforms`,
      affectedUrl: row.domain,
      affectedCompetitor: row.competitors[0],
      affectedPrompts: row.examplePrompts.map((e) => e.prompt),
      detectorVersion: DETECTOR_VERSION,
    };
  });
}

function detectCompetitorPromptGaps(ctx: DetectorContext): OpportunityCandidate[] {
  const groups = buildGapSignal(
    ctx.samples,
    ctx.brandName,
    ctx.trackedCompetitors,
    ctx.windowDays,
    ctx.now
  );
  const eligible = eligibleInWindow(ctx.samples, ctx.windowDays, ctx.now);
  const mentionRate = brandMentionRate(eligible);

  return groups.slice(0, MAX_PER_COMPETITOR).map((group) => {
    const breakdown = impactOf(
      group.gapCount,
      1, // brand never appears on these prompts, full dominance
      1 - mentionRate
    );
    return {
      recType: "competitor_prompt_mining" as const,
      gapType: "citation" as const,
      dedupKey: `compwin:${group.competitor.toLowerCase()}`,
      title: `${group.competitor} wins ${group.gapCount} prompt${group.gapCount === 1 ? "" : "s"} you don't`,
      recommendation: `Study and target the prompts ${group.competitor} wins; create or improve content that answers them.`,
      whyThisExists: `${group.competitor} appears in AI answers for ${group.gapCount} tracked prompt${group.gapCount === 1 ? "" : "s"} where your brand never appears.`,
      expectedOutcome: `Appear alongside or ahead of ${group.competitor} on these prompts.`,
      evidence: group.prompts.slice(0, 5).map((p) => ({
        prompt: p.promptText,
        platform: p.platforms.join(", "),
        competitor: group.competitor,
        topic: p.topic,
      })),
      impact: breakdown.finalImpact,
      impactBreakdown: breakdown,
      confidence: confidenceOf(eligible.length, group.gapCount),
      confidenceSources: `${group.gapCount} prompts, 1 competitor, ${new Set(group.prompts.flatMap((p) => p.platforms)).size} AI platforms`,
      affectedCompetitor: group.competitor,
      affectedPrompts: group.prompts.map((p) => p.promptText),
      detectorVersion: DETECTOR_VERSION,
    };
  });
}

function detectUntracked(ctx: DetectorContext): OpportunityCandidate[] {
  const detected = detectUntrackedBrands(
    ctx.samples,
    ctx.brandName,
    ctx.trackedCompetitors,
    ctx.windowDays,
    ctx.now
  ).slice(0, 3);
  if (detected.length === 0) return [];

  const names = detected.map((d) => d.name);
  const totalMentions = detected.reduce((a, d) => a + d.mentions, 0);
  const breakdown = impactOf(names.length, Math.min(1, totalMentions / 10), 0.5);
  return [
    {
      recType: "prompt_recommendation",
      gapType: "citation",
      dedupKey: `untracked:${names.map((n) => n.toLowerCase()).sort().join("|")}`,
      title: `${names.length} untracked brand${names.length === 1 ? "" : "s"} appearing in your prompts`,
      recommendation: `Review ${names.join(", ")} and add real competitors to tracking so gaps against them are measured.`,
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

function detectTopicGaps(ctx: DetectorContext): OpportunityCandidate[] {
  // A topic with no scoreable answer yet has score === null. It is not a weak topic, it is an
  // unmeasured one, and it must never become a recommendation off a pending analysis (R4-U3).
  const topics = buildTopicsFromSamples(ctx.samples, ctx.windowDays).filter(
    (t): t is typeof t & { score: number } => t.score !== null && t.needsAttention
  );
  const eligible = eligibleInWindow(ctx.samples, ctx.windowDays, ctx.now);

  return topics.slice(0, 4).map((topic) => {
    const breakdown = impactOf(
      topic.prompts,
      0.5, // no per-topic competitor read in V1, documented fallback
      (100 - topic.score) / 100
    );
    return {
      recType: "content_gap" as const,
      gapType: "topic" as const,
      dedupKey: `topic:${topic.name.toLowerCase()}`,
      title: `Weak topic: ${topic.name}`,
      recommendation: `Strengthen content answering "${topic.name}" prompts, new page or expanded coverage.`,
      whyThisExists: `Your visibility on the "${topic.name}" topic is ${Math.round(topic.score)}%: that share of answers across ${topic.prompts} tracked prompts mentions you.`,
      expectedOutcome: `Increase visibility in ${topic.name.toLowerCase()} prompts.`,
      evidence: [{ topic: topic.name, citation: `visibility ${Math.round(topic.score)}% over ${topic.prompts} prompts` }],
      impact: breakdown.finalImpact,
      impactBreakdown: breakdown,
      confidence: confidenceOf(eligible.length, topic.prompts),
      confidenceSources: `${topic.prompts} prompts in topic, ${eligible.length} samples`,
      affectedTopic: topic.name,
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

function detectPromptWinbacks(
  ctx: DetectorContext,
  alreadyCovered: Set<string>
): OpportunityCandidate[] {
  const eligible = eligibleInWindow(ctx.samples, ctx.windowDays, ctx.now);
  const mentionRate = brandMentionRate(eligible);

  // Latest state per prompt+platform: absent while a competitor is present.
  const latestByKey = new Map<string, VisibilitySampleInput>();
  for (const s of eligible) {
    const key = `${s.platform}::${s.prompt}`;
    const prev = latestByKey.get(key);
    if (!prev || s.sampledAt > prev.sampledAt) latestByKey.set(key, s);
  }
  const lostByPrompt = new Map<string, { display: string; platforms: string[]; rivals: Set<string> }>();
  for (const s of latestByKey.values()) {
    if (s.brandMentioned) continue;
    const rivals = (s.competitorNames ?? []).filter((n) =>
      ctx.trackedCompetitors.some((c) => matchesTrackedName(n, c.name))
    );
    if (rivals.length === 0) continue;
    const display = s.prompt.trim();
    const promptKey = display.toLowerCase();
    if (alreadyCovered.has(promptKey)) continue;
    const entry =
      lostByPrompt.get(promptKey) ??
      { display, platforms: [] as string[], rivals: new Set<string>() };
    if (!entry.platforms.includes(s.platform)) entry.platforms.push(s.platform);
    rivals.forEach((r) => entry.rivals.add(r));
    lostByPrompt.set(promptKey, entry);
  }

  return [...lostByPrompt.entries()]
    .sort((a, b) => b[1].platforms.length - a[1].platforms.length)
    .slice(0, 5)
    .map(([, info]) => {
      const prompt = info.display;
    const rivalList = [...info.rivals];
    const breakdown = impactOf(1, Math.min(1, rivalList.length / 2), 1 - mentionRate);
    return {
      recType: "prompt_winback" as const,
      gapType: "topic" as const,
      dedupKey: `winback:${prompt}`,
      title: `Win back "${prompt.slice(0, 70)}"`,
      recommendation: `Publish or strengthen the page that should own this prompt, ${rivalList[0]} currently takes the answer${info.platforms.length > 1 ? ` on ${info.platforms.length} engines` : ""}.`,
      whyThisExists: `You are absent from this answer on ${info.platforms.join(" + ")} while ${rivalList.join(", ")} appear${rivalList.length === 1 ? "s" : ""}.`,
      expectedOutcome: "Reappear in this answer and recover the prompt's visibility contribution.",
      evidence: info.platforms.map((platform) => ({
        prompt,
        platform,
        competitor: rivalList[0],
      })),
      impact: breakdown.finalImpact,
      impactBreakdown: breakdown,
      confidence: confidenceOf(eligible.length, info.platforms.length),
      confidenceSources: `${info.platforms.length} engine answer${info.platforms.length === 1 ? "" : "s"}, ${rivalList.length} tracked rival${rivalList.length === 1 ? "" : "s"} present`,
      affectedCompetitor: rivalList[0],
      affectedPrompts: [prompt],
      detectorVersion: DETECTOR_VERSION,
    };
  });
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

  const base = [
    ...detectCitationGaps(ctx),
    ...detectCompetitorPromptGaps(ctx),
    ...detectUntracked(ctx),
    ...detectMatrixGaps(ctx),
    ...detectTopicGaps(ctx),
    ...detectFreshnessDecay(ctx),
    ...detectGeoIssues(ctx),
  ];
  // Winbacks skip prompts already covered by another card, no double
  // recommendation (and no double points) for the same lost prompt.
  const covered = new Set(
    base.flatMap((c) => c.affectedPrompts.map((prompt) => prompt.trim().toLowerCase()))
  );
  const all = [...base, ...detectPromptWinbacks(ctx, covered)].sort(
    (a, b) => b.impact - a.impact
  );

  const dropped = Math.max(0, all.length - MAX_CANDIDATES);
  if (dropped > 0) {
    notes.push(`${dropped} lower-impact candidates dropped this refresh (cap ${MAX_CANDIDATES}).`);
  }
  return { candidates: all.slice(0, MAX_CANDIDATES), dropped, notes };
}
