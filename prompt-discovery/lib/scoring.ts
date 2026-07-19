import { canonicalBrandKey } from "@/lib/visibility/strings";
import { VOLUME_MAX_POINTS, VOLUME_TIER_POINTS, type VolumeTier } from "./volume";

// Two-score model (Prompt_Intelligence_PRD_Update):
//   Discovery Signal Score = source evidence, renormalized over AVAILABLE
//   sources — a failed source is excluded from the maximum, never counted as
//   zero demand.
//   Tracking Priority = Discovery Signal × Brand Relevance × Intent Value ×
//   Competitive Gap (each component persisted; capped at 3.5/5 while volume
//   is pending).

export const DEDUP_COSINE_THRESHOLD = 0.9;
export const RELEVANCE_REJECT_BELOW = 0.5;
export const RELEVANCE_WARN_BELOW = 0.7;
export const VOLUME_PENDING_PRIORITY_CAP = 3.5;

export const SOURCE_MAX_POINTS: Record<string, number> = {
  volume: VOLUME_MAX_POINTS, // 50
  autocomplete: 15,
  trends: 15,
  reddit: 10,
  llm_brainstorm: 10,
};

export interface SourceSignals {
  volumeTier: VolumeTier | "pending";
  /** Sources that ran successfully this run (failure ≠ zero demand). */
  sourcesAvailable: string[];
  inAutocomplete: boolean;
  /** 0–1 direction multiplier: rising 1.0 / stable 0.5 / falling 0.15 / none 0. */
  trendsDirection: number;
  redditThreadCount: number;
  fromLlmBrainstorm: boolean;
}

export interface SignalScore {
  /** 1.0–5.0 one decimal */
  score: number;
  rawPoints: number;
  availableMax: number;
  renormalizedPct: number;
  breakdown: Record<string, number>;
  explanation: string;
}

export function discoverySignalScore(signals: SourceSignals): SignalScore {
  const breakdown: Record<string, number> = {};
  let raw = 0;
  let availableMax = 0;

  const volumeAvailable =
    signals.volumeTier !== "pending" && signals.sourcesAvailable.includes("volume");
  if (volumeAvailable) {
    const pts = VOLUME_TIER_POINTS[signals.volumeTier as VolumeTier] ?? 0;
    breakdown.volume = pts;
    raw += pts;
    availableMax += SOURCE_MAX_POINTS.volume;
  }
  if (signals.sourcesAvailable.includes("autocomplete")) {
    const pts = signals.inAutocomplete ? SOURCE_MAX_POINTS.autocomplete : 0;
    breakdown.autocomplete = pts;
    raw += pts;
    availableMax += SOURCE_MAX_POINTS.autocomplete;
  }
  if (signals.sourcesAvailable.includes("trends")) {
    const pts = round1(SOURCE_MAX_POINTS.trends * clamp01(signals.trendsDirection));
    breakdown.trends = pts;
    raw += pts;
    availableMax += SOURCE_MAX_POINTS.trends;
  }
  if (signals.sourcesAvailable.includes("reddit")) {
    const pts = round1(
      SOURCE_MAX_POINTS.reddit * Math.min(1, signals.redditThreadCount / 30)
    );
    breakdown.reddit = pts;
    raw += pts;
    availableMax += SOURCE_MAX_POINTS.reddit;
  }
  if (signals.sourcesAvailable.includes("llm_brainstorm")) {
    const pts = signals.fromLlmBrainstorm ? SOURCE_MAX_POINTS.llm_brainstorm * 0.5 : 0;
    breakdown.llm_brainstorm = pts;
    raw += pts;
    availableMax += SOURCE_MAX_POINTS.llm_brainstorm;
  }

  const renormalizedPct = availableMax > 0 ? Math.round((raw / availableMax) * 100) : 0;
  const score = availableMax > 0 ? Math.round((1 + (renormalizedPct / 100) * 4) * 10) / 10 : 1;

  const parts: string[] = [];
  for (const [source, pts] of Object.entries(breakdown)) {
    parts.push(`${SOURCE_LABEL[source] ?? source} ${pts}/${SOURCE_MAX_POINTS[source]}`);
  }
  if (!volumeAvailable) parts.push("Volume Pending");
  const explanation = `${parts.join(" · ")} · available ${round1(raw)}/${availableMax} · renormalized ${renormalizedPct}/100 · displayed ${score}/5`;

  return { score, rawPoints: round1(raw), availableMax, renormalizedPct, breakdown, explanation };
}

const SOURCE_LABEL: Record<string, string> = {
  volume: "Volume",
  autocomplete: "Autocomplete",
  trends: "Trends",
  reddit: "Reddit",
  llm_brainstorm: "AI",
};

export const INTENT_VALUE: Record<string, number> = {
  transactional: 1.0,
  comparison: 1.0,
  commercial: 0.95,
  informational: 0.8,
  support: 0.6,
  navigational: 0.4,
};

/**
 * Tracking Priority = signal × relevance × intent × (1 + gap boost).
 * Capped at 3.5/5 while volume is pending (PRD: demand unverified).
 */
export function trackingPriority(input: {
  signalScore: number;
  brandRelevance: number;
  intent: string | null;
  competitorGapScore: number; // 0–1
  volumePending: boolean;
}): number {
  const intentValue = INTENT_VALUE[input.intent ?? ""] ?? 0.8;
  const gapBoost = 1 + clamp01(input.competitorGapScore) * 0.5;
  let priority = input.signalScore * clamp01(input.brandRelevance) * intentValue * gapBoost;
  priority = Math.min(5, Math.max(1, priority));
  if (input.volumePending) priority = Math.min(priority, VOLUME_PENDING_PRIORITY_CAP);
  return Math.round(priority * 10) / 10;
}

