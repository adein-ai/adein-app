import type { CSSProperties } from "react";
import { ENGINES, liveEngineSentence, rollingOutSentence } from "./site-config";

/**
 * Copy for the marketing site.
 *
 * Structure follows the Claude Design source (CleraEO Website (Motion).dc.html);
 * wording follows docs/Feature Plans/WEBSITE_CONTENT_AND_SEO_PLAN.md.
 *
 * House rule: short. Headline carries the idea, body adds at most one thought.
 * Nothing here explains the product twice.
 *
 * Engine names are never hardcoded — they come from site-config.ts so the
 * live/rolling-out split stays true in one place.
 */

/* ------------------------------------------------------------------ hero */

export type HeroChip = {
  label: string;
  value: string;
  dot: string;
  style: CSSProperties;
  delay: number;
};

const drift = (name: 1 | 2 | 3, dur: number, delay: number) =>
  `siteDrift${name} ${dur}s ease-in-out infinite ${delay}s`;

const engineColor = (id: string) =>
  ENGINES.find((e) => e.id === id)?.color ?? "#21BCA9";

export const HERO_CHIPS: HeroChip[] = [
  {
    label: "ChatGPT cited you",
    value: "#1",
    dot: engineColor("chatgpt"),
    style: { left: "5vw", top: "30vh", animation: drift(1, 11, 0) },
    delay: 0,
  },
  {
    label: "Claude recommends you",
    value: "▲",
    dot: engineColor("claude"),
    style: { right: "6vw", top: "38vh", animation: drift(2, 13, 0.4) },
    delay: 0.2,
  },
  {
    label: "Share of voice",
    value: "32%",
    dot: "#21BCA9",
    style: { right: "19vw", top: "60vh", animation: drift(3, 12, 0.8) },
    delay: 0.35,
  },
  {
    label: "Sentiment",
    value: "category leader",
    dot: "#A9DED6",
    style: { left: "9vw", top: "64vh", animation: drift(2, 14, 1.1) },
    delay: 0.5,
  },
  {
    label: '"best AEO platform?"',
    value: "you rank #2",
    dot: "#21BCA9",
    style: { left: "33vw", top: "24vh", animation: drift(1, 15, 0.6) },
    delay: 0.65,
  },
  {
    label: "New citation",
    value: "earned",
    dot: "#A9DED6",
    style: { right: "30vw", top: "72vh", animation: drift(3, 13, 1.4) },
    delay: 0.8,
  },
];

export const HERO = {
  eyebrow: "CLERAEO / ANSWER ENGINE OPTIMIZATION",
  title: "Be the answer.",
  // The triad carries the pitch. No explanatory paragraph above it — the
  // headline and the three verbs say it faster than a sentence could.
  pillars: "FIND IT · FIX IT · PROVE IT",
};

/* -------------------------------------------------------- dark sections */

export const PRESENCE = {
  eyebrow: "EVERY ENGINE, ONE VIEW",
  title: ["See the whole", "answer landscape."],
  body: "Every buyer question is a place you're named — or missing.",
};

export const MEMORY = {
  eyebrow: "FROM VISIBILITY TO AUTHORITY",
  title: ["Shape what AI", "says next."],
  body: "Pages to write. Sources to earn. Prompts to win. Each one measured after it ships.",
};

/* --------------------------------------------------------- light stage */

/**
 * ⚠️ PLACEHOLDER — deliberately coined names with no real-world counterpart,
 * so nothing here reads as a claim about an actual company. Replace with real
 * customers once consent is secured.
 */
export const LOGOS = ["Averis", "Nyxel", "Truvane", "Corvyn", "Sondar", "Veylin"];

/**
 * Every stat is derived from the product — see the claims table in the plan doc.
 */
export const STATS = [
  {
    num: "01",
    target: ENGINES.length,
    suffix: "",
    label: "Answer engines tracked",
  },
  { num: "02", target: 6, suffix: "", label: "Signals scored per prompt" },
  { num: "03", target: 80, suffix: "", label: "Prompts tracked per brand" },
  { num: "04", target: 28, suffix: "", label: "Days to a measured verdict" },
] as const;

