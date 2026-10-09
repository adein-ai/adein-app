// The 8 V1 rec types (RecTypes_DeepDive). ALL client-facing copy lives here —
// detectors and the store never hardcode display text.

export type RecType =
  | "content_gap"
  | "onpage_rewrite"
  | "schema_fix"
  | "freshness_decay"
  | "citation_win"
  | "prompt_winback"
  | "offsite_action"
  | "per_llm"
  | "prompt_recommendation"
  | "cannibalization_fix"
  | "competitor_prompt_mining";

export type GapType =
  | "citation"
  | "llm_matrix"
  | "topic"
  | "freshness"
  | "cannibalization"
  | "geo_issue"
  /** V2 work card: improve a specific page or create one, with competitor wins as evidence. */
  | "work";

export type Category = "Content" | "Technical" | "Authority" | "Monitoring";
export type Effort =
  | "5 min"
  | "15 min"
  | "30 min"
  | "2 hours"
  | "Half Day"
  | "Developer";
export type Difficulty = "Easy" | "Medium" | "Hard";
export type EstimatedGain = "Very High" | "High" | "Medium" | "Low";
/** Customer-facing priority (Recommendation Quality V1). No numbers, no effort. */
export type DisplayPriority = "Critical" | "Strategic" | "Lower impact" | "Early signal";
export type Confidence = "low" | "medium" | "high";
export type Owner = "Content" | "Engineering" | "Marketing" | "SEO" | "PR";

/** Knowledge Strategy Engine asset menu (PRD §0.2-0.3).
    V1 recommends the first three; roadmap types render in the asset library
    (dimmed) and become recommendable as their evidence rules land. */
export const KNOWLEDGE_ASSETS = [
  { id: "faq", label: "FAQ Hub", icon: "❓", v1: true },
  { id: "comparison", label: "Comparison Page", icon: "⚖️", v1: true },
  { id: "case_study", label: "Original Case Study", icon: "📖", v1: true },
  { id: "research_report", label: "Research Report", icon: "🔬", v1: false },
  { id: "benchmark", label: "Benchmark", icon: "📊", v1: false },
  { id: "dataset", label: "Dataset", icon: "🗄️", v1: false },
  { id: "calculator", label: "Calculator", icon: "🧮", v1: false },
  { id: "quiz", label: "Quiz", icon: "🎯", v1: false },
  { id: "video", label: "Video / Webinar", icon: "🎥", v1: false },
  { id: "infographic", label: "Infographic / Carousel", icon: "🖼️", v1: false },
  { id: "glossary", label: "Glossary", icon: "📚", v1: false },
  { id: "whitepaper", label: "Whitepaper", icon: "📄", v1: false },
  { id: "podcast", label: "Podcast", icon: "🎙️", v1: false },
  { id: "community", label: "Community Strategy", icon: "👥", v1: false },
  { id: "founder_story", label: "Founder Story", icon: "🌱", v1: false },
  { id: "entity_page", label: "Entity / API Page", icon: "🔗", v1: false },
  { id: "timeline", label: "Timeline", icon: "🕰️", v1: false },
  { id: "knowledge_feed", label: "Knowledge Feed", icon: "📡", v1: false },
] as const;

export type KnowledgeAssetId = (typeof KNOWLEDGE_ASSETS)[number]["id"];

export interface RecTypeMeta {
  label: string;
  category: Category;
  owner: Owner;
  effort: Effort;
  difficulty: Difficulty;
  fixedButtonLabel: string;
  fixSteps: string[];
}