/** Confidence ladder (PRD): availability + agreement + relevance signals. */
export function confidenceFor(input: {
  sourcesAvailableCount: number;
  contributingSources: number;
  usedStaleCache: boolean;
  hasConflict: boolean;
}): "high" | "medium" | "low" {
  if (input.usedStaleCache || input.hasConflict || input.contributingSources <= 1) {
    return "low";
  }
  if (input.sourcesAvailableCount >= 4 && input.contributingSources >= 3) return "high";
  return "medium";
}

// ── Quality gate + normalization ───────────────────────────────────

const NOISE_PATTERNS = [
  /\blog ?in\b/i,
  /\bsign ?up\b/i,
  /\bcareers?\b/i,
  /\bprivacy policy\b/i,
  /\bterms of service\b/i,
  /^https?:\/\//i,
];

export function normalizePromptText(raw: string): string {
  return raw
    .normalize("NFKC")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/([?!.,])\1+/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** Lowercased canonical form; preserves meaning-bearing modifiers. */
export function canonicalPromptForm(raw: string): string {
  return normalizePromptText(raw)
    .toLowerCase()
    .replace(/[?!.]+$/g, "")
    .replace(/\bvs\.?(?=\s|$)/g, "vs")
    .replace(/\s+/g, " ")
    .trim();
}

export function passesQualityGate(raw: string, brandTerms: string[] = []): boolean {
  const text = normalizePromptText(raw);
  if (text.length === 0 || text.length > 200) return false;
  const words = text.split(/\s+/);
  const isBranded = brandTerms.some((term) =>
    term && text.toLowerCase().includes(term.toLowerCase())
  );
  if (words.length < 3 && !isBranded) return false;
  if (NOISE_PATTERNS.some((p) => p.test(text))) return false;
  // keyword stuffing: any word repeated more than 3 times
  const counts = new Map<string, number>();
  for (const w of words) {
    const key = w.toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
    if ((counts.get(key) ?? 0) > 3) return false;
  }
  return true;
}

// ── Dedup: cosine ≥0.90 AND intent AND entity AND modifier rules ──

export interface DedupCandidate {
  promptText: string;
  canonical: string;
  score: number;
  intent?: string | null;
  coreEntity?: string | null;
  modifiers?: string[];
}

export function cosineSim(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na > 0 && nb > 0 ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}

function modifiersDiffer(a?: string[], b?: string[]): boolean {
  const setA = new Set((a ?? []).map((m) => m.toLowerCase().trim()).filter(Boolean));
  const setB = new Set((b ?? []).map((m) => m.toLowerCase().trim()).filter(Boolean));
  for (const m of setA) if (!setB.has(m)) return true;
  for (const m of setB) if (!setA.has(m)) return true;
  return false;
}

function entitiesMatch(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return true; // unknown entity — don't block the merge on it
  return canonicalBrandKey(a) === canonicalBrandKey(b);
}

/**
 * Merge candidates. Two candidates merge only when: identical canonical form,
 * OR cosine ≥ 0.90 AND intents match AND core entities match AND no
 * meaningful modifier differs. Keeps the highest-scored variant, records the
 * merged texts in mergedVariants.
 */
export function dedupeCandidates<T extends DedupCandidate>(
  candidates: T[],
  embeddings?: Map<string, number[]>
): Array<T & { mergedVariants: string[] }> {
  const sorted = [...candidates].sort((a, b) => b.score - a.score);
  const kept: Array<T & { mergedVariants: string[] }> = [];

  for (const candidate of sorted) {
    let merged = false;
    for (const existing of kept) {
      if (existing.canonical === candidate.canonical) {
        if (existing.promptText !== candidate.promptText) {
          existing.mergedVariants.push(candidate.promptText);
        }
        merged = true;
        break;
      }
      const ea = embeddings?.get(candidate.canonical);
      const eb = embeddings?.get(existing.canonical);
      if (ea && eb && cosineSim(ea, eb) >= DEDUP_COSINE_THRESHOLD) {
        const intentOk =
          !candidate.intent || !existing.intent || candidate.intent === existing.intent;
        if (
          intentOk &&
          entitiesMatch(candidate.coreEntity, existing.coreEntity) &&
          !modifiersDiffer(candidate.modifiers, existing.modifiers)
        ) {
          existing.mergedVariants.push(candidate.promptText);
          merged = true;
          break;
        }
      }
    }
    if (!merged) kept.push({ ...candidate, mergedVariants: [] });
  }
  return kept;
}

// ── Reddit subreddit ranking (PRD §12) ─────────────────────────────

export interface SubredditCandidate {
  name: string;
  relevance: number; // 0–1
  subscribers: number;
  recentThreads: number; // last 30 days
  competitorPresent: boolean;
}

export const SUBREDDIT_RELEVANCE_MIN = 0.6;

/**
 * Rank = relevance 70 + recent activity 20 + subscribers 10, competitor
 * absence bonus capped at 5 points. Relevance < 0.6 → omitted entirely.
 */
export function rankSubreddits(list: SubredditCandidate[]): SubredditCandidate[] {
  return list
    .filter((s) => s.relevance >= SUBREDDIT_RELEVANCE_MIN)
    .map((s) => ({
      ...s,
      _rank:
        s.relevance * 70 +
        Math.min(1, s.recentThreads / 30) * 20 +
        Math.min(1, s.subscribers / 1_000_000) * 10 +
        (s.competitorPresent ? 0 : 5),
    }))
    .sort((a, b) => b._rank - a._rank)
    .map(({ _rank, ...s }) => s as SubredditCandidate);
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}
