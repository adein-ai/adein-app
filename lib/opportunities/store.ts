import { getWorkspacePlan, SCORECARD_WEEKLY_OPENS } from "@/lib/plan";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isDryRunWorkspace } from "@/lib/visibility/v3/dry-run";
import type { OpportunityCandidate } from "./detectors";
import { FAILURE_TEXT, toPublicGrounding, type Grounding, type PublicGrounding } from "./grounding/validate";
import {
  actionLabelFor,
  controlFor,
  estimatedGain,
  fixStepsFor,
  REC_TYPES,
  roiStars,
  type ActionLabel,
  type Confidence,
  type DisplayPriority,
  type RecType,
} from "./rec-types";
import type { TopicOpportunity } from "./scoring";
import type { WorkAnalysis } from "./refresh";

/** Stored labels from before Recommendation Quality V1 read as the nearest new label. */
function priorityOf(raw: unknown): DisplayPriority {
  const v = String(raw ?? "");
  if (v === "Critical" || v === "Strategic" || v === "Lower impact" || v === "Early signal") return v;
  return v === "Quick Win" ? "Strategic" : "Lower impact";
}

/** Ranking used by the list AND the unlock check: rank score, then in-house first. */
type Rankable = { id?: string; rankScore: number; recType: RecType; gapType: string; control?: string | null };

/** The stored label wins (a competitor-site citation card is in-house); else the type default. */
const controlOf = (r: Rankable) => r.control ?? controlFor(r.recType, r.gapType);

export function compareRank(a: Rankable, b: Rankable): number {
  return (
    b.rankScore - a.rankScore ||
    Number(controlOf(b) === "in_house") - Number(controlOf(a) === "in_house") ||
    // Stable last resort so the list and the unlock check always agree.
    String(a.id ?? "").localeCompare(String(b.id ?? ""))
  );
}

export interface OpportunityRow {
  id: string;
  recType: RecType;
  gapType: string;
  dedupKey: string;
  category: string;
  title: string;
  recommendation: string;
  whyThisExists: string;
  expectedOutcome: string;
  evidence: unknown[];
  impact: number;
  previousImpact: number | null;
  impactBreakdown: Record<string, number>;
  confidence: Confidence;
  confidenceSources: string;
  effort: string;
  difficulty: string;
  estimatedGain: string;
  displayPriority: string;
  roiStars: number;
  recommendedOwner: string;
  blockedBy: string | null;
  affectedUrl: string | null;
  affectedPlatform: string | null;
  affectedCompetitor: string | null;
  affectedTopic: string | null;
  affectedPrompts: string[];
  status: string;
  firstDetectedAt: string;
  lastSeenAt: string;
  viewedAt: string | null;
  fixedAt: string | null;
  brief: string | null;
  briefGeneratedAt: string | null;
  briefUpdatedAt: string | null;
  briefRegeneratedAt: string | null;
  briefUsedBrandKit: boolean | null;
  locked: boolean;
  critical: boolean;
  /** Where the change happens: on-site, earned media, listing, community, customer advocacy, setup. */
  actionLabel: ActionLabel;
  /** Brief written before grounding changed this card; regenerating it is free. */
  briefStale: boolean;
  fixedButtonLabel: string;
  fixSteps: string[];
  rankScore: number;
  /** Grounding V1, customer-safe subset; null on rows stored before it shipped. */
  grounding: PublicGrounding | null;
}

export interface QuotaState {
  plan: string;
  opensUsed: number;
  opensLimit: number;
  weekStart: string;
}

export function weekStartMondayUtc(now: Date = new Date()): Date {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = d.getUTCDay(); // 0 Sun … 6 Sat
  const diff = day === 0 ? 6 : day - 1;
  d.setUTCDate(d.getUTCDate() - diff);
  return d;
}

type StoredCandidate = OpportunityCandidate & { grounding?: Grounding; priority?: DisplayPriority };

