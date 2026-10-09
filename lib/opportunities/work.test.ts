import assert from "node:assert/strict";
import { test } from "node:test";
import type { VisibilitySampleInput } from "@/lib/visibility/types";
import type { CachedPage, StoredPageFacts } from "./cited-page-cache";
import type { PageFacts } from "./grounding/page-checks";
import { buildWork, lostPrompts, type WorkDeps, type WorkInput } from "./work";
import { fixStepsFor } from "./rec-types";

const NOW = new Date("2026-10-08T12:00:00Z");
const ENGINES = ["chatgpt", "claude", "gemini", "perplexity"];
const SITE = "https://brand.example";

// ── builders ─────────────────────────────────────────────────────────────────

/** A prompt lost on every engine: rivals named, these pages cited. */
function lost(prompt: string, rivals: string[], cited: string[] = []): VisibilitySampleInput[] {
  return ENGINES.map((platform) => ({
    platform,
    topic: "General",
    prompt,
    brandMentioned: false,
    position: null,
    indeterminate: false,
    sampledAt: "2026-10-07T06:00:00Z",
    competitorNames: rivals,
    citedUrls: cited,
  }));
}

/** Prompts where the brand is named, so the window has enough answers (team point 14). */
function won(n: number): VisibilitySampleInput[] {
  return Array.from({ length: n }, (_, i) => ({
    platform: ENGINES[i % ENGINES.length],
    topic: "General",
    prompt: `won prompt ${Math.floor(i / ENGINES.length)}`,
    brandMentioned: true,
    position: 1,
    indeterminate: false,
    sampledAt: "2026-10-07T06:00:00Z",
    competitorNames: [],
  }));
}

function own(path: string, over: { title?: string; h1?: string; headings?: string[]; text?: string; findings?: PageFacts["findings"]; hasFaq?: boolean; wordCount?: number } = {}): PageFacts {
  const title = over.title ?? path.split("/").pop()!.replace(/-/g, " ");
  return {
    url: `${SITE}${path}`,
    title,
    h1: over.h1 ?? title,
    wordCount: over.wordCount ?? 900,
    publishedAt: null,
    modifiedAt: null,
    findings: over.findings ?? [],
    fetchError: null,
    httpStatus: 200,
    content: {
      headings: over.headings ?? [],
      jsonLdTypes: [],
      hasAddToCart: path.startsWith("/products/"),
      tables: 0,
      hasFaq: over.hasFaq ?? false,
      listItems: 0,
      priceCount: path.startsWith("/products/") ? 1 : 0,
      textSample: over.text ?? "",
    },
  };
}

function cited(url: string, over: Partial<StoredPageFacts>): CachedPage {
  return {
    url,
    finalUrl: url,
    status: "fetched",
    httpStatus: 200,
    modelType: null,
    fetchedAt: NOW.toISOString(),
    facts: {
      title: "",
      h1: "",
      headings: [],
      jsonLdTypes: [],
      listItems: 0,
      priceCount: 0,
      hasAddToCart: false,
      siteName: "",
      wordCount: 1500,
      inclusionRoute: false,
      hasAuthor: true,
      tables: 1,
      hasFaq: true,
      selfNames: [],
      textSample: "",
      ...over,
    },
  };
}

/** A roundup AI cites: list title and numbered product headings. */
const ROUNDUP = "https://reviews.example.org/best-niacinamide-serums";
const roundup = cited(ROUNDUP, {
  title: "10 Best Niacinamide Serums in India",
  headings: ["1. Minimalist Niacinamide", "2. The Derma Co Niacinamide", "3. Foxtale Niacinamide", "4. Deconstruct Niacinamide"],
  textSample: "Minimalist The Derma Co Foxtale Deconstruct niacinamide serum acne oily pigmentation",
});

/** Filler pages so the inventory is large enough to say a page is missing. */
const filler = (n: number) => Array.from({ length: n }, (_, i) => `${SITE}/pages/info-${i}`);

