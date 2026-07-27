/**
 * Content for the marketing site, lifted from the Claude Design source
 * (CleraEO Website (Motion).dc.html → renderVals()).
 *
 * ⚠️ PLACEHOLDER CONTENT — must be replaced before this page is public.
 * Everything marked PLACEHOLDER below is invented sample copy from the design
 * mock: the customer logos, the testimonials, and the four headline stats are
 * not real. Shipping them as-is would be a false claim about the product.
 * See docs/Feature Plans/WEBSITE_MOTION_HANDOFF.md for the substitution list.
 */

export type HeroChip = {
  label: string;
  value: string;
  dot: string;
  /** inline position + drift animation, mirroring the design's absolute layout */
  style: React.CSSProperties;
};

const chipAnim = (name: string, dur: number, delay: number) =>
  `site${name} ${dur}s ease-in-out infinite ${delay}s`;

export const HERO_CHIPS: HeroChip[] = [
  {
    label: "ChatGPT cited you",
    value: "#1",
    dot: "#10A37F",
    style: { left: "5vw", top: "30vh", animation: chipAnim("Drift1", 11, 0) },
  },
  {
    label: "Perplexity mentions",
    value: "+18%",
    dot: "#8E75F0",
    style: { right: "6vw", top: "38vh", animation: chipAnim("Drift2", 13, 0.4) },
  },
  {
    label: "Gemini share of voice",
    value: "32%",
    dot: "#4285F4",
    style: { right: "19vw", top: "60vh", animation: chipAnim("Drift3", 12, 0.8) },
  },
  {
    label: "Claude recommends you",
    value: "▲",
    dot: "#D97757",
    style: { left: "9vw", top: "64vh", animation: chipAnim("Drift2", 14, 1.1) },
  },
  {
    label: '"best AEO platform?"',
    value: "you rank #2",
    dot: "#21BCA9",
    style: { left: "33vw", top: "24vh", animation: chipAnim("Drift1", 15, 0.6) },
  },
  {
    label: "Google AI Overview",
    value: "new citation",
    dot: "#4285F4",
    style: { right: "30vw", top: "72vh", animation: chipAnim("Drift3", 13, 1.4) },
  },
];

/** Delay on the chipIn entrance, index-matched to HERO_CHIPS. */
export const HERO_CHIP_IN_DELAYS = [0, 0.2, 0.35, 0.5, 0.65, 0.8];

/** PLACEHOLDER — fictional companies from the design mock. */
export const LOGOS = [
  "Northbeam",
  "Vext",
  "Lumen Labs",
  "Kavo",
  "Foldwise",
  "Arclight",
];

/** PLACEHOLDER — unverified figures from the design mock. */
export const STATS = [
  { num: "01", target: 12, suffix: "", label: "AI models tracked" },
  { num: "02", target: 3.2, suffix: "x", label: "Avg. visibility lift" },
  { num: "03", target: 40, suffix: "k", label: "Prompts monitored / day" },
  { num: "04", target: 24, suffix: "", label: "Hours saved weekly" },
] as const;

export const FEATURES = [
  {
    num: "01",
    t: "Share of voice",
    d: "How often you surface versus competitors across the prompts your buyers actually ask.",
  },
  {
    num: "02",
    t: "Citations & sources",
    d: "The exact URLs each model pulls from when it mentions you, and the ones you don’t own yet.",
  },
  {
    num: "03",
    t: "Answer position",
    d: "Rank order inside the response, not just presence. First recommendation or a passing footnote.",
  },
  {
    num: "04",
    t: "Sentiment",
    d: "How models characterize your brand: category leader, one option among many, or an afterthought.",
  },
  {
    num: "05",
    t: "Prompt coverage",
    d: "The buyer questions where you appear, plus the high-intent ones where you’re missing entirely.",
  },
  {
    num: "06",
    t: "Competitor gap",
    d: "Who currently owns the answers you should, and what it takes to displace them.",
  },
];

export const BOARDS = [
  {
    num: "01",
    t: "Visibility overview",
    d: "Presence across ChatGPT, Perplexity, Gemini and Google AI in one live scoreboard, refreshed daily.",
    bars: [38, 52, 44, 63, 58, 72, 66, 81, 74, 88, 95],
  },
  {
    num: "02",
    t: "Prompt explorer",
    d: "Drill into any query to see the exact answer returned, the sources cited, and where you rank.",
    bars: [64, 48, 72, 55, 80, 60, 88, 58, 76, 50, 68],
  },
  {
    num: "03",
    t: "Optimization plan",
    d: "Prioritized actions and content briefs that move you from mentioned to recommended.",
    bars: [30, 42, 40, 55, 60, 58, 70, 78, 84, 90, 97],
  },
];

/** PLACEHOLDER — invented testimonials from the design mock. */
export const QUOTES = [
  {
    text: "We went from invisible to the default recommendation in ChatGPT within a quarter.",
    who: "Head of Growth · B2B SaaS",
  },
  {
    text: "Finally a real number for AI search. ClerAEO showed us exactly which pages the models trust.",
    who: "Content Lead · Fintech",
  },
  {
    text: "The prompt explorer alone replaced hours of manual checking every single week.",
    who: "SEO Director · Marketplace",
  },
];

export const FAQS = [
  {
    q: "What is Answer Engine Optimization?",
    a: "AEO is the practice of getting your brand accurately described, cited and recommended inside AI-generated answers — the way SEO does for search result pages.",
  },
  {
    q: "Which AI engines do you track?",
    a: "ChatGPT, Perplexity, Gemini and Google AI Overviews today, with more models added continuously. Results are refreshed daily.",
  },
  {
    q: "How is this different from SEO?",
    a: "SEO ranks pages in a list; AEO shapes the single synthesized answer a model gives. ClerAEO measures your presence, citations, position and sentiment inside that answer.",
  },
  {
    q: "How fast do we see results?",
    a: "You get a full visibility baseline on day one. Most teams see measurable movement within a few weeks of acting on the optimization plan.",
  },
];

export const NAV_LINKS = [
  { label: "Platform", href: "#platform" },
  { label: "Pricing", href: "/preview/pricing" },
  { label: "Customers", href: "/preview/customers" },
  { label: "Free scan", href: "/preview/first-scan" },
  { label: "Resources", href: "/preview/resources" },
];

/** Calendly scheduling link used by the demo section's inline widget. */
export const CALENDLY_URL =
  "https://calendly.com/cleraeo/demo?hide_gdpr_banner=1&background_color=eef1f1&text_color=0f1115&primary_color=138a7e";
