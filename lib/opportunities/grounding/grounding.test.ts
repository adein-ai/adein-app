import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { renderFactTags, unknownFactKeys, untaggedProductClaims, validateGrounding } from "./validate";
import { matchPage, nameInTokens, slugCandidate, tokens } from "./match";
import { analyzePage } from "./page-checks";
import { metricFor } from "./measure";
import { groundCandidates, type GroundingDeps, type StoredInventory } from "./index";
import { factBackedByQuote, factsForWebsite, verifyExtracted } from "@/lib/briefs/facts";
import { discoverSiteUrls, extractSameOriginLinks, orderChildSitemaps } from "@/lib/geo-audit/sitemap";
import type { CrawledPage } from "@/lib/geo-audit/types";
import type { OpportunityCandidate } from "../detectors";
import { getSiteAccess, robotsAllowsPath, siteAccessFromRobots, siteFetchPolicy } from "@/lib/net/site-access";
import { checkAiBots, parseRobots, ruleMatches } from "@/lib/geo-audit/robots";
import type { VisibilitySampleInput } from "@/lib/visibility/types";

const fixture = JSON.parse(
  readFileSync(new URL("./fixtures/onlinesurvey-sitemap.json", import.meta.url), "utf8")
) as { urls: string[] };
const BRAND = "Onlinesurvey.ai";
const NOW = new Date("2026-10-07T12:00:00Z");
const B = "https://onlinesurvey.ai/blog/";

// ── match ────────────────────────────────────────────────────────────────────

test("competitor name matches whole tokens only", () => {
  assert.equal(nameInTokens("SurveyMonkey", tokens("best-surveymonkey-alternative-2026")), true);
  assert.equal(nameInTokens("Google Forms", tokens("google-forms-alternatives")), true);
  assert.equal(nameInTokens("Sprig", tokens("spring-sale-survey")), false);
  assert.equal(nameInTokens("Alchemer (formerly SurveySparrow)", tokens("affordable-alchemer-alternatives")), true);
  assert.equal(nameInTokens("Qualtrics XM", tokens("qualtrics-alternative-universities")), true);
  // Generic longest token never matches alone.
  assert.equal(nameInTokens("Google Forms", tokens("google-analytics-guide")), false);
});

test("strong needs a comparison word; name alone is weak", () => {
  const strong = matchPage({ kind: "competitor", name: "QuestionPro" }, { url: `${B}questionpro-alternative-2026`, title: "", h1: "" }, BRAND);
  assert.equal(strong?.strength, "strong");
  const weak = matchPage({ kind: "competitor", name: "QuestionPro" }, { url: `${B}questionpro-pricing-explained`, title: "QuestionPro pricing explained", h1: "" }, BRAND);
  assert.equal(weak?.strength, "weak");
  const none = matchPage({ kind: "competitor", name: "QuestionPro" }, { url: `${B}maxdiff-vs-conjoint-analysis`, title: "MaxDiff vs Conjoint", h1: "" }, BRAND);
  assert.equal(none, null);
});

test("prompt subject needs 60% of significant words", () => {
  const s = { kind: "prompt" as const, text: "Which survey platforms let you set screening quotas and export research-ready reports?" };
  assert.equal(matchPage(s, { url: `${B}x`, title: "Screening quotas and research-ready exports", h1: "" }, BRAND)?.strength, "strong");
  assert.equal(matchPage(s, { url: `${B}best-free-survey-tools-2026`, title: "Best free survey tools", h1: "" }, BRAND), null);
  assert.equal(slugCandidate(s, `${B}poll-vs-survey`, BRAND), false);
});

// ── page checks ──────────────────────────────────────────────────────────────

function page(url: string, html: string, status = 200): CrawledPage {
  const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return { url, html, text, status, headers: {}, elapsedMs: 10, error: status >= 400 ? "fetch_error" : null, title: html.match(/<title>(.*?)<\/title>/)?.[1] ?? "", metaDescription: "", wordCount: text.split(" ").length };
}
const filler = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(" ");

test("findings on a weak comparison page", () => {
  const html = `<title>10 Best QuestionPro Alternatives</title><article><h1>10 Best QuestionPro Alternatives</h1><p>QuestionPro has a deep feature set. ${filler(100)}</p><script type="application/ld+json">{"@type":"BlogPosting","datePublished":"2026-05-27","dateModified":"2026-05-27"}</script></article>`;
  const f = analyzePage(page(`${B}questionpro-alternative-2026`, html), BRAND, [], NOW);
  assert.deepEqual(f.findings.sort(), ["no_faq_schema", "no_product_links", "no_visible_date", "opening_no_brand", "stale_modified", "thin_content"]);
  assert.equal(f.h1, "10 Best QuestionPro Alternatives");
});

test("a strong page has no findings", () => {
  const html = `<title>X</title><main><h1>Typeform alternative for research surveys</h1><p>Updated Oct 2026. Onlinesurvey.ai is a Typeform alternative. Onlinesurvey.ai adds quotas. ${filler(600)} <a href="/pricing">pricing</a></p><script type="application/ld+json">{"@type":"FAQPage","dateModified":"2026-10-01"}</script></main>`;
  assert.deepEqual(analyzePage(page(`${B}t`, html), BRAND, [], NOW).findings, []);
});

test("a 404 records its status", () => {
  const f = analyzePage(page(`${B}gone`, "<title>Not found</title>", 404), BRAND, [], NOW);
  assert.equal(f.httpStatus, 404);
  assert.equal(f.title, "");
});

// ── validate + facts ─────────────────────────────────────────────────────────

const metric = { name: "m", baseline: 0, unit: "percent" as const, source: "scan" as const, sampleCount: 4 };
const baseG = { version: 1 as const, subject: "X", matchedUrls: [], relatedUrls: [], weakMatches: [], inventory: { ok: true, source: "sitemap", urlCount: 1, reason: null }, findings: [], control: "in_house" as const, metric, checkpointDays: 1, evaluateDays: 2 };

test("validator: 4 checks", () => {
  assert.equal(validateGrounding("competitor_prompt_mining", { ...baseG, mode: "create" }).passed, true);
  assert.deepEqual(validateGrounding("competitor_prompt_mining", { ...baseG, mode: "unknown" }).failures, ["inventory_unavailable"]);
  assert.deepEqual(validateGrounding("prompt_winback", { ...baseG, mode: "create", matchedUrls: ["u"] }).failures, ["create_matches_existing_page"]);
  assert.deepEqual(validateGrounding("per_llm", { ...baseG, mode: null, metric: { ...metric, baseline: null } }).failures, ["missing_baseline"]);
  // baseline 0 is a real measurement, not missing
  assert.equal(validateGrounding("per_llm", { ...baseG, mode: null }).passed, true);
  // non-content recs are never held for inventory
  assert.equal(validateGrounding("schema_fix", { ...baseG, mode: null, inventory: { ok: false, source: "none", urlCount: 0, reason: "x" } }).passed, true);
});