function candidateToRow(candidate: StoredCandidate) {
  const meta = REC_TYPES[candidate.recType];
  return {
    rec_type: candidate.recType,
    gap_type: candidate.gapType,
    dedup_key: candidate.dedupKey,
    detector_version: candidate.detectorVersion,
    category: meta.category,
    title: candidate.title.slice(0, 200),
    recommendation: candidate.recommendation,
    why_this_exists: candidate.whyThisExists,
    expected_outcome: candidate.expectedOutcome,
    evidence: candidate.evidence,
    impact: candidate.impact,
    impact_breakdown: candidate.impactBreakdown,
    confidence: candidate.confidence,
    confidence_sources: candidate.confidenceSources,
    effort: meta.effort,
    difficulty: meta.difficulty,
    estimated_gain: estimatedGain(candidate.impact),
    display_priority: candidate.priority ?? "Lower impact",
    roi_stars: roiStars(candidate.impact, meta.effort),
    recommended_owner: meta.owner,
    affected_url: candidate.affectedUrl ?? null,
    affected_platform: candidate.affectedPlatform ?? null,
    affected_competitor: candidate.affectedCompetitor ?? null,
    affected_topic: candidate.affectedTopic ?? null,
    affected_prompts: candidate.affectedPrompts,
    ...(candidate.grounding ? { grounding: candidate.grounding } : {}),
  };
}

/** Founder decision 2026-10-09: checks never hide a card. Legacy held rows reopen. */
export function nextStatus(
  current: string | null,
  _passed: boolean | undefined,
  wasViewed = false
): string | null {
  if (current === null) return "detected";
  if (current === "held") return wasViewed ? "viewed" : "detected";
  return null;
}

/** Defense in depth: a future detector cannot accidentally reintroduce hidden cards. */
function asVisibleCandidate(candidate: StoredCandidate): StoredCandidate {
  const grounding = candidate.grounding;
  if (!grounding || grounding.validation.passed) return candidate;
  const reason = grounding.holdDetail ?? grounding.validation.failures.map((failure) => FAILURE_TEXT[failure]).join(" ");
  return {
    ...candidate,
    confidence: "low",
    priority: "Early signal",
    grounding: {
      ...grounding,
      earlySignal: [grounding.earlySignal, reason || "This recommendation could not be fully verified; review the evidence before acting."].filter(Boolean).join(" "),
      criticalEligible: false,
      validation: { passed: true, failures: [] },
    },
  };
}

/**
 * Upsert detected candidates. Existing (non-archived) dedup keys are refreshed
 * in place (last_seen_at, impact, evidence); new keys are inserted.
 * Returns storageAvailable=false when the table is missing (pre-migration).
 */
/**
 * A brief is outdated when grounding changed what the card asks for: a different
 * mode (new page -> improve existing), different target pages, different
 * verified steps, or a changed early-signal condition. A brief follows all of
 * those fields, so retaining it after any of them changes would present old
 * work as if it still matched the card.
 */
export function groundingDirectionChanged(before: unknown, after: Grounding | undefined): boolean {
  if (!after) return false;
  const b = before && typeof before === "object" ? (before as Record<string, unknown>) : null;
  if (!b) return after.mode !== null; // written before grounding existed
  const ordered = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
  const unordered = (v: unknown) => ordered(v).sort();
  const structured = (v: unknown) => (Array.isArray(v) ? JSON.stringify(v) : "[]");
  return (
    (b.mode ?? null) !== after.mode ||
    JSON.stringify(unordered(b.matchedUrls)) !== JSON.stringify(unordered(after.matchedUrls)) ||
    JSON.stringify(ordered(b.changes)) !== JSON.stringify(ordered(after.changes)) ||
    JSON.stringify(unordered(b.placementUrls)) !== JSON.stringify(unordered(after.placementUrls)) ||
    structured(b.benchmarks) !== structured(after.benchmarks) ||
    structured(b.competitorSources) !== structured(after.competitorSources) ||
    String(b.hostedBy ?? "") !== String(after.hostedBy ?? "") ||
    String(b.earlySignal ?? "") !== String(after.earlySignal ?? "")
  );
}

