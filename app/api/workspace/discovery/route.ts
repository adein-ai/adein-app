import { getRequestUser } from "@/lib/auth-server";
import { requireEntitlement } from "@/lib/billing/entitlements";
import { scrapeCompetitorQueries } from "@/lib/discovery/mining";
import {
  canonicalPromptForm,
  RELEVANCE_WARN_BELOW,
} from "@/lib/discovery/scoring";
import {
  REJECTION_SUPPRESS_DAYS,
  runDiscovery,
} from "@/lib/discovery/runner";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { getWorkspacePromptQuota } from "@/lib/plan";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { volumeConnected } from "@/lib/discovery/volume";
import { addWorkspacePrompt } from "@/lib/workspace-prompts";
import { NextResponse } from "next/server";

// API returns every derived field (canApprove, quotaImpact, volumeStatus…) —
// the UI recreates no rules. Error taxonomy per Prompt_Intelligence PRD:
// 400/401/403/404/409/422/429/503; quota exhaustion is guidance, never 402.

// Vercel Hobby caps serverless functions at 60s; a manual run walks every
// source, so it needs the full window like its siblings.
export const maxDuration = 60;

async function quotaSnapshot(workspaceId: string) {
  const supabase = getSupabaseAdmin();
  const quota = await getWorkspacePromptQuota(workspaceId);
  let used = 0;
  if (supabase) {
    const { count } = await supabase
      .from("kb_prompts")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspaceId);
    used = count ?? 0;
  }
  return { quota, used, remaining: Math.max(0, quota - used) };
}

