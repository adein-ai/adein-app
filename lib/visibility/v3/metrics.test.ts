import assert from "node:assert/strict";
import test from "node:test";
import {
  computeProminence,
  computeVisibility,
  formatIndex,
  formatPercent,
  formatPointsDelta,
  smoothProminence,
} from "./metrics.ts";
import { analyseAnswer } from "./analysis/index.ts";
import { engineGenerationConcurrency } from "./config.ts";
import { extractionFromRow } from "./reanalysis.ts";
import {
  COMPARABLE_SAMPLE_TOLERANCE,
  decidePublication,
  describeChange,
  resolveVerification,
  REQUIRED_VERIFICATION_CHECKS,
  VERIFICATION_TRIGGER_POINTS,
  type CandidateHeadline,
  type PublishedHeadline,
} from "./publication.ts";

function answer(mentioned: boolean, position: number | null = null, branded = false) {
  return { mentioned, position, branded };
}

// --- visibility -------------------------------------------------------------------------

test("visibility is mentioned over analysed, discovery answers only", () => {
  const answers = [answer(true, 1), answer(false), answer(true, 3), answer(false)];
  const result = computeVisibility(answers);
  assert.equal(result.visibility, 50);
  assert.equal(result.mentionedAnswers, 2);
  assert.equal(result.analysedAnswers, 4);
});

test("branded prompts never enter discovery visibility", () => {
  const answers = [answer(true, 1), answer(false), answer(true, 1, true), answer(true, 1, true)];
  const result = computeVisibility(answers);
  assert.equal(result.analysedAnswers, 2, "the two branded answers are out of the denominator");
  assert.equal(result.visibility, 50);
});

test("nothing analysed reports null, never zero", () => {
  const result = computeVisibility([]);
  assert.equal(result.visibility, null);
  assert.equal(formatPercent(result.visibility), "Not measured");
});

// --- prominence -------------------------------------------------------------------------

test("prominence weights earlier mentions and divides by all analysed answers", () => {
  // 1/1 + 1/2 = 1.5 over 4 answers = 37.5
  const answers = [answer(true, 1), answer(true, 2), answer(false), answer(false)];
  const result = computeProminence(answers);
  assert.equal(result.prominence, 37.5);
  assert.equal(result.analysedAnswers, 4);
});

test("prominence is monotonic: an extra late mention never lowers it", () => {
  // The defect in the old positionQuality: it averaged over mentions only, so this went down.
  const before = computeProminence([answer(true, 1), answer(false), answer(false), answer(false)]);
  const after = computeProminence([answer(true, 1), answer(true, 8), answer(false), answer(false)]);
  assert.ok(after.prominence! > before.prominence!, "gaining a mention must never reduce prominence");
});

test("ranking higher always raises prominence", () => {
  const low = computeProminence([answer(true, 5), answer(false)]);
  const high = computeProminence([answer(true, 2), answer(false)]);
  assert.ok(high.prominence! > low.prominence!);
});

test("an absent brand contributes zero and stays in the denominator", () => {
  const result = computeProminence([answer(false), answer(false), answer(true, 1)]);
  assert.equal(result.analysedAnswers, 3);
  assert.ok(Math.abs(result.prominence! - 33.333333) < 0.0001);
});

test("an unavailable position is flagged, not silently scored as absence", () => {
  const result = computeProminence([answer(true, 1), answer(true, null), answer(false)]);
  assert.equal(result.positionUnavailable, 1);
  assert.equal(result.complete, false);
  // The unknown-position answer leaves both sides rather than being counted as a zero.
  assert.equal(result.analysedAnswers, 2);
  assert.equal(result.prominence, 50);
  assert.equal(result.mentionedAnswers, 2, "it is still a mention for visibility purposes");
});

test("visibility and prominence disagree on purpose", () => {
  // Same brand, mentioned in every answer, but always last. High visibility, low prominence.
  const answers = [answer(true, 10), answer(true, 10)];
  assert.equal(computeVisibility(answers).visibility, 100);
  assert.equal(computeProminence(answers).prominence, 10);
});

// --- smoothing --------------------------------------------------------------------------

test("smoothing carries 70 percent of the previous value", () => {
  assert.equal(smoothProminence(50, 20), 0.3 * 50 + 0.7 * 20);
  // First ever publication seeds the series with the raw value.
  assert.equal(smoothProminence(50, null), 50);
});