export async function upsertCandidates(
  workspaceId: string,
  candidates: StoredCandidate[]
): Promise<{ storageAvailable: boolean; inserted: number; refreshed: number; failed: number; staleBriefIds: string[] }> {
  const staleBriefIds: string[] = [];
  const supabase = getSupabaseAdmin();
  if (!supabase) return { storageAvailable: false, inserted: 0, refreshed: 0, failed: 0, staleBriefIds };

  // The grounding column is required to persist the evidence and early-signal reason.
  const { error: probeError } = await supabase.from("opportunities").select("grounding").limit(1);
  if (probeError) {
    return { storageAvailable: false, inserted: 0, refreshed: 0, failed: 0, staleBriefIds };
  }
  const groundingStorage = true;

  const { data: existing, error } = await supabase
    .from("opportunities")
    .select("id, dedup_key, impact, status, viewed_at, grounding, brief, brief_meta, title, recommendation, why_this_exists, affected_prompts")
    .eq("workspace_id", workspaceId)
    .neq("status", "archived");
  if (error) return { storageAvailable: false, inserted: 0, refreshed: 0, failed: 0, staleBriefIds };

  const byKey = new Map(existing?.map((row) => [String(row.dedup_key), row]) ?? []);
  let inserted = 0;
  let refreshed = 0;
  let failed = 0;
  const nowIso = new Date().toISOString();

  for (const rawCandidate of candidates) {
    const candidate = asVisibleCandidate(rawCandidate);
    const row = candidateToRow(groundingStorage ? candidate : { ...candidate, grounding: undefined });
    const found = byKey.get(candidate.dedupKey);
    const passed = groundingStorage ? candidate.grounding?.validation.passed : undefined;
    if (found) {
      const status = nextStatus(String(found.status), passed, Boolean(found.viewed_at));
      const briefMeta = found.brief_meta && typeof found.brief_meta === "object" ? (found.brief_meta as Record<string, unknown>) : {};
      const activeStatus = ["detected", "viewed", "in_progress"].includes(String(status ?? found.status));
      const briefInputsChanged =
        briefMeta.stale === true ||
        groundingDirectionChanged(found.grounding, candidate.grounding) ||
        String(found.title ?? "") !== String(row.title ?? "") ||
        String(found.recommendation ?? "") !== String(row.recommendation ?? "") ||
        String(found.why_this_exists ?? "") !== String(row.why_this_exists ?? "") ||
        JSON.stringify(Array.isArray(found.affected_prompts) ? found.affected_prompts.map(String) : []) !==
          JSON.stringify(Array.isArray(row.affected_prompts) ? row.affected_prompts.map(String) : []);
      const staleBrief = Boolean(found.brief) && briefInputsChanged && activeStatus;
      const { error: updateError } = await supabase
        .from("opportunities")
        .update({
          ...row,
          ...(status ? { status } : {}),
          // Returning from a legacy held state: let the customer open it normally.
          ...(status && found.status === "held" ? { viewed_counted: false } : {}),
          previous_impact: Number(found.impact),
          last_seen_at: nowIso,
          ...(staleBrief && briefMeta.stale !== true ? { brief_meta: { ...briefMeta, stale: true } } : {}),
        })
        .eq("id", found.id);
      if (updateError) failed += 1;
      else {
        refreshed += 1;
        if (staleBrief) staleBriefIds.push(String(found.id));
      }
    } else {
      const { error: insertError } = await supabase.from("opportunities").insert({
        workspace_id: workspaceId,
        ...row,
        status: nextStatus(null, passed),
        last_seen_at: nowIso,
      });
      if (insertError) failed += 1;
      else inserted += 1;
    }
  }

  // Auto-archive stale rows (not seen in 30 days), and fixed/dismissed cleanup.
  const staleBefore = new Date();
  staleBefore.setUTCDate(staleBefore.getUTCDate() - 30);
  await supabase
    .from("opportunities")
    .update({ status: "archived", archived_at: nowIso })
    .eq("workspace_id", workspaceId)
    .in("status", groundingStorage ? ["detected", "viewed", "in_progress", "held"] : ["detected", "viewed", "in_progress"])
    .lt("last_seen_at", staleBefore.toISOString());

  return { storageAvailable: true, inserted, refreshed, failed, staleBriefIds };
}

/** Topic opportunities from the last refresh (table from the Recommendation Quality migration). */
export async function saveTopicOpportunities(workspaceId: string, topics: TopicOpportunity[], analysis: WorkAnalysis): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;
  const { error } = await supabase
    .from("opportunity_topics")
    .upsert({ workspace_id: workspaceId, topics, analysis, updated_at: new Date().toISOString() }, { onConflict: "workspace_id" });
  return !error;
}

