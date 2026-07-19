/**
 * Prompt Intelligence — fixture suite (Prompt_Intelligence_PRD_Update).
 * Covers: renormalized scoring, tier table, priority cap, confidence ladder,
 * quality gate, modifier-preserving dedup, subreddit ranking, reverse-lookup
 * evidence rules, SSRF guard, run keys + weekly jitter gate.
 */
import {
  canonicalPromptForm,
  confidenceFor,
  dedupeCandidates,
  discoverySignalScore,
  normalizePromptText,
  passesQualityGate,
  rankSubreddits,
  trackingPriority,
  VOLUME_PENDING_PRIORITY_CAP,
} from "@/lib/discovery/scoring";
import { VOLUME_TIER_POINTS } from "@/lib/discovery/volume";
import {
  citationReverseLookup,
  selectScrapePages,
} from "@/lib/discovery/mining";
import { isPrivateAddress, urlPolicyError } from "@/lib/net/safe-url";
import { heuristicIntent } from "@/lib/discovery/classify";
import { isoWeekKey, jitterMinutes, runKeyFor, weeklyDiscoveryDue } from "@/lib/discovery/runner";
import type { VisibilitySampleInput } from "@/lib/visibility/types";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, detail = "") {
  if (cond) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name} ${detail}`); }
}

// ── 1. Discovery Signal renormalization (PRD worked example) ───────
console.log("1. Renormalized Discovery Signal Score");
{
  // Autocomplete 15? No — PRD example: Autocomplete 12/15 isn't reproducible
  // (binary), use our model: Autocomplete 15, Trends 0.85→12.8, Reddit 18
  // threads→6, AI yes→5. Volume pending → available max = 50.
  const s = discoverySignalScore({
    volumeTier: "pending",
    sourcesAvailable: ["autocomplete", "trends", "reddit", "llm_brainstorm"],
    inAutocomplete: true,
    trendsDirection: 0.85,
    redditThreadCount: 18,
    fromLlmBrainstorm: true,
  });
  // raw = 15 + 12.8 + 6 + 5 = 38.8; renormalized = 38.8/50 = 78/100 → 4.1
  check("available max = 50 (volume excluded)", s.availableMax === 50, `got ${s.availableMax}`);
  check("raw 38.8", s.rawPoints === 38.8, `got ${s.rawPoints}`);
  check("renormalized 78/100", s.renormalizedPct === 78, `got ${s.renormalizedPct}`);
  check("displayed 4.1/5", s.score === 4.1, `got ${s.score}`);
  check("explanation includes Volume Pending", s.explanation.includes("Volume Pending"));
  check("explanation shows pipeline", /available .*\/50 · renormalized 78\/100 · displayed 4\.1\/5/.test(s.explanation), s.explanation);
}

// ── 2. Source failure ≠ zero demand ────────────────────────────────
console.log("2. Source unavailable → excluded from max, not zeroed");
{
  const withTrends = discoverySignalScore({
    volumeTier: "pending",
    sourcesAvailable: ["autocomplete", "trends", "llm_brainstorm", "reddit"],
    inAutocomplete: true, trendsDirection: 0, redditThreadCount: 0, fromLlmBrainstorm: false,
  });
  const withoutTrends = discoverySignalScore({
    volumeTier: "pending",
    sourcesAvailable: ["autocomplete", "llm_brainstorm", "reddit"], // trends failed
    inAutocomplete: true, trendsDirection: 0, redditThreadCount: 0, fromLlmBrainstorm: false,
  });
  // same evidence (autocomplete only): 15/50 = 30% vs 15/35 = 43%
  check("failed source raises renormalized share", withoutTrends.renormalizedPct > withTrends.renormalizedPct,
    `${withoutTrends.renormalizedPct} vs ${withTrends.renormalizedPct}`);
  check("no-signal source still counts in max", withTrends.availableMax === 50 && withoutTrends.availableMax === 35);
}

// ── 3. Volume tier table ───────────────────────────────────────────
console.log("3. Volume tier points table");
{
  check("100M+ → 50", VOLUME_TIER_POINTS["100M+"] === 50);
  check("10K-100K → 20", VOLUME_TIER_POINTS["10K-100K"] === 20);
  check("100-1K → 5", VOLUME_TIER_POINTS["100-1K"] === 5);
  check("no_data → 0", VOLUME_TIER_POINTS.no_data === 0);
}

// ── 4. Tracking Priority ───────────────────────────────────────────
console.log("4. Tracking Priority (two-score model)");
{
  const high = trackingPriority({
    signalScore: 4.5, brandRelevance: 1, intent: "comparison",
    competitorGapScore: 0.8, volumePending: false,
  });
  check("strong candidate > 4", high > 4, `got ${high}`);
  const capped = trackingPriority({
    signalScore: 4.5, brandRelevance: 1, intent: "comparison",
    competitorGapScore: 0.8, volumePending: true,
  });
  check(`volume pending caps at ${VOLUME_PENDING_PRIORITY_CAP}`, capped === VOLUME_PENDING_PRIORITY_CAP, `got ${capped}`);
  const lowRel = trackingPriority({
    signalScore: 4.5, brandRelevance: 0.5, intent: "comparison",
    competitorGapScore: 0, volumePending: true,
  });
  check("low relevance drags priority below cap", lowRel < capped, `got ${lowRel}`);
  const nav = trackingPriority({
    signalScore: 4.5, brandRelevance: 1, intent: "navigational",
    competitorGapScore: 0, volumePending: true,
  });
  check("navigational intent scores below comparison", nav < capped);
}

// ── 5. Confidence ladder ───────────────────────────────────────────
console.log("5. Confidence ladder");
{
  check("≥4 sources + 3 contributing → high",
    confidenceFor({ sourcesAvailableCount: 5, contributingSources: 3, usedStaleCache: false, hasConflict: false }) === "high");
  check("2 sources → medium",
    confidenceFor({ sourcesAvailableCount: 2, contributingSources: 2, usedStaleCache: false, hasConflict: false }) === "medium");
  check("single contributing source → low",
    confidenceFor({ sourcesAvailableCount: 5, contributingSources: 1, usedStaleCache: false, hasConflict: false }) === "low");
  check("stale cache → low",
    confidenceFor({ sourcesAvailableCount: 5, contributingSources: 3, usedStaleCache: true, hasConflict: false }) === "low");
}

// ── 6. Quality gate + normalization ────────────────────────────────
console.log("6. Quality gate + canonical form");
{
  check("normal prompt passes", passesQualityGate("best gentle face wash for sensitive skin"));
  check("2-word non-branded rejected", !passesQualityGate("face wash"));
  check("branded short allowed", passesQualityGate("ClerSkin review", ["ClerSkin"]));
  check(">200 chars rejected", !passesQualityGate("a ".repeat(120)));
  check("login noise rejected", !passesQualityGate("clerskin login page account"));
  check("URL rejected", !passesQualityGate("https://example.com/best-face-wash"));
  check("keyword stuffing rejected", !passesQualityGate("wash wash wash wash face wash best wash"));
  check("unicode/punct normalized", normalizePromptText("best  face wash??  “now”") === 'best face wash? "now"');
  check("canonical: case+vs+trailing ?", canonicalPromptForm("ClerSkin VS. Plum?") === "clerskin vs plum");
}

// ── 7. Modifier-preserving dedup ───────────────────────────────────
console.log("7. Dedup — merges same-intent, preserves modifiers");
{
  const emb = new Map<string, number[]>([
    ["best trail running shoes", [1, 0.1, 0]],
    ["trail running shoes best 2026", [0.99, 0.12, 0]],
    ["best trail running shoes for flat feet", [0.97, 0.14, 0]],
  ]);
  const result = dedupeCandidates(
    [
      { promptText: "best trail running shoes", canonical: "best trail running shoes", score: 4, intent: "commercial", coreEntity: "trail running shoes", modifiers: [] },
      { promptText: "trail running shoes best 2026", canonical: "trail running shoes best 2026", score: 3.5, intent: "commercial", coreEntity: "trail running shoes", modifiers: [] },
      { promptText: "best trail running shoes for flat feet", canonical: "best trail running shoes for flat feet", score: 3.8, intent: "commercial", coreEntity: "trail running shoes", modifiers: ["flat feet"] },
    ],
    emb
  );
  check("same-intent no-modifier variants merged", result.length === 2, `got ${result.length}`);
  const winner = result.find((r) => r.promptText === "best trail running shoes");
  check("highest score kept + variant recorded", winner !== undefined && winner.mergedVariants.includes("trail running shoes best 2026"));
  check("modifier ('flat feet') prevents merge", result.some((r) => r.promptText.includes("flat feet")));
  // intent mismatch prevents merge even at high cosine
  const intents = dedupeCandidates(
    [
      { promptText: "buy trail shoes", canonical: "buy trail shoes", score: 4, intent: "transactional", coreEntity: "trail shoes", modifiers: [] },
      { promptText: "trail shoes buying", canonical: "trail shoes buying", score: 3, intent: "informational", coreEntity: "trail shoes", modifiers: [] },
    ],
    new Map([["buy trail shoes", [1, 0]], ["trail shoes buying", [0.99, 0.05]]])
  );
  check("intent mismatch prevents merge", intents.length === 2);
  // no embeddings → canonical-string fallback only
  const fallback = dedupeCandidates([
    { promptText: "Best Face Wash?", canonical: "best face wash", score: 4 },
    { promptText: "best face wash", canonical: "best face wash", score: 3 },
  ]);
  check("canonical-string fallback merges identical", fallback.length === 1);
}

// ── 8. Subreddit ranking (70/20/10 + capped 5-pt bonus) ────────────
console.log("8. Subreddit ranking");
{
  const ranked = rankSubreddits([
    { name: "nichesub", relevance: 0.95, subscribers: 100, recentThreads: 2, competitorPresent: false },
    { name: "running", relevance: 0.9, subscribers: 2_300_000, recentThreads: 47, competitorPresent: true },
  ]);
  // running: 63 + 20 + 10 + 0 = 93; nichesub: 66.5 + 1.3 + 0 + 5 = 72.8
  check("big active subreddit beats niche despite absence bonus", ranked[0]?.name === "running", ranked[0]?.name);
  const omitted = rankSubreddits([
    { name: "weak", relevance: 0.5, subscribers: 5_000_000, recentThreads: 40, competitorPresent: false },
  ]);
  check("relevance < 0.6 omitted entirely", omitted.length === 0);
}

// ── 9. Citation reverse-lookup evidence rules ──────────────────────
console.log("9. Reverse-lookup — eligibility + minimum evidence");
{
  const NOW = "2026-07-18T06:00:00Z";
  const mk = (prompt: string, over: Partial<VisibilitySampleInput>): VisibilitySampleInput =>
    ({
      prompt, topic: "Cleansers", platform: "chatgpt", sampledAt: NOW,
      brandMentioned: false, position: null, indeterminate: false,
      citedUrls: [], competitorNames: [], ...over,
    }) as VisibilitySampleInput;
  const samples = [
    // strong gap: 4 eligible samples, competitor in 3
    mk("best face wash for oily skin", { competitorNames: ["Plum Goodness"] }),
    mk("best face wash for oily skin", { competitorNames: ["Plum Goodness", "Plum Goodness"] }),
    mk("best face wash for oily skin", { competitorNames: ["Plum Goodness"] }),
    mk("best face wash for oily skin", {}),
    // brand-won prompt: excluded
    mk("gentle cleanser india", { competitorNames: ["Plum Goodness"] }),
    mk("gentle cleanser india", { brandMentioned: true }),
    // weak evidence: 1 sample only
    mk("vitamin c serum comparison", { competitorNames: ["Plum Goodness"] }),
    // already tracked: excluded
    mk("sulfate free shampoo", { competitorNames: ["Plum Goodness"] }),
    // indeterminate: not eligible
    mk("niacinamide toner best", { competitorNames: ["Plum Goodness"], indeterminate: true }),
  ];
  const gaps = citationReverseLookup({
    samples,
    trackedCompetitors: ["Plum Goodness"],
    trackedPrompts: ["Sulfate Free Shampoo"],
  });
  const strong = gaps.find((g) => g.canonical === "best face wash for oily skin");
  check("strong gap found w/ correct counts", strong !== undefined && strong.eligibleSampleCount === 4 && strong.competitorSampleCount === 3, JSON.stringify(strong));
  check("strong gap not weak-evidence", strong !== undefined && !strong.weakEvidence);
  check("gap score = 3/4 = 0.75", strong?.gapScore === 0.75, `got ${strong?.gapScore}`);
  check("context line format", strong?.contextLine === "Plum Goodness appears in 3 of 4 eligible AI answers; your brand in 0 of 4.");
  check("brand-won prompt excluded", !gaps.some((g) => g.canonical === "gentle cleanser india"));
  check("already-tracked excluded", !gaps.some((g) => g.canonical === "sulfate free shampoo"));
  const weak = gaps.find((g) => g.canonical === "vitamin c serum comparison");
  check("single-sample gap kept but weak", weak !== undefined && weak.weakEvidence);
  check("indeterminate-only prompt excluded", !gaps.some((g) => g.canonical === "niacinamide toner best"));
}

// ── 10. SSRF guard ─────────────────────────────────────────────────
console.log("10. SSRF guard");
{
  check("localhost rejected", urlPolicyError("http://localhost/admin") !== null);
  check("127.0.0.1 rejected", urlPolicyError("http://127.0.0.1:8080/") !== null);
  check("10.x rejected", urlPolicyError("https://10.0.0.5/") !== null);
  check("192.168.x rejected", urlPolicyError("https://192.168.1.1/") !== null);
  check("172.16.x rejected", urlPolicyError("https://172.16.0.1/") !== null);
  check(".internal rejected", urlPolicyError("https://api.internal/x") !== null);
  check("ftp rejected", urlPolicyError("ftp://example.com/") !== null);
  check("public https allowed", urlPolicyError("https://beminimalist.co/") === null);
  check("IPv6 loopback detected", isPrivateAddress("::1"));
  check("IPv4-mapped private detected", isPrivateAddress("::ffff:192.168.0.1"));
  check("public IP passes", !isPrivateAddress("142.250.183.78"));
  const pages = selectScrapePages(
    [
      "https://plum.com/products/face-wash",
      "https://plum.com/careers",
      "https://plum.com/blog/best-cleansers-2026",
      "https://plum.com/legal/privacy",
      "https://plum.com/login",
      "https://evil.com/steal",
      "https://plum.com/products/face-wash", // dup
    ],
    "plum.com"
  );
  check("page selection: excludes careers/legal/login + off-domain + dups",
    pages.length === 2 && pages.every((p) => /products|blog/.test(p)), JSON.stringify(pages));
}

// ── 11. Run keys + weekly jitter gate ──────────────────────────────
console.log("11. Run keys + weekly jitter");
{
  const monday = new Date("2026-07-20T05:00:00Z"); // Monday
  const tuesday = new Date("2026-07-21T05:00:00Z");
  check("manual key = manual:date", runKeyFor("manual", monday) === "manual:2026-07-20");
  check("weekly key = ISO week", isoWeekKey(monday) === "weekly:2026-W30", isoWeekKey(monday));
  check("onboarding key fixed", runKeyFor("onboarding", monday) === "onboarding:v1");
  const j1 = jitterMinutes("ws-aaaa");
  const j2 = jitterMinutes("ws-aaaa");
  const j3 = jitterMinutes("ws-bbbb");
  check("jitter deterministic per workspace", j1 === j2);
  check("jitter within ±90", Math.abs(j1) <= 90 && Math.abs(j3) <= 90);
  check("not due on Tuesday", !weeklyDiscoveryDue("ws-aaaa", tuesday));
  check("due Monday 05:00 UTC (past any jitter)", weeklyDiscoveryDue("ws-aaaa", monday));
  const early = new Date("2026-07-20T01:00:00Z"); // before 01:30 window floor
  check("not due before jitter window opens", !weeklyDiscoveryDue("ws-aaaa", early));
}

// ── 12. Heuristic intent fallback ──────────────────────────────────
console.log("12. Heuristic intent fallback");
{
  check("vs → comparison", heuristicIntent("clerskin vs plum face wash") === "comparison");
  check("buy → transactional", heuristicIntent("where to buy gentle face wash") === "transactional");
  check("best → commercial", heuristicIntent("best face wash india") === "commercial");
  check("how to → informational", heuristicIntent("how to layer niacinamide") === "informational");
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