test("fact tags: unknown keys found, known rendered as sources", () => {
  const brief = "Free plan has 250 responses [fact:free_plan_responses] and AI open-end coding [fact:ai_open_ends].";
  assert.deepEqual(unknownFactKeys(brief, new Set(["free_plan_responses"])), ["ai_open_ends"]);
  assert.equal(
    renderFactTags("250 responses [fact:free_plan_responses].", new Map([["free_plan_responses", "https://x/pricing"]])),
    "250 responses (source: https://x/pricing)."
  );
});

test("grouped and malformed fact tags", () => {
  const keys = new Set(["a", "b"]);
  assert.deepEqual(unknownFactKeys("x [fact:a, fact:b] y [fact:a, b]", keys), []);
  assert.deepEqual(unknownFactKeys("x [fact:a, fact:zz]", keys), ["zz"]);
  assert.deepEqual(unknownFactKeys("x [fact:Free Plan]", keys), ["[fact:Free Plan]"]);
  const src = new Map([["a", "https://s/f"], ["b", "https://s/f"]]);
  assert.equal(renderFactTags("50 types [fact:a] and 13 tools [fact:b] [fact:a, fact:b].", src), "50 types (source: https://s/f) and 13 tools (source: https://s/f).");
  assert.equal(renderFactTags("A [fact:a] B", new Map([["a", "https://s/p"]])), "A (source: https://s/p) B");
});

test("untagged brand-specific product claims fail closed", () => {
  assert.deepEqual(
    untaggedProductClaims("Onlinesurvey.ai includes unlimited responses.", "Onlinesurvey.ai"),
    ["Onlinesurvey.ai includes unlimited responses."]
  );
  assert.deepEqual(
    untaggedProductClaims("Pro includes unlimited responses.", "Onlinesurvey.ai"),
    ["Pro includes unlimited responses."]
  );
  assert.deepEqual(
    untaggedProductClaims("Onlinesurvey.ai includes 250 responses [fact:free_plan_responses].", "Onlinesurvey.ai"),
    []
  );
  assert.deepEqual(
    untaggedProductClaims("Onlinesurvey.ai is absent from five tracked prompts.", "Onlinesurvey.ai"),
    []
  );
  assert.deepEqual(
    untaggedProductClaims("The page includes an FAQ section and a comparison table.", "Onlinesurvey.ai"),
    []
  );
  assert.deepEqual(
    untaggedProductClaims("Confirm this with the customer before publishing: whether Onlinesurvey.ai supports SSO.", "Onlinesurvey.ai"),
    []
  );
});

test("facts survive only with a verbatim quote", () => {
  const text = "Free includes 250 responses a month across up to 5 active surveys. Export to SPSS, Excel and CSV.";
  const out = verifyExtracted(
    [
      { key: "free_plan_responses", fact: "Free: 250 responses/mo", category: "limit", quote: "Free includes 250 responses a month across up to 5 active surveys" },
      { key: "ai_open_ends", fact: "AI codes open ends", category: "feature", quote: "AI analysis of open-ended responses" },
      { key: "Exports!!", fact: "Exports", category: "nonsense", quote: "export to spss, excel and csv" },
    ],
    text,
    "https://onlinesurvey.ai/pricing"
  );
  assert.deepEqual(out.map((f) => [f.key, f.category]), [["free_plan_responses", "limit"], ["exports", "other"]]);
});

test("same-origin link extraction skips assets and other hosts", () => {
  const links = extractSameOriginLinks(`<a href="/blog/a">a</a><a href="https://other.com/x">x</a><a href="/img.png">i</a><a href="#top">t</a>`, "https://s.com/");
  assert.deepEqual(links, ["https://s.com/blog/a"]);
});

test("content sitemaps are read before catalogue sitemaps", () => {
  const shopify = ["https://s.com/sitemap_agentic_discovery.xml", "https://s.com/sitemap_products_1.xml?from=1&to=2", "https://s.com/sitemap_pages_1.xml", "https://s.com/sitemap_collections_1.xml", "https://s.com/sitemap_blogs_1.xml"];
  assert.deepEqual(orderChildSitemaps(shopify), ["https://s.com/sitemap_pages_1.xml", "https://s.com/sitemap_blogs_1.xml", "https://s.com/sitemap_agentic_discovery.xml", "https://s.com/sitemap_products_1.xml?from=1&to=2", "https://s.com/sitemap_collections_1.xml"]);
});

// ── metric ───────────────────────────────────────────────────────────────────

function sample(prompt: string, mentioned: boolean, extra: Partial<VisibilitySampleInput> = {}): VisibilitySampleInput {
  return { platform: "chatgpt", topic: "T", prompt, brandMentioned: mentioned, position: null, indeterminate: false, sampledAt: "2026-10-05T00:00:00Z", ...extra };
}
function cand(over: Partial<OpportunityCandidate>): OpportunityCandidate {
  return { recType: "competitor_prompt_mining", gapType: "citation", dedupKey: "k", title: "t", recommendation: "Study and target the prompts; create or improve content that answers them.", whyThisExists: "", expectedOutcome: "", evidence: [], impact: 70, impactBreakdown: { affectedQueries: 1, competitorDominance: 1, visibilityGap: 1, finalImpact: 70 }, confidence: "high", confidenceSources: "", affectedPrompts: ["p1"], detectorVersion: "v1", ...over };
}

test("metric: mention rate on affected prompts, ignores indeterminate", () => {
  const m = metricFor(cand({}), { samples: [sample("p1", true), sample("p1", false), sample("p1", false, { indeterminate: true }), sample("p2", true)], windowDays: 7, now: NOW, trackedCompetitorCount: 3 });
  assert.equal(m.baseline, 50);
  assert.equal(m.sampleCount, 2);
  const none = metricFor(cand({ affectedPrompts: ["zzz"] }), { samples: [sample("p1", true)], windowDays: 7, now: NOW, trackedCompetitorCount: 3 });
  assert.equal(none.baseline, null);
});

// ── end to end on the Onlinesurvey.ai sitemap ────────────────────────────────

const TITLES: Record<string, string> = {
  "why-onlinesurvey-ai-is-the-best-qualtrics-alternative-for-2026": "10 Best Qualtrics Alternatives in 2026",
  "qualtrics-alternative-universities-2026": "Best Qualtrics Alternative for Universities in 2026",
  "best-surveymonkey-alternative-2026": "Best SurveyMonkey Alternative in 2026",
  "surveymonkey-alternative-agencies-2026": "Best SurveyMonkey Alternative for Agencies in 2026",
  "best-surveymonkey-alternatives-why-ai-is-replacing-legacy-tools": "Best SurveyMonkey Alternatives",
  "questionpro-alternative-2026": "10 Best QuestionPro Alternatives in 2026",
  "typeform-alternative-research-2026": "Best Typeform Alternative for Research in 2026",
  "5-typeform-alternatives-that-dont-limit-your-responses": "Best Typeform Alternatives in 2026",
  "affordable-alchemer-alternatives-for-serious-researchers": "10 Best Alchemer Alternatives in 2026",
};