/** Client-safe analysis state: incomplete-data notice and observations. */
export interface PublicAnalysis {
  incomplete: { reason: "sparse_data"; answers: number; engines: number } | null;
  observations: Array<{ text: string; prompts: string[] }>;
}

export async function loadTopicOpportunities(workspaceId: string): Promise<{ topics: TopicOpportunity[]; analysis: PublicAnalysis }> {
  const empty = { topics: [], analysis: { incomplete: null, observations: [] } };
  const supabase = getSupabaseAdmin();
  if (!supabase) return empty;
  const { data, error } = await supabase
    .from("opportunity_topics")
    .select("topics, analysis")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (error || !data) return empty;
  const topics = Array.isArray(data.topics)
    ? (data.topics as TopicOpportunity[]).filter((t) => t && typeof t.topic === "string" && Array.isArray(t.prompts))
    : [];
  const a = (data.analysis ?? {}) as Partial<WorkAnalysis>;
  const inc = a.incomplete;
  return {
    topics,
    analysis: {
      incomplete:
        inc && inc.reason === "sparse_data" && Number.isFinite(inc.answers) && Number.isFinite(inc.engines)
          ? { reason: "sparse_data", answers: Number(inc.answers), engines: Number(inc.engines) }
          : null,
      observations: Array.isArray(a.observations)
        ? a.observations
            .filter((o) => o && typeof o.text === "string")
            .slice(0, 6)
            .map((o) => ({ text: String(o.text), prompts: Array.isArray(o.prompts) ? o.prompts.map(String).slice(0, 5) : [] }))
        : [],
    },
  };
}

function mapRow(row: Record<string, unknown>): OpportunityRow {
  const recType = String(row.rec_type) as RecType;
  const meta = REC_TYPES[recType] ?? REC_TYPES.content_gap;
  const impact = Number(row.impact ?? 0);
  const confidence = String(row.confidence ?? "medium") as Confidence;
  const grounding = toPublicGrounding(row.grounding);
  return {
    id: String(row.id),
    recType,
    gapType: String(row.gap_type ?? ""),
    dedupKey: String(row.dedup_key ?? ""),
    category: String(row.category ?? meta.category),
    title: String(row.title ?? ""),
    recommendation: String(row.recommendation ?? ""),
    whyThisExists: String(row.why_this_exists ?? ""),
    expectedOutcome: String(row.expected_outcome ?? ""),
    evidence: Array.isArray(row.evidence) ? row.evidence : [],
    impact,
    previousImpact: row.previous_impact === null ? null : Number(row.previous_impact),
    impactBreakdown: (row.impact_breakdown ?? {}) as Record<string, number>,
    confidence,
    confidenceSources: String(row.confidence_sources ?? ""),
    effort: String(row.effort ?? meta.effort),
    difficulty: String(row.difficulty ?? meta.difficulty),
    estimatedGain: String(row.estimated_gain ?? "Medium"),
    displayPriority: priorityOf(row.display_priority),
    roiStars: Number(row.roi_stars ?? 3),
    recommendedOwner: String(row.recommended_owner ?? meta.owner),
    blockedBy: row.blocked_by ? String(row.blocked_by) : null,
    affectedUrl: row.affected_url ? String(row.affected_url) : null,
    affectedPlatform: row.affected_platform ? String(row.affected_platform) : null,
    affectedCompetitor: row.affected_competitor ? String(row.affected_competitor) : null,
    affectedTopic: row.affected_topic ? String(row.affected_topic) : null,
    affectedPrompts: Array.isArray(row.affected_prompts)
      ? row.affected_prompts.map(String)
      : [],
    status: String(row.status ?? "detected"),
    firstDetectedAt: String(row.first_detected_at ?? ""),
    lastSeenAt: String(row.last_seen_at ?? ""),
    viewedAt: row.viewed_at ? String(row.viewed_at) : null,
    fixedAt: row.fixed_at ? String(row.fixed_at) : null,
    brief: row.brief ? String(row.brief) : null,
    briefGeneratedAt: row.brief_generated_at ? String(row.brief_generated_at) : null,
    briefUpdatedAt: row.brief_updated_at ? String(row.brief_updated_at) : null,
    briefRegeneratedAt: row.brief_regenerated_at
      ? String(row.brief_regenerated_at)
      : null,
    briefUsedBrandKit:
      row.brief_meta && typeof row.brief_meta === "object"
        ? Boolean((row.brief_meta as Record<string, unknown>).usedBrandKit)
        : null,
    locked: false,
    critical: priorityOf(row.display_priority) === "Critical",
    actionLabel: actionLabelFor(recType, String(row.gap_type ?? ""), grounding?.control),
    briefStale:
      Boolean(row.brief) &&
      Boolean(row.brief_meta && typeof row.brief_meta === "object" && (row.brief_meta as Record<string, unknown>).stale === true),
    // A placement on someone else's page is placed, not published; an existing page is updated.
    fixedButtonLabel:
      recType === "content_gap" && String(row.gap_type ?? "") === "citation"
        ? "Mark as placed"
        : grounding?.mode === "improve" || grounding?.mode === "consolidate"
          ? "Mark as updated"
          : meta.fixedButtonLabel,
    fixSteps: fixStepsFor(recType, String(row.gap_type ?? ""), grounding?.mode, grounding?.findings, {
      competitorSite: grounding?.competitorSite,
      pageFixes: grounding?.pageFixes,
      hostedBy: grounding?.hostedBy,
      changes: grounding?.changes,
    }),
    // Confidence is already inside the opportunity score.
    rankScore: impact,
    grounding,
  };
}

