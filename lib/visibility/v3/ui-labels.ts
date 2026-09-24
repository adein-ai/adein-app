// Copy helpers for the v3 dashboard surfaces. Pure functions only, so the exact strings the
// status pills and captions print can be unit-tested and reviewed in one place.
// Honesty rules: a null is "not measured yet", never a zero; every score carries its sample
// count; nothing here ever says "daily scan".
import { COLLECTION_METHOD_LABELS, ENGINE_LABELS } from "./constants";
import type {
  DashboardTrendPoint,
  V3Coverage,
  V3EngineTile,
  V3EngineTileStatus,
} from "../../types";

export type TileTone = "on" | "wait" | "warn" | "off" | "addon" | "muted";

export interface TileStatusCopy {
  /** Pill text. */
  label: string;
  /** Second line under the pill, null when the pill says it all. */
  detail: string | null;
  tone: TileTone;
  /** Add-on and coming-soon tiles carry no numbers, they must not look like data. */
  showsData: boolean;
}

/** Status pill copy per engine tile status. The engine only matters for the "no surface" wording. */
export function tileStatusCopy(status: V3EngineTileStatus, engine?: string): TileStatusCopy {
  switch (status) {
    case "active":
      return { label: "Active", detail: null, tone: "on", showsData: true };
    case "queued":
      return { label: "Queued", detail: "results on the way", tone: "wait", showsData: true };
    case "pending":
      return { label: "Pending", detail: "results in a few hours", tone: "wait", showsData: true };
    case "missing":
      return { label: "Missing", detail: "no observation in this window", tone: "warn", showsData: true };
    case "no_surface":
      return {
        label: "No surface",
        detail: engine === "ai_overview" ? "no AI Overview shown" : "no answer surface shown",
        tone: "muted",
        showsData: true,
      };
    case "coming_soon":
      return { label: "Coming soon", detail: "not collected yet", tone: "off", showsData: false };
    case "addon":
      return { label: "Add-on", detail: "not in your plan yet", tone: "addon", showsData: false };
    case "not_configured":
      return { label: "Not configured", detail: "no collection path set up on the server", tone: "off", showsData: true };
    default:
      return { label: "Unknown", detail: null, tone: "muted", showsData: false };
  }
}

/** "12 of 30 samples"; "no samples yet" when nothing was expected or observed. */
export function formatSampleCount(sampleCount: number, expectedCount: number): string {
  const n = Math.max(0, Math.round(sampleCount));
  const total = Math.max(0, Math.round(expectedCount));
  if (n === 0 && total === 0) return "no samples yet";
  if (total === 0) return `${n} sample${n === 1 ? "" : "s"}`;
  return `${n} of ${total} samples`;
}

/**
 * A score or index is a number to two decimal places, or "not measured yet". Never a zero for a
 * null. Two decimals are a presentation choice so a small real move is visible; the sample count
 * always travels alongside, so this is not read as precision we do not have.
 */
export function formatScore(score: number | null | undefined): string {
  if (typeof score !== "number" || !Number.isFinite(score)) return "not measured yet";
  return score.toFixed(2);
}

/** Mention rate is stored 0..1 (or already a percentage above 1); null is "not measured yet". */
export function formatMentionRate(rate: number | null | undefined): string {
  if (typeof rate !== "number" || !Number.isFinite(rate)) return "not measured yet";
  const pct = rate <= 1 ? rate * 100 : rate;
  return `${pct.toFixed(2)}% of answers`;
}

/** "coverage 87% of expected observations"; "coverage not measured yet" before anything was expected. */
export function formatCoverage(coverage: V3Coverage | null | undefined): string {
  if (!coverage || coverage.ratio === null || coverage.expected <= 0) return "coverage not measured yet";
  const pct = Math.max(0, Math.min(1, coverage.ratio)) * 100;
  return `coverage ${pct.toFixed(2)}% of expected observations`;
}

export const COVERAGE_DENOMINATOR_NOTE =
  "Expected observations = tracked discovery prompts x engines this workspace can collect x scheduled refreshes in the window. Observed = distinct engine, prompt and day observations actually stored; an absent answer surface counts as observed, an error or an outage does not, so a gap lowers coverage instead of counting as a zero.";

/** Engines that contributed at least one sample to the headline (not merely "active" tiles). */
export function observedEngineCount(roster: readonly V3EngineTile[]): number {
  return roster.filter((t) => t.sampleCount > 0).length;
}