function fakeDeps(over: Partial<GroundingDeps> = {}): GroundingDeps & { saved: StoredInventory[]; fetched: string[] } {
  const saved: StoredInventory[] = [];
  const fetched: string[] = [];
  return {
    saved,
    fetched,
    now: NOW,
    siteAccess: async () => siteAccessFromRobots(null),
    loadInventory: async () => null,
    saveInventory: async (inv) => { saved.push(inv); },
    loadDismissedPairs: async () => [],
    discover: async () => ({ urls: fixture.urls, source: "sitemap", complete: true }),
    crawl: async (urls) =>
      urls.map((u) => {
        fetched.push(u);
        const slug = u.split("/blog/")[1] ?? "";
        const title = TITLES[slug] ?? slug.replace(/-/g, " ");
        return page(u, `<title>${title}</title><article><h1>${title}</h1><p>${filler(slug.includes("legacy") ? 200 : 900)}</p></article>`);
      }),
    overlap: async (pages) => {
      const sm = pages.filter((p) => /best-surveymonkey-alternative-2026|legacy-tools/.test(p.url));
      return sm.length === 2 ? [{ urlA: sm[0].url, urlB: sm[1].url, trigger: "similarity", similarity: 0.9, options: ["consolidate", "differentiate", "dismiss"] }] : [];
    },
    ...over,
  };
}

const competitors = ["Qualtrics", "SurveyMonkey", "QuestionPro", "Typeform", "Alchemer (formerly SurveySparrow)"].map((name) => ({ name }));
const samples = ["p1", "p2"].flatMap((p) => [sample(p, false), sample(p, false)]);
const inputFor = (candidates: OpportunityCandidate[]) => ({ brandName: BRAND, aliases: [], websiteUrl: "https://onlinesurvey.ai", candidates, samples, windowDays: 7, trackedCompetitors: competitors });

test("Onlinesurvey.ai: every tracked rival becomes improve-existing-page with the right URL", async () => {
  const deps = fakeDeps();
  const cands = competitors.map((c, i) => cand({ dedupKey: `compwin:${i}`, affectedCompetitor: c.name, affectedPrompts: ["p1", "p2"] }));
  const { candidates } = await groundCandidates(inputFor(cands), deps);
  const byRival = new Map(candidates.filter((c) => c.recType === "competitor_prompt_mining").map((c) => [c.affectedCompetitor, c]));
  const expected: Record<string, string> = {
    Qualtrics: "why-onlinesurvey-ai-is-the-best-qualtrics-alternative-for-2026",
    SurveyMonkey: "best-surveymonkey-alternative-2026",
    QuestionPro: "questionpro-alternative-2026",
    Typeform: "typeform-alternative-research-2026",
    "Alchemer (formerly SurveySparrow)": "affordable-alchemer-alternatives-for-serious-researchers",
  };
  for (const [rival, slug] of Object.entries(expected)) {
    const c = byRival.get(rival)!;
    assert.equal(c.grounding.mode, rival === "SurveyMonkey" ? "consolidate" : "improve", rival);
    assert.equal(c.grounding.matchedUrls[0], `${B}${slug}`, rival);
    assert.match(c.recommendation, /already have a page|overlapping pages/);
    assert.equal(c.grounding.validation.passed, true);
    assert.ok(c.grounding.relatedUrls.length >= 0);
  }
  // Both Qualtrics posts are strong; the other one is kept as related, not dropped.
  assert.deepEqual(byRival.get("Qualtrics")!.grounding.relatedUrls, [`${B}qualtrics-alternative-universities-2026`]);
  // SurveyMonkey: overlapping pair -> consolidate + a cannibalization rec.
  const sm = byRival.get("SurveyMonkey")!;
  assert.equal(sm.grounding.mode, "consolidate");
  assert.ok(candidates.some((c) => c.recType === "cannibalization_fix" && /legacy-tools/.test(c.dedupKey)));
  // Uncited matched pages get on-page findings recs with a measurable baseline.
  const onpage = candidates.filter((c) => c.recType === "onpage_rewrite");
  assert.ok(onpage.length >= 4);
  for (const c of onpage) {
    assert.equal(c.grounding.metric.baseline, 0);
    assert.equal(c.grounding.validation.passed, true);
  }
  // No create anywhere, nothing held.
  assert.equal(candidates.filter((c) => c.grounding.mode === "create").length, 0);
  assert.equal(candidates.filter((c) => !c.grounding.validation.passed).length, 0);
  assert.deepEqual(deps.saved[0].matched.length > 0, true);
});

test("a rival with no page stays create, with the checked count", async () => {
  const { candidates } = await groundCandidates(inputFor([cand({ affectedCompetitor: "Sprig" })]), fakeDeps());
  assert.equal(candidates[0].grounding.mode, "create");
  assert.match(candidates[0].recommendation, /We checked 108 pages/);
  assert.equal(candidates[0].grounding.validation.passed, true);
});

test("inventory failure holds content recs only", async () => {
  for (const deps of [
    fakeDeps({ siteAccess: async () => siteAccessFromRobots("User-agent: *\nDisallow: /") }),
    fakeDeps({ discover: async () => ({ urls: [], source: "none", complete: true }) }),
    fakeDeps({ discover: async () => { throw new Error("boom"); } }),
  ]) {
    const { candidates } = await groundCandidates(
      inputFor([cand({ affectedCompetitor: "Typeform" }), cand({ recType: "per_llm", dedupKey: "llm", affectedPrompts: [], affectedPlatform: "chatgpt" })]),
      deps
    );
    const content = candidates.find((c) => c.recType === "competitor_prompt_mining")!;
    assert.equal(content.grounding.mode, "unknown");
    assert.deepEqual(content.grounding.validation.failures, ["inventory_unavailable"]);
    assert.equal(candidates.find((c) => c.recType === "per_llm")!.grounding.validation.passed, true);
  }
});

test("a 404 sitemap entry is not an existing page; a timeout still is", async () => {
  const notFound = fakeDeps({
    discover: async () => ({ urls: [`${B}hotjar-alternative-2026`], source: "sitemap", complete: true }),
    crawl: async (urls) => urls.map((u) => page(u, "<title>Not found</title>", 404)),
  });
  const r1 = await groundCandidates(inputFor([cand({ affectedCompetitor: "Hotjar" })]), notFound);
  assert.equal(r1.candidates[0].grounding.mode, "create");
  const timeout = fakeDeps({
    discover: async () => ({ urls: [`${B}hotjar-alternative-2026`], source: "sitemap", complete: true }),
    crawl: async (urls) => urls.map((u) => ({ ...page(u, ""), html: null, status: null, error: "timeout" as const })),
  });
  const r2 = await groundCandidates(inputFor([cand({ affectedCompetitor: "Hotjar" })]), timeout);
  assert.equal(r2.candidates[0].grounding.mode, "improve");
});