/** A candidate as the dashboard would show it, without storing it (preview scripts only). */
export function previewRow(candidate: StoredCandidate, id: string, nowIso: string): OpportunityRow {
  return mapRow({ ...candidateToRow(candidate), id, status: "detected", first_detected_at: nowIso, last_seen_at: nowIso });
}

/** PRD 6: mark dependent recs Blocked-By instead of hiding them. */
function applyBlockedBy(rows: OpportunityRow[]): OpportunityRow[] {
  const cannibalByUrl = new Map<string, OpportunityRow>();
  for (const row of rows) {
    if (row.recType === "cannibalization_fix" && row.affectedUrl &&
        ["detected", "viewed", "in_progress"].includes(row.status)) {
      cannibalByUrl.set(row.affectedUrl, row);
    }
  }
  return rows.map((row) => {
    if (
      (row.recType === "onpage_rewrite" || row.recType === "content_gap") &&
      row.affectedUrl &&
      cannibalByUrl.has(row.affectedUrl) &&
      cannibalByUrl.get(row.affectedUrl)!.id !== row.id
    ) {
      return { ...row, blockedBy: cannibalByUrl.get(row.affectedUrl)!.id };
    }
    return row;
  });
}

/** Server-side redaction of locked (over-quota) cards. */
function redact(row: OpportunityRow): OpportunityRow {
  return {
    ...row,
    locked: true,
    title: `${REC_TYPES[row.recType]?.label ?? "Opportunity"} detected`,
    recommendation: "Upgrade to unlock this recommendation.",
    whyThisExists: "",
    expectedOutcome: "",
    evidence: [],
    affectedPrompts: [],
    affectedUrl: null,
    affectedCompetitor: null,
    fixSteps: [],
    brief: null,
    grounding: null,
  };
}

export async function getOpportunity(
  workspaceId: string,
  opportunityId: string
): Promise<OpportunityRow | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("opportunities")
    .select("*")
    .eq("workspace_id", workspaceId)
    .eq("id", opportunityId)
    .maybeSingle();
  if (error || !data) return null;
  return mapRow(data);
}

/** Weekly card opens. Dry-run brands see every card: no lock, no limit (founder rule). */
async function opensLimitFor(workspaceId: string, plan: keyof typeof SCORECARD_WEEKLY_OPENS): Promise<number> {
  const supabase = getSupabaseAdmin();
  if (supabase && (await isDryRunWorkspace(supabase, workspaceId).catch(() => false))) return 100; // the claim_opportunity_view RPC rejects limits above 100
  return SCORECARD_WEEKLY_OPENS[plan] ?? 3;
}

