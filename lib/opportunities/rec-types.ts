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
  | "geo_issue";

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
export type DisplayPriority =
  | "Quick Win"
  | "Strategic"
  | "Easy Improvement"
  | "Nice to Have";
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
      "Recheck after the next scan — the citation should start counting you",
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
    fixedButtonLabel: "Add to tracking",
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

export function displayPriority(impact: number, effort: Effort): DisplayPriority {
  const lowEffort = EFFORT_WEIGHT[effort] <= 2;
  const highImpact = impact >= 60;
  if (highImpact && lowEffort) return "Quick Win";
  if (highImpact) return "Strategic";
  if (impact >= 35 && lowEffort) return "Easy Improvement";
  return "Nice to Have";
}

export const CONFIDENCE_MULTIPLIER: Record<Confidence, number> = {
  high: 1.0,
  medium: 0.7,
  low: 0.4,
};

export const CRITICAL_IMPACT = 80;
export const DETECTOR_VERSION = "v1";