export const REC_TYPES: Record<RecType, RecTypeMeta> = {
  content_gap: {
    label: "Content Gap",
    category: "Content",
    owner: "Content",
    effort: "Half Day",
    difficulty: "Medium",
    fixedButtonLabel: "Mark as published",
    fixSteps: [
      "Create a page that directly answers the gap prompt",
      "Name your brand and product explicitly in the first 200 words",
      "Add a comparison table or list AI can quote",
      "Publish and link it from a high-authority page",
    ],
  },
  onpage_rewrite: {
    label: "On-Page Rewrite",
    category: "Content",
    owner: "Content",
    effort: "2 hours",
    difficulty: "Medium",
    fixedButtonLabel: "Mark as updated",
    fixSteps: [
      "Restructure with one clear H1 and descriptive H2 sections",
      "Move the direct answer into the first paragraph",
      "Add lists/tables for quotable facts",
      "Name the brand and product in headings",
    ],
  },
  schema_fix: {
    label: "Schema Fix",
    category: "Technical",
    owner: "Engineering",
    effort: "30 min",
    difficulty: "Easy",
    fixedButtonLabel: "Schema added",
    fixSteps: [
      "Add a JSON-LD block matching the page type (Product/Article/FAQPage)",
      "Fill the required fields (name, offers/description, dates)",
      "Validate with the Schema.org validator",
    ],
  },
  freshness_decay: {
    label: "Freshness / Decay",
    category: "Content",
    owner: "Content",
    effort: "30 min",
    difficulty: "Easy",
    fixedButtonLabel: "Content refreshed",
    fixSteps: [
      "Update statistics, dates and examples on the page",
      "Add a visible 'Updated' date",
      "Re-verify the page still answers the prompt directly",
    ],
  },
  per_llm: {
    label: "Per-LLM Visibility",
    category: "Monitoring",
    owner: "Marketing",
    effort: "2 hours",
    difficulty: "Hard",
    fixedButtonLabel: "Action taken",
    fixSteps: [
      "Review which sources this platform cites for your prompts",
      "Earn placements on those sources (see Sources page gaps)",
      "Ensure your site allows this platform's crawler in robots.txt",
    ],
  },
  prompt_recommendation: {
    label: "Prompt Recommendation",
    category: "Monitoring",
    owner: "Marketing",
    effort: "5 min",
    difficulty: "Easy",
    fixedButtonLabel: "Add to tracking",
    fixSteps: [
      "Review the suggested prompt for relevance",
      "Add it to your tracked prompts",
    ],
  },
  cannibalization_fix: {
    label: "Cannibalization Fix",
    category: "Technical",
    owner: "SEO",
    effort: "2 hours",
    difficulty: "Medium",
    fixedButtonLabel: "Resolved",
    fixSteps: [
      "Consolidate: 301-redirect the weaker page to the stronger one",
      "Or differentiate: retarget one page to a different angle/audience",
      "Or dismiss if the pages intentionally serve different purposes",
    ],
  },
  citation_win: {
    label: "Citation Win",
    category: "Authority",
    owner: "PR",
    effort: "2 hours",
    difficulty: "Medium",
    fixedButtonLabel: "Mark as placed",
    fixSteps: [
      "Reach out to the publisher or marketplace listing owner",
      "Get your brand added to the cited page (listing, roundup, or review)",
      "Recheck after the next scan, the citation should start counting you",
    ],
  },
  prompt_winback: {
    label: "Prompt Win-back",
    category: "Content",
    owner: "Content",
    effort: "Half Day",
    difficulty: "Medium",
    fixedButtonLabel: "Mark as shipped",
    fixSteps: [
      "Study the answer that currently wins this prompt",
      "Publish or strengthen the page that should own it (asset per brief)",
      "Track the prompt's rank over the next scans",
    ],
  },
  offsite_action: {
    label: "Off-site Action",
    category: "Authority",
    owner: "Marketing",
    effort: "2 hours",
    difficulty: "Easy",
    fixedButtonLabel: "Mark as done",
    fixSteps: [
      "Publish the suggested off-site piece (LinkedIn post, PR note, forum answer)",
      "Link it to the target page with consistent brand naming",
      "Watch for new citations from the platform in upcoming scans",
    ],
  },
  competitor_prompt_mining: {
    label: "Competitor Prompt Mining",
    category: "Monitoring",
    owner: "Marketing",
    effort: "15 min",
    difficulty: "Easy",
    fixedButtonLabel: "Mark as shipped",
    fixSteps: [
      "Review the prompts this competitor wins",
      "Add the relevant ones to your tracked prompts",
      "Plan content that answers them better",
    ],
  },
};

