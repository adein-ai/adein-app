import { embedTexts } from "@/lib/llm/embeddings";
import { getWorkspaceAccess } from "@/lib/billing/entitlements";
import { getWorkspacePlan } from "@/lib/plan";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { loadWorkspaceContext } from "@/lib/workspace-data";
import { classifyCandidatesDetailed } from "./classify";
import { citationReverseLookup, type GapCandidate } from "./mining";
import {
  canonicalPromptForm,
  confidenceFor,
  dedupeCandidates,
  discoverySignalScore,
  normalizePromptText,
  passesQualityGate,
  rankSubreddits,
  trackingPriority,
  RELEVANCE_REJECT_BELOW,
  type SourceSignals,
} from "./scoring";
import {
  fetchAutocomplete,
  fetchLlmBrainstorm,
  fetchRedditThreads,
  fetchSubredditInfo,
  fetchTrends,
  redditConfigured,
  trendsDirectionFor,
  type RedditThread,
} from "./sources";
import { volumeConnected } from "./volume";

// Discovery run pipeline: sources → quality gate → classify (batched Haiku) →
// relevance gate → dedup (cross-run) → two-score ranking → Reddit recs →
// surface top 20/40 by plan. Runs are keyed (manual:date / weekly:YYYY-W## /
// onboarding:v1) with a transactional claim, concurrency-safe by design.

export const SURFACE_COUNT = { standard: 20, pro: 40 } as const;
export const PENDING_EXPIRY_DAYS = 30;
export const REJECTION_SUPPRESS_DAYS = 60;
/** A run holding its lock longer than this crashed; its row is reclaimable. */
export const STALE_LOCK_MINUTES = 15;
/** Reddit /about lookups are throttled to ~1/s, so the fan-out is capped. */
const SUBREDDIT_LOOKUP_BUDGET = 20;
const SUBREDDITS_PER_CANDIDATE = 4;