test("smoothing damps an isolated spike but still follows sustained movement", () => {
  const seeded = smoothProminence(20, null);
  const spike = smoothProminence(60, seeded);
  // A 40-point one-off jump moves the trend by 12, not by 40.
  assert.ok(spike - seeded < 0.4 * (60 - seeded), "an isolated spike must be damped");

  // Sustained deterioration must still get there rather than being held up forever.
  let sustained = smoothProminence(20, null);
  for (let i = 0; i < 8; i += 1) sustained = smoothProminence(0, sustained);
  assert.ok(sustained < 2, "eight publications at zero must pull the trend to near zero");
});

// --- presentation -----------------------------------------------------------------------

test("percentages and indices print to two decimal places", () => {
  assert.equal(formatPercent(54.3210), "54.32%");
  assert.equal(formatIndex(23.7156), "23.72");
  assert.equal(formatPercent(50), "50.00%");
});

test("deltas print in percentage points with an explicit sign", () => {
  assert.equal(formatPointsDelta(2.3), "+2.30 pts");
  assert.equal(formatPointsDelta(-2.345), "-2.35 pts");
  assert.equal(formatPointsDelta(0), "0.00 pts");
  assert.equal(formatPointsDelta(null), "Not measured");
});

// --- publication ------------------------------------------------------------------------

const BASE_PUBLISHED: PublishedHeadline = {
  workspaceId: "ws1",
  periodStart: "2026-08-11T00:00:00Z",
  periodEnd: "2026-09-08T00:00:00Z",
  visibility: 40,
  mentionedAnswers: 144,
  analysedAnswers: 360,
  prominence: 20,
  smoothedProminence: 20,
  methodologyVersion: "method-a",
  batchKey: "batch-1",
  state: "published",
  verifiedAt: "2026-09-08T06:00:00Z",
};

function candidate(overrides: Partial<CandidateHeadline> = {}): CandidateHeadline {
  return {
    workspaceId: "ws1",
    periodStart: "2026-08-18T00:00:00Z",
    periodEnd: "2026-09-15T00:00:00Z",
    visibility: 43,
    mentionedAnswers: 155,
    analysedAnswers: 360,
    prominence: 21,
    methodologyVersion: "method-a",
    batchKey: "batch-2",
    batchComplete: true,
    observedAt: "2026-09-15T06:00:00Z",
    ...overrides,
  };
}

test("an incomplete batch never moves the headline", () => {
  const decision = decidePublication(candidate({ batchComplete: false }), BASE_PUBLISHED);
  assert.equal(decision.action, "hold");
});

test("replaying the same completed batch is idempotent", () => {
  const published = decidePublication(candidate(), BASE_PUBLISHED);
  assert.equal(published.action, "publish");
  const stored = published.action === "publish" ? published.headline : null;
  const replay = decidePublication(candidate(), stored);
  assert.equal(replay.action, "noop");
  // A page refresh cannot advance the trend, because nothing is republished.
  assert.equal(replay.action === "noop" ? replay.reason : "", "already_published");
});

test("a movement of ten points or more goes to verification, retaining the previous result", () => {
  const decision = decidePublication(candidate({ visibility: 55 }), BASE_PUBLISHED);
  assert.equal(decision.action, "verify");
  if (decision.action !== "verify") return;
  assert.equal(decision.deltaPoints, 15);
  assert.equal(decision.retain.visibility, 40);
  assert.equal(decision.retain.verifiedAt, "2026-09-08T06:00:00Z", "the previous timestamp stays on screen");
});

test("verification triggers on a fall as well as a rise", () => {
  const decision = decidePublication(candidate({ visibility: 25 }), BASE_PUBLISHED);
  assert.equal(decision.action, "verify");
  assert.equal(decision.action === "verify" ? decision.deltaPoints : 0, -15);
});

test("the trigger is exactly ten points, and nine does not fire", () => {
  assert.equal(decidePublication(candidate({ visibility: 40 + VERIFICATION_TRIGGER_POINTS }), BASE_PUBLISHED).action, "verify");
  assert.equal(decidePublication(candidate({ visibility: 49 }), BASE_PUBLISHED).action, "publish");
});