export async function listOpportunities(workspaceId: string): Promise<{
  storageAvailable: boolean;
  active: OpportunityRow[];
  resolved: OpportunityRow[];
  quota: QuotaState;
  lockedCount: number;
  topics: TopicOpportunity[];
  analysis: PublicAnalysis;
}> {
  const plan = await getWorkspacePlan(workspaceId);
  const opensLimit = await opensLimitFor(workspaceId, plan);
  const weekStart = weekStartMondayUtc();
  const emptyQuota: QuotaState = {
    plan,
    opensUsed: 0,
    opensLimit,
    weekStart: weekStart.toISOString(),
  };

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return { storageAvailable: false, active: [], resolved: [], quota: emptyQuota, lockedCount: 0, topics: [], analysis: { incomplete: null, observations: [] } };
  }

  const { data, error } = await supabase
    .from("opportunities")
    .select("*")
    .eq("workspace_id", workspaceId)
    .neq("status", "archived")
    .order("impact", { ascending: false });
  if (error) {
    return { storageAvailable: false, active: [], resolved: [], quota: emptyQuota, lockedCount: 0, topics: [], analysis: { incomplete: null, observations: [] } };
  }

  const rows = applyBlockedBy((data ?? []).map(mapRow)).sort((a, b) =>
    compareRank({ ...a, control: a.grounding?.control }, { ...b, control: b.grounding?.control })
  );
  const active = rows.filter((r) =>
    ["detected", "viewed", "in_progress"].includes(r.status)
  );
  const resolved = rows.filter((r) => ["fixed", "dismissed"].includes(r.status));

  const opensUsed = rows.filter(
    (r) =>
      r.status !== "held" && // a card the customer can no longer see never uses an open
      r.viewedAt &&
      new Date(r.viewedAt).getTime() >= weekStart.getTime() &&
      (data ?? []).find((d) => String(d.id) === r.id)?.viewed_counted === true
  ).length;

  // A card is open (unredacted) if: already viewed/in-progress/critical, or
  // quota still has room for NEW opens beyond the already-opened ones.
  let newOpensAvailable = Math.max(0, opensLimit - opensUsed);
  let lockedCount = 0;
  const redacted = active.map((row) => {
    const alreadyOpen =
      row.status !== "detected" || row.critical || row.viewedAt !== null;
    if (alreadyOpen) return row;
    if (newOpensAvailable > 0) {
      // Each remaining weekly open unlocks exactly one un-viewed card's
      // detail; everything beyond that ships redacted so full content never
      // reaches the network payload past the quota.
      newOpensAvailable -= 1;
      return row;
    }
    lockedCount += 1;
    return redact(row);
  });

  return {
    storageAvailable: true,
    active: redacted,
    resolved,
    quota: { plan, opensUsed, opensLimit, weekStart: weekStart.toISOString() },
    lockedCount,
    ...(await loadTopicOpportunities(workspaceId)),
  };
}

