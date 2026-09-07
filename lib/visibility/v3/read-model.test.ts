import assert from "node:assert/strict";
import test from "node:test";
import { onDemandQuotaError, parseAddons } from "../../billing/entitlements.ts";
import { PLAN_BRANDED_QUOTA, PLAN_MARKETS, PLAN_ON_DEMAND_RUNS, PLAN_PROMPT_QUOTA } from "../../plan.ts";
import type { CollectionMethod, EngineId, RawAnswerStatus, RunKind, RunStatus } from "./constants.ts";
import { nextUtcMonthStart } from "./hash.ts";
import { checkPromptCaps, isBrandedPrompt, resolveLanguageCode, resolveMarketCode } from "./prompt-classifier.ts";
import {
  buildCoverage,
  buildEngineTiles,
  buildV3Extras,
  buildVerbatim,
  detectMethodChanges,
  mapRowsToSamples,
  MODEL_NOT_DISCLOSED,
  pickActiveBatch,
  PREVIEW_LABEL,
  splitSeries,
  VENDOR_DEFAULT_LOCATION,
  type V3ReadRow,
  type V3RunLite,
} from "./read-model.ts";
import type { AnalysisRow, WorkspaceRoster } from "./types.ts";

const NOW = new Date("2026-09-15T12:00:00.000Z");
let seq = 0;

interface RowOpts {
  engine?: EngineId;
  method?: CollectionMethod;
  status?: RawAnswerStatus;
  kind?: RunKind;
  runStatus?: RunStatus;
  branded?: boolean;
  mentioned?: boolean;
  position?: number | null;
  indeterminate?: boolean;
  analysis?: boolean;
  analysisStatus?: AnalysisRow["status"];
  at?: string;
  prompt?: string;
  model?: string | null;
  answerText?: string | null;
  vendorJobId?: string | null;
  batchId?: string;
  runCreatedAt?: string;
  market?: string;
}

function row(opts: RowOpts = {}): V3ReadRow {
  seq += 1;
  const engine = opts.engine ?? "chatgpt";
  const method = opts.method ?? "browser_collector";
  const status = opts.status ?? "ok";
  const at = opts.at ?? "2026-09-14T08:00:00.000Z";
  const prompt = opts.prompt ?? "best sunscreen for oily skin";
  const withAnalysis = opts.analysis ?? status !== "error";
  const mentioned = opts.mentioned ?? false;
  const run: V3RunLite = {
    id: `run-${seq}`,
    batch_id: opts.batchId ?? `batch-${seq}`,
    kind: opts.kind ?? "scheduled",
    status: opts.runStatus ?? "completed",
    engine,
    collection_method: method,
    vendor_job_id: opts.vendorJobId ?? null,
    market: opts.market ?? "IN",
    created_at: opts.runCreatedAt ?? at,
    expected_count: 1,
    delivered_count: status === "error" ? 0 : 1,
    ok_count: status === "ok" ? 1 : 0,
  };
  const analysis: AnalysisRow | null = withAnalysis
    ? {
        id: `an-${seq}`,
        workspace_id: "ws",
        raw_answer_id: `raw-${seq}`,
        run_id: run.id,
        analysis_version: "analysis-v3-2026-09-07",
        status: opts.analysisStatus ?? "ok",
        brand_mentioned: mentioned,
        brand_position: mentioned ? opts.position ?? 1 : null,
        brand_sentiment: mentioned ? "positive" : null,
        prose_mention: mentioned,
        card_presence: false,
        citation_presence: false,
        citation_verified: false,
        indeterminate: opts.indeterminate ?? false,
        answer_type: status === "no_surface" ? "no_surface" : "list",
        brands: [],
        competitor_names: ["Beta"],
        mention_spans: [],
        deterministic_hits: {},
        model: "claude-haiku-4-5",
        input_tokens: 10,
        output_tokens: 10,
        cost_usd: 0,
        error: null,
        created_at: at,
      }
    : null;
  return {
    run,
    analysis,
    raw: {
      id: `raw-${seq}`,
      workspace_id: "ws",
      run_id: run.id,
      prompt_id: `p-${prompt}`,
      prompt_text: prompt,
      prompt_hash: `h-${prompt}`,
      is_branded: opts.branded ?? false,
      request_hash: "req",
      engine,
      model: opts.model === undefined ? (method === "browser_collector" ? null : "gpt-5.4-mini") : opts.model,
      collection_method: method,
      vendor: null,
      vendor_job_id: opts.vendorJobId ?? null,
      market: opts.market ?? "IN",
      language: "en",
      status,
      search_used: null,
      search_mode: "none",
      citations: [{ url: "https://example.com/a", domain: "example.com", title: null, position: 1, verified: true }],
      answer_text: opts.answerText === undefined ? (status === "ok" ? "Full verbatim answer text from the engine." : null) : opts.answerText,
      input_tokens: null,
      output_tokens: null,
      cached_input_tokens: null,
      search_units: null,
      cost_usd: 0,
      latency_ms: null,
      error: status === "error" ? "boom" : null,
      generation_version: "gen-v3-2026-09-07",
      generated_at: at,
      created_at: at,
    },
  };
}