test("verified genuine movement is published in full, never capped", () => {
  const big = candidate({ visibility: 75 });
  const resolution = resolveVerification(big, { passed: REQUIRED_VERIFICATION_CHECKS, failed: [] }, "2026-09-16T06:00:00Z");
  assert.equal(resolution.action, "publish");
  assert.equal(resolution.action === "publish" ? resolution.headline.visibility : 0, 75);
});

test("a failed check explains itself and does not publish", () => {
  const resolution = resolveVerification(
    candidate({ visibility: 75 }),
    { passed: ["detection"], failed: [{ check: "batch_completion", detail: "gemini returned 4 of 40" }] },
    "2026-09-16T06:00:00Z"
  );
  assert.equal(resolution.action, "explain");
  assert.equal(resolution.action === "explain" ? resolution.failed[0].check : "", "batch_completion");
});

test("an unchecked verification cannot publish by default", () => {
  const resolution = resolveVerification(candidate({ visibility: 75 }), { passed: [], failed: [] }, "2026-09-16T06:00:00Z");
  assert.equal(resolution.action, "explain");
});

test("a methodology change publishes and marks the break instead of comparing", () => {
  const decision = decidePublication(candidate({ visibility: 90, methodologyVersion: "method-b" }), BASE_PUBLISHED);
  assert.equal(decision.action, "publish");
  assert.equal(decision.action === "publish" ? decision.methodologyChanged : false, true);
});

// --- change reporting -------------------------------------------------------------------

test("a comparable change reports the exact delta in points", () => {
  const current = { ...BASE_PUBLISHED, visibility: 42.5, batchKey: "batch-2" };
  const report = describeChange({ current, previous: BASE_PUBLISHED });
  assert.equal(report.confirmed, true);
  assert.equal(report.label, "+2.50 pts");
  assert.match(report.detail, /42\.50%/);
});

test("mismatched sample sizes withhold the direction but keep the value", () => {
  const current = { ...BASE_PUBLISHED, visibility: 42.5, analysedAnswers: 100, batchKey: "batch-2" };
  const report = describeChange({ current, previous: BASE_PUBLISHED });
  assert.equal(report.confirmed, false);
  assert.equal(report.label, "Change not yet confirmed");
  assert.ok(Math.abs(report.deltaPoints! - 2.5) < 1e-9, "the exact delta is still reachable");
  assert.match(report.detail, /\+2\.50 pts/);
});

test("sample tolerance is a completeness rule, applied symmetrically", () => {
  const withinTolerance = Math.round(360 * (1 - COMPARABLE_SAMPLE_TOLERANCE));
  const current = { ...BASE_PUBLISHED, visibility: 42.5, analysedAnswers: withinTolerance, batchKey: "batch-2" };
  assert.equal(describeChange({ current, previous: BASE_PUBLISHED }).confirmed, true);
});

test("a headline under verification says so rather than asserting a change", () => {
  const current = { ...BASE_PUBLISHED, visibility: 42.5, batchKey: "batch-2" };
  const report = describeChange({ current, previous: BASE_PUBLISHED, verifying: true });
  assert.equal(report.label, "Update being verified");
  assert.equal(report.confirmed, false);
});

test("the first published period has no delta and does not invent one", () => {
  const report = describeChange({ current: BASE_PUBLISHED, previous: null });
  assert.equal(report.deltaPoints, null);
  assert.equal(report.label, "First published period");
});

test("no significance language is ever produced", () => {
  const cases = [
    describeChange({ current: { ...BASE_PUBLISHED, visibility: 42.5 }, previous: BASE_PUBLISHED }),
    describeChange({ current: { ...BASE_PUBLISHED, visibility: 42.5, analysedAnswers: 40 }, previous: BASE_PUBLISHED }),
    describeChange({ current: BASE_PUBLISHED, previous: null }),
    describeChange({ current: { ...BASE_PUBLISHED, methodologyVersion: "method-b" }, previous: BASE_PUBLISHED }),
  ];
  for (const report of cases) {
    const text = `${report.label} ${report.detail}`.toLowerCase();
    assert.ok(!text.includes("significant"), `must not claim significance: ${text}`);
    assert.ok(!text.includes("confidence interval"), `must not imply an interval: ${text}`);
  }
});