/** Headline percentage: "42.0%" or "not measured yet". A null never prints as 0%. */
export function formatScorePercent(scoreDisplay: number | null | undefined, digits = 2): string {
  if (typeof scoreDisplay !== "number" || !Number.isFinite(scoreDisplay)) return "not measured yet";
  return `${scoreDisplay.toFixed(digits)}%`;
}

/** Presence tier for the headline; unmeasured is its own state, not "Low presence". */
export function presenceTierCopy(scoreDisplay: number | null | undefined): { label: string; cls: string } {
  if (typeof scoreDisplay !== "number" || !Number.isFinite(scoreDisplay)) {
    return { label: "Not measured yet", cls: "is-unmeasured" };
  }
  if (scoreDisplay >= 70) return { label: "Strong presence", cls: "is-strong" };
  if (scoreDisplay >= 40) return { label: "Building presence", cls: "is-mid" };
  return { label: "Low presence", cls: "is-low" };
}

/** Why a tile is missing, in words; null for an unknown or absent reason. */
export function tileReasonCopy(reason: string | null | undefined): string | null {
  if (reason === "collector_opt_out") {
    return "Not collected: this engine has no API and the workspace opted out of the browser collector.";
  }
  return null;
}

/** "based on 412 answers across 3 engines, last 28 days" */
export function sampleSentence(sampleCount: number, engineCount: number, windowDays: number): string {
  const n = Math.max(0, Math.round(sampleCount));
  const e = Math.max(0, Math.round(engineCount));
  const d = Math.max(1, Math.round(windowDays));
  if (n === 0) return `no answers stored yet for the last ${d} days`;
  return `based on ${n} answer${n === 1 ? "" : "s"} across ${e} engine${e === 1 ? "" : "s"}, last ${d} days`;
}

/**
 * Why an engine filter shows no headline score, worded off the same sample count the line above it
 * prints. "No answers stored yet" beside "based on 12 answers across 1 engine" was a straight
 * contradiction: the sample count is stored answers, the score needs analysed ones (R4-U2).
 */
export function engineFilterNoScoreMessage(input: {
  label: string;
  /** Stored answers for this engine in the window: the tile's sampleCount, indeterminate included. */
  sampleCount: number;
  /** True when at least one of those answers carries a usable analysis. */
  hasAnalysedData: boolean;
}): string {
  const n = Math.max(0, Math.round(input.sampleCount));
  if (n === 0) return `No answers stored yet for ${input.label} in this window.`;
  const answers = `${n} answer${n === 1 ? "" : "s"} stored for ${input.label} in this window`;
  return input.hasAnalysedData
    ? `${answers}, not enough analysed yet to score.`
    : `${answers}, none analysed yet.`;
}