test("winback prompt naming a rival matches that rival's page; incidental mentions do not", async () => {
  const { candidates } = await groundCandidates(
    inputFor([
      cand({ recType: "prompt_winback", dedupKey: "wb1", affectedPrompts: ["What are good alternatives to Typeform for research surveys?"] }),
      cand({ recType: "prompt_winback", dedupKey: "wb2", affectedPrompts: ["How long should an online survey be?"] }),
    ]),
    fakeDeps()
  );
  const wb1 = candidates.find((c) => c.dedupKey === "wb1")!;
  assert.equal(wb1.grounding.mode, "improve");
  assert.equal(wb1.grounding.subject, "Typeform");
  // "how-long-should-your-online-survey-be-..." is an article, matched by prompt words, not a comparison page.
  const wb2 = candidates.find((c) => c.dedupKey === "wb2")!;
  assert.ok(wb2.grounding.mode === "improve" || wb2.grounding.mode === "create");
  assert.ok(!wb2.grounding.matchedUrls.some((u) => /alternative|vs/.test(u)));
});

test("cache: a fresh inventory is reused without network", async () => {
  const first = fakeDeps();
  await groundCandidates(inputFor([cand({ affectedCompetitor: "Typeform" })]), first);
  const cached = first.saved[0];
  const second = fakeDeps({ loadInventory: async () => cached, discover: async () => { throw new Error("must not discover"); } });
  const { candidates } = await groundCandidates(inputFor([cand({ affectedCompetitor: "Typeform" })]), second);
  assert.equal(candidates[0].grounding.mode, "improve");
  assert.equal(second.fetched.length, 0);
});

test("a dismissed overlap pair does not force consolidate", async () => {
  const deps = fakeDeps({
    loadDismissedPairs: async () => [{ urlA: `${B}best-surveymonkey-alternative-2026`, urlB: `${B}best-surveymonkey-alternatives-why-ai-is-replacing-legacy-tools` }],
  });
  const { candidates } = await groundCandidates(inputFor([cand({ affectedCompetitor: "SurveyMonkey" })]), deps);
  assert.equal(candidates[0].grounding.mode, "improve");
  assert.ok(!candidates.some((c) => c.recType === "cannibalization_fix"));
});

test("empty candidate list is fine", async () => {
  const { candidates } = await groundCandidates(inputFor([]), fakeDeps());
  assert.deepEqual(candidates, []);
});

// ── Round-1 review regressions ───────────────────────────────────────────────

import { pageKey } from "./index";
import { toPublicGrounding } from "./validate";
import { CITATION_GAP_STEPS, COMPETITOR_SITE_MESSAGE, COMPETITOR_SITE_STEPS, CONTROL_LABEL_TEXT, MODE_FIX_STEPS, REC_TYPES, fixStepsFor } from "../rec-types";
import { isCompetitorDomain } from "./index";
import { compareRank, nextStatus } from "../store";

test("R1: foreign-host sitemap URLs never enter the inventory or get crawled", async () => {
  const deps = fakeDeps({ discover: async () => ({ urls: ["https://victim.example/typeform-alternative", `${B}typeform-alternative-research-2026`], source: "sitemap", complete: true }) });
  const { candidates, inventory } = await groundCandidates(inputFor([cand({ affectedCompetitor: "Typeform" })]), deps);
  assert.ok(!inventory.urls.some((u) => u.includes("victim")));
  assert.ok(!deps.fetched.some((u) => u.includes("victim")));
  assert.equal(candidates[0].grounding.matchedUrls[0], `${B}typeform-alternative-research-2026`);
  assert.equal(pageKey("https://www.onlinesurvey.ai/blog/a/"), pageKey("https://onlinesurvey.ai/blog/a"));
});

test("R2: a cached inventory is not used or crawled once verification is gone", async () => {
  const first = fakeDeps();
  await groundCandidates(inputFor([cand({ affectedCompetitor: "Typeform" })]), first);
  const second = fakeDeps({ siteAccess: async () => siteAccessFromRobots("User-agent: ClerAEOBot\nDisallow: /"), loadInventory: async () => first.saved[0] });
  const { candidates } = await groundCandidates(inputFor([cand({ affectedCompetitor: "Typeform" })]), second);
  assert.equal(second.fetched.length, 0);
  assert.equal(second.saved.length, 0);
  assert.equal(candidates[0].grounding.mode, "unknown");
});

test("R3: a cached inventory for another host is rebuilt", async () => {
  const first = fakeDeps();
  await groundCandidates(inputFor([cand({ affectedCompetitor: "Typeform" })]), first);
  const moved = fakeDeps({ loadInventory: async () => first.saved[0], discover: async () => ({ urls: ["https://newsite.io/about"], source: "sitemap", complete: true }) });
  const { candidates } = await groundCandidates({ ...inputFor([cand({ affectedCompetitor: "Typeform" })]), websiteUrl: "https://newsite.io" }, moved);
  assert.equal(candidates[0].grounding.mode, "create");
  assert.ok(!candidates[0].recommendation.includes("onlinesurvey.ai"));
});

test("R4: no duplicate cannibal keys when the audit already produced the pair", async () => {
  const pairKey = `cannibal:${[`${B}best-surveymonkey-alternative-2026`, `${B}best-surveymonkey-alternatives-why-ai-is-replacing-legacy-tools`].sort().join("|")}`;
  const existing = cand({ recType: "cannibalization_fix", gapType: "cannibalization", dedupKey: pairKey, affectedPrompts: [], affectedUrl: `${B}best-surveymonkey-alternative-2026` });
  const { candidates } = await groundCandidates(inputFor([existing, cand({ dedupKey: "sm", affectedCompetitor: "SurveyMonkey" })]), fakeDeps());
  assert.equal(candidates.filter((c) => c.dedupKey === pairKey).length, 1);
  assert.equal(new Set(candidates.map((c) => c.dedupKey)).size, candidates.length);
});

test("R5: grounding extras never displace detector recs", async () => {
  const detectorRecs = Array.from({ length: 25 }, (_, i) => cand({ dedupKey: `d${i}`, affectedCompetitor: i === 0 ? "SurveyMonkey" : "Nobody" + i }));
  const { candidates } = await groundCandidates(inputFor(detectorRecs), fakeDeps());
  for (let i = 0; i < 25; i += 1) assert.ok(candidates.some((c) => c.dedupKey === `d${i}`), `d${i}`);
});

test("R6: a fact must be backed by its quote, numbers included", () => {
  assert.equal(factBackedByQuote("The free plan includes 250 responses per month.", "Free plan includes 250 responses a month"), true);
  assert.equal(factBackedByQuote("The free plan includes unlimited responses.", "Free plan includes 250 responses a month"), false);
  assert.equal(factBackedByQuote("Free plan has 500 responses.", "Free plan includes 250 responses a month"), false);
  assert.equal(factBackedByQuote("SOC 2 Type II certified.", "Get started today with us"), false);
  assert.equal(factBackedByQuote("Basic includes 5,000 responses a month.", "5,000 responses a month"), false);
  assert.equal(factBackedByQuote("Basic includes 5,000 responses a month.", "5,000 responses a month", "basic $49 /mo for a team"), true);
  assert.equal(factBackedByQuote("Basic includes unlimited responses.", "5,000 responses a month", "basic $49 /mo for a team"), false);
  assert.equal(factBackedByQuote("The Basic plan costs $49 per month.", "$49 /mo Billed monthly", "basic"), true);
  assert.equal(factBackedByQuote("The Basic plan costs $39 per month.", "$49 /mo Billed monthly", "basic"), false);
});