export async function GET(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const workspace = await getUserPrimaryWorkspace(user.id);
    if (!workspace) return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
    const supabase = getSupabaseAdmin();
    if (!supabase) return NextResponse.json({ error: "Storage unavailable" }, { status: 503 });

    const { data: run, error: runError } = await supabase
      .from("prompt_discovery_runs")
      .select("*")
      .eq("workspace_id", workspace.workspaceId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (runError) {
      return NextResponse.json({ degraded: true, run: null, candidates: [], summary: null });
    }

    const { data: candidateRows } = await supabase
      .from("prompt_candidates")
      .select("*")
      .eq("workspace_id", workspace.workspaceId)
      .in("status", ["pending", "approved", "rejected"])
      .order("tracking_priority", { ascending: false })
      .limit(120);

    const quotas = await quotaSnapshot(workspace.workspaceId);
    const { data: competitorRows } = await supabase
      .from("competitors")
      .select("company_name, website_url")
      .eq("workspace_id", workspace.workspaceId);
    const competitors = (competitorRows ?? []).map((row) => ({
      name: String(row.company_name),
      hasWebsite: Boolean(String(row.website_url ?? "").trim()),
    }));
    const candidates = (candidateRows ?? []).map((row) => {
      const relevance = row.brand_relevance_score === null ? null : Number(row.brand_relevance_score);
      return {
        id: String(row.id),
        promptText: String(row.prompt_text),
        canonicalPrompt: String(row.canonical_prompt),
        category: String(row.category),
        intent: row.intent ? String(row.intent) : null,
        funnelStage: row.funnel_stage ? String(row.funnel_stage) : null,
        discoverySignalScore: row.discovery_signal_score === null ? null : Number(row.discovery_signal_score),
        trackingPriority: row.tracking_priority === null ? null : Number(row.tracking_priority),
        confidence: String(row.confidence ?? "medium"),
        brandRelevance: relevance,
        brandRelevanceReason: row.brand_relevance_reason ? String(row.brand_relevance_reason) : null,
        lowRelevanceWarning: relevance !== null && relevance < RELEVANCE_WARN_BELOW,
        competitiveGap: row.competitor_gap_score === null ? null : Number(row.competitor_gap_score),
        competitorContext: row.competitor_context ?? null,
        volumeStatus: String(row.volume_status ?? "pending"),
        sourceBreakdown: row.source_breakdown ?? {},
        scoreExplanation: row.score_explanation ? String(row.score_explanation) : null,
        redditSubreddit: row.reddit_subreddit ? String(row.reddit_subreddit) : null,
        redditTopThreads: row.reddit_top_threads ?? null,
        variants: Array.isArray(row.merged_variants) ? row.merged_variants.map(String) : [],
        status: String(row.status),
        rejectionReason: row.rejection_reason ? String(row.rejection_reason) : null,
        firstDiscoveredAt: String(row.first_discovered_at),
        canApprove: String(row.status) === "pending" && quotas.remaining > 0,
        quotaImpact:
          String(row.status) === "pending"
            ? `This will use 1 of your remaining ${quotas.remaining} prompt slots.`
            : null,
      };
    });

    const pending = candidates.filter((c) => c.status === "pending");
    const summary = {
      surfaced: pending.length,
      highPriority: pending.filter((c) => (c.trackingPriority ?? 0) >= 3).length,
      competitorGaps: pending.filter((c) => c.category === "Competitor Gaps").length,
      commercialIntent: pending.filter((c) =>
        ["commercial", "comparison", "transactional"].includes(c.intent ?? "")
      ).length,
      lowConfidence: pending.filter((c) => c.confidence === "low").length,
    };

    return NextResponse.json({
      degraded: false,
      run: run
        ? {
            id: String(run.id),
            trigger: String(run.trigger),
            status: String(run.status),
            startedAt: run.started_at ? String(run.started_at) : null,
            completedAt: run.completed_at ? String(run.completed_at) : null,
            sourcesAvailable: Array.isArray(run.sources_available) ? run.sources_available.map(String) : [],
            sourcesUnavailable: Array.isArray(run.sources_unavailable) ? run.sources_unavailable.map(String) : [],
            surfacedCount: Number(run.surfaced_count ?? 0),
            failureReason: run.failure_reason ? String(run.failure_reason) : null,
          }
        : null,
      volumeConnected: volumeConnected(),
      quotas,
      competitors,
      summary,
      candidates,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load discovery";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const workspace = await getUserPrimaryWorkspace(user.id);
    if (!workspace) return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
    const supabase = getSupabaseAdmin();
    if (!supabase) return NextResponse.json({ error: "Storage unavailable" }, { status: 503 });

    const body = (await request.json()) as {
      action?: string;
      candidateId?: string;
      reason?: string;
      competitorName?: string;
    };
    const action = String(body.action ?? "");

    if (action === "run") {
      // A discovery run spends LLM + Reddit budget — gate it like every other
      // paid capability (run_scan, run_audit); a locked workspace ran it free.
      const entitlementError = await requireEntitlement(
        workspace.workspaceId,
        "run_collection"
      );
      if (entitlementError) {
        return NextResponse.json(entitlementError, { status: 402 });
      }
      const outcome = await runDiscovery(workspace.workspaceId, "manual");
      if (outcome.status === "duplicate") {
        return NextResponse.json(
          { error: "Discovery already ran today — next manual run available tomorrow." },
          { status: 429 }
        );
      }
      if (!outcome.ok) {
        return NextResponse.json(
          { error: outcome.error ?? "Discovery could not run" },
          { status: outcome.status === "unavailable" ? 503 : 500 }
        );
      }
      return NextResponse.json({ ok: true, status: outcome.status, surfaced: outcome.surfaced });
    }

    if (action === "approve" || action === "reject") {
      if (!body.candidateId) {
        return NextResponse.json({ error: "candidateId required" }, { status: 422 });
      }
      const { data: candidate } = await supabase
        .from("prompt_candidates")
        .select("*")
        .eq("workspace_id", workspace.workspaceId)
        .eq("id", body.candidateId)
        .maybeSingle();
      if (!candidate) return NextResponse.json({ error: "Candidate not found" }, { status: 404 });

      // Idempotent decisions.
      if (String(candidate.status) === "approved") {
        return NextResponse.json({
          ok: true,
          alreadyDecided: true,
          approvedPromptId: candidate.approved_prompt_id ? String(candidate.approved_prompt_id) : null,
        });
      }
      if (String(candidate.status) !== "pending") {
        return NextResponse.json(
          { error: `Candidate already ${candidate.status}` },
          { status: 409 }
        );
      }

      if (action === "reject") {
        await supabase
          .from("prompt_candidates")
          .update({
            status: "rejected",
            rejection_reason: String(body.reason ?? "not_relevant"),
            rejected_until: new Date(
              Date.now() + REJECTION_SUPPRESS_DAYS * 86_400_000
            ).toISOString(),
            score_at_rejection: candidate.tracking_priority,
            decided_by: user.id,
            decided_at: new Date().toISOString(),
          })
          .eq("id", body.candidateId);
        return NextResponse.json({ ok: true });
      }

      // Approve and Track — entitlement + quota via the existing path.
      const entitlementError = await requireEntitlement(workspace.workspaceId, "add_prompt");
      if (entitlementError) {
        return NextResponse.json(
          { error: "Your subscription doesn't allow adding prompts right now.", detail: entitlementError },
          { status: 403 }
        );
      }
      try {
        const prompt = await addWorkspacePrompt(
          workspace.workspaceId,
          user.id,
          String(candidate.prompt_text),
          "discovery"
        );
        await supabase
          .from("prompt_candidates")
          .update({
            status: "approved",
            approved_prompt_id: prompt.id,
            decided_by: user.id,
            decided_at: new Date().toISOString(),
            decision_reason: "approved_and_tracked",
          })
          .eq("id", body.candidateId)
          .eq("status", "pending");
        return NextResponse.json({ ok: true, approvedPromptId: prompt.id });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Could not add prompt";
        if (message.toLowerCase().includes("already exists")) {
          // Already tracked — link the existing prompt (idempotent rule).
          const canonical = canonicalPromptForm(String(candidate.prompt_text));
          const { data: existing } = await supabase
            .from("kb_prompts")
            .select("id, prompt_text")
            .eq("workspace_id", workspace.workspaceId);
          const match = (existing ?? []).find(
            (p) => canonicalPromptForm(String(p.prompt_text)) === canonical
          );
          await supabase
            .from("prompt_candidates")
            .update({
              status: "approved",
              approved_prompt_id: match ? String(match.id) : null,
              decided_by: user.id,
              decided_at: new Date().toISOString(),
              decision_reason: "linked_existing_prompt",
            })
            .eq("id", body.candidateId);
          return NextResponse.json({ ok: true, linkedExisting: true });
        }
        if (message.startsWith("Prompt mix limit")) {
          return NextResponse.json({ error: message }, { status: 409 });
        }
        if (message.toLowerCase().includes("limit")) {
          return NextResponse.json(
            { error: `${message} Archive a tracked prompt or upgrade to add more.` },
            { status: 409 }
          );
        }
        return NextResponse.json({ error: message }, { status: 500 });
      }
    }

    if (action === "scrape") {
      if (!body.competitorName) {
        return NextResponse.json({ error: "competitorName required" }, { status: 422 });
      }
      const { data: competitor } = await supabase
        .from("competitors")
        .select("company_name, website_url")
        .eq("workspace_id", workspace.workspaceId)
        .ilike("company_name", String(body.competitorName))
        .maybeSingle();
      if (!competitor) {
        return NextResponse.json({ error: "Competitor not found" }, { status: 404 });
      }
      const website = String(competitor.website_url ?? "").trim();
      if (!website) {
        return NextResponse.json(
          { error: "This competitor has no website on file — add one first." },
          { status: 422 }
        );
      }
      // 1 scrape per competitor domain per day.
      const domain = new URL(website.startsWith("http") ? website : `https://${website}`).hostname;
      const scrapeKey = `scrape:${workspace.workspaceId}:${domain}:${new Date().toISOString().slice(0, 10)}`;
      const { data: already } = await supabase
        .from("discovery_cache")
        .select("cache_key")
        .eq("cache_key", scrapeKey)
        .maybeSingle();
      if (already) {
        return NextResponse.json(
          { error: "This competitor was already scanned today — try again tomorrow." },
          { status: 429 }
        );
      }
      const { data: profile } = await supabase
        .from("brand_profiles")
        .select("primary_industry")
        .eq("workspace_id", workspace.workspaceId)
        .maybeSingle();
      const outcome = await scrapeCompetitorQueries(
        website.startsWith("http") ? website : `https://${website}`,
        { industry: String(profile?.primary_industry ?? "") }
      );
      await supabase.from("discovery_cache").upsert({
        cache_key: scrapeKey,
        source: "scrape",
        payload: { status: outcome.status, prompts: outcome.prompts.length },
        expires_at: new Date(Date.now() + 86_400_000).toISOString(),
      });
      return NextResponse.json({ ok: true, outcome });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Discovery action failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