const EFFORT_WEIGHT: Record<Effort, number> = {
  "5 min": 1,
  "15 min": 1.5,
  "30 min": 2,
  "2 hours": 3,
  "Half Day": 4,
  Developer: 5,
};

export function roiStars(impact: number, effort: Effort): number {
  return Math.max(1, Math.min(5, Math.round(impact / (10 * EFFORT_WEIGHT[effort]))));
}

export function estimatedGain(impact: number): EstimatedGain {
  if (impact >= 80) return "Very High";
  if (impact >= 60) return "High";
  if (impact >= 35) return "Medium";
  return "Low";
}

export const CONFIDENCE_MULTIPLIER: Record<Confidence, number> = {
  high: 1.0,
  medium: 0.7,
  low: 0.4,
};

export const DETECTOR_VERSION = "v1";

// ── Recommendation grounding (V1, 2026-10-07) ────────────────────────────────
// A rec is grounded in the customer's own site before it ships: what already
// exists (mode), how the result is measured, and who controls it.

export type ActionMode = "create" | "improve" | "consolidate" | "unknown";
export type ControlLabel = "in_house" | "needs_customers" | "needs_third_party";

/** Rec types whose advice is "make or strengthen your own page". Only these get a mode. */
export const CONTENT_REC_TYPES: ReadonlySet<RecType> = new Set<RecType>([
  "content_gap",
  "prompt_winback",
  "competitor_prompt_mining",
]);

export const CONTROL_LABEL: Record<RecType, ControlLabel> = {
  content_gap: "in_house",
  onpage_rewrite: "in_house",
  schema_fix: "in_house",
  freshness_decay: "in_house",
  per_llm: "in_house",
  prompt_recommendation: "in_house",
  cannibalization_fix: "in_house",
  citation_win: "needs_third_party",
  prompt_winback: "in_house",
  offsite_action: "needs_third_party",
  competitor_prompt_mining: "in_house",
};

/** content_gap from a citation gap means "get cited on another site": that site decides. */
export function controlFor(recType: RecType, gapType: string): ControlLabel {
  if (recType === "content_gap" && gapType === "citation") return "needs_third_party";
  return CONTROL_LABEL[recType];
}

export const CONTROL_LABEL_TEXT: Record<ControlLabel, string> = {
  in_house: "Your team can do this",
  needs_customers: "Needs your customers",
  needs_third_party: "Earned media",
};

/** What kind of work a card is, named by where the change happens (Codex list, 2026-10-08). */
export type ActionLabel =
  | "On-site improvement"
  | "Earned media"
  | "Listing optimization"
  | "Community participation"
  | "Customer advocacy"
  | "Setup";

export function actionLabelFor(recType: RecType, gapType: string, control?: ControlLabel | null): ActionLabel {
  if (recType === "prompt_recommendation") return "Setup";
  if (control === "needs_customers") return "Customer advocacy";
  if (recType === "citation_win") return "Listing optimization";
  if (recType === "offsite_action") return "Community participation";
  if (isCitationGap(recType, gapType)) return "Earned media";
  return "On-site improvement";
}

/** Days after the work ships: checkpoint = confirm it is live; evaluate = enough new scans to judge. */
export const TIME_TO_EFFECT: Record<RecType, { checkpointDays: number; evaluateDays: number }> = {
  onpage_rewrite: { checkpointDays: 7, evaluateDays: 28 },
  schema_fix: { checkpointDays: 7, evaluateDays: 28 },
  freshness_decay: { checkpointDays: 7, evaluateDays: 28 },
  cannibalization_fix: { checkpointDays: 7, evaluateDays: 42 },
  content_gap: { checkpointDays: 14, evaluateDays: 56 },
  prompt_winback: { checkpointDays: 14, evaluateDays: 56 },
  competitor_prompt_mining: { checkpointDays: 14, evaluateDays: 56 },
  per_llm: { checkpointDays: 14, evaluateDays: 56 },
  citation_win: { checkpointDays: 28, evaluateDays: 84 },
  offsite_action: { checkpointDays: 28, evaluateDays: 84 },
  prompt_recommendation: { checkpointDays: 1, evaluateDays: 7 },
};