test("R7: actionable rows are held when grounding fails; held restores safely", () => {
  assert.equal(nextStatus("viewed", false), "held");
  assert.equal(nextStatus("detected", false), "held");
  assert.equal(nextStatus("in_progress", false), "held");
  assert.equal(nextStatus("fixed", false), null);
  assert.equal(nextStatus("dismissed", false), null);
  assert.equal(nextStatus("held", true, true), "viewed");
  assert.equal(nextStatus("held", true, false), "detected");
  assert.equal(nextStatus(null, false), "held");
  assert.equal(nextStatus(null, undefined), "detected");
  assert.equal(nextStatus("viewed", undefined), null);
});

test("R7b: site facts are isolated to the current website host", () => {
  const facts = [
    { key: "old", fact: "Old", category: "feature" as const, sourceUrl: "https://old.example/features", sourceQuote: "Old feature statement", confirmedBy: "site" as const },
    { key: "current", fact: "Current", category: "feature" as const, sourceUrl: "https://www.current.example/pricing", sourceQuote: "Current feature statement", confirmedBy: "site" as const },
    { key: "customer", fact: "Confirmed", category: "other" as const, sourceUrl: "customer", sourceQuote: "Confirmed by customer", confirmedBy: "customer" as const },
  ];
  assert.deepEqual(factsForWebsite(facts, "https://current.example").map((fact) => fact.key), ["current", "customer"]);
  assert.deepEqual(factsForWebsite(facts, "not a url").map((fact) => fact.key), ["customer"]);
});

test("R8: customer grounding strips admin fields and rejects malformed jsonb", () => {
  const full = { ...baseG, mode: "improve", matchedUrls: ["u"], weakMatches: ["w"], validation: { passed: false, failures: ["x"] } };
  const pub = toPublicGrounding(full)!;
  assert.equal("validation" in pub || "weakMatches" in pub || "inventory" in pub, false);
  assert.equal(pub.mode, "improve");
  assert.equal(toPublicGrounding(null), null);
  assert.equal(toPublicGrounding([]), null);
  assert.equal(toPublicGrounding({ ...full, metric: undefined }), null);
  assert.equal(toPublicGrounding({ ...full, version: 2 }), null);
  assert.equal(toPublicGrounding({ ...full, matchedUrls: undefined })!.mode, null);
  assert.equal(toPublicGrounding({ ...full, metric: { name: "m", baseline: undefined } })!.metric.baseline, null);
});

test("R9: improve steps come from the page's own findings", () => {
  assert.deepEqual(fixStepsFor("competitor_prompt_mining", "citation", "improve", ["no_visible_date"]), [
    "Open the existing page listed above; do not publish a new one",
    "Add a visible 'Last updated' date near the top",
  ]);
  assert.equal(fixStepsFor("competitor_prompt_mining", "citation", "improve", []).length, 2);
  assert.ok(!fixStepsFor("competitor_prompt_mining", "citation", "improve", ["opening_no_brand"]).join(" ").includes("/pricing"));
});

test("R10: an unclosed fact tag from a cut-off draft is caught", () => {
  assert.deepEqual(unknownFactKeys("ends with [fact:free_pl", new Set(["free_plan"])), ["[fact:free_pl"]);
  assert.deepEqual(unknownFactKeys("ok [fact:free_plan]\nnext", new Set(["free_plan"])), []);
});

test("R11: rank ties break on id the same way everywhere", () => {
  const a = { id: "a", rankScore: 70, recType: "per_llm" as const, gapType: "llm_matrix" };
  const b = { id: "b", rankScore: 70, recType: "per_llm" as const, gapType: "llm_matrix" };
  assert.deepEqual([b, a].sort(compareRank).map((x) => x.id), ["a", "b"]);
  const third = { id: "c", rankScore: 70, recType: "citation_win" as const, gapType: "citation" };
  assert.deepEqual([third, b, a].sort(compareRank).map((x) => x.id), ["a", "b", "c"]);
});

test("R12: past the time budget, nothing is fetched; a cached inventory is still used", async () => {
  const first = fakeDeps();
  await groundCandidates(inputFor([cand({ affectedCompetitor: "Typeform" })]), first);
  const stale = { ...first.saved[0], builtAt: "2026-09-01T00:00:00Z" };
  const late = fakeDeps({ loadInventory: async () => stale, discover: async () => { throw new Error("must not discover"); } });
  const r = await groundCandidates({ ...inputFor([cand({ affectedCompetitor: "Typeform" })]), networkDeadline: Date.now() - 1 }, late);
  assert.equal(late.fetched.length, 0);
  assert.equal(r.candidates[0].grounding.mode, "improve");
  const none = fakeDeps();
  const r2 = await groundCandidates({ ...inputFor([cand({ affectedCompetitor: "Typeform" })]), networkDeadline: Date.now() - 1 }, none);
  assert.equal(r2.candidates[0].grounding.mode, "unknown");
  assert.equal(none.fetched.length, 0);
});

test("R13: an invalid cached builtAt forces a rebuild", async () => {
  const first = fakeDeps();
  await groundCandidates(inputFor([cand({ affectedCompetitor: "Typeform" })]), first);
  let discovered = false;
  const bad = fakeDeps({ loadInventory: async () => ({ ...first.saved[0], builtAt: "garbage" }), discover: async () => { discovered = true; return { urls: fixture.urls, source: "sitemap" }; } });
  await groundCandidates(inputFor([cand({ affectedCompetitor: "Typeform" })]), bad);
  assert.equal(discovered, true);
});

test("R14: product link with a fragment counts", () => {
  const html = `<article><h1>T</h1><p>Onlinesurvey.ai is great for this exact purpose, says everyone here.</p><a href="/pricing#plans">p</a></article>`;
  assert.ok(!analyzePage(page(`${B}t`, html), BRAND, [], NOW).findings.includes("no_product_links"));
  assert.deepEqual(extractSameOriginLinks(`<a href="/pricing#plans">x</a>`, "https://s.com/"), ["https://s.com/pricing"]);
});

// ── Round-2 review regressions ───────────────────────────────────────────────

test("R2-1: a time-budget placeholder is never saved, so the next run rebuilds", async () => {
  const late = fakeDeps();
  await groundCandidates({ ...inputFor([cand({ affectedCompetitor: "Typeform" })]), networkDeadline: Date.now() - 1 }, late);
  assert.equal(late.saved.length, 0);
});

