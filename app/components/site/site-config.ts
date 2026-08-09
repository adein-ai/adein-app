/**
 * Single source of truth for the marketing site's brand facts and engine claims.
 *
 * Why engines live here: the site names seven answer surfaces, but only the ones
 * marked `live` are actually queried by the scan pipeline today
 * (see lib/platforms.ts — chatgpt and claude return true, the rest return false
 * pending API wiring). Copy across the site reads `status` from this file rather
 * than hardcoding engine lists, so when a backend integration lands you flip one
 * field here and every page updates: hero chips, FAQ answers, the compare matrix,
 * the scan page and the stats strip.
 *
 * Do not hardcode an engine name in page copy. Import from here.
 */

export const BRAND = {
  /** Full product name — use in <title>, schema, legal text, first mention in body copy. */
  name: "ClerAEO AI",
  /** Short form for the nav wordmark and repeated in-body references. */
  short: "ClerAEO",
  /** Wordmark split: "Cler" + accented "AEO" + trailing " AI". */
  wordmark: { lead: "Cler", accent: "AEO", trail: " AI" },
  domain: "cleraeoai.com",
  url: "https://cleraeoai.com",
  tagline: "Be the answer.",
  description:
    "ClerAEO AI tracks how AI answer engines describe and rank your brand, tells you what to fix, and measures whether the fix moved the number.",
} as const;

export type EngineStatus = "live" | "rolling-out";

export type Engine = {
  id: string;
  name: string;
  /** Brand dot colour used across hero chips, scan rows and engine cards. */
  color: string;
  status: EngineStatus;
};

/**
 * Engine roster — seven surfaces.
 *
 * `status` is the honesty switch described above: as of 2026-08-05 only chatgpt
 * and claude are dispatched by the scan loop (lib/platforms.ts:21-36). Anything
 * marked "rolling-out" renders with a SOON badge and is described on the site
 * as not yet queried — never as coverage we already have.
 *
 * ⚠️ The first five match TRACKED_PLATFORMS in lib/visibility/constants.ts:38-44.
 * The two Google surfaces (AI Overviews, AI Mode) are ROADMAP ONLY and exist
 * nowhere in the backend yet — they were added 2026-08-05 as a deliberate
 * product decision after benchmarking Menttion, which lists nine. Wiring them
 * means new integrations, not just flipping `status`.
 */
export const ENGINES: Engine[] = [
  { id: "chatgpt", name: "ChatGPT", color: "#10A37F", status: "live" },
  { id: "claude", name: "Claude", color: "#D97757", status: "live" },
  { id: "perplexity", name: "Perplexity", color: "#20B8CD", status: "rolling-out" },
  { id: "gemini", name: "Gemini", color: "#8E75F0", status: "rolling-out" },
  { id: "google-ai-overviews", name: "Google AI Overviews", color: "#4285F4", status: "rolling-out" },
  { id: "google-ai-mode", name: "Google AI Mode", color: "#34A853", status: "rolling-out" },
  { id: "copilot", name: "Copilot", color: "#0078D4", status: "rolling-out" },
];

export const LIVE_ENGINES = ENGINES.filter((e) => e.status === "live");
export const ROLLING_OUT_ENGINES = ENGINES.filter((e) => e.status === "rolling-out");

/** "ChatGPT and Claude" — for sentences about what we query today. */
export function liveEngineSentence(): string {
  return joinNames(LIVE_ENGINES.map((e) => e.name));
}

/** "Perplexity, Gemini, Google AI Overviews, Google AI Mode and Copilot". */
export function rollingOutSentence(): string {
  return joinNames(ROLLING_OUT_ENGINES.map((e) => e.name));
}

function joinNames(names: string[]): string {
  if (names.length === 0) return "";
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/**
 * Calendly scheduling embed. Replace `url` when the real link arrives — the demo
 * section renders a plain "Book a demo" mail/contact fallback while this is null,
 * so the page never ships a broken iframe.
 */
export const CALENDLY: { url: string | null } = {
  url: null,
};

/** Contact addresses that already appear in the repo. */
export const CONTACT = {
  general: "hello@cleraeoai.com",
  support: "support@cleraeoai.com",
} as const;

/** Route prefix. "" = live at the domain root (went live 2026-08-02). */
export const SITE_BASE = "";

export const href = (path: string) => `${SITE_BASE}${path}` || "/";

/**
 * Four items, deliberately. Comparisons and the glossary live inside Resources.
 *
 * The nav slot goes to /ai-readiness ("Free check") rather than /first-scan
 * because the readiness check is instant, costs nothing to run and needs no
 * human in the loop — it is the top of the funnel. The deep scan it upsells to
 * still reaches visitors through the announce bar, the footer and the CTA on
 * the readiness result itself.
 */
export const NAV_LINKS = [
  { label: "Platform", href: href("/#platform") },
  { label: "Pricing", href: href("/pricing") },
  { label: "Free check", href: href("/ai-readiness") },
  { label: "Resources", href: href("/resources") },
];

export const FOOTER_LINKS = [
  { label: "Pricing", href: href("/pricing") },
  { label: "Compare", href: href("/compare") },
  { label: "Glossary", href: href("/glossary") },
  { label: "Free check", href: href("/ai-readiness") },
  { label: "Free scan", href: href("/first-scan") },
  { label: "Resources", href: href("/resources") },
  { label: "Privacy", href: href("/privacy") },
  { label: "Terms", href: href("/terms") },
];

/**
 * Legal placeholders — the repo has no registered entity details. Every value
 * marked TODO must be replaced before the site is published at the apex domain.
 */
export const LEGAL = {
  entity: "ClerAEO AI", // TODO: registered legal entity name
  address: null as string | null, // TODO: registered address
  jurisdiction: "India", // TODO: confirm governing jurisdiction
  effectiveDate: "2026-07-29",
} as const;
