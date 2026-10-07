import { ANTHROPIC_MODEL } from "@/lib/config";
import { generateText } from "@/lib/llm/generate-text";
import { renderFactTags, unknownFactKeys, untaggedProductClaims } from "@/lib/opportunities/grounding/validate";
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
import { ensureFacts, type ProductFact } from "./facts";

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
  | "unsupported_claim"
  | "incomplete"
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

class UnsupportedClaimError extends Error {
  constructor(public keys: string[]) {
    super(`Unsupported fact keys: ${keys.join(", ")}`);
  }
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
  if (!supabase) return true; // fail open, cap is a safety net, not a gate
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
    return true; // table missing pre-migration, allow
  }
}

const FACT_CATEGORIES_FOR: Record<string, string[] | "all"> = {
  schema_fix: ["pricing", "feature"],
  prompt_recommendation: [],
  per_llm: [],
};

function factsBlock(opportunity: OpportunityRow, facts: ProductFact[]): string {
  const wanted = FACT_CATEGORIES_FOR[opportunity.recType] ?? "all";
  const list = facts
    .filter((f) => wanted === "all" || wanted.includes(f.category))
    .slice(0, 40);
  // The verbatim page quote is shown with each fact: the quote, not the paraphrase, is the authority.
  const lines = list
    // Only the verbatim page quote reaches the model: code has proven it is on the
    // customer's page word for word. The extractor's paraphrase is never shown, so a
    // paraphrase that changed the meaning cannot end up in a brief.
    .map((f) => `- [fact:${f.key}] "${f.sourceQuote.slice(0, 200)}" (${f.category}, from ${f.sourceUrl})`)
    .join("\n");
  return `PRODUCT FACTS (the only product claims you may make)
${lines || "- (none on record)"}

CLAIM RULE: Each fact above is an exact quote from the brand's own site. State a product claim only as its quote says it, without adding scope, plan, price, period or quantity the quote does not state. Any statement about the brand's product, price, plan limit, feature, format or integration must end with the tag of the fact it comes from, for example "250 responses a month [fact:free_plan_responses]". Never state a product claim that is not in the list. If the brief needs a product fact that is not listed, write exactly: "Confirm this with the customer before publishing: <what to confirm>."`;
}

function modeBlock(opportunity: OpportunityRow): string {
  const g = opportunity.grounding;
  if (g?.competitorSite) {
    return `COMPETITOR SITE: ${opportunity.affectedUrl ?? "the cited domain"} is a competitor's own website and will not list ${"the brand"}. Write a brief to strengthen or create the brand's OWN page on the same topic. Do not suggest outreach to this site.`;
  }
  if (!g?.mode || g.mode === "create" || g.mode === "unknown") return "";
  const pages = g.matchedUrls.join(", ");
  return g.mode === "improve"
    ? `EXISTING PAGE: ${pages}\nThis page already exists. Write a brief to IMPROVE it. Do not tell the team to publish a new page.${g.findings.length ? `\nPAGE ISSUES FOUND: ${g.findings.join(", ")}` : ""}`
    : `OVERLAPPING PAGES: ${pages}\nThese pages compete for the same subject. Write a brief to CONSOLIDATE them into one page and then improve it. Do not tell the team to publish a new page.`;
}

