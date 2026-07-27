import { ANTHROPIC_MODEL } from "@/lib/config";
import { generateText } from "@/lib/llm/generate-text";
import type { OpportunityRow } from "@/lib/opportunities/store";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import {
  BRAND_KIT_VERSION,
  buildSystemPrompt,
  PROMPT_VERSION,
  validateBrandKit,
  type BrandKitFields,
  type BrandKitValidation,
} from "./boilerplate";

// Sonnet pricing for cost estimation (per million tokens).
const INPUT_PER_M = 3;
const CACHED_INPUT_PER_M = 0.3;
const OUTPUT_PER_M = 15;

const DEFAULT_CAP = 500;
const SCHEMA_FIX_CAP = 800;
const MONTHLY_COST_CAP_USD = Number(
  process.env.BRIEF_MONTHLY_COST_CAP ?? "2"
);

export type BriefFailure =
  | "budget"
  | "provider"
  | "not_configured"
  | "unknown";

export interface BriefResult {
  ok: true;
  brief: string;
  meta: {
    generatedAt: string;
    generationDurationMs: number;
    retryCount: number;
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    estimatedCost: number;
    promptVersion: string;
    brandKitVersion: string;
    validation: BrandKitValidation;
    recommendationId: string;
    recType: string;
    usedBrandKit: boolean;
    persisted: boolean;
  };
}

export interface BriefError {
  ok: false;
  failure: BriefFailure;
  message: string;
  openRefunded: boolean;
}

function estimateCost(input: number, cached: number, output: number): number {
  const freshInput = Math.max(0, input - cached);
  return (
    (freshInput * INPUT_PER_M + cached * CACHED_INPUT_PER_M + output * OUTPUT_PER_M) /
    1_000_000
  );
}

async function checkCostCap(workspaceId: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return true; // fail open — cap is a safety net, not a gate
  try {
    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);
    const { data } = await supabase
      .from("llm_spend_events")
      .select("cost_estimate")
      .eq("workspace_id", workspaceId)
      .eq("feature", "brief")
      .gte("created_at", monthStart.toISOString());
    const spent = (data ?? []).reduce(
      (sum, row) => sum + Number(row.cost_estimate ?? 0),
      0
    );
    return spent < MONTHLY_COST_CAP_USD;
  } catch {
    return true; // table missing pre-migration — allow
  }
}

function buildUserPrompt(opportunity: OpportunityRow, brandName: string): string {
  const evidenceLines = opportunity.evidence
    .slice(0, 5)
    .map((item) => {
      const e = item as Record<string, string>;
      return `- ${[e.prompt, e.platform, e.competitor, e.url, e.citation, e.topic]
        .filter(Boolean)
        .join(" | ")}`;
    })
    .join("\n");

  // Rec-type framing lives HERE (user prompt) so the system prompt stays
  // byte-identical across rec types and the cache always hits.
  const framing: Record<string, string> = {
    content_gap: `Write a brief telling the ${brandName} team what content to create to close this gap. Include target phrasing and 3-4 key sections the content must cover.`,
    onpage_rewrite: `Write a brief telling the ${brandName} team how to rewrite the affected page for AI visibility: structure, entity naming, and quotable elements.`,
    citation_win: `Write an outreach brief for the ${brandName} team: how to get the brand added to the cited page (listing, roundup, or review). Name who to contact or which submission flow to use, what proof points to send, and the exact phrasing the listing should use so AI assistants pick it up.`,
    prompt_winback: `Write a brief telling the ${brandName} team exactly what page to publish or strengthen to win this prompt back. Study what the currently-winning answer contains, name the deliverable (asset type + sections), and include the target phrasing verbatim.`,
    offsite_action: `Write a participation brief for the ${brandName} team: which thread/platform to engage, what a genuinely useful (non-promotional) contribution looks like, and how to name the brand naturally so future AI answers can cite it.`,
    schema_fix: `Write a brief telling the ${brandName} team exactly what structured data to add. Include one ready-to-paste JSON-LD block using the brand's real context.`,
    freshness_decay: `Write a brief telling the ${brandName} team how to refresh this decaying content and re-signal freshness to AI crawlers.`,
    per_llm: `Write a brief telling the ${brandName} team how to improve visibility on the affected AI platform specifically, based on where that platform sources answers.`,
    prompt_recommendation: `Write a brief explaining why these untracked brands/prompts matter and what tracking or content action to take.`,
    cannibalization_fix: `Write a brief helping the ${brandName} team choose between consolidating and differentiating the two competing pages, with concrete steps for the recommended option.`,
    competitor_prompt_mining: `Write a brief on how ${brandName} should respond to the prompts this competitor wins: which to target first and what content earns the citation.`,
  };

  return `TASK CONTEXT
REC TYPE: ${opportunity.recType}
TITLE: ${opportunity.title}
WHY THIS EXISTS: ${opportunity.whyThisExists}
RECOMMENDED ACTION: ${opportunity.recommendation}
IMPACT SCORE: ${opportunity.impact} (${opportunity.confidence} confidence — ${opportunity.confidenceSources})
${opportunity.affectedCompetitor ? `COMPETITOR: ${opportunity.affectedCompetitor}` : ""}
${opportunity.affectedUrl ? `AFFECTED URL/DOMAIN: ${opportunity.affectedUrl}` : ""}
${opportunity.affectedTopic ? `TOPIC: ${opportunity.affectedTopic}` : ""}
${opportunity.affectedPlatform ? `PLATFORM: ${opportunity.affectedPlatform}` : ""}
EVIDENCE:
${evidenceLines || "- (see recommendation)"}

${framing[opportunity.recType] ?? framing.content_gap}`;
}