test("R2-2: www and apex forms are one page; URLs stay as the site lists them", async () => {
  const deps = fakeDeps({
    discover: async () => ({ urls: ["https://www.onlinesurvey.ai/blog/typeform-alternative-research-2026", "https://onlinesurvey.ai/blog/typeform-alternative-research-2026/"], source: "sitemap", complete: true }),
  });
  const existing = cand({ recType: "onpage_rewrite", gapType: "geo_issue", dedupKey: "geo:onpage:https://www.onlinesurvey.ai/blog/typeform-alternative-research-2026", affectedPrompts: [] });
  const { candidates, inventory } = await groundCandidates(inputFor([existing, cand({ affectedCompetitor: "Typeform" })]), deps);
  assert.deepEqual(inventory.urls, ["https://www.onlinesurvey.ai/blog/typeform-alternative-research-2026"]);
  const tf = candidates.find((c) => c.recType === "competitor_prompt_mining")!;
  assert.equal(tf.grounding.mode, "improve");
  assert.equal(tf.grounding.matchedUrls[0], "https://www.onlinesurvey.ai/blog/typeform-alternative-research-2026");
  assert.equal(candidates.filter((c) => c.recType === "onpage_rewrite").length, 1);
  const www = analyzePage(page("https://onlinesurvey.ai/blog/x", `<article><h1>T</h1><p>Onlinesurvey.ai answers this question in full right here.</p><a href="https://www.onlinesurvey.ai/pricing">p</a></article>`), BRAND, [], NOW);
  assert.ok(!www.findings.includes("no_product_links"));
});

test("R2-3: numbers match as whole tokens; risk words must be in the quote", () => {
  assert.equal(factBackedByQuote("Free plan includes 25 responses.", "Free plan includes 250 responses a month"), false);
  assert.equal(factBackedByQuote("Pro costs $5.", "Pro $50 /mo"), false);
  assert.equal(factBackedByQuote("Starter allows 1 seat.", "Starter includes 10 seats"), false);
  assert.equal(factBackedByQuote("Basic includes 5000 responses.", "5,000 responses a month", "basic"), true);
  assert.equal(factBackedByQuote("Free plan includes unlimited surveys.", "Free plan includes 3 surveys per month", "Business plan includes unlimited surveys"), false);
  assert.equal(factBackedByQuote("Basic plan allows unlimited surveys.", "unlimited surveys", "basic $49"), true);
});

// ── Round-3 review regressions ───────────────────────────────────────────────

test("R3-1: discovery cut short by the deadline is never saved as the site", async () => {
  const deps = fakeDeps({ discover: async () => ({ urls: [`${B}about`], source: "links", complete: false }) });
  const { candidates } = await groundCandidates(inputFor([cand({ affectedCompetitor: "Typeform" })]), deps);
  assert.equal(deps.saved.length, 0);
  assert.equal(candidates[0].grounding.mode, "unknown");
});

test("R3-2: Site Health keys in another URL form still dedupe", async () => {
  const deps = fakeDeps({ discover: async () => ({ urls: ["https://www.onlinesurvey.ai/blog/typeform-alternative-research-2026"], source: "sitemap", complete: true }) });
  const siteHealth = cand({ recType: "onpage_rewrite", gapType: "geo_issue", dedupKey: "geo:onpage:https://onlinesurvey.ai/blog/typeform-alternative-research-2026", affectedPrompts: [] });
  const { candidates } = await groundCandidates(inputFor([siteHealth, cand({ affectedCompetitor: "Typeform" })]), deps);
  assert.equal(candidates.filter((c) => c.recType === "onpage_rewrite").length, 1);
});

test("R3-4: a price claim needs a price-shaped quote", () => {
  assert.equal(factBackedByQuote("Pro costs $49 per month", "Pro plan 49 integrations included"), false);
  assert.equal(factBackedByQuote("Pro costs $149 per month", "PRO $149 /mo Billed monthly"), true);
  assert.equal(factBackedByQuote("The free plan costs $0", "FREE $0 forever"), true);
});

test("R4: a price must be the same number shown as a price on the page", () => {
  const ok = (fact: string, quote: string) => factBackedByQuote(fact, quote, quote);
  assert.equal(ok("The Pro plan costs $49", "Pro plan includes 49 integrations, free trial"), false);
  assert.equal(ok("The Pro plan costs $49", "Pro plan includes 49 integrations and saves you $10"), false);
  assert.equal(ok("Reduces survey cost by 50%", "Reduces survey costs by 50% for every team"), true);
  assert.equal(ok("Adding users has no extra cost", "Adding users has no extra cost on any plan"), true);
  assert.equal(ok("The Pro plan costs 49 USD per month", "Pro plan: 49 USD monthly"), true);
  assert.equal(ok("The Pro plan costs 49 EUR per year", "Pro plan 49 EUR billed annually"), true);
  assert.equal(ok("The Basic plan costs $49 per month", "BASIC $49 /mo Billed monthly"), true);
  assert.equal(ok("Pro costs ₹999 per month", "Pro ₹999 / month"), true);
  assert.equal(ok("Plans start at $29", "Starts at $29"), true);
  assert.equal(ok("The free plan costs $0", "FREE $0 forever"), true);
  assert.equal(ok("Pro costs 149 per month", "PRO 149 /mo"), true);
});

// ── Citation-card fix (team spec, 2026-10-07) ────────────────────────────────

test("C1: editorial citation gaps get placement steps, never 'Create a page'", () => {
  assert.deepEqual(fixStepsFor("content_gap", "citation", null), CITATION_GAP_STEPS);
  assert.ok(!fixStepsFor("content_gap", "citation", null).join(" ").includes("Create a page"));
});

test("C2: ordinary topic gaps keep their steps; improve and consolidate unchanged", () => {
  assert.deepEqual(fixStepsFor("content_gap", "topic", null), REC_TYPES.content_gap.fixSteps);
  assert.deepEqual(fixStepsFor("competitor_prompt_mining", "citation", "consolidate"), MODE_FIX_STEPS.consolidate);
  assert.equal(fixStepsFor("competitor_prompt_mining", "citation", "improve", ["no_visible_date"])[0], "Open the existing page listed above; do not publish a new one");
  // Other rec types with gapType "citation" (citation_win, offsite_action) keep their own steps.
  assert.deepEqual(fixStepsFor("citation_win", "citation", null), REC_TYPES.citation_win.fixSteps);
});

test("C3: a competitor's own site gets the own-page fallback, from saved URLs only", () => {
  assert.deepEqual(fixStepsFor("content_gap", "citation", null, [], { competitorSite: true }), COMPETITOR_SITE_STEPS);
  const saved = ["https://surveymonkey.com", "https://www.questionpro.com/", "", "not a url"];
  assert.equal(isCompetitorDomain("surveymonkey.com", saved), true);
  assert.equal(isCompetitorDomain("www.surveymonkey.com", saved), true);
  assert.equal(isCompetitorDomain("blog.questionpro.com", saved), true);
  assert.equal(isCompetitorDomain("guideflow.com", saved), false);
  assert.equal(isCompetitorDomain("notsurveymonkey.com", saved), false);
  assert.equal(isCompetitorDomain("", saved), false);
  assert.equal(isCompetitorDomain("surveymonkey.com", []), false);
});