function roster(overrides: Partial<WorkspaceRoster> = {}): WorkspaceRoster {
  return {
    workspaceId: "ws",
    plan: "standard",
    market: "IN",
    markets: ["IN"],
    language: "en",
    collectorOptOut: false,
    entitledEngines: ["chatgpt", "gemini", "perplexity"],
    disabledEngines: [],
    availableAddons: ["claude"],
    unconfiguredEngines: [],
    ...overrides,
  };
}

const TOPICS = new Map<string, string>([["p-best sunscreen for oily skin", "Sunscreen"]]);

function extras(rows: V3ReadRow[], overrides: Partial<Parameters<typeof buildV3Extras>[0]> = {}) {
  const r = overrides.roster ?? roster();
  const mapped = mapRowsToSamples(rows, TOPICS);
  return buildV3Extras({
    workspaceId: "ws",
    roster: r,
    plan: r.plan,
    windowDays: 28,
    rows,
    runs: rows.map((x) => x.run),
    samples: mapped.samples,
    brandBattle: mapped.brandBattle,
    series: mapped.series,
    prompts: { unbranded: 10, branded: 2 },
    activeBatch: null,
    onDemand: { used: 1, limit: 4 },
    now: NOW,
    ...overrides,
  });
}

// ---- counting rules ----------------------------------------------------------------------------

test("no_surface rows are observed with mentioned=false but never enter position averages", () => {
  const rows = [
    row({ mentioned: true, position: 2 }),
    row({ status: "no_surface", engine: "ai_overview", analysis: false }),
    row({ status: "no_surface", engine: "ai_overview", analysis: true }),
  ];
  const { samples } = mapRowsToSamples(rows, TOPICS);
  assert.equal(samples.length, 3);
  const noSurface = samples.filter((s) => s.platform === "ai_overview");
  assert.equal(noSurface.length, 2);
  for (const s of noSurface) {
    assert.equal(s.brandMentioned, false);
    assert.equal(s.indeterminate, false);
    assert.equal(s.position, null);
  }
  const positions = samples.map((s) => s.position).filter((p): p is number => p !== null);
  assert.deepEqual(positions, [2]);
  assert.equal(samples[0].topic, "Sunscreen");
});

test("error rows and ok rows without an analysis are not samples", () => {
  const rows = [row({ status: "error" }), row({ status: "ok", analysis: false }), row({ mentioned: true })];
  const { samples } = mapRowsToSamples(rows, TOPICS);
  assert.equal(samples.length, 1);
  assert.equal(samples[0].brandMentioned, true);
});

test("null never becomes zero: no samples means score null and mention rate null", () => {
  const out = extras([row({ status: "error" })]);
  const tile = out.roster.find((t) => t.engine === "chatgpt")!;
  assert.equal(tile.score, null);
  assert.equal(tile.mentionRate, null);
  assert.equal(tile.sampleCount, 0);
  assert.equal(out.sampleCount, 0);
  assert.equal(out.brandBattle, null);
});

test("branded rows go to brand battle and never into discovery samples", () => {
  const rows = [row({ branded: true, mentioned: true, prompt: "is acme good" }), row({ mentioned: false })];
  const { samples, brandBattle } = mapRowsToSamples(rows, TOPICS);
  assert.equal(samples.length, 1);
  assert.equal(samples[0].prompt, "best sunscreen for oily skin");
  assert.equal(brandBattle.length, 1);
  assert.equal(brandBattle[0].prompt, "is acme good");
  const out = extras(rows);
  assert.equal(out.brandBattle?.promptCount, 1);
  assert.equal(out.brandBattle?.mentionRate, 1);
  const tile = out.roster.find((t) => t.engine === "chatgpt")!;
  assert.equal(tile.sampleCount, 1);
});

// ---- series isolation --------------------------------------------------------------------------