export const MODE_FIX_STEPS: Record<"consolidate", string[]> = {
  consolidate: [
    "Pick the strongest of the listed pages as the one to keep",
    "301-redirect or merge the weaker pages into it",
    "Then improve the kept page: direct answer first, visible date, internal links",
  ],
};

const FINDING_STEP: Record<string, string> = {
  opening_no_brand: "Rewrite the first two sentences to answer the question and name your brand",
  no_visible_date: "Add a visible 'Last updated' date near the top",
  stale_modified: "Refresh the content and update dateModified in the schema",
  no_product_links: "Link the page to your features and pricing pages",
  thin_content: "Expand the page, or merge it into a stronger page",
  no_faq_schema: "Add an FAQ section with FAQPage markup",
};

/** "Get cited on X.com": a placement on someone else's site, never "create a page". */
export const CITATION_GAP_STEPS = [
  "Open the cited page on the named domain and review what it includes",
  "Find the editor, author, listing form, or submission route",
  "Prepare a concise brand entry covering audience, pricing, and three relevant features",
  "Offer a trial, demo, evidence, or expert contribution where appropriate",
];

/** The cited domain is a tracked competitor's own website (from its saved website_url). */
export const COMPETITOR_SITE_MESSAGE =
  "This is a competitor's own site, so it is unlikely to list your brand. Strengthen or create your own page addressing the same topic instead.";

export const COMPETITOR_SITE_STEPS = [
  "Find your own page on the topic this site's cited pages cover, or create one if none exists",
  "Answer the prompts this card lists in its first two sentences, naming your brand",
  "Add a visible 'Last updated' date and link the page to your features and pricing pages",
];

function pathOf(url: string): string {
  try {
    const u = new URL(url);
    return u.pathname === "/" ? u.hostname : u.pathname;
  } catch {
    return url;
  }
}

export function isCitationGap(recType: RecType, gapType: string): boolean {
  return recType === "content_gap" && gapType === "citation";
}

/** Steps for a rec. Improve steps come from what the page check actually found. */
export function fixStepsFor(
  recType: RecType,
  gapType: string,
  mode: ActionMode | null | undefined,
  findings: readonly string[] = [],
  options: {
    competitorSite?: boolean;
    pageFixes?: ReadonlyArray<{ url: string; findings: readonly string[] }>;
    hostedBy?: string | null;
    /** V2 work cards: the verified changes for this page, in order. */
    changes?: readonly string[];
  } = {}
): string[] {
  // V2 work cards carry their own verified steps; nothing generic is added.
  if (gapType === "work") return [...(options.changes ?? [])];
  if (isCitationGap(recType, gapType)) {
    if (options.competitorSite) return COMPETITOR_SITE_STEPS;
    return options.hostedBy
      ? [
          `This roundup is published by ${options.hostedBy}, a competitor. Vendors often list rivals to rank for these searches, so asking is still worth it`,
          ...CITATION_GAP_STEPS,
        ]
      : CITATION_GAP_STEPS;
  }
  if (mode === "consolidate") return MODE_FIX_STEPS.consolidate;
  if (mode === "improve") {
    const fromFindings = findings.map((f) => FINDING_STEP[f]).filter(Boolean);
    const others = (options.pageFixes ?? [])
      .map((p) => {
        const steps = p.findings.map((f) => FINDING_STEP[f]).filter(Boolean);
        return steps.length > 0 ? `Also on ${pathOf(p.url)}: ${steps.map((s) => s.charAt(0).toLowerCase() + s.slice(1)).join("; ")}` : "";
      })
      .filter(Boolean);
    return [
      "Open the existing page listed above; do not publish a new one",
      ...(fromFindings.length > 0 ? fromFindings : ["Make sure its first two sentences directly answer the prompts this card lists"]),
      ...others,
    ];
  }
  return REC_TYPES[recType]?.fixSteps ?? [];
}