export async function transitionStatus(
  workspaceId: string,
  opportunityId: string,
  action: "viewed" | "in_progress" | "fixed" | "dismissed"
): Promise<{ ok: boolean; error?: string }> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { ok: false, error: "Storage unavailable" };

  const { data: row, error } = await supabase
    .from("opportunities")
    .select("id, status, impact, display_priority, viewed_at, viewed_counted")
    .eq("workspace_id", workspaceId)
    .eq("id", opportunityId)
    .maybeSingle();
  if (error) return { ok: false, error: "Storage unavailable, apply the latest migration" };
  if (!row || row.status === "held" || row.status === "archived") {
    return { ok: false, error: "Opportunity not found" };
  }

  const nowIso = new Date().toISOString();

  if (action === "viewed") {
    if (row.viewed_at) return { ok: true }; // idempotent, never double-counts
    const critical = priorityOf(row.display_priority) === "Critical";
    if (!critical) {
      const plan = await getWorkspacePlan(workspaceId);
      const opensLimit = await opensLimitFor(workspaceId, plan);
      const weekStart = weekStartMondayUtc().toISOString();
      const { count } = await supabase
        .from("opportunities")
        .select("id", { count: "exact", head: true })
        .eq("workspace_id", workspaceId)
        .eq("viewed_counted", true)
        .neq("status", "held")
        .gte("viewed_at", weekStart);
      if ((count ?? 0) >= opensLimit) {
        return { ok: false, error: `Weekly open limit reached (${opensLimit}). Resets Monday.` };
      }
      // The list unlocks the TOP-ranked un-viewed rows; a direct API call on a
      // redacted row must not bypass that and shuffle the unlocked set.
      const remaining = Math.max(0, opensLimit - (count ?? 0));
      // Same ordering as the list, including the stored control label. Before the
      // grounding migration the column is missing: fall back to the type default.
      const withControl = await supabase
        .from("opportunities")
        .select("id, impact, confidence, rec_type, gap_type, control:grounding->>control")
        .eq("workspace_id", workspaceId)
        .eq("status", "detected")
        .is("viewed_at", null)
        .neq("display_priority", "Critical");
      const candidates = (
        withControl.error
          ? (
              await supabase
                .from("opportunities")
                .select("id, impact, confidence, rec_type, gap_type")
                .eq("workspace_id", workspaceId)
                .eq("status", "detected")
                .is("viewed_at", null)
                .neq("display_priority", "Critical")
            ).data
          : withControl.data
      ) as Array<Record<string, unknown>> | null;
      if (candidates) {
        // Same ranking the list uses (the opportunity score), the
        // unlocked set must match what listOpportunities left unredacted.
        const unlockable = candidates
          .map((c) => ({
            id: String(c.id),
            recType: String(c.rec_type) as RecType,
            gapType: String(c.gap_type ?? ""),
            control: typeof c.control === "string" ? c.control : null,
            rankScore: Number(c.impact),
          }))
          .sort(compareRank)
          .slice(0, remaining);
        if (!unlockable.some((u) => u.id === String(opportunityId))) {
          return {
            ok: false,
            error: "This card isn't unlocked yet, open your highest-impact cards first.",
          };
        }
      }
    }
    // Serialize the final quota check and write in Postgres. Two concurrent
    // requests must never both pass the same stale count.
    const plan = await getWorkspacePlan(workspaceId);
    const opensLimit = await opensLimitFor(workspaceId, plan);
    const { data: claimed, error: claimError } = await supabase.rpc("claim_opportunity_view", {
      p_workspace_id: workspaceId,
      p_opportunity_id: opportunityId,
      p_week_start: weekStartMondayUtc().toISOString(),
      p_opens_limit: opensLimit,
    });
    if (claimError) return { ok: false, error: "Recommendation opens are temporarily unavailable" };
    if (claimed !== true) return { ok: false, error: `Weekly open limit reached (${opensLimit}). Resets Monday.` };
    return { ok: true };
  }

  // A locked card's id is present in the redacted list. Never let a direct
  // status call move it to an unredacted active/resolved state without opening it.
  if (row.status === "detected") {
    return { ok: false, error: "Open this recommendation before changing its status" };
  }

  const updates: Record<string, unknown> = { status: action };
  if (action === "fixed") updates.fixed_at = nowIso;
  if (action === "dismissed") {
    updates.dismissed_at = nowIso;
    updates.dismissed_reason = "not_relevant";
  }
  const { data: moved } = await supabase
    .from("opportunities")
    .update(updates)
    .eq("workspace_id", workspaceId)
    .eq("id", opportunityId)
    .in("status", ["detected", "viewed", "in_progress"])
    .select("id");
  // Idempotent as before (a double click is fine), but a row that did not move
  // (already fixed, held, archived) never creates a shipped task.
  if (!moved || moved.length === 0) return { ok: true };

  if (action === "fixed") {
    // "Fixed" = "mark as shipped": create the task directly as shipped with
    // scope frozen + baseline captured now. Best-effort, never blocks the
    // scorecard flow (tasks tables may predate their migration).
    try {
      const opportunity = await getOpportunity(workspaceId, opportunityId);
      if (opportunity) {
        const { createTaskFromOpportunity } = await import("@/lib/tasks/store");
        await createTaskFromOpportunity(workspaceId, opportunity, { ship: true });
      }
    } catch {
      // ignore
    }
  }
  return { ok: true };
}