test("splitSeries keeps fallback rows out of the collector series and scores fallback-only engines from fallback", () => {
  const rows = [
    row({ method: "browser_collector", at: "2026-09-10T08:00:00.000Z" }),
    row({ method: "api_fallback", at: "2026-09-11T08:00:00.000Z" }),
    row({ engine: "gemini", method: "api_fallback", at: "2026-09-11T08:00:00.000Z" }),
    row({ engine: "perplexity", method: "api", at: "2026-09-11T08:00:00.000Z" }),
  ];
  const split = splitSeries(rows);
  assert.equal(split.byEngine.get("chatgpt")?.primaryMethod, "browser_collector");
  assert.equal(split.byEngine.get("chatgpt")?.primary.length, 1);
  assert.equal(split.byEngine.get("gemini")?.primaryMethod, "api_fallback");
  assert.equal(split.byEngine.get("perplexity")?.primaryMethod, "api");
  assert.equal(split.primary.length, 3);
  assert.equal(split.secondary.length, 1);
  assert.equal(split.secondary[0].raw.collection_method, "api_fallback");

  const out = extras(rows);
  const chatgpt = out.roster.find((t) => t.engine === "chatgpt")!;
  assert.equal(chatgpt.method, "browser_collector");
  assert.equal(chatgpt.sampleCount, 1);
  assert.match(chatgpt.note ?? "", /separate series/);
  const gemini = out.roster.find((t) => t.engine === "gemini")!;
  assert.equal(gemini.method, "api_fallback");
  assert.equal(gemini.methodLabel, "collected via API, IN");
  assert.equal(gemini.sampleCount, 1);
});

test("detectMethodChanges marks a switch between consecutive observed days per engine", () => {
  const rows = [
    row({ method: "browser_collector", at: "2026-09-10T08:00:00.000Z" }),
    row({ method: "api_fallback", at: "2026-09-11T08:00:00.000Z" }),
    row({ method: "browser_collector", at: "2026-09-12T08:00:00.000Z" }),
    row({ engine: "perplexity", method: "api", at: "2026-09-10T08:00:00.000Z" }),
    row({ engine: "perplexity", method: "api", at: "2026-09-12T08:00:00.000Z" }),
  ];
  const changes = detectMethodChanges(rows);
  assert.deepEqual(changes, [
    { date: "2026-09-11", engine: "chatgpt", from: "browser_collector", to: "api_fallback" },
    { date: "2026-09-12", engine: "chatgpt", from: "api_fallback", to: "browser_collector" },
  ]);
});

// ---- coverage ----------------------------------------------------------------------------------

test("coverage denominator = prompts x entitled engines x runs in window, and drops when an engine goes missing", () => {
  const rows = [
    row({ engine: "chatgpt", prompt: "a", at: "2026-09-10T08:00:00.000Z" }),
    row({ engine: "chatgpt", prompt: "b", at: "2026-09-10T08:00:00.000Z" }),
    row({ engine: "gemini", prompt: "a", at: "2026-09-10T08:00:00.000Z" }),
    row({ engine: "gemini", prompt: "a", method: "api_fallback", at: "2026-09-10T09:00:00.000Z" }), // same day dup
    row({ engine: "gemini", prompt: "b", status: "error", at: "2026-09-10T08:00:00.000Z" }),
    row({ engine: "chatgpt", prompt: "branded", branded: true, at: "2026-09-10T08:00:00.000Z" }),
  ];
  // Standard: cadence 7, window 28 -> 4 runs; 2 unbranded prompts x 3 engines x 4 = 24
  const coverage = buildCoverage({
    rows,
    entitledEngines: ["chatgpt", "gemini", "perplexity"],
    prompts: { unbranded: 2, branded: 1 },
    plan: "standard",
    windowDays: 28,
  });
  assert.equal(coverage.expected, 24);
  assert.equal(coverage.observed, 3);
  assert.equal(coverage.ratio, 3 / 24);

  const short = buildCoverage({ rows, entitledEngines: ["chatgpt"], prompts: { unbranded: 2, branded: 0 }, plan: "standard", windowDays: 3 });
  assert.equal(short.expected, 2, "minimum one run in a short window");
  assert.equal(short.observed, 2);
});

test("coverage ratio is null when nothing is expected", () => {
  const coverage = buildCoverage({ rows: [], entitledEngines: [], prompts: { unbranded: 0, branded: 0 }, plan: "pro", windowDays: 14 });
  assert.equal(coverage.expected, 0);
  assert.equal(coverage.ratio, null);
});

// ---- tiles -------------------------------------------------------------------------------------