// --- re-analysis ------------------------------------------------------------------------

test("a stored extraction is reusable, and only the extractor's own opinions survive", () => {
  const extraction = extractionFromRow({
    brands: [
      { name: "Minimalist", position: 1, sentiment: "positive", source: "llm", isTarget: true, competitorId: null, cardPresence: false, citationPresence: false },
      { name: "Dot & Key", position: 2, sentiment: null, source: "both", isTarget: false, competitorId: "c1", cardPresence: false, citationPresence: false },
      { name: "Cetaphil", position: 3, sentiment: null, source: "deterministic", isTarget: false, competitorId: "c2", cardPresence: false, citationPresence: false },
    ],
    answer_type: "list",
    model: "claude-haiku",
  } as unknown as Parameters<typeof extractionFromRow>[0]);

  // A deterministic-only match was never an extractor opinion, so it is not fabricated into one.
  assert.deepEqual(
    extraction.brands.map((b) => b.name),
    ["Minimalist", "Dot & Key"]
  );
  assert.equal(extraction.answerType, "list");
  assert.equal(extraction.model, "claude-haiku");
});

test("re-analysis reuses the extraction, so correcting history costs nothing", async () => {
  // Reusing the stored extraction means analyseAnswer makes no vendor call at all.
  let calls = 0;
  const fetchImpl = (async () => {
    calls += 1;
    throw new Error("no network call may happen during re-analysis");
  }) as unknown as typeof fetch;

  const result = await analyseAnswer(
    {
      status: "ok",
      prompt_text: "best niacinamide serum",
      answer_text: "For budget picks, Minimalist works well. Look for a minimalist formula generally.",
      citations: [],
      shopping: [],
      ads: [],
      engine: "chatgpt",
    },
    {
      workspaceId: "ws1",
      brandName: "Minimalist",
      aliases: [],
      domains: [],
      competitors: [],
      isMarketplace: false,
    },
    { fetchImpl },
    { brands: [{ name: "Minimalist", position: 1, sentiment: "positive" }], answerType: "list", model: "stored" }
  );

  assert.equal(calls, 0, "no extraction call may be made");
  assert.equal(result.costUsd, 0);
  assert.equal(result.brandMentioned, true);
  // The genuine mention counts; the adjectival one in the same answer does not.
  assert.equal(result.mentionSpans.length, 1);
  assert.equal(result.mentionSpans[0].evidence, "proper_noun");
});

// --- per-engine concurrency -------------------------------------------------------------

test("perplexity is capped below the global generation concurrency", () => {
  const prev = process.env.VISIBILITY_GENERATION_CONCURRENCY;
  process.env.VISIBILITY_GENERATION_CONCURRENCY = "10";
  // Measured: 10 concurrent lost 21 of 40 Perplexity answers to 429s.
  // Measured operating point: 4 delivers 39-40 of 40; 10 delivers 17; uncapped delivers 6.
  assert.equal(engineGenerationConcurrency("perplexity"), 4);
  // ChatGPT's API rate-limits too: 10 concurrent lost 15 of 40 answers to 429s.
  assert.equal(engineGenerationConcurrency("chatgpt"), 4);
  // Engines that delivered 40/40 at 10 keep the global value.
  assert.equal(engineGenerationConcurrency("gemini"), 10);
  assert.equal(engineGenerationConcurrency("claude"), 10);
  process.env.VISIBILITY_GENERATION_CONCURRENCY = prev ?? "";
});

test("with no global setting, Claude and Gemini run at their measured default width", () => {
  const prev = process.env.VISIBILITY_GENERATION_CONCURRENCY;
  delete process.env.VISIBILITY_GENERATION_CONCURRENCY;
  assert.equal(engineGenerationConcurrency("claude"), 16);
  assert.equal(engineGenerationConcurrency("gemini"), 10);
  // Rate-limited engines keep their caps; engines with no default keep the global 4.
  assert.equal(engineGenerationConcurrency("perplexity"), 4);
  assert.equal(engineGenerationConcurrency("chatgpt"), 4);
  assert.equal(engineGenerationConcurrency("copilot"), 4);
  if (prev !== undefined) process.env.VISIBILITY_GENERATION_CONCURRENCY = prev;
});