export function buildUserPrompt(opportunity: OpportunityRow, brandName: string, facts: ProductFact[] = []): string {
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
IMPACT SCORE: ${opportunity.impact} (${opportunity.confidence} confidence, ${opportunity.confidenceSources})
${opportunity.affectedCompetitor ? `COMPETITOR: ${opportunity.affectedCompetitor}` : ""}
${opportunity.affectedUrl ? `AFFECTED URL/DOMAIN: ${opportunity.affectedUrl}` : ""}
${opportunity.affectedTopic ? `TOPIC: ${opportunity.affectedTopic}` : ""}
${opportunity.affectedPlatform ? `PLATFORM: ${opportunity.affectedPlatform}` : ""}
EVIDENCE:
${evidenceLines || "- (see recommendation)"}

${modeBlock(opportunity)}

${factsBlock(opportunity, facts)}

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
    .select("brand_name, brand_kit, website_url")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  const brandName = String(brandProfile?.brand_name ?? "").trim() || "the brand";
  const kit = ((brandProfile?.brand_kit as BrandKitFields) ?? {});
  const validation = validateBrandKit(kit);

  const websiteUrl = String(brandProfile?.website_url ?? "").trim();
  const { facts } = websiteUrl
    ? await ensureFacts(workspaceId, websiteUrl, { budgetMs: 12_000 }).catch(() => ({ facts: [] as ProductFact[] }))
    : { facts: [] as ProductFact[] };
  const activeKeys = new Set(facts.map((f) => f.key));
  const sources = new Map(facts.map((f) => [f.key, f.sourceUrl]));

  const system = buildSystemPrompt(kit);
  const user = buildUserPrompt(opportunity, brandName, facts);
  const cap = opportunity.recType === "schema_fix" ? SCHEMA_FIX_CAP : DEFAULT_CAP;

  const started = Date.now();
  let retryCount = 0;

  // Every model call is paid for, including drafts we discard, so all are counted.
  const usage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 };
  async function call(prompt: string, maxTokens: number, temperature: number) {
    const r = await generateText({ system, user: prompt, model: ANTHROPIC_MODEL, maxTokens, temperature });
    usage.inputTokens += r.inputTokens;
    usage.outputTokens += r.outputTokens;
    usage.cacheReadTokens += r.cacheReadTokens;
    return r;
  }
  async function logSpend() {
    if (!supabase || usage.inputTokens + usage.outputTokens === 0) return;
    try {
      await supabase.from("llm_spend_events").insert({
        workspace_id: workspaceId,
        feature: "brief",
        cost_estimate: Math.round(estimateCost(usage.inputTokens, usage.cacheReadTokens, usage.outputTokens) * 100000) / 100000,
        input_tokens: usage.inputTokens,
        output_tokens: usage.outputTokens,
        cache_read_tokens: usage.cacheReadTokens,
      });
    } catch {
      // spend table missing pre-migration
    }
  }

  async function attempt(): Promise<BriefResult | null> {
    let result = await call(user, cap, 0.5);

    // Truncation guard (locked): retry once uncapped for this brief.
    if (result.stopReason === "max_tokens") {
      retryCount += 1;
      result = await call(user, 2_000, 0.5);
    }

    // Rule 3: every [fact:key] must name a stored fact, and a truncated draft is never
    // saved. One corrective retry, then refuse to save.
    let unknown = unknownFactKeys(result.text, activeKeys);
    let untagged = untaggedProductClaims(result.text, brandName);
    if (unknown.length > 0 || untagged.length > 0 || result.stopReason === "max_tokens") {
      retryCount += 1;
      const corrective = `${user}\n\n${
        unknown.length > 0
          ? `Your previous draft cited facts that do not exist: ${unknown.join(", ")}. Use only the listed fact tags, or the "Confirm this with the customer" line.`
          : untagged.length > 0
            ? `Your previous draft made these brand-specific product claims without a fact tag: ${untagged.join(" | ")}. Add the matching listed fact tag to each supported claim, or replace it with the "Confirm this with the customer" line.`
          : "Your previous draft was cut off. Write a complete, shorter brief."
      }`;
      result = await call(corrective, 2_000, 0.3);
      unknown = unknownFactKeys(result.text, activeKeys);
      untagged = untaggedProductClaims(result.text, brandName);
      if (unknown.length > 0 || untagged.length > 0 || result.stopReason === "max_tokens") {
        throw new UnsupportedClaimError(
          unknown.length > 0 ? unknown : untagged.length > 0 ? ["untagged_product_claim"] : ["truncated"]
        );
      }
    }
    const briefText = renderFactTags(result.text, sources);

    const estimatedCost = estimateCost(usage.inputTokens, usage.cacheReadTokens, usage.outputTokens);
    const nowIso = new Date().toISOString();
    const meta: BriefResult["meta"] = {
      generatedAt: nowIso,
      generationDurationMs: Date.now() - started,
      retryCount,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      cacheReadTokens: usage.cacheReadTokens,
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
        brief: briefText,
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
      await logSpend();
    } catch {
      // not persisted, still return the brief
    }

    return { ok: true, brief: briefText, meta };
  }

  const unsupported = async (err: UnsupportedClaimError): Promise<BriefError> => {
    await logSpend();
    const truncated = err.keys.length === 1 && err.keys[0] === "truncated";
    return {
      ok: false,
      failure: truncated ? "incomplete" : "unsupported_claim",
      message: truncated
        ? "The brief came out incomplete twice, so it was not saved. Retry in a few minutes."
        : "The brief cited product facts we could not verify, so it was not saved. Retry later.",
      openRefunded: await refundOpen(workspaceId, opportunity.id),
    };
  };

  try {
    const first = await attempt();
    if (first) return first;
  } catch (err) {
    if (err instanceof UnsupportedClaimError) return unsupported(err);
    retryCount += 1;
    try {
      const second = await attempt();
      if (second) return second;
    } catch (secondErr) {
      if (secondErr instanceof UnsupportedClaimError) return unsupported(secondErr);
      await logSpend();
      // both failed, refund the weekly open (locked F1)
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