test("tile status matrix covers every enum value", () => {
  const r = roster({
    plan: "pro",
    entitledEngines: ["chatgpt", "gemini", "perplexity", "claude", "ai_overview"],
    disabledEngines: ["copilot"],
    availableAddons: ["ai_mode"],
    unconfiguredEngines: ["claude"],
  });
  const rows = [
    row({ engine: "chatgpt", mentioned: true }),
    row({ engine: "ai_overview", status: "no_surface" }),
  ];
  const runs: V3RunLite[] = [
    ...rows.map((x) => x.run),
    { ...row({ engine: "gemini" }).run, status: "submitted", vendor_job_id: "s_123" },
    { ...row({ engine: "perplexity" }).run, status: "queued", vendor_job_id: null },
  ];
  const mapped = mapRowsToSamples(rows, TOPICS);
  const tiles = buildEngineTiles({
    roster: r,
    rows,
    series: mapped.series,
    samples: mapped.samples,
    runs,
    prompts: { unbranded: 5, branded: 0 },
    windowDays: 14,
    now: NOW,
  });
  const status = Object.fromEntries(tiles.map((t) => [t.engine, t.status]));
  assert.deepEqual(status, {
    chatgpt: "active",
    gemini: "pending",
    perplexity: "queued",
    claude: "not_configured",
    ai_overview: "no_surface",
    ai_mode: "addon",
    copilot: "coming_soon",
  });
  const chatgpt = tiles.find((t) => t.engine === "chatgpt")!;
  assert.equal(chatgpt.modelLabel, MODEL_NOT_DISCLOSED);
  assert.equal(chatgpt.methodLabel, "consumer interface, IN");
  assert.equal(chatgpt.expectedCount, 5 * Math.floor(14 / 3));
  assert.equal(chatgpt.mentionRate, 1);
  assert.equal(typeof chatgpt.score, "number");
  const copilot = tiles.find((t) => t.engine === "copilot")!;
  assert.equal(copilot.locationLabel, VENDOR_DEFAULT_LOCATION);
  assert.equal(copilot.expectedCount, 0);
});

test("missing tile when entitled and configured but nothing observed and nothing queued", () => {
  const out = extras([row({ engine: "chatgpt" })]);
  assert.equal(out.roster.find((t) => t.engine === "gemini")?.status, "missing");
  assert.equal(out.roster.find((t) => t.engine === "gemini")?.method, null);
});

test("previewLabel only when every observation for the engine came from onboarding or on-demand runs", () => {
  const rows = [
    row({ engine: "chatgpt", method: "api", kind: "onboarding" }),
    row({ engine: "gemini", method: "api", kind: "on_demand" }),
    row({ engine: "gemini", method: "browser_collector", kind: "scheduled" }),
  ];
  const out = extras(rows);
  assert.equal(out.roster.find((t) => t.engine === "chatgpt")?.previewLabel, PREVIEW_LABEL);
  assert.equal(out.roster.find((t) => t.engine === "gemini")?.previewLabel, null);
  assert.equal(out.previewNotice, null, "a scheduled row exists");
  assert.equal(out.roster.find((t) => t.engine === "chatgpt")?.modelLabel, "gpt-5.4-mini");

  const previewOnly = extras([rows[0]]);
  assert.match(previewOnly.previewNotice ?? "", /Preview results/);
  const nothing = extras([]);
  assert.match(nothing.previewNotice ?? "", /queued/);
});

// ---- verbatim, on-demand, batch ----------------------------------------------------------------

test("verbatim carries the answer text itself, newest first, capped at 20, and skips empty answers", () => {
  const rows = [
    row({ at: "2026-09-13T08:00:00.000Z", answerText: "Older answer." }),
    row({ at: "2026-09-14T08:00:00.000Z", answerText: "Newest answer.", mentioned: true }),
    row({ at: "2026-09-14T09:00:00.000Z", answerText: "   " }),
    row({ status: "no_surface" }),
  ];
  const verbatim = buildVerbatim(rows);
  assert.equal(verbatim.length, 2);
  assert.equal(verbatim[0].answerText, "Newest answer.");
  assert.equal(verbatim[0].brandMentioned, true);
  assert.equal(verbatim[0].methodLabel, "consumer interface");
  assert.equal(verbatim[0].citations[0].domain, "example.com");
  const many = Array.from({ length: 25 }, (_, i) => row({ at: `2026-09-${String(1 + (i % 9)).padStart(2, "0")}T0${i % 10}:00:00.000Z` }));
  assert.equal(buildVerbatim(many).length, 20);
});