test("a lower global setting still wins over the engine cap", () => {
  const prev = process.env.VISIBILITY_GENERATION_CONCURRENCY;
  process.env.VISIBILITY_GENERATION_CONCURRENCY = "2";
  // A lower global setting still wins: the cap is a ceiling, not a floor.
  assert.equal(engineGenerationConcurrency("chatgpt"), 2);
  assert.equal(engineGenerationConcurrency("perplexity"), 2, "the cap is a ceiling, not a floor");
  assert.equal(engineGenerationConcurrency("claude"), 2, "an explicit global throttle beats the engine default");
  process.env.VISIBILITY_GENERATION_CONCURRENCY = prev ?? "";
});

test("an explicit per-engine override beats both", () => {
  const prevGlobal = process.env.VISIBILITY_GENERATION_CONCURRENCY;
  process.env.VISIBILITY_GENERATION_CONCURRENCY = "10";
  process.env.VISIBILITY_GENERATION_CONCURRENCY_PERPLEXITY = "6";
  assert.equal(engineGenerationConcurrency("perplexity"), 6);
  delete process.env.VISIBILITY_GENERATION_CONCURRENCY_PERPLEXITY;
  process.env.VISIBILITY_GENERATION_CONCURRENCY = prevGlobal ?? "";
});

test("reanalysis pages past corrected history and out-of-window rows", async () => {
  const { findStaleAnalyses } = await import("./reanalysis.ts");
  const { FakeDb, fakeSupabase } = await import("./test-support/fake-supabase.ts");
  const { ANALYSIS_VERSION } = await import("./constants.ts");
  const now = new Date("2026-09-09T12:00:00Z");
  const db = new FakeDb(() => now);
  for (let i = 0; i < 160; i++) {
    const id = `r${String(i).padStart(4, "0")}`;
    db.rows("visibility_analyses").push({ id, workspace_id: "ws", raw_answer_id: id, analysis_version: "old", status: "ok", created_at: now.toISOString() });
    db.rows("visibility_raw_answers").push({ id, workspace_id: "ws", generated_at: i < 10 ? "2025-01-01" : now.toISOString() });
    if (i >= 60) db.rows("visibility_analyses").push({ id: `current-${id}`, workspace_id: "ws", raw_answer_id: id, analysis_version: ANALYSIS_VERSION, status: "ok" });
  }
  const result = await findStaleAnalyses("ws", new Date("2026-08-01"), 50, { supabase: fakeSupabase(db) } as Parameters<typeof findStaleAnalyses>[3]);
  assert.equal(result.length, 50);
  assert.ok(result.every((r) => Number(r.raw.id.slice(1)) >= 10 && Number(r.raw.id.slice(1)) < 60));
});

test("reanalysis reaches workspaces beyond the first three after their corrections finish", async () => {
  const { runReanalysisPass } = await import("./reanalysis.ts");
  const { FakeDb, fakeSupabase } = await import("./test-support/fake-supabase.ts");
  const { ANALYSIS_VERSION } = await import("./constants.ts");
  const now = new Date("2026-09-09T12:00:00Z");
  const db = new FakeDb(() => now);
  for (let i = 0; i < 5; i++) {
    const workspace_id = `ws${i}`, id = `raw${i}`;
    db.rows("brand_profiles").push({ workspace_id, brand_name: "Acme", website_url: "https://acme.test" });
    db.rows("visibility_raw_answers").push({ id, workspace_id, run_id: `run${i}`, status: "ok", engine: "chatgpt", answer_text: "Acme makes tools.", prompt_text: "Which tools?", generated_at: now.toISOString() });
    db.rows("visibility_analyses").push({ id: `old${i}`, workspace_id, raw_answer_id: id, run_id: `run${i}`, analysis_version: "old", status: "ok", brands: [], created_at: now.toISOString() });
  }
  const deps = { supabase: fakeSupabase(db) } as Parameters<typeof runReanalysisPass>[2];
  assert.equal((await runReanalysisPass(now, 28, deps)).rewritten, 3);
  assert.equal((await runReanalysisPass(now, 28, deps)).rewritten, 2);
  assert.equal((await runReanalysisPass(now, 28, deps)).examined, 0);
  assert.equal(db.rows("visibility_analyses").filter((r) => r.analysis_version === ANALYSIS_VERSION).length, 5);
});