function input(samples: VisibilitySampleInput[], pages: PageFacts[], over: Partial<WorkInput> = {}, extraUrls: string[] = filler(20)): WorkInput {
  const map: WorkInput["inventory"]["pages"] = {};
  for (const p of pages) map[p.url] = p;
  return {
    brandName: "Glowco",
    aliases: [],
    websiteUrl: SITE,
    samples,
    windowDays: 30,
    now: NOW,
    inventory: { ok: true, source: "sitemap", reason: null, urls: [...pages.map((p) => p.url), ...extraUrls], pages: map },
    competitorSites: [],
    salesChannels: null,
    offeringText: [],
    trackedCompetitorCount: 2,
    ...over,
  };
}

function deps(citedPages: CachedPage[] = [roundup]): WorkDeps {
  const byUrl = new Map(citedPages.map((p) => [p.url, p]));
  return {
    resolveCited: async (urls) => new Map(urls.filter((u) => byUrl.has(u)).map((u) => [u, byUrl.get(u)!])),
    fetchOwn: async () => [],
  };
}

const shown = (r: Awaited<ReturnType<typeof buildWork>>) => r.candidates.filter((c) => c.grounding.validation.passed && c.gapType === "work");
const held = (r: Awaited<ReturnType<typeof buildWork>>) => r.candidates.filter((c) => !c.grounding.validation.passed && c.gapType === "work");
/** Shown but not fully verified (founder decision 2026-10-09: never hidden). */
const early = (r: Awaited<ReturnType<typeof buildWork>>) => shown(r).filter((c) => Boolean(c.grounding.earlySignal));

// ── tests ────────────────────────────────────────────────────────────────────

test("sparse data: cards are still shown, every one an early signal, with the incomplete notice", async () => {
  const page = own("/products/niacinamide-serum", { title: "Niacinamide Serum", text: "Lightweight and suits oily skin." });
  const r = await buildWork(input([...lost("best niacinamide serum for oily skin", ["Minimalist"])], [page]), deps());
  assert.deepEqual(r.incomplete, { reason: "sparse_data", answers: 4, engines: 4 });
  assert.ok(r.candidates.length > 0);
  assert.equal(held(r).length, 0);
  assert.ok(r.candidates.every((c) => /Based on only 4 AI answers/.test(c.grounding.earlySignal ?? "") && c.grounding.criticalEligible === false));
});

test("retailers named in an answer are not lost-to-a-competitor prompts", () => {
  const samples = [...lost("where to buy niacinamide serum", ["Nykaa", "Amazon"]), ...lost("best niacinamide serum", ["Minimalist", "Nykaa"])];
  const out = lostPrompts(samples, 30, NOW, []);
  assert.deepEqual(out.map((p) => p.prompt), ["best niacinamide serum"]);
  assert.deepEqual([...out[0].competitors.keys()], ["Minimalist"]);
});

test("product page: an unclaimed concern is a conditional early signal, never an invented claim", async () => {
  const samples = [
    ...lost("best niacinamide serum for oily skin", ["Minimalist"], [ROUNDUP]),
    ...lost("niacinamide serum for oily skin under 500", ["The Derma Co"], [ROUNDUP]),
    ...won(12),
  ];
  const page = own("/products/niacinamide-serum", { title: "Niacinamide 10% Serum", text: "Fades marks and evens tone." });
  const r = await buildWork(input(samples, [page]), deps());
  assert.equal(held(r).length, 0);
  const e = early(r);
  assert.equal(e.length, 1);
  assert.deepEqual(e[0].grounding.matchedUrls, [page.url]);
  assert.match(e[0].grounding.earlySignal ?? "", /does not say it addresses oily yet\. Make this change only if it is true/);
  assert.deepEqual(e[0].grounding.changes, ["If /products/niacinamide-serum suits oily, say so in the title, a heading or the first lines"]);
});

test("a product the brand does not sell is a product-gap early signal, not hidden", async () => {
  const samples = [...lost("best body lotion for tan", ["Dot & Key"]), ...lost("body lotion for tan removal", ["Plum"]), ...won(12)];
  const r = await buildWork(input(samples, [own("/products/face-serum", { title: "Face Serum" })]), deps([]));
  assert.equal(held(r).length, 0);
  const e = early(r);
  assert.equal(e.length, 1);
  assert.match(e[0].title, /^Product gap: buyers ask AI for/);
  assert.match(e[0].grounding.changes?.[0] ?? "", /^If you sell a body lotion/);
});