test("on-demand quota resets on the first of the next UTC month", () => {
  const out = extras([]);
  assert.deepEqual(out.onDemand, { used: 1, limit: 4, resetsOn: "2026-10-01" });
  assert.equal(nextUtcMonthStart(new Date("2026-12-31T23:59:59.000Z")), "2027-01-01");
  assert.equal(out.cadenceCopy, "monitored daily, every prompt refreshed weekly");
  assert.equal(out.pipeline, "v3");
});

test("pickActiveBatch returns the newest batch inside 24 h with an open run", () => {
  const runs: V3RunLite[] = [
    { ...row({ batchId: "old", runCreatedAt: "2026-09-13T00:00:00.000Z" }).run, status: "running" },
    { ...row({ batchId: "b1", runCreatedAt: "2026-09-15T01:00:00.000Z" }).run, status: "completed" },
    { ...row({ batchId: "b2", runCreatedAt: "2026-09-15T02:00:00.000Z", engine: "gemini" }).run, status: "submitted" },
    { ...row({ batchId: "b2", runCreatedAt: "2026-09-15T02:00:00.000Z", engine: "chatgpt" }).run, status: "completed" },
  ];
  const batch = pickActiveBatch(runs, NOW);
  assert.equal(batch?.batchId, "b2");
  assert.equal(batch?.runs.length, 2);
  assert.equal(batch?.settled, false);
  assert.equal(pickActiveBatch([runs[1]], NOW), null, "settled batches are not active");
});

// ---- entitlements + plan maps ------------------------------------------------------------------

test("entitlement add-ons parse from jsonb and the on-demand quota error names the reset date", () => {
  assert.deepEqual(parseAddons(["claude", " Claude ", 3, "", "ai_mode"]), ["claude", "ai_mode"]);
  assert.deepEqual(parseAddons("claude"), []);
  assert.deepEqual(parseAddons(null), []);
  const err = onDemandQuotaError(4, 4, { accessState: "active", graceEndsAt: null }, new Date("2026-09-15T00:00:00.000Z"));
  assert.equal(err.error, "quota_exhausted");
  assert.match(err.message, /2026-10-01/);
  assert.match(err.message, /all 4 Run Now/);
});

test("plan maps derive from V3_PLAN_LIMITS", () => {
  assert.deepEqual(PLAN_PROMPT_QUOTA, { standard: 30, pro: 80 });
  assert.deepEqual(PLAN_BRANDED_QUOTA, { standard: 6, pro: 12 });
  assert.deepEqual(PLAN_ON_DEMAND_RUNS, { standard: 4, pro: 8 });
  assert.deepEqual(PLAN_MARKETS, { standard: 1, pro: 5 });
});

// ---- onboarding classification -----------------------------------------------------------------

test("isBrandedPrompt: brand or alias word match, or a comparison naming a competitor", () => {
  const ctx = { brandName: "Acme Sun", aliases: ["AcmeSun"], competitorNames: ["Beta Labs"] };
  assert.equal(isBrandedPrompt("Is Acme Sun good for oily skin?", ctx), true);
  assert.equal(isBrandedPrompt("acmesun review", ctx), true);
  assert.equal(isBrandedPrompt("Beta Labs vs Gamma", ctx), true);
  assert.equal(isBrandedPrompt("Gamma compared to Beta Labs", ctx), true);
  assert.equal(isBrandedPrompt("best sunscreen for oily skin", ctx), false);
  assert.equal(isBrandedPrompt("Beta Labs sunscreen ingredients", ctx), false, "competitor without comparison stays discovery");
  assert.equal(isBrandedPrompt("Gamma vs Delta", ctx), false, "unknown names stay discovery");
  assert.equal(isBrandedPrompt("Acmesunshine holidays", ctx), false, "no partial-word match");
  const caps = checkPromptCaps({ prompts: ["Acme Sun review", "x", "y"], isBranded: (p) => p.includes("Acme"), brandedLimit: 0, totalLimit: 2 });
  assert.deepEqual(caps, { branded: 1, unbranded: 2, overBranded: true, overTotal: true });
});

test("market and language codes resolve with safe defaults", () => {
  assert.equal(resolveMarketCode("in"), "IN");
  assert.equal(resolveMarketCode("India"), "IN");
  assert.equal(resolveMarketCode("Global"), "US");
  assert.equal(resolveMarketCode("Atlantis"), "US");
  assert.equal(resolveMarketCode(undefined), "US");
  assert.equal(resolveLanguageCode("EN"), "en");
  assert.equal(resolveLanguageCode("english"), "en");
});