/** Engines with no observation in the window, as a sentence; null when every engine reported. */
export function missingEnginesCopy(roster: readonly V3EngineTile[]): string | null {
  // A tile missing for a known reason (collector opt-out) is not a gap in coverage: it is not expected.
  const gaps = roster.filter(
    (t) => (t.status === "missing" && !t.reason) || t.status === "pending" || t.status === "queued"
  );
  if (gaps.length === 0) return null;
  const names = gaps.map((t) => t.label);
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return `${list} ${gaps.length === 1 ? "has" : "have"} no observation in this window yet`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "1 Oct" from an ISO date, UTC, or "" when unparseable. */
export function shortDate(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const d = new Date(t);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

export interface OnDemandCopy {
  /** "2 of 4 runs left this month, resets 1 Oct" */
  text: string;
  remaining: number;
  exhausted: boolean;
}

export function onDemandCopy(onDemand: { used: number; limit: number; resetsOn: string } | null | undefined): OnDemandCopy | null {
  if (!onDemand || !Number.isFinite(onDemand.limit) || onDemand.limit <= 0) return null;
  const remaining = Math.max(0, onDemand.limit - Math.max(0, onDemand.used));
  const reset = shortDate(onDemand.resetsOn);
  const resetPart = reset ? `, resets ${reset}` : "";
  if (remaining === 0) {
    return { text: `No fresh checks left this month${resetPart}`, remaining, exhausted: true };
  }
  return {
    // The allowance is unchanged (4 on Standard, 8 on Pro); only the name is, so the button,
    // the counter and the plan description all call the same thing a fresh check.
    text: `${remaining} of ${onDemand.limit} fresh check${onDemand.limit === 1 ? "" : "s"} left this month${resetPart}`,
    remaining,
    exhausted: false,
  };
}

function methodLabel(method: string): string {
  return (COLLECTION_METHOD_LABELS as Record<string, string>)[method] ?? method;
}

function engineLabel(engine: string): string {
  return (ENGINE_LABELS as Record<string, string>)[engine] ?? engine;
}

/** Marker title: "collection method changed: consumer interface to API (ChatGPT)" */
export function methodChangeTitle(change: { engine: string; from: string; to: string }): string {
  return `collection method changed: ${methodLabel(change.from)} to ${methodLabel(change.to)} (${engineLabel(change.engine)})`;
}

/**
 * Where a method change sits on a trend chart, as a fraction 0..1 of the x axis. The trend's first
 * and last dates bound the axis; changes outside the window are dropped rather than pinned to an edge.
 */
export function methodChangeMarkers(
  trend: readonly DashboardTrendPoint[],
  changes: readonly { date: string; engine: string; from: string; to: string }[]
): Array<{ x: number; title: string; date: string }> {
  if (trend.length < 2 || changes.length === 0) return [];
  const start = Date.parse(trend[0].date);
  const end = Date.parse(trend[trend.length - 1].date);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return [];
  const out: Array<{ x: number; title: string; date: string }> = [];
  for (const change of changes) {
    const t = Date.parse(change.date);
    if (!Number.isFinite(t) || t < start || t > end) continue;
    out.push({ x: (t - start) / (end - start), title: methodChangeTitle(change), date: change.date });
  }
  return out;
}

/** Run status copy for the live progress strip. */
export function runStatusCopy(status: string): { label: string; tone: TileTone } {
  switch (status) {
    case "queued":
      return { label: "queued", tone: "wait" };
    case "submitted":
      return { label: "submitted to vendor", tone: "wait" };
    case "running":
      return { label: "collecting", tone: "wait" };
    case "analysing":
      return { label: "analysing", tone: "wait" };
    case "completed":
      return { label: "done", tone: "on" };
    case "partial":
      return { label: "partial", tone: "warn" };
    case "failed":
      return { label: "failed", tone: "warn" };
    case "cancelled":
      return { label: "cancelled", tone: "off" };
    case "expired":
      return { label: "expired", tone: "warn" };
    default:
      return { label: status, tone: "muted" };
  }
}

/** Preview rows are analysed after they land, so "brand hit" has a third state. */
export function brandHitCopy(mentioned: boolean | null | undefined): string {
  if (mentioned === true) return "brand hit: yes";
  if (mentioned === false) return "brand hit: no";
  return "brand hit: analysing";
}

/** Chip copy for an analysed flag with a pending third state. */
export function flagCopy(value: boolean | null | undefined, yes: string, no: string, pending = "analysing"): string {
  if (value === true) return yes;
  if (value === false) return no;
  return pending;
}

/** Verbatim verdict: analysed discovery rows only; branded rows belong to Brand Battle, pending rows to nobody yet. */
export function verbatimVerdict(
  rows: ReadonlyArray<{ brandMentioned: boolean | null; isBranded: boolean }>
): { counted: number; mentioned: number; absent: number; pending: number; branded: number } {
  let mentioned = 0;
  let absent = 0;
  let pending = 0;
  let branded = 0;
  for (const row of rows) {
    if (row.isBranded) {
      branded += 1;
      continue;
    }
    if (row.brandMentioned === true) mentioned += 1;
    else if (row.brandMentioned === false) absent += 1;
    else pending += 1;
  }
  return { counted: mentioned + absent, mentioned, absent, pending, branded };
}

/** EngineLogo ids differ from engine ids for the two Google surfaces. */
export function engineLogoId(engine: string): string {
  if (engine === "ai_overview") return "google-ai-overviews";
  if (engine === "ai_mode") return "google-ai-mode";
  return engine;
}

/** Roster tiles that are real columns: engines this workspace can collect from, never an upsell,
 *  a roadmap slot, or an engine missing for a stated reason (collector opt-out). */
export function entitledTiles(roster: readonly V3EngineTile[]): V3EngineTile[] {
  return roster.filter((t) => t.status !== "addon" && t.status !== "coming_soon" && !t.reason);
}

/**
 * Sample line inputs for the hero and Overview: under an engine filter the number shown is that
 * engine's own score, so the line beneath it counts that engine's answers across one engine.
 */
export function sampleLineFor(v3: {
  sampleCount: number;
  roster: readonly V3EngineTile[];
  engineFilter?: { engine: string; sampleCount: number };
}): { sampleCount: number; engineCount: number } {
  if (v3.engineFilter) {
    return { sampleCount: v3.engineFilter.sampleCount, engineCount: v3.engineFilter.sampleCount > 0 ? 1 : 0 };
  }
  return { sampleCount: v3.sampleCount, engineCount: observedEngineCount(v3.roster) };
}

// --- v3 metric copy (2026-09-08 scan rebuild) --------------------------------------------

/**
 * The two headline metrics answer different questions and must never be described as one.
 * Prominence is the one people misread, so its explanation says what it is NOT.
 */
export const METRIC_COPY = {
  visibility: {
    label: "Visibility",
    unit: "%",
    blurb: "How often your brand appears at all: the share of analysed answers that mention it.",
  },
  prominence: {
    label: "Prominence",
    unit: " pts",
    blurb:
      "How often your brand appears near the beginning of answers, not how often it appears overall. An earlier mention counts for more; an answer with no mention counts as zero.",
  },
} as const;

export type MetricKey = keyof typeof METRIC_COPY;

export const SMOOTHED_PROMINENCE_LABEL = "Smoothed prominence trend";

/**
 * Deliberately does not say "28-day rolling average". Smoothing carries a share of every
 * previous published value forward; it is not an average over a fixed number of days.
 */
export const SMOOTHED_PROMINENCE_NOTE =
  "Each published value carries 30% of the newest reading and 70% of the previous trend, so a single unusual period moves the line a little rather than a lot. The unsmoothed values stay available.";

/**
 * "28-day window to 8 Sep 2026 · 360 answers analysed"
 *
 * Deliberately says window, not period. The window is how far back we look; it does not assert
 * that an account has that much history, which is what rule 3 forbids. The answer count is the
 * honest measure of how much is actually behind the figure and always travels with it.
 */
export function periodLine(periodStart: string, periodEnd: string, analysedAnswers: number): string {
  const start = new Date(periodStart);
  const end = new Date(periodEnd);
  const days = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86_400_000));
  const endLabel = end.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const answers = `${analysedAnswers} answer${analysedAnswers === 1 ? "" : "s"}`;
  return `${days}-day window to ${endLabel} · ${answers} analysed`;
}