test("C4: grounding marks competitor-site citation cards in-house; others Earned media", async () => {
  const cite = (domain: string) => cand({ recType: "content_gap", gapType: "citation", dedupKey: `citation:content_gap:${domain}`, affectedUrl: domain, affectedPrompts: ["p1"] });
  const { candidates } = await groundCandidates(
    { ...inputFor([cite("surveymonkey.com"), cite("guideflow.com")]), competitorUrls: ["https://surveymonkey.com"] },
    fakeDeps()
  );
  const sm = candidates.find((c) => c.affectedUrl === "surveymonkey.com")!;
  const gf = candidates.find((c) => c.affectedUrl === "guideflow.com")!;
  assert.equal(sm.grounding.competitorSite, true);
  assert.equal(sm.grounding.control, "in_house");
  assert.equal(gf.grounding.competitorSite, false);
  assert.equal(gf.grounding.control, "needs_third_party");
  assert.equal(CONTROL_LABEL_TEXT[gf.grounding.control], "Earned media");
  assert.equal(CONTROL_LABEL_TEXT.in_house, "Your team can do this");
  assert.equal(toPublicGrounding(sm.grounding)!.competitorSite, true);
  assert.equal(sm.recommendation, COMPETITOR_SITE_MESSAGE);
  assert.notEqual(gf.recommendation, COMPETITOR_SITE_MESSAGE);
  assert.ok(!COMPETITOR_SITE_STEPS.includes(COMPETITOR_SITE_MESSAGE));
  assert.equal(isCompetitorDomain("medium.com", ["https://medium.com/@rival"]), false);
  assert.equal(compareRank({ id: "a", rankScore: 70, recType: "content_gap", gapType: "citation", control: "in_house" }, { id: "b", rankScore: 70, recType: "content_gap", gapType: "citation" }) < 0, true);
});

test("C5: failed competitor-domain storage read holds editorial citation cards", async () => {
  const cite = cand({ recType: "content_gap", gapType: "citation", affectedUrl: "surveymonkey.com" });
  const { candidates } = await groundCandidates(
    { ...inputFor([cite]), competitorUrls: null },
    fakeDeps()
  );
  assert.equal(candidates[0].grounding.validation.passed, false);
  assert.deepEqual(candidates[0].grounding.validation.failures, ["competitor_domains_unavailable"]);
});

test("R5: price must match amount, currency and period; one price per quote; polarity", () => {
  const ok = (fact: string, quote: string) => factBackedByQuote(fact, quote, quote);
  // Invented prices from non-price numbers
  assert.equal(ok("Pro is 99€/month", "Pro supports 99 integrations out of the box"), false);
  assert.equal(ok("Pro is 99 per month", "Pro supports 99 integrations out of the box"), false);
  assert.equal(ok("Pro is Rs 999 a month", "Pro handles 999 surveys a day"), false);
  // Wrong plan, period, currency, unit
  assert.equal(ok("Pro costs $29 per month", "Starter costs $29 per month and Pro costs $99 per month"), false);
  assert.equal(ok("Pro costs $49 per month", "Pro costs $49 per year"), false);
  assert.equal(ok("Pro costs €49", "Pro costs $49"), false);
  assert.equal(ok("Pro costs $49 per month", "Pro costs $49 per user"), false);
  // Polarity
  assert.equal(ok("Pro has a free plan", "There is no free plan for Pro"), false);
  assert.equal(ok("Emails are not included on Free", "Emails are not on Free"), true);
  // Real pricing text still passes
  assert.equal(ok("The Basic plan costs $49 per month", "BASIC $49 /mo Billed monthly"), true);
  assert.equal(ok("Pro costs ₹999 per month", "Pro ₹999 / month"), true);
  assert.equal(ok("Pro costs 49 USD per month", "Pro plan: 49 USD monthly"), true);
  assert.equal(ok("Pro costs $49", "Pro USD 49"), true);
  assert.equal(ok("Pro costs €49", "Pro 49 €"), true);
  assert.equal(ok("Each response costs $2.5", "Each response $2.50 per response"), true);
  assert.equal(ok("The free plan costs $0", "FREE $0 forever"), true);
  assert.equal(ok("Plans start at $29", "Starts at $29"), true);
  // Bounded on huge input
  const t = Date.now();
  factBackedByQuote("1".repeat(200_000), "1,".repeat(100_000), "1".repeat(200_000));
  assert.ok(Date.now() - t < 1000);
});

test("R6: billing period worded anywhere, negation kinds, European thousands", () => {
  const ok = (fact: string, quote: string) => factBackedByQuote(fact, quote, quote);
  assert.equal(ok("Pro costs $490 per month", "Pro $490 billed annually"), false);
  assert.equal(ok("Pro costs $490 per month", "Pro $490 per annum"), false);
  assert.equal(ok("Pro costs $49 per month", "Pro $49 per week"), false);
  assert.equal(ok("Pro costs $490 billed annually", "Pro $490 per month"), false);
  assert.equal(ok("Pro costs $490 per year", "Pro $490 billed annually"), true);
  assert.equal(ok("Pro doesn't include SSO", "Pro includes SSO, no setup fee"), false);
  assert.equal(ok("SSO is excluded from Pro", "Pro includes SSO with no extra cost"), false);
  assert.equal(ok("Pro cannot export to PDF", "Pro can export to PDF with no watermark"), false);
  assert.equal(ok("The free plan requires no credit card", "No card, no expiry"), false); // content words: safe reject
  assert.equal(ok("Free plan includes 10 responses", "Free plan includes 10.000 responses"), false);
  assert.equal(ok("Costs 50% less than Qualtrics", "Costs 50% less than Qualtrics"), true);
  assert.equal(ok("The Basic plan costs $49 per month", "BASIC $49 /mo Billed monthly"), true);
});

// ── Site access without domain verification (robots.txt policy) ──────────────

test("S1: robots.txt decides access for ClerAEOBot; no robots.txt means allowed", () => {
  assert.equal(siteAccessFromRobots(null).allowed, true);
  assert.equal(siteAccessFromRobots("").allowed, true);
  assert.equal(siteAccessFromRobots("User-agent: *\nDisallow:").allowed, true);
  assert.equal(siteAccessFromRobots("User-agent: *\nDisallow: /").allowed, false);
  assert.equal(siteAccessFromRobots("User-agent: ClerAEOBot\nDisallow: /").allowed, false);
  // A rule for another bot does not block us
  assert.equal(siteAccessFromRobots("User-agent: GPTBot\nDisallow: /").allowed, true);
  // Our own group beats the wildcard
  assert.equal(siteAccessFromRobots("User-agent: *\nDisallow: /\n\nUser-agent: ClerAEOBot\nAllow: /").allowed, true);
  assert.equal(siteAccessFromRobots("User-agent: *\nDisallow: /").reason, "robots_blocked");
});