export function isoWeekKey(now: Date): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `weekly:${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

export function runKeyFor(trigger: "manual" | "weekly" | "onboarding", now: Date): string {
  if (trigger === "manual") return `manual:${now.toISOString().slice(0, 10)}`;
  if (trigger === "weekly") return isoWeekKey(now);
  return "onboarding:v1";
}

/** Deterministic per-workspace jitter in [-90, +90] minutes. */
export function jitterMinutes(workspaceId: string): number {
  let hash = 0;
  for (const ch of workspaceId) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return (Math.abs(hash) % 181) - 90;
}

/**
 * Weekly gate: Monday 03:00 UTC ± jitter has passed this week. A missed
 * window runs at the next eligible invocation, the unique run key guarantees
 * once per week.
 */
export function weeklyDiscoveryDue(workspaceId: string, now: Date): boolean {
  const day = now.getUTCDay() || 7; // Mon=1
  if (day !== 1) return false;
  const monday = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 3, 0, 0)
  );
  const scheduled = new Date(monday.getTime() + jitterMinutes(workspaceId) * 60_000);
  return now.getTime() >= scheduled.getTime();
}

/** Onboarding inserts a queued row; the next cron executes it (no fire-and-forget). */
export async function queueOnboardingRun(workspaceId: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;
  try {
    await supabase.from("prompt_discovery_runs").insert({
      workspace_id: workspaceId,
      trigger: "onboarding",
      run_key: "onboarding:v1",
      status: "queued",
    });
  } catch {
    // duplicate or table missing, fine
  }
}

export interface RunOutcome {
  ok: boolean;
  status: "completed" | "partial" | "failed" | "duplicate" | "unavailable";
  surfaced: number;
  error?: string;
}

export async function runDiscovery(
  workspaceId: string,
  trigger: "manual" | "weekly" | "onboarding",
  now: Date = new Date(),
  existingRunId?: string
): Promise<RunOutcome> {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return { ok: false, status: "unavailable", surfaced: 0, error: "Storage unavailable" };
  }

  const runKey = runKeyFor(trigger, now);
  const runnerId = `runner-${now.getTime()}`;

  // Transactional claim: insert (unique run_key) or claim an existing queued row.
  let runId: string;
  if (!existingRunId) {
    const { data: inserted, error: insertError } = await supabase
      .from("prompt_discovery_runs")
      .insert({
        workspace_id: workspaceId,
        trigger,
        run_key: runKey,
        status: "running",
        locked_at: now.toISOString(),
        locked_by: runnerId,
        started_at: now.toISOString(),
      })
      .select("id")
      .single();
    if (insertError || !inserted) {
      const duplicate =
        insertError?.code === "23505" || (insertError?.message ?? "").includes("duplicate");
      // A runner that died mid-flight leaves status='running' with its lock
      // still set, and the unique run_key then blocks every retry for the rest
      // of the period. Reclaim that row instead of reporting a duplicate; the
      // conditional update makes the reclaim itself concurrency-safe.
      const staleBefore = new Date(
        now.getTime() - STALE_LOCK_MINUTES * 60_000
      ).toISOString();
      const { data: reclaimed } = duplicate
        ? await supabase
            .from("prompt_discovery_runs")
            .update({
              status: "running",
              locked_at: now.toISOString(),
              locked_by: runnerId,
              started_at: now.toISOString(),
            })
            .eq("workspace_id", workspaceId)
            .eq("run_key", runKey)
            .eq("status", "running")
            .lt("locked_at", staleBefore)
            .select("id")
            .maybeSingle()
        : { data: null };
      if (!reclaimed) {
        return {
          ok: false,
          status: duplicate ? "duplicate" : "unavailable",
          surfaced: 0,
          error: duplicate
            ? "A discovery run already exists for this period"
            : insertError?.message ?? "Run could not be created",
        };
      }
      runId = String(reclaimed.id);
    } else {
      runId = String(inserted.id);
    }
  } else {
    const { data: claimed } = await supabase
      .from("prompt_discovery_runs")
      .update({
        status: "running",
        locked_at: now.toISOString(),
        locked_by: runnerId,
        started_at: now.toISOString(),
      })
      .eq("id", existingRunId)
      .eq("status", "queued")
      .is("locked_at", null)
      .select("id")
      .maybeSingle();
    if (!claimed) return { ok: false, status: "duplicate", surfaced: 0, error: "Run already claimed" };
    runId = existingRunId;
  }

  try {
    return await executeRun(workspaceId, runId, now);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Discovery failed";
    await supabase
      .from("prompt_discovery_runs")
      .update({
        status: "failed",
        failure_reason: message,
        completed_at: new Date().toISOString(),
        locked_at: null,
        locked_by: null,
      })
      .eq("id", runId);
    return { ok: false, status: "failed", surfaced: 0, error: message };
  }
}

async function executeRun(workspaceId: string, runId: string, now: Date): Promise<RunOutcome> {
  const supabase = getSupabaseAdmin()!;
  const context = await loadWorkspaceContext(workspaceId, { windowDays: 7 });
  if (!context) throw new Error("Brand not configured");

  const { data: promptRows } = await supabase
    .from("kb_prompts")
    .select("prompt_text")
    .eq("workspace_id", workspaceId);
  const trackedPrompts = (promptRows ?? []).map((r) => String(r.prompt_text));

  const { data: profile } = await supabase
    .from("brand_profiles")
    .select("primary_industry, brand_kit")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  const industry = String(profile?.primary_industry ?? "");
  const kit = (profile?.brand_kit ?? {}) as Record<string, string>;
  const brandKitSummary = [kit.productLines, kit.targetAudience, kit.keyDifferentiators]
    .filter(Boolean)
    .join("; ")
    .slice(0, 400);

  // Seeds decide what autocomplete and Trends are asked at all. Prompt
  // fragments alone miss the brand's own demand and the competitor set, so
  // both seed the sources too. Order is priority: fetchAutocomplete keeps the
  // first 8 seeds and fetchTrends the first 4.
  const seeds = [
    ...new Set(
      [
        industry,
        context.brandName,
        ...context.aliases.slice(0, 2),
        ...context.trackedCompetitors.slice(0, 3).map((c) => c.name),
        ...trackedPrompts.slice(0, 6).map((p) => p.split(/\s+/).slice(0, 4).join(" ")),
      ].map((seed) => seed.trim())
    ),
  ].filter(Boolean);

  // ── Sources (independent; failure = unavailable, never zero demand) ─
  const [autocomplete, trends, brainstorm] = await Promise.all([
    fetchAutocomplete(seeds, "US-EN"),
    fetchTrends(seeds, "US-EN"),
    fetchLlmBrainstorm({
      brandName: context.brandName,
      industry,
      trackedPrompts,
      brandKitSummary,
    }),
  ]);
  const gaps = citationReverseLookup({
    samples: context.samples,
    trackedCompetitors: context.trackedCompetitors.map((c) => c.name),
    trackedPrompts,
  });

  // The gap source needs eligible samples and at least one tracked competitor.
  // Without either it returned nothing because it could not run, so counting
  // it available would overstate how many sources agreed on a candidate.
  const gapSourceRan =
    context.trackedCompetitors.length > 0 &&
    context.samples.some((sample) => !sample.indeterminate);
  const sourcesAvailable: string[] = gapSourceRan ? ["competitor_gap"] : [];
  const sourcesUnavailable: string[] = [];
  (autocomplete.ok ? sourcesAvailable : sourcesUnavailable).push("autocomplete");
  (trends.ok ? sourcesAvailable : sourcesUnavailable).push("trends");
  (brainstorm.ok ? sourcesAvailable : sourcesUnavailable).push("llm_brainstorm");
  if (volumeConnected()) sourcesAvailable.push("volume");

  let redditOk = false;
  let usedStaleAnywhere = autocomplete.usedStaleCache || trends.usedStaleCache;

  // ── Collect raw candidates ───────────────────────────────────────
  interface Raw {
    promptText: string;
    canonical: string;
    fromAutocomplete: boolean;
    fromBrainstorm: boolean;
    gap: GapCandidate | null;
  }
  const rawMap = new Map<string, Raw>();
  const addRaw = (text: string, patch: Partial<Raw>) => {
    const normalized = normalizePromptText(text);
    if (!passesQualityGate(normalized, [context.brandName])) return;
    const canonical = canonicalPromptForm(normalized);
    const existing = rawMap.get(canonical);
    if (existing) {
      if (patch.fromAutocomplete) existing.fromAutocomplete = true;
      if (patch.fromBrainstorm) existing.fromBrainstorm = true;
      if (patch.gap) existing.gap = patch.gap;
    } else {
      rawMap.set(canonical, {
        promptText: normalized,
        canonical,
        fromAutocomplete: false,
        fromBrainstorm: false,
        gap: null,
        ...patch,
      });
    }
  };
  for (const s of autocomplete.data) addRaw(s, { fromAutocomplete: true });
  for (const s of brainstorm.data) addRaw(s, { fromBrainstorm: true });
  for (const gap of gaps) addRaw(gap.promptText, { gap });
  const rawCount = rawMap.size;

  // ── Cross-run protection ─────────────────────────────────────────
  const trackedCanonical = new Set(trackedPrompts.map(canonicalPromptForm));
  const { data: existingCandidates } = await supabase
    .from("prompt_candidates")
    .select("id, canonical_prompt, status, rejected_until")
    .eq("workspace_id", workspaceId);
  const blockedCanonical = new Set<string>();
  const refreshIds: string[] = [];
  for (const row of existingCandidates ?? []) {
    const canonical = String(row.canonical_prompt);
    const status = String(row.status);
    if (status === "pending" || status === "approved") {
      blockedCanonical.add(canonical);
      if (status === "pending" && rawMap.has(canonical)) refreshIds.push(String(row.id));
    }
    if (
      status === "rejected" &&
      row.rejected_until &&
      new Date(String(row.rejected_until)).getTime() > now.getTime()
    ) {
      blockedCanonical.add(canonical);
    }
  }
  // Rediscovered pending candidates get their 30-day expiry reset.
  if (refreshIds.length > 0) {
    await supabase
      .from("prompt_candidates")
      .update({
        last_seen_at: now.toISOString(),
        expires_at: new Date(now.getTime() + PENDING_EXPIRY_DAYS * 86_400_000).toISOString(),
      })
      .in("id", refreshIds);
  }

  const fresh = [...rawMap.values()].filter(
    (r) => !trackedCanonical.has(r.canonical) && !blockedCanonical.has(r.canonical)
  );

  // ── Classification (one batched Haiku call) + relevance gate ─────
  const { classifications, fallbackCount } = await classifyCandidatesDetailed(
    fresh.map((r) => r.promptText),
    {
      brandName: context.brandName,
      industry,
      productTerms: (kit.productLines ?? "")
        .split(/[,;]/)
        .map((s: string) => s.trim())
        .filter(Boolean),
      audience: kit.targetAudience ?? "",
    }
  );
  // A prompt scored by the keyword fallback is judged on words alone; the run says so instead of
  // passing for a complete one.
  if (fallbackCount > 0) sourcesUnavailable.push("llm_classification");
  const validated = fresh.filter((r) => {
    const c = classifications.get(r.promptText);
    return c !== undefined && c.brandRelevance >= RELEVANCE_REJECT_BELOW;
  });

  // ── Semantic dedup (embeddings; canonical-string fallback) ───────
  let embeddings: Map<string, number[]> | undefined;
  try {
    const texts = validated.map((r) => r.canonical);
    if (texts.length > 1) {
      const vectors = await embedTexts(texts);
      embeddings = new Map(texts.map((t, i) => [t, vectors[i]]));
    }
  } catch {
    embeddings = undefined;
  }

  // Reddit signal for the strongest candidates only (rate limits) —
  // gap-backed candidates probed first.
  const redditByCanonical = new Map<string, RedditThread[]>();
  // Reddit is tri-state. Configured and answering → available. Configured and
  // down → unavailable. Never configured → neither list: in sourcesAvailable
  // it adds 10 points of available maximum and deflates every candidate
  // score, in sourcesUnavailable it reads as an outage and forces every run
  // to "partial". A missing key is how the UI reads "not configured".
  const redditEnabled = redditConfigured();
  if (redditEnabled) {
    const redditProbe = [...validated]
      .sort((a, b) => Number(b.gap !== null) - Number(a.gap !== null))
      .slice(0, 10);
    for (const candidate of redditProbe) {
      const result = await fetchRedditThreads(candidate.promptText);
      if (result.ok) {
        redditOk = true;
        usedStaleAnywhere = usedStaleAnywhere || result.usedStaleCache;
        redditByCanonical.set(candidate.canonical, result.data);
      }
    }
    (redditOk ? sourcesAvailable : sourcesUnavailable).push("reddit");
  }

  // ── Two-score ranking ────────────────────────────────────────────
  const volumePending = !volumeConnected();
  const scored = validated.map((r) => {
    const classification = classifications.get(r.promptText)!;
    const redditThreads = redditByCanonical.get(r.canonical) ?? [];
    const signals: SourceSignals = {
      volumeTier: "pending",
      sourcesAvailable,
      inAutocomplete: r.fromAutocomplete,
      trendsDirection: trends.ok ? trendsDirectionFor(r.promptText, trends.data) : 0,
      redditThreadCount: redditThreads.length,
      fromLlmBrainstorm: r.fromBrainstorm,
    };
    const signal = discoverySignalScore(signals);
    const contributing =
      Object.values(signal.breakdown).filter((v) => v > 0).length + (r.gap ? 1 : 0);
    const priority = trackingPriority({
      signalScore: signal.score,
      brandRelevance: classification.brandRelevance,
      intent: classification.intent,
      competitorGapScore: r.gap && !r.gap.weakEvidence ? r.gap.gapScore : 0,
      volumePending,
    });
    return {
      ...r,
      classification,
      signal,
      priority,
      redditThreads,
      confidence: confidenceFor({
        sourcesAvailableCount: sourcesAvailable.length,
        contributingSources: contributing,
        usedStaleCache: usedStaleAnywhere,
        hasConflict: false,
      }),
      score: priority,
      intent: classification.intent,
      coreEntity: classification.coreEntity,
      modifiers: classification.modifiers,
    };
  });

  const deduped = dedupeCandidates(scored, embeddings);
  // Weak-evidence, gap-only candidates never enter the surfaced top-N.
  const surfaceable = deduped.filter(
    (c) => !(c.gap?.weakEvidence && c.signal.rawPoints === 0)
  );

  const plan = await getWorkspacePlan(workspaceId);
  const surfaceLimit = SURFACE_COUNT[plan] ?? 20;
  const surfaced = surfaceable
    .sort((a, b) => b.priority - a.priority || b.signal.score - a.signal.score)
    .slice(0, surfaceLimit);

  // ── Reddit subreddit recommendation for surfaced candidates ──────
  const competitorNames = context.trackedCompetitors.map((c) => c.name.toLowerCase());
  // Each /about call waits out the 1.1s Reddit throttle, and popular
  // subreddits repeat across candidates. Memoize, take only the busiest
  // subreddits per candidate, and stop looking up past a fixed budget —
  // subscribers are worth 10 of ~95 ranking points, so a skipped lookup
  // reorders nothing that matters.
  const subscribersByName = new Map<string, number>();
  const rows: Array<Record<string, unknown>> = [];
  for (const candidate of surfaced) {
    let redditSubreddit: string | null = null;
    let redditTopThreads: unknown = null;
    if (candidate.redditThreads.length > 0) {
      const bySubreddit = new Map<string, RedditThread[]>();
      for (const t of candidate.redditThreads) {
        const list = bySubreddit.get(t.subreddit) ?? [];
        list.push(t);
        bySubreddit.set(t.subreddit, list);
      }
      const subCandidates = [];
      const busiest = [...bySubreddit.entries()]
        .sort((a, b) => b[1].length - a[1].length)
        .slice(0, SUBREDDITS_PER_CANDIDATE);
      for (const [name, threads] of busiest) {
        let subscribers = subscribersByName.get(name);
        if (subscribers === undefined && subscribersByName.size < SUBREDDIT_LOOKUP_BUDGET) {
          const info = await fetchSubredditInfo(name);
          subscribers = info.data.subscribers;
          subscribersByName.set(name, subscribers);
        }
        const competitorPresent = threads.some((t) =>
          competitorNames.some((c) => c.length >= 3 && t.title.toLowerCase().includes(c))
        );
        subCandidates.push({
          name,
          relevance: Math.min(1, threads.length / 5 + 0.5),
          subscribers: subscribers ?? 0,
          recentThreads: threads.length,
          competitorPresent,
        });
      }
      const ranked = rankSubreddits(subCandidates);
      if (ranked.length > 0) {
        redditSubreddit = ranked[0].name;
        redditTopThreads = (bySubreddit.get(ranked[0].name) ?? [])
          .sort((a, b) => b.score + b.comments - (a.score + a.comments))
          .slice(0, 3);
      }
    }

    rows.push({
      run_id: runId,
      workspace_id: workspaceId,
      prompt_text: candidate.promptText,
      canonical_prompt: candidate.canonical,
      merged_variants: candidate.mergedVariants,
      category: candidate.gap ? "Competitor Gaps" : candidate.classification.category,
      intent: candidate.classification.intent,
      funnel_stage: candidate.classification.funnelStage,
      discovery_signal_score: candidate.signal.score,
      tracking_priority: candidate.priority,
      confidence: candidate.confidence,
      brand_relevance_score: candidate.classification.brandRelevance,
      brand_relevance_reason: candidate.classification.brandRelevanceReason,
      competitor_gap_score:
        candidate.gap && !candidate.gap.weakEvidence ? candidate.gap.gapScore : null,
      competitor_context: candidate.gap
        ? {
            competitor: candidate.gap.competitor,
            contextLine: candidate.gap.contextLine,
            eligibleSampleCount: candidate.gap.eligibleSampleCount,
            competitorMentionRate: candidate.gap.competitorMentionRate,
            brandMentionRate: candidate.gap.brandMentionRate,
            weakEvidence: candidate.gap.weakEvidence,
          }
        : null,
      volume_status: volumePending ? "pending" : "connected",
      source_breakdown: candidate.signal.breakdown,
      score_explanation: candidate.signal.explanation,
      reddit_subreddit: redditSubreddit,
      reddit_top_threads: redditTopThreads,
      raw_evidence: {
        fromAutocomplete: candidate.fromAutocomplete,
        fromBrainstorm: candidate.fromBrainstorm,
        redditThreadCount: candidate.redditThreads.length,
      },
      status: "pending",
      locale: "US-EN",
      last_seen_at: now.toISOString(),
      expires_at: new Date(now.getTime() + PENDING_EXPIRY_DAYS * 86_400_000).toISOString(),
    });
  }

  // Plain insert, checked. The only unique rule on (workspace_id, canonical_prompt) is a partial index
  // (pending and approved rows), which ON CONFLICT cannot target: the old upsert failed with 42P10 on
  // every run and nothing was ever saved, while the run still reported candidates as surfaced.
  const saved = await insertCandidates(supabase, rows);
  if (saved.error) {
    await supabase
      .from("prompt_discovery_runs")
      .update({
        status: "failed",
        failure_reason: `candidates not saved: ${saved.error}`,
        raw_count: rawCount,
        dedup_count: deduped.length,
        validated_count: validated.length,
        surfaced_count: saved.count,
        completed_at: new Date().toISOString(),
        locked_at: null,
        locked_by: null,
      })
      .eq("id", runId);
    return { ok: false, status: "failed", surfaced: saved.count, error: "Candidates could not be saved" };
  }

  // Expire pending candidates not rediscovered for 30 days.
  await supabase
    .from("prompt_candidates")
    .update({ status: "expired" })
    .eq("workspace_id", workspaceId)
    .eq("status", "pending")
    .lt("expires_at", now.toISOString());

  const status = sourcesUnavailable.length > 0 ? "partial" : "completed";
  await supabase
    .from("prompt_discovery_runs")
    .update({
      status,
      raw_count: rawCount,
      dedup_count: deduped.length,
      validated_count: validated.length,
      surfaced_count: saved.count,
      sources_available: sourcesAvailable,
      sources_unavailable: sourcesUnavailable,
      sources_with_no_signal: [],
      completed_at: new Date().toISOString(),
      locked_at: null,
      locked_by: null,
    })
    .eq("id", runId);

  return { ok: true, status, surfaced: saved.count };
}

type InsertClient = { from: (table: string) => { insert: (rows: Array<Record<string, unknown>>) => PromiseLike<{ error: { code?: string; message?: string } | null }> } };

/**
 * Inserts candidate rows and reports how many were saved. A unique clash (another run saved the same
 * pending prompt a moment earlier) retries row by row and skips only the clashing rows; any other
 * error is returned so the run is marked failed rather than reported as surfaced.
 */
export async function insertCandidates(
  supabase: InsertClient,
  rows: Array<Record<string, unknown>>
): Promise<{ count: number; error: string | null }> {
  if (rows.length === 0) return { count: 0, error: null };
  const { error } = await supabase.from("prompt_candidates").insert(rows);
  if (!error) return { count: rows.length, error: null };
  if (error.code !== "23505") return { count: 0, error: error.code ?? error.message ?? "insert failed" };
  let count = 0;
  for (const row of rows) {
    const single = await supabase.from("prompt_candidates").insert([row]);
    if (!single.error) count += 1;
    else if (single.error.code !== "23505") return { count, error: single.error.code ?? single.error.message ?? "insert failed" };
  }
  return { count, error: null };
}

/**
 * Runs this workspace's queued discovery straight away (Day 0 finding 2026-09-29): the onboarding
 * run used to wait for the once-a-day 06:00 UTC cron, up to 24 hours. If this fails the row stays
 * queued and the daily cron still picks it up.
 */
export async function runQueuedDiscoveryForWorkspace(workspaceId: string, now: Date = new Date()): Promise<number> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return 0;
  const { data: queued } = await supabase
    .from("prompt_discovery_runs")
    .select("id, trigger")
    .eq("workspace_id", workspaceId)
    .eq("status", "queued")
    .limit(5);
  let runs = 0;
  for (const row of queued ?? []) {
    try {
      const outcome = await runDiscovery(workspaceId, String(row.trigger) as "onboarding", now, String(row.id));
      if (outcome.ok) runs++;
    } catch {
      // stays queued for the daily cron
    }
  }
  return runs;
}

/** Cron entry: execute queued (onboarding) runs + weekly-due workspaces. */
export async function runScheduledDiscovery(now: Date = new Date()): Promise<number> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return 0;
  let runs = 0;
  try {
    const { data: queued } = await supabase
      .from("prompt_discovery_runs")
      .select("id, workspace_id, trigger")
      .eq("status", "queued")
      .limit(20);
    for (const row of queued ?? []) {
      try {
        const outcome = await runDiscovery(
          String(row.workspace_id),
          String(row.trigger) as "onboarding",
          now,
          String(row.id)
        );
        if (outcome.ok) runs++;
      } catch {
        // continue with next
      }
    }

    if ((now.getUTCDay() || 7) === 1) {
      const weekKey = isoWeekKey(now);
      const { data: workspaces } = await supabase
        .from("workspaces")
        .select("id")
        .eq("status", "active");
      for (const ws of workspaces ?? []) {
        const workspaceId = String(ws.id);
        if (!weeklyDiscoveryDue(workspaceId, now)) continue;
        // Weekly discovery is paid AI: unpaid (free-trial or lapsed) workspaces get only the
        // onboarding run above. Unreadable access skips the run (fail closed).
        const access = await getWorkspaceAccess(workspaceId);
        if (!access.active && !access.isDryRun) continue;
        const { data: existing } = await supabase
          .from("prompt_discovery_runs")
          .select("id")
          .eq("workspace_id", workspaceId)
          .eq("run_key", weekKey)
          .maybeSingle();
        if (existing) continue;
        try {
          const outcome = await runDiscovery(workspaceId, "weekly", now);
          if (outcome.ok) runs++;
        } catch {
          // continue
        }
      }
    }
  } catch {
    // tables missing pre-migration
  }
  return runs;
}