async function refundOpen(workspaceId: string, opportunityId: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;
  try {
    await supabase
      .from("opportunities")
      .update({ viewed_counted: false })
      .eq("workspace_id", workspaceId)
      .eq("id", opportunityId);
    return true;
  } catch {
    return false;
  }
}

export async function generateBrief(
  workspaceId: string,
  opportunity: OpportunityRow,
  options: { regenerate?: boolean } = {}
): Promise<BriefResult | BriefError> {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return { ok: false, failure: "not_configured", message: "Service not configured", openRefunded: false };
  }

  if (!(await checkCostCap(workspaceId))) {
    return {
      ok: false,
      failure: "budget",
      message: "Monthly AI budget reached. Retry next month.",
      openRefunded: false,
    };
  }

  const { data: brandProfile } = await supabase
    .from("brand_profiles")
    .select("brand_name, brand_kit")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  const brandName = String(brandProfile?.brand_name ?? "").trim() || "the brand";
  const kit = ((brandProfile?.brand_kit as BrandKitFields) ?? {});
  const validation = validateBrandKit(kit);

  const system = buildSystemPrompt(kit);
  const user = buildUserPrompt(opportunity, brandName);
  const cap = opportunity.recType === "schema_fix" ? SCHEMA_FIX_CAP : DEFAULT_CAP;

  const started = Date.now();
  let retryCount = 0;

  async function attempt(): Promise<BriefResult | null> {
    let result = await generateText({
      system,
      user,
      model: ANTHROPIC_MODEL,
      maxTokens: cap,
      temperature: 0.5,
    });

    // Truncation guard (locked): retry once uncapped for this brief.
    if (result.stopReason === "max_tokens") {
      retryCount += 1;
      result = await generateText({
        system,
        user,
        model: ANTHROPIC_MODEL,
        maxTokens: 2_000,
        temperature: 0.5,
      });
    }

    const estimatedCost = estimateCost(
      result.inputTokens,
      result.cacheReadTokens,
      result.outputTokens
    );
    const nowIso = new Date().toISOString();
    const meta: BriefResult["meta"] = {
      generatedAt: nowIso,
      generationDurationMs: Date.now() - started,
      retryCount,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      cacheReadTokens: result.cacheReadTokens,
      estimatedCost: Math.round(estimatedCost * 100000) / 100000,
      promptVersion: PROMPT_VERSION,
      brandKitVersion: BRAND_KIT_VERSION,
      validation,
      recommendationId: opportunity.id,
      recType: opportunity.recType,
      usedBrandKit: validation.usable,
      persisted: false,
    };

    // Persist brief + spend (graceful when migration pending).
    try {
      if (!supabase) throw new Error("no client");
      const update: Record<string, unknown> = {
        brief: result.text,
        brief_model: ANTHROPIC_MODEL,
        brief_meta: meta,
        brief_updated_at: nowIso,
      };
      if (options.regenerate) update.brief_regenerated_at = nowIso;
      else update.brief_generated_at = nowIso;
      const { error } = await supabase
        .from("opportunities")
        .update(update)
        .eq("workspace_id", workspaceId)
        .eq("id", opportunity.id);
      if (!error) meta.persisted = true;
      await supabase.from("llm_spend_events").insert({
        workspace_id: workspaceId,
        feature: "brief",
        cost_estimate: meta.estimatedCost,
        input_tokens: result.inputTokens,
        output_tokens: result.outputTokens,
        cache_read_tokens: result.cacheReadTokens,
      });
    } catch {
      // not persisted — still return the brief
    }

    return { ok: true, brief: result.text, meta };
  }

  try {
    const first = await attempt();
    if (first) return first;
  } catch {
    retryCount += 1;
    try {
      const second = await attempt();
      if (second) return second;
    } catch {
      // both failed — refund the weekly open (locked F1)
      const openRefunded = await refundOpen(workspaceId, opportunity.id);
      return {
        ok: false,
        failure: "provider",
        message: "Anthropic temporarily unavailable. Retry in a few minutes.",
        openRefunded,
      };
    }
  }

  return { ok: false, failure: "unknown", message: "Generation failed", openRefunded: false };
}