test("S2: disallowed paths are skipped, longest rule wins, Allow wins ties", () => {
  const a = siteAccessFromRobots("User-agent: *\nDisallow: /admin\nDisallow: /blog/private\nAllow: /blog/private/ok");
  assert.equal(a.allowsPath("https://x.com/blog/typeform-vs-x"), true);
  assert.equal(a.allowsPath("https://x.com/admin/settings"), false);
  assert.equal(a.allowsPath("https://x.com/blog/private/secret"), false);
  assert.equal(a.allowsPath("https://x.com/blog/private/ok/page"), true);
  assert.equal(robotsAllowsPath(parseRobots("User-agent: *\nDisallow: /*.pdf$"), "ClerAEOBot", "/a.pdf"), false);
  assert.equal(siteAccessFromRobots("User-agent: *\nDisallow: /").allowsPath("https://x.com/"), false);
  // Wildcard rules block only what they match, never the whole site
  const pdf = siteAccessFromRobots("User-agent: *\nDisallow: /*.pdf$\nDisallow: /*?sort=");
  assert.equal(pdf.allowed, true);
  assert.equal(pdf.allowsPath("https://x.com/blog/a"), true);
  assert.equal(pdf.allowsPath("https://x.com/files/a.pdf"), false);
  assert.equal(pdf.allowsPath("https://x.com/files/a.pdf?x=1"), true);
  assert.equal(pdf.allowsPath("https://x.com/shop?sort=price"), false);
  assert.equal(siteAccessFromRobots("User-agent: *\nDisallow: /$").allowsPath("https://x.com/blog"), true);
});

test("S3: grounding skips robots-disallowed pages and holds content recs when the site blocks us", async () => {
  const blocked = fakeDeps({ siteAccess: async () => siteAccessFromRobots("User-agent: *\nDisallow: /") });
  const r1 = await groundCandidates(inputFor([cand({ affectedCompetitor: "Typeform" })]), blocked);
  assert.equal(r1.candidates[0].grounding.mode, "unknown");
  assert.equal(r1.candidates[0].grounding.inventory.reason, "robots_blocked");
  assert.equal(blocked.fetched.length, 0);
  const partial = fakeDeps({ siteAccess: async () => siteAccessFromRobots("User-agent: *\nDisallow: /blog/typeform") });
  await groundCandidates(inputFor([cand({ affectedCompetitor: "Typeform" })]), partial);
  assert.ok(!partial.fetched.some((u) => u.includes("/blog/typeform")));
});

test("S4: Site Health bot matrix no longer reads wildcard rules as a full block", () => {
  const rows = checkAiBots("User-agent: *\nDisallow: /*.pdf$");
  assert.ok(rows.length > 0);
  assert.ok(rows.every((r) => r.status !== "blocked"));
  assert.ok(checkAiBots("User-agent: GPTBot\nDisallow: /").some((r) => r.bot === "GPTBot" && r.status === "blocked"));
});

test("S5: hostile robots.txt cannot stall us; groups merge; encoding normalised", () => {
  const t = Date.now();
  assert.equal(ruleMatches("/" + "*a".repeat(30) + "$", "/" + "a".repeat(40) + "b"), false);
  assert.equal(ruleMatches("/" + "*a".repeat(300), "/" + "a".repeat(5000) + "b"), false); // 601 chars, over the 512 cap: matches nothing
  assert.equal(ruleMatches("/" + "*a".repeat(200), "/" + "a".repeat(5000) + "b"), true); // under the cap: a real match, still fast
  const big = "User-agent: *\n" + Array.from({ length: 200 }, (_, i) => `Disallow: /${"*x".repeat(20)}${i}$`).join("\n");
  const acc = siteAccessFromRobots(big);
  for (let i = 0; i < 500; i += 1) acc.allowsPath(`https://x.com/${"x".repeat(60)}/${i}`);
  assert.ok(Date.now() - t < 2000, `took ${Date.now() - t} ms`);
  // glob semantics
  assert.equal(ruleMatches("/blog", "/blog/a"), true);
  assert.equal(ruleMatches("/*.pdf$", "/a/b.pdf"), true);
  assert.equal(ruleMatches("/*.pdf$", "/a/b.pdf?x"), false);
  assert.equal(ruleMatches("/a*b*c", "/aXXbYYcZZ"), true);
  assert.equal(ruleMatches("/a*b*c$", "/aXXbYYcZZ"), false);
  // RFC 9309: repeated groups for the same agent are merged
  assert.equal(siteAccessFromRobots("User-agent: ClerAEOBot\nDisallow: /a\n\nUser-agent: ClerAEOBot\nDisallow: /b").allowsPath("https://x.com/b"), false);
  // percent-encoding
  assert.equal(siteAccessFromRobots("User-agent: *\nDisallow: /p%C3%A9").allowsPath("https://x.com/p%c3%a9"), false);
  assert.equal(siteAccessFromRobots("User-agent: *\nDisallow: /p%C3%A9").allowsPath("https://x.com/p\u00e9"), false);
  // Allow: /$ with Disallow: / blocks inner pages only
  const homeOnly = siteAccessFromRobots("User-agent: *\nDisallow: /\nAllow: /$");
  assert.equal(homeOnly.allowed, true);
  assert.equal(homeOnly.allowsPath("https://x.com/"), true);
  assert.equal(homeOnly.allowsPath("https://x.com/blog"), false);
});

test("S6: site fetch policy blocks foreign-host and robots-disallowed redirect hops", () => {
  const access = siteAccessFromRobots("User-agent: ClerAEOBot\nDisallow: /private");
  const policy = siteFetchPolicy("https://www.example.com", access);
  assert.equal(policy("https://example.com/public"), true);
  assert.equal(policy("https://www.example.com/private/report"), false);
  assert.equal(policy("https://outside.example/public"), false);
  assert.equal(policy("http://example.com/public"), true);
});

test("S7: robots 429 pauses crawling while ordinary missing-file 4xx allows it", async () => {
  const limited = await getSiteAccess("https://example.com", async () => ({ error: "blocked", status: 429 }));
  assert.equal(limited.allowed, false);
  assert.equal(limited.reason, "robots_unreachable");
  const missing = await getSiteAccess("https://example.com", async () => ({ error: "blocked", status: 403 }));
  assert.equal(missing.allowed, true);
});

test("S8: discovery never fetches robots-disallowed sitemap or fallback paths", async () => {
  const fetched: string[] = [];
  const access = siteAccessFromRobots(
    "User-agent: ClerAEOBot\nDisallow: /sitemap.xml\nDisallow: /blog"
  );
  const fetcher = async (url: string, policy?: (value: string) => boolean) => {
    assert.equal(policy?.(url), true, `policy rejected a URL after it was selected: ${url}`);
    fetched.push(url);
    return {
      body: url.endsWith("/robots.txt") ? "" : "<html><body>No links</body></html>",
      status: 200,
      headers: {},
      elapsedMs: 1,
    };
  };
  await discoverSiteUrls("https://example.com", undefined, access, fetcher);
  assert.deepEqual(fetched, ["https://example.com/robots.txt", "https://example.com"]);
});