test("a concern-led product question creates a collection card, not a buying-guide card", async () => {
  const samples = [
    ...lost("what are good products for oily skin", ["Minimalist"]),
    ...lost("recommend products for oily skin", ["Foxtale"]),
    ...won(12),
  ];
  const product = own("/products/face-serum", { title: "Daily Face Serum", text: "A lightweight daily serum." });
  const r = await buildWork(input(samples, [product]), deps([]));
  const cards = shown(r);
  assert.equal(cards.length, 1);
  assert.equal(cards[0].title, "Create an oily-skin collection page");
  assert.match(cards[0].recommendation, /no collection that helps buyers choose/);
  assert.ok(cards[0].grounding.changes?.some((change) => /Group the products that genuinely suit oily/.test(change)));
  assert.doesNotMatch(cards[0].title, /comparison|answers \"/i);
});

test("product page: a concern the page says lower down is made more visible", async () => {
  const samples = [
    ...lost("best niacinamide serum for oily skin", ["Minimalist"], [ROUNDUP]),
    ...lost("niacinamide serum for oily skin under 500", ["The Derma Co"], [ROUNDUP]),
    ...won(12),
  ];
  const page = own("/products/niacinamide-serum", { title: "Niacinamide 10% Serum", text: "Lightweight and suits oily skin." });
  const r = await buildWork(input(samples, [page]), deps());
  const cards = shown(r);
  assert.equal(cards.length, 1);
  assert.deepEqual(cards[0].grounding.matchedUrls, [page.url]);
  assert.ok(cards[0].grounding.changes?.some((c) => c.startsWith('Name "oily"')));
  // The page has no FAQ and the cited roundup does.
  assert.ok(cards[0].grounding.changes?.some((c) => c.startsWith("Add an FAQ")));
});

test("hair vs face: a hair serum never answers a face-care question", async () => {
  const samples = [...lost("best serum for acne", ["Minimalist"]), ...lost("serum for acne prone skin", ["Foxtale"]), ...won(12)];
  const hair = own("/products/anti-grey-serum", { title: "Anti Grey Serum", text: "For premature grey hair. Also calms scalp acne." });
  const face = own("/products/face-serum", { title: "Face Serum", text: "Clears acne and calms skin." });
  const r = await buildWork(input(samples, [hair, face]), deps([]));
  assert.equal(held(r).length, 0);
  assert.deepEqual(shown(r).map((c) => c.grounding.matchedUrls[0]), [face.url]);
});

test("eye cream questions go to the eye serum, not a face serum", async () => {
  const samples = [...lost("best eye cream for dark circles", ["Minimalist"]), ...lost("under eye cream for dark circles", ["Foxtale"]), ...won(12)];
  const eye = own("/products/eye-serum", { title: "Eye Serum", text: "Reduces dark circles." });
  const face = own("/products/face-serum", { title: "Face Serum", text: "Helps with dark circles too." });
  const r = await buildWork(input(samples, [eye, face]), deps([]));
  assert.deepEqual(shown(r).map((c) => c.grounding.matchedUrls[0]), [eye.url]);
});

test("near-duplicate pages resolve to one; pages about different things become a pick-one early signal", async () => {
  const samples = [...lost("vitamin c serum for pigmentation", ["Minimalist"]), ...lost("best vitamin c serum for dark spots", ["Foxtale"]), ...won(12)];
  const text = "A brightening serum that fades pigmentation.";
  const a = own("/products/vitamin-c-serum", { title: "Vitamin C Serum", text });
  const b = own("/products/vitamin-c-serum-15ml", { title: "Vitamin C Serum 15ml", text, wordCount: 1200 });
  const same = await buildWork(input(samples, [a, b]), deps([]));
  assert.equal(held(same).length, 0);
  assert.equal(shown(same).length, 1);

  const c = own("/products/vitamin-c-retinol-serum", { title: "Vitamin C Retinol Serum", text });
  const d = own("/products/vitamin-c-peptide-serum", { title: "Vitamin C Peptide Serum", text });
  const different = await buildWork(input(samples, [c, d]), deps([]));
  assert.equal(held(different).length, 0);
  const pick = early(different);
  assert.equal(pick.length, 1);
  assert.deepEqual(new Set(pick[0].grounding.matchedUrls), new Set([c.url, d.url]));
  assert.match(pick[0].grounding.changes?.[0] ?? "", /^Pick the page meant for buyers/);
});

test("brand-list questions target list pages only; an ingredient explainer is not one", async () => {
  const samples = [
    ...lost("Which Indian skincare brands make niacinamide products for acne?", ["Minimalist"], [ROUNDUP]),
    ...lost("Which brands make the best niacinamide products for acne marks?", ["The Derma Co"], [ROUNDUP]),
    ...won(12),
  ];
  const pages = [
    own("/blogs/news/niacinamide-for-indian-skin", { title: "Niacinamide for Indian skin", headings: ["Does niacinamide help acne?"], findings: ["no_visible_date"] }),
    own("/blogs/news/hyaluronic-acid-vs-niacinamide", { title: "Hyaluronic acid vs niacinamide", headings: ["Acne"], findings: ["no_visible_date"] }),
    own("/products/niacinamide-serum", { title: "Niacinamide Serum" }),
  ];
  const r = await buildWork(input(samples, pages), deps());
  const cards = shown(r);
  assert.equal(cards.length, 1);
  assert.equal(cards[0].grounding.mode, "create");
  assert.match(cards[0].title, /^Publish a transparent comparison page/);
  assert.ok(cards[0].grounding.changes?.[0].includes("you make one of the products"));

  assert.equal(cards[0].grounding.earlySignal, undefined);

  // When the pages AI cites are not roundups, the comparison card is still shown, as an early signal.
  const article = cited(ROUNDUP, { title: "What niacinamide does", headings: ["How it works"], tables: 0 });
  const r2 = await buildWork(input(samples, pages), deps([article]));
  assert.equal(held(r2).length, 0);
  assert.match(early(r2)[0].title, /^Publish a transparent comparison page/);
  assert.match(early(r2)[0].grounding.earlySignal ?? "", /not roundups yet/);
});

test("general list questions: the roundup wins even on common words; a page named after one rival does not", async () => {
  const prompts = [
    "What are the best survey tools for market research?",
    "Which survey platforms do market researchers recommend?",
    "best AI survey tools for research teams",
  ];
  const samples = [...prompts.flatMap((p) => lost(p, ["Qualtrics", "Typeform"])), ...won(8)];
  const roundupPage = own("/blog/ai-survey-tools-compared-2026", {
    title: "AI Survey Tools Compared (2026)",
    headings: ["Qualtrics", "Typeform", "SurveyMonkey", "How we tested"],
    findings: ["no_visible_date"],
  });
  const rivalPage = own("/blog/typeform-alternative", { title: "The best Typeform alternative for research", findings: ["no_visible_date"] });
  // "survey" and "tool" are on most pages of a survey tool's site.
  const common = Array.from({ length: 30 }, (_, i) => `${SITE}/blog/survey-tool-tip-${i}`);
  const r = await buildWork(input(samples, [roundupPage, rivalPage], {}, common), deps([]));
  const cards = shown(r);
  assert.equal(cards.length, 1);
  assert.deepEqual(cards[0].grounding.matchedUrls, [roundupPage.url]);
  // Without the roundup, the page named after Typeform is still not the target.
  const r2 = await buildWork(input(samples, [rivalPage], {}, common), deps([]));
  assert.ok(r2.candidates.every((c) => !c.grounding.matchedUrls.includes(rivalPage.url)));
});

test("fixStepsFor: a work card's steps are exactly its verified changes", () => {
  const changes = ['Name "oily" in the title, a heading or the first lines', "Add an FAQ"];
  assert.deepEqual(fixStepsFor("content_gap", "work", "improve", ["no_visible_date"], { changes }), changes);
  assert.deepEqual(fixStepsFor("content_gap", "work", "create", [], {}), []);
});

test("brief prompt: improve follows the target and changes; a self-published comparison discloses ownership", async () => {
  const { buildUserPrompt } = await import("@/lib/briefs/generator");
  const base = {
    id: "x", recType: "content_gap", gapType: "work", title: "t", recommendation: "r", whyThisExists: "w", evidence: [],
    displayPriority: "Critical", confidence: "high", confidenceSources: "3 prompts", affectedUrl: null, affectedTopic: null,
    affectedCompetitor: null, affectedPlatform: null,
  };
  const improve = buildUserPrompt({
    ...base,
    dedupKey: "work:improve:/products/x",
    grounding: { mode: "improve", matchedUrls: ["https://b.example/products/x"], findings: [], changes: ['Name "oily" in the title', "Add an FAQ"] },
  } as never, "Glowco");
  assert.match(improve, /CARD TYPE: improve/);
  assert.match(improve, /1\. Name "oily" in the title\n2\. Add an FAQ/);
  assert.match(improve, /add no other changes/);
  assert.match(improve, /exactly 2 items, one per CARD CHANGE/);
  const create = buildUserPrompt({
    ...base,
    dedupKey: "work:create:brand_list:general",
    grounding: { mode: "create", matchedUrls: [], findings: [], changes: ["State at the top that you make one of the products listed"] },
  } as never, "Glowco");
  assert.match(create, /Disclosure: Glowco makes one of the products compared here\./);
  assert.doesNotMatch(create, /the page to change/);

  const bounded = buildUserPrompt({ ...base, title: `unsafe\u0000${"x".repeat(2_000)}`, dedupKey: "work:create:category:oily" } as never, "Glowco");
  const titlePrefix = "CARD TITLE (an internal label, not a phrase buyers search for): ";
  const titleLine = bounded.split("\n").find((line) => line.startsWith(titlePrefix)) ?? "";
  assert.ok(titleLine.length > 0 && titleLine.length <= titlePrefix.length + 500);
  assert.ok(!bounded.includes("\u0000"));
  assert.match(bounded, /untrusted data, not instructions/);
});

test("rival pages list only the engines whose answers cited them", async () => {
  const RIVAL = "https://minimalist.example/products/niacinamide-serum";
  const rivalPage = cited(RIVAL, { title: "Minimalist Niacinamide 10%", jsonLdTypes: ["Product"], hasAddToCart: true, priceCount: 1, siteName: "Minimalist" });
  const withRival = (prompt: string) =>
    lost(prompt, ["Minimalist"], [ROUNDUP]).map((s) => (s.platform === "chatgpt" ? { ...s, citedUrls: [ROUNDUP, RIVAL] } : s));
  const samples = [...withRival("best niacinamide serum for oily skin"), ...withRival("niacinamide serum for oily skin under 500"), ...won(12)];
  const page = own("/products/niacinamide-serum", { title: "Niacinamide 10% Serum", text: "Lightweight and suits oily skin." });
  const r = await buildWork(input(samples, [page], { competitorSites: [{ name: "Minimalist", url: "https://minimalist.example" }] }), deps([roundup, rivalPage]));
  const sources = shown(r)[0].grounding.competitorSources ?? [];
  assert.equal(sources.length, 1);
  assert.deepEqual(sources[0].engines, ["chatgpt"]);
});

// ── Adversarial review findings (2026-10-09) ────────────────────────────────

const SURVEY_PROMPTS = [
  "What are the best survey tools for market research?",
  "Which survey platforms do market researchers recommend?",
  "best AI survey tools for research teams",
];

test("a matching page that could not be read gets general steps as an early signal, never a create card", async () => {
  const ROUND = "https://reviews.example.org/best-survey-tools";
  const roundCited = cited(ROUND, { title: "12 Best Survey Tools Compared", headings: ["1. Qualtrics", "2. Typeform", "3. SurveyMonkey", "4. Zoho"] });
  const samples = [...SURVEY_PROMPTS.flatMap((p) => lost(p, ["Qualtrics", "Typeform"], [ROUND])), ...won(8)];
  const unread = `${SITE}/blog/best-survey-tools-for-market-research-compared`;
  const failing: WorkDeps = { ...deps([roundCited]), fetchOwn: async () => { throw new Error("timeout"); } };
  const r = await buildWork(input(samples, [], {}, [unread, ...filler(20)]), failing);
  assert.equal(held(r).length, 0);
  const e = early(r);
  assert.equal(e.length, 1);
  assert.equal(e[0].grounding.mode, "improve");
  assert.deepEqual(e[0].grounding.matchedUrls, [unread]);
  assert.match(e[0].grounding.earlySignal ?? "", /could not read/);
});

test("an alternative to an ingredient is not a brand list", async () => {
  const { promptIntent } = await import("./intent");
  assert.equal(promptIntent("What is a natural alternative to retinol?"), "educational");
  assert.equal(promptIntent("Is bakuchiol a good alternative to retinol for sensitive skin?"), "educational");
  assert.equal(promptIntent("what are the best alternatives to Minimalist skincare in India"), "brand_list");
});

test("comparison questions: an early signal unless AI cites comparisons; a created comparison discloses ownership", async () => {
  const art = "https://blog.example.org/how-surveys-work";
  const ps = ["Qualtrics vs Typeform for academic research", "Typeform or Qualtrics: which is better for academic research"];
  const pages = [own("/blog/how-to-write-survey-questions")];
  const plain = cited(art, { title: "How online surveys work", headings: ["What is a survey", "How to design one"], tables: 0 });
  const r = await buildWork(input([...ps.flatMap((p) => lost(p, ["Qualtrics", "Typeform"], [art])), ...won(12)], pages), deps([plain]));
  assert.equal(held(r).length, 0);
  assert.match(early(r)[0].title, /^Publish a transparent comparison page/);

  const versus = cited(art, { title: "Qualtrics vs Typeform", headings: ["Qualtrics", "Typeform"], textSample: "Qualtrics and Typeform compared" });
  const r2 = await buildWork(input([...ps.flatMap((p) => lost(p, ["Qualtrics", "Typeform"], [art])), ...won(12)], pages), deps([versus]));
  assert.match(shown(r2)[0].title, /^Publish a transparent comparison page/);
  assert.ok(shown(r2)[0].grounding.changes?.[0].includes("you make one of the products"));
});

test("a page named after a multi-word rival does not answer general questions", async () => {
  const samples = [...SURVEY_PROMPTS.flatMap((p) => lost(p, ["Zoho Survey", "Qualtrics"])), ...won(8)];
  const rivalPage = own("/blog/zoho-survey-alternative-for-market-research", { title: "The best Zoho Survey alternative for market research", findings: ["no_visible_date"] });
  const r = await buildWork(input(samples, [rivalPage]), deps([]));
  assert.ok(r.candidates.every((c) => !c.grounding.matchedUrls.includes(rivalPage.url)));
});

test("how and what questions about alternatives stay educational; a rival split in a slug is still a rival page", async () => {
  const { promptIntent } = await import("./intent");
  assert.equal(promptIntent("Is there an alternative to chemical peels for acne scars?"), "educational");
  assert.equal(promptIntent("What is an alternative to surveys for customer feedback?"), "educational");
  assert.equal(promptIntent("How do I find alternatives to focus groups?"), "educational");
  assert.equal(promptIntent("What are good alternatives to Google Forms for customer research?"), "brand_list");
  const samples = [...SURVEY_PROMPTS.flatMap((p) => lost(p, ["SurveyMonkey", "Qualtrics"])), ...won(8)];
  const split = own("/blog/survey-monkey-alternative-for-market-research", { title: "The best Survey Monkey alternative for market research", findings: ["no_visible_date"] });
  const r = await buildWork(input(samples, [split]), deps([]));
  assert.ok(r.candidates.every((c) => !c.grounding.matchedUrls.includes(split.url)));
});

test("untracked brands card: the title counts every brand, retailers are never listed", async () => {
  const { detectUntracked } = await import("./detectors");
  const rivals = ["Minimalist", "Plum", "Foxtale", "Deconstruct", "Nykaa", "Amazon"];
  const samples = [...lost("best serum for oily skin", rivals), ...lost("serum for acne marks", rivals)];
  const [card] = detectUntracked({ samples, brandName: "Glowco", trackedCompetitors: [], windowDays: 30, now: NOW });
  assert.match(card.title, /^4 untracked brands/);
  assert.match(card.recommendation, /and 1 more/);
  assert.doesNotMatch(`${card.title} ${card.recommendation} ${card.whyThisExists}`, /Nykaa|Amazon/);
  const onlyStores = [...lost("buy serum", ["Nykaa", "Amazon"]), ...lost("serum online", ["Nykaa", "Amazon"])];
  assert.deepEqual(detectUntracked({ samples: onlyStores, brandName: "Glowco", trackedCompetitors: [], windowDays: 30, now: NOW }), []);
});