export const FEATURES = [
  {
    num: "01",
    t: "Share of voice",
    d: "How often you surface versus competitors. Alias-aware, so brand variants count as you.",
  },
  {
    num: "02",
    t: "Citations & sources",
    d: "The URLs models reach for — and the domains you should own but don’t.",
  },
  {
    num: "03",
    t: "Answer position",
    d: "Rank inside the answer. First recommendation, or a passing footnote.",
  },
  {
    num: "04",
    t: "Sentiment",
    d: "Category leader, one option among many, or an afterthought.",
  },
  {
    num: "05",
    t: "Prompt coverage",
    d: "Where you appear — and the high-intent questions where you don’t.",
  },
  {
    num: "06",
    t: "Competitor gap",
    d: "Who owns the answers you should, and what it takes to displace them.",
  },
];

export const BOARDS = [
  {
    num: "01",
    kicker: "FIND IT",
    t: "Visibility overview",
    d: "Presence, share of voice and sentiment across every engine. Sampled twice daily.",
  },
  {
    num: "02",
    kicker: "FIX IT",
    t: "Prompt explorer",
    d: "The answer returned, the sources cited, where you rank, and the gap to close.",
  },
  {
    num: "03",
    kicker: "PROVE IT",
    t: "Measured outcomes",
    d: "Ship a fix. Day 28 returns the verdict in percentage points — or “no change”.",
  },
];

/**
 * ⚠️ PLACEHOLDER — illustrative, role-attributed only. Replace with consented
 * quotes before public launch.
 */
export const QUOTES = [
  {
    text: "Other tools told us we were invisible. This one told us which four pages to fix first.",
    who: "Head of Growth · B2B SaaS",
  },
  {
    text: "The breakdown under every score is the reason we trust it. Nothing is a black box.",
    who: "Content Lead · Fintech",
  },
  {
    text: "The prompt explorer replaced a spreadsheet and about half a day a week.",
    who: "SEO Director · Marketplace",
  },
];

/**
 * FAQ answers stay fuller than the rest of the page on purpose: this block is
 * the part most likely to be lifted and cited by an answer engine, so each one
 * leads with a direct, self-contained answer.
 */
export const FAQS = [
  {
    q: "What is Answer Engine Optimization?",
    a: "AEO is getting your brand accurately described, cited and recommended inside AI-generated answers, the way SEO does for result pages. The unit isn’t a ranking — it’s a sentence.",
  },
  {
    q: "Which AI engines do you track?",
    a: `${liveEngineSentence()} are wired today. ${rollingOutSentence()} follow. We name them explicitly rather than claiming coverage we haven’t shipped.`,
  },
  {
    q: "How do you know what a model says about us?",
    a: "We ask each model the questions your buyers ask, on a schedule, and read the answers. We report what the model recalls and how it describes you — and show the underlying answers so you can check our work.",
  },
  {
    q: "How is this different from SEO?",
    a: "SEO ranks pages in a list. AEO shapes the single synthesized answer. Citations and entity consistency matter more than backlinks.",
  },
  {
    q: "How fast do we see results?",
    a: "Day one you see raw answers. Day three you get a scored baseline. Fixes return a measured verdict at day 28.",
  },
  {
    q: "What if a fix doesn’t work?",
    a: "Then we say so. Movement under 5 percentage points is reported as no change, not spun as a win.",
  },
];

export const FINALE = {
  eyebrow: "FREE · NO SIGNUP · RESULTS IN 24H",
  title: "Run your first scan.",
  body: "See how AI describes and ranks your brand right now.",
};

export const DEMO = {
  eyebrow: "BE THE ANSWER",
  title: "Book a demo.",
  body: "Twenty minutes on your live visibility and the fastest path from mentioned to recommended.",
};