/**
 * A reporting window is how far back we look, not how much history exists. A two-week-old
 * account on a 28-day window has 28 days of window and far less than 28 days of answers, and
 * the dashboard must say so rather than implying the period is full.
 */
export function windowCoverageNote(analysedAnswers: number, expectedAnswers: number): string | null {
  if (expectedAnswers <= 0 || analysedAnswers >= expectedAnswers) return null;
  return `This period is still filling: ${analysedAnswers} of about ${expectedAnswers} expected answers so far.`;
}

/** What a mention's evidence kind means, for the drill-down. */
export const EVIDENCE_COPY: Record<string, string> = {
  unambiguous: "The brand name appeared and is not an ordinary word.",
  proper_noun: "Capitalised mid-sentence, so it is being used as a name.",
  possessive: "Used possessively, as in \"the brand's serum\".",
  brand_marker: "Introduced as a brand, for example \"by\" or \"offers\".",
  list_item: "Heads a recommendation in a list.",
  corroborated: "Confirmed by another signal in the same answer.",
};

export const POSITION_UNAVAILABLE_NOTE =
  "Mentioned, but we could not determine where in the answer. Counted in visibility and left out of prominence rather than scored as absent.";

/** Fresh checks report themselves. This is the wording the button and the result share. */
export const FRESH_CHECK_LABEL = "Run a fresh check";
export const FRESH_CHECK_BLURB =
  "A fresh check queries the engines now and shows you its own result, with its own timestamp and evidence. It does not change your published visibility, which updates on schedule from a complete batch.";

export const METHODOLOGY_BREAK_NOTE =
  "How this is measured changed here. Periods on either side of this point are not directly comparable.";

/** Caption for an engine tile while a scan is running; null when no scan is running. */
export function liveTileCopy(state: "updated" | "updating" | "no_result" | null | undefined): string | null {
  if (state === "updated") return "Updated in this scan";
  if (state === "updating") return "Updating";
  if (state === "no_result") return "No usable answer this scan";
  return null;
}
