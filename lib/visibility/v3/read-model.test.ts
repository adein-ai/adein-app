// Collector routing asks whether the serving vendor is credentialed. Without both vendors present
// every collector engine falls back to the API and these tests stop testing the collector.
process.env.BRIGHT_DATA_API_TOKEN = process.env.BRIGHT_DATA_API_TOKEN || "test-bd-token";
process.env.BRIGHT_DATA_SERP_ZONE = process.env.BRIGHT_DATA_SERP_ZONE || "test-zone";
process.env.OXYLABS_USERNAME = process.env.OXYLABS_USERNAME || "test-user";
process.env.OXYLABS_PASSWORD = process.env.OXYLABS_PASSWORD || "test-pass";

import assert from "node:assert/strict";
import test from "node:test";
import { onDemandQuotaError, parseAddons } from "../../billing/entitlements.ts";
import { PLAN_BRANDED_QUOTA, PLAN_MARKETS, PLAN_ON_DEMAND_RUNS, PLAN_PROMPT_QUOTA } from "../../plan.ts";
import { ANALYSIS_VERSION } from "./constants.ts";
import type { CollectionMethod, EngineId, RawAnswerStatus, RunKind, RunStatus } from "./constants.ts";
import { nextUtcMonthStart } from "./hash.ts";
import { checkPromptCaps, isBrandedPrompt, resolveLanguageCode, resolveMarketCode } from "./prompt-classifier.ts";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isOperatorUser, parseOperatorUserIds } from "./alerts-admin.ts";
import { buildTopicsFromSamples } from "../dashboard-builder.ts";
import { buildTopicFilterOptions } from "../../dashboard-ui.ts";
import {
  ANALYSIS_ID_CHUNK,
  analysisIndeterminate,
  answerTextLoaded,
  buildBrandBattle,
  buildCitationRows,
  buildCitationSummary,
  buildCoverage,
  buildEngineTiles,
  buildV3Extras,
  buildVerbatim,
  collectableEngines,
  countStoredAnswers,
  detectMethodChanges,
  evidenceExcerpt,
  fetchAll,
  isObservedRow,
  isVerdictRow,
  loadAnalysesForRawIds,
  loadAnswerTextForRows,
  mapRowsToSamples,
  missingReasonFor,
  MODEL_NOT_DISCLOSED,
  pickActiveBatch,
  PREVIEW_LABEL,
  previewLabelFor,
  promptRowTextState,
  REASON_COLLECTOR_OPT_OUT,
  splitSeries,
  TEXT_ROWS_CAP,
  VENDOR_DEFAULT_LOCATION,
  type V3ReadRow,
  type V3RunLite,
} from "./read-model.ts";
import type { AnalysisRow, WorkspaceRoster } from "./types.ts";
import { formatScorePercent, missingEnginesCopy, presenceTierCopy, tileReasonCopy, verbatimVerdict } from "./ui-labels.ts";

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
  citations?: V3ReadRow["raw"]["citations"];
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
        analysis_version: ANALYSIS_VERSION,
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
      citations: opts.citations ?? [
        { url: "https://example.com/a", domain: "example.com", title: null, position: 1, verified: true },
      ],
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
    optedOutEngines: [],
    missingReasons: {},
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
  assert.equal(copilot.expectedCount, 5 * Math.floor(14 / 3));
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


// ---- round-1 fixes ------------------------------------------------------------------------------

/**
 * Minimal PostgREST stand-in for the read-side loaders: records the filters and the `.range()`
 * the loader asks for and answers from an in-memory table, honouring the 1000-row page cap the
 * real API enforces. Only the chain the loaders use is implemented.
 */
function stubSupabase(tables: Record<string, Array<Record<string, unknown>>>, log: Array<{ table: string; ids: number; range: [number, number] | null }>) {
  const PAGE_CAP = 1000;
  function query(table: string) {
    const filters: Array<(row: Record<string, unknown>) => boolean> = [];
    let range: [number, number] | null = null;
    let inCount = 0;
    let orderKey: string | null = null;
    let ascending = true;
    const q = {
      select: () => q,
      eq: (c: string, v: unknown) => {
        filters.push((r) => r[c] === v);
        return q;
      },
      in: (c: string, vals: unknown[]) => {
        const set = new Set(vals);
        inCount = vals.length;
        filters.push((r) => set.has(r[c]));
        return q;
      },
      gte: (c: string, v: string) => {
        filters.push((r) => String(r[c]) >= v);
        return q;
      },
      lte: (c: string, v: string) => {
        filters.push((r) => String(r[c]) <= v);
        return q;
      },
      order: (c: string, o?: { ascending?: boolean }) => {
        orderKey = c;
        ascending = o?.ascending !== false;
        return q;
      },
      range: (from: number, to: number) => {
        range = [from, to];
        return q;
      },
      then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
        Promise.resolve()
          .then(() => {
            let rows = (tables[table] ?? []).filter((r) => filters.every((f) => f(r)));
            if (orderKey) {
              const k = orderKey;
              rows = [...rows].sort((a, b) => (String(a[k]) < String(b[k]) ? -1 : 1) * (ascending ? 1 : -1));
            }
            log.push({ table, ids: inCount, range });
            const [from, to] = range ?? [0, PAGE_CAP - 1];
            const page = rows.slice(from, Math.min(to, from + PAGE_CAP - 1) + 1);
            return { data: page, error: null };
          })
          .then(resolve, reject),
    };
    return q;
  }
  return { from: query } as unknown as SupabaseClient;
}

test("L6: analyses are chunked by raw id and every chunk is paged past the 1000-row cap", async () => {
  const rawIds = Array.from({ length: 2600 }, (_, i) => `raw-${String(i).padStart(5, "0")}`);
  const analyses = rawIds.map((id, i) => ({
    id: `an-${String(i).padStart(5, "0")}`,
    workspace_id: "ws",
    raw_answer_id: id,
    run_id: `run-${i % 3}`,
    analysis_version: ANALYSIS_VERSION,
    status: "ok",
    brand_mentioned: i % 2 === 0,
  }));
  // A stale analysis version and another workspace must never resolve.
  analyses.push({ ...analyses[0], id: "an-stale", analysis_version: "old", raw_answer_id: "raw-00000" });
  analyses.push({ ...analyses[1], id: "an-other", workspace_id: "other", raw_answer_id: "raw-00001" });
  const log: Array<{ table: string; ids: number; range: [number, number] | null }> = [];
  const supabase = stubSupabase({ visibility_analyses: analyses }, log);

  const map = await loadAnalysesForRawIds(supabase, "ws", [...rawIds, ...rawIds]);
  assert.equal(map.size, 2600, "every analysis resolves, not just the first 1000");
  assert.equal(map.get("raw-02599")?.brand_mentioned, false);
  assert.equal(map.get("raw-00000")?.id, "an-00000", "current analysis version wins over the stale row");
  assert.equal(map.get("raw-00001")?.workspace_id, "ws");
  assert.equal(log.every((q) => q.ids <= ANALYSIS_ID_CHUNK), true, "never more ids than the chunk size per query");
  assert.equal(log.every((q) => q.range !== null), true, "every chunk query carries a range");
  assert.equal(log.length, Math.ceil(2600 / ANALYSIS_ID_CHUNK), "one page per chunk when a chunk fits a page");
});

test("L6: fetchAll pages in 1000-row steps, stops on a short page and never exceeds its cap", async () => {
  const calls: Array<[number, number]> = [];
  const page = async (from: number, to: number) => {
    calls.push([from, to]);
    const n = Math.min(to, 2499) - from + 1;
    return { data: Array.from({ length: Math.max(0, n) }, (_, i) => from + i), error: null };
  };
  const all = await fetchAll<number>(page);
  assert.equal(all.length, 2500);
  assert.deepEqual(calls, [[0, 999], [1000, 1999], [2000, 2999]]);

  const capped = await fetchAll<number>(page, 1500);
  assert.equal(capped.length, 1500, "the cap bounds the read");
  await assert.rejects(fetchAll(async () => ({ data: null, error: { message: "boom" } })), /visibility read failed/);
});

test("S7: answer_text is fetched only for the newest ok rows, capped, never for the whole window", async () => {
  const raws = Array.from({ length: TEXT_ROWS_CAP + 40 }, (_, i) => ({
    id: `raw-${i}`,
    workspace_id: "ws",
    status: i % 10 === 0 ? "error" : "ok",
    generated_at: new Date(Date.UTC(2026, 8, 1, 0, i)).toISOString(),
    answer_text: `text ${i}`,
  }));
  const log: Array<{ table: string; ids: number; range: [number, number] | null }> = [];
  const supabase = stubSupabase({ visibility_raw_answers: raws }, log);
  const text = await loadAnswerTextForRows(supabase, "ws", raws);
  assert.equal(text.size, TEXT_ROWS_CAP);
  assert.equal(log.length, 1);
  assert.equal(log[0].ids, TEXT_ROWS_CAP);
  const newest = raws.filter((r) => r.status === "ok").sort((a, b) => b.generated_at.localeCompare(a.generated_at));
  assert.equal(text.get(newest[0].id), newest[0].answer_text, "newest ok row has its text");
  assert.equal(text.has(newest[newest.length - 1].id), false, "the oldest ok row is not loaded");
  assert.equal(text.has("raw-0"), false, "error rows are never loaded");
  assert.equal((await loadAnswerTextForRows(supabase, "ws", [])).size, 0, "no query for no rows");
});

test("U3: an unmeasured headline is words, never 0% or Low presence", () => {
  assert.equal(formatScorePercent(null), "not measured yet");
  assert.equal(formatScorePercent(undefined), "not measured yet");
  assert.equal(formatScorePercent(Number.NaN), "not measured yet");
  assert.equal(formatScorePercent(0), "0.00%", "a real zero still prints as a zero, now to two decimals");
  assert.equal(formatScorePercent(42.35), "42.35%");
  assert.deepEqual(presenceTierCopy(null), { label: "Not measured yet", cls: "is-unmeasured" });
  assert.equal(presenceTierCopy(0).label, "Low presence");
  assert.equal(presenceTierCopy(70).label, "Strong presence");
  // The read model side: an empty window keeps every score null.
  const out = extras([]);
  assert.equal(out.sampleCount, 0);
  assert.equal(out.roster.every((t) => t.score === null && t.mentionRate === null), true);
  assert.equal(out.brandBattle, null);
});

test("U5: verbatim brandMentioned is null while the analysis is pending or unusable, and excluded from the verdict", () => {
  const rows = [
    row({ at: "2026-09-14T08:00:00.000Z", answerText: "Pending.", analysis: false }),
    row({ at: "2026-09-14T07:00:00.000Z", answerText: "Parse error.", analysisStatus: "parse_error" }),
    row({ at: "2026-09-14T06:00:00.000Z", answerText: "Indeterminate.", indeterminate: true }),
    row({ at: "2026-09-14T05:00:00.000Z", answerText: "Hit.", mentioned: true, position: 2 }),
    row({ at: "2026-09-14T04:00:00.000Z", answerText: "Miss.", mentioned: false }),
  ];
  const verbatim = buildVerbatim(rows);
  assert.deepEqual(
    verbatim.map((v) => v.brandMentioned),
    [null, null, null, true, false]
  );
  assert.equal(verbatim[0].cardPresence, null);
  assert.equal(verbatim[0].citationPresence, null);
  assert.equal(verbatim[0].brandPosition, null);
  assert.equal(verbatim[3].brandPosition, 2);
  assert.equal(verbatim[3].cardPresence, false, "an analysed row keeps its real false");
  const verdict = verbatimVerdict(verbatim);
  assert.deepEqual(verdict, { counted: 2, mentioned: 1, absent: 1, pending: 3, branded: 0 });
});

test("U6: verbatim carries a stored-answer total across every series and tags branded rows out of the verdict", () => {
  const rows = [
    row({ at: "2026-09-14T08:00:00.000Z", answerText: "Branded hit.", branded: true, mentioned: true, prompt: "is acme good" }),
    row({ at: "2026-09-14T07:00:00.000Z", answerText: "Fallback miss.", method: "api_fallback", mentioned: false }),
    row({ at: "2026-09-14T06:00:00.000Z", answerText: "Collector hit.", mentioned: true }),
    row({ at: "2026-09-14T05:00:00.000Z", answerText: null, status: "ok" }), // text not loaded (outside the text cap)
    row({ status: "error" }),
    row({ status: "no_surface" }),
  ];
  const out = extras(rows);
  assert.equal(out.verbatimTotal, 4, "every ok row counts, loaded text or not; errors and no_surface do not");
  assert.equal(countStoredAnswers(rows), 4);
  assert.equal(out.verbatim.length, 3, "only rows with loaded text are quoted");
  assert.equal(out.verbatim[0].isBranded, true);
  assert.equal(out.verbatim[1].isBranded, false);
  assert.equal(out.verbatim[1].methodLabel, "collected via API", "fallback rows are labelled, not hidden");
  const verdict = verbatimVerdict(out.verbatim);
  assert.deepEqual(verdict, { counted: 2, mentioned: 1, absent: 1, pending: 0, branded: 1 });
  // Headline samples: collector hit + the text-less ok row + the no_surface observation; the branded
  // row goes to Brand Battle and the fallback row is a secondary series. A different number from
  // verbatimTotal, which is why the Mentions page must not print sampleCount as its denominator.
  assert.equal(out.sampleCount, 3);
});

test("U23: Brand Battle sampleCount, rows, score and mention rate all use the same non-indeterminate set", () => {
  const rows = [
    row({ branded: true, mentioned: true, prompt: "is acme good", at: "2026-09-14T08:00:00.000Z" }),
    row({ branded: true, mentioned: false, prompt: "acme vs beta", at: "2026-09-14T07:00:00.000Z" }),
    row({ branded: true, indeterminate: true, prompt: "acme review", at: "2026-09-14T06:00:00.000Z" }),
    row({ branded: true, analysisStatus: "error", prompt: "acme review", at: "2026-09-14T05:00:00.000Z" }),
  ];
  const { brandBattle } = mapRowsToSamples(rows, TOPICS);
  const battle = buildBrandBattle(brandBattle, ["chatgpt"], 28, NOW)!;
  assert.equal(battle.promptCount, 3, "every branded prompt with a stored answer is named");
  assert.equal(battle.sampleCount, 2, "indeterminate rows are not samples");
  assert.equal(battle.rows.length, 2, "and are not listed as verdicts either");
  assert.equal(battle.mentionRate, 0.5);
  assert.equal(typeof battle.score, "number");

  const onlyIndeterminate = buildBrandBattle(mapRowsToSamples([rows[2], rows[3]], TOPICS).brandBattle, ["chatgpt"], 28, NOW)!;
  assert.equal(onlyIndeterminate.promptCount, 1);
  assert.equal(onlyIndeterminate.sampleCount, 0);
  assert.equal(onlyIndeterminate.mentionRate, null);
  assert.equal(onlyIndeterminate.score, null, "no score from nothing");
  assert.deepEqual(onlyIndeterminate.rows, []);
});

test("U4: preview label names the method the rows really used", () => {
  assert.equal(previewLabelFor("api"), PREVIEW_LABEL);
  assert.equal(previewLabelFor(null), PREVIEW_LABEL);
  assert.equal(previewLabelFor("browser_collector"), "preview, consumer interface");
  assert.equal(previewLabelFor("api_fallback"), "preview, collected via API");
  const out = extras([row({ engine: "ai_overview", method: "browser_collector", kind: "on_demand", status: "no_surface" })], {
    roster: roster({ plan: "pro", entitledEngines: ["chatgpt", "gemini", "perplexity", "claude", "ai_overview"], availableAddons: [] }),
  });
  assert.equal(out.roster.find((t) => t.engine === "ai_overview")?.previewLabel, "preview, consumer interface");
});

test("U2: collector opt-out makes collector-only engines missing with a reason and drops them from the denominator", () => {
  const optedOut = roster({
    plan: "pro",
    collectorOptOut: true,
    entitledEngines: ["chatgpt", "gemini", "perplexity", "claude", "ai_overview", "ai_mode", "copilot"],
    availableAddons: [],
  });
  assert.equal(missingReasonFor("ai_overview", optedOut), REASON_COLLECTOR_OPT_OUT);
  assert.equal(missingReasonFor("chatgpt", optedOut), null, "API engines still collect through the API");
  assert.equal(missingReasonFor("ai_overview", roster()), null, "no reason when the collector is on");
  assert.equal(
    missingReasonFor("gemini", { collectorOptOut: false, missingReasons: { gemini: "dataset_missing" } }),
    "dataset_missing",
    "an explicit roster reason is passed through"
  );
  assert.deepEqual(collectableEngines(optedOut), ["chatgpt", "gemini", "perplexity", "claude"]);

  // The roster as loadWorkspaceRoster now builds it: opted-out engines are OUT of entitledEngines
  // and IN missingReasons. They must still render as a missing tile with the reason.
  const rosterShape = roster({
    plan: "pro",
    collectorOptOut: true,
    entitledEngines: ["chatgpt", "gemini", "perplexity", "claude"],
    availableAddons: [],
    missingReasons: { ai_overview: "collector_opt_out", ai_mode: "collector_opt_out", copilot: "collector_opt_out" },
  });
  const shaped = extras([row({ engine: "chatgpt", method: "api" })], { roster: rosterShape, prompts: { unbranded: 5, branded: 0 } });
  const aiMode = shaped.roster.find((t) => t.engine === "ai_mode")!;
  assert.equal(aiMode.status, "missing");
  assert.equal(aiMode.reason, REASON_COLLECTOR_OPT_OUT);
  assert.equal(aiMode.expectedCount, 0);
  assert.equal(shaped.coverage.expected, 5 * 4 * 9);

  const out = extras([row({ engine: "chatgpt", method: "api" })], { roster: optedOut, prompts: { unbranded: 5, branded: 0 } });
  const tile = out.roster.find((t) => t.engine === "ai_overview")!;
  assert.equal(tile.status, "missing");
  assert.equal(tile.reason, REASON_COLLECTOR_OPT_OUT);
  assert.equal(tile.expectedCount, 0, "nothing is expected from an engine that cannot be collected");
  assert.equal(tile.score, null);
  assert.match(tileReasonCopy(tile.reason) ?? "", /opted out of the browser collector/);
  assert.equal(tileReasonCopy(null), null);
  // Pro: cadence 3, window 28 -> 9 runs; 5 prompts x 4 collectable engines x 9
  assert.equal(out.coverage.expected, 5 * 4 * 9);
  assert.equal(out.roster.find((t) => t.engine === "chatgpt")?.reason, null);
  assert.equal(missingEnginesCopy(out.roster)?.includes("Google AI Overviews"), false, "a reasoned gap is not a coverage gap");
  assert.match(missingEnginesCopy(out.roster) ?? "", /Gemini/, "a real gap still is");
});

test("S2: the fleet-alert scope is an operator allowlist, never a workspace role", () => {
  const allow = parseOperatorUserIds(" u-1, u-2 ,,u-3 ");
  assert.deepEqual([...allow].sort(), ["u-1", "u-2", "u-3"]);
  assert.equal(parseOperatorUserIds(undefined).size, 0);
  assert.equal(parseOperatorUserIds("").size, 0);
  assert.equal(isOperatorUser("u-2", allow), true);
  assert.equal(isOperatorUser("owner-of-a-workspace", allow), false);
  assert.equal(isOperatorUser("", allow), false);
  assert.equal(isOperatorUser(undefined, allow), false);
  assert.equal(isOperatorUser("u-1", new Set()), false, "an empty allowlist admits nobody");
});

test("answerTextLoaded distinguishes text not fetched from an empty excerpt (prompt drawer, rows past TEXT_ROWS_CAP)", () => {
  const loaded = row({ answerText: "Try Alpha sunscreen first, then Beta for a matte finish." });
  const notLoaded = row({ answerText: null });
  assert.equal(answerTextLoaded(loaded), true);
  assert.equal(answerTextLoaded(notLoaded), false);
  assert.equal(evidenceExcerpt(notLoaded), "", "no text means no excerpt, never a fabricated one");
  assert.ok(evidenceExcerpt(loaded).includes("Alpha sunscreen"), "loaded text yields a verbatim excerpt");
});

test("R3-U1: a no_surface row is not 'text not loaded', it is a stated absence", () => {
  const noSurface = row({ status: "no_surface", answerText: null });
  assert.deepEqual(promptRowTextState(noSurface), { textLoaded: true, noSurface: true });
  const okNotFetched = row({ answerText: null });
  assert.deepEqual(promptRowTextState(okNotFetched), { textLoaded: false, noSurface: false });
  const okFetched = row({ answerText: "Try Alpha." });
  assert.deepEqual(promptRowTextState(okFetched), { textLoaded: true, noSurface: false });
});

test("R3-U2: indeterminate analyses are observed for coverage but never carry a prompt-table verdict", () => {
  const parseError = row({ analysisStatus: "parse_error" });
  const flagged = row({ indeterminate: true });
  const usable = row({ mentioned: true });
  const noSurface = row({ status: "no_surface" });
  const errored = row({ status: "error" });
  assert.equal(analysisIndeterminate(parseError.analysis), true);
  assert.equal(analysisIndeterminate(flagged.analysis), true);
  assert.equal(analysisIndeterminate(usable.analysis), false);
  assert.equal(isVerdictRow(parseError), false, "parse_error is not 'Not mentioned'");
  assert.equal(isVerdictRow(flagged), false);
  assert.equal(isVerdictRow(usable), true);
  assert.equal(isVerdictRow(noSurface), true, "no surface is a real absence with a verdict");
  assert.equal(isVerdictRow(errored), false);
  // Same set the hero scores: no verdict row is ever an indeterminate sample.
  const samples = mapRowsToSamples([parseError, flagged, usable, noSurface], TOPICS).samples;
  const verdictCount = [parseError, flagged, usable, noSurface].filter(isVerdictRow).length;
  assert.equal(samples.filter((s) => !s.indeterminate).length, verdictCount);
});

test("R4-U1: citations count every observed answer, not just the ones with a usable verdict", () => {
  const cite = (domain: string, path: string) => [
    { url: `https://${domain}${path}`, domain, title: null, position: 1, verified: true },
  ];
  // Four answers that parsed cleanly and two whose analysis came back parse_error. The
  // parse_error answers still cited real domains, one of them the only source for reviews.io.
  const verdicts = [0, 1, 2, 3].map(() => row({ citations: cite("example.com", "/a") }));
  const parseErrors = [0, 1].map(() =>
    row({ analysisStatus: "parse_error", citations: cite("reviews.io", "/best-sunscreen") })
  );
  const rows = [...verdicts, ...parseErrors];
  const primaryIds = new Set(splitSeries(rows.filter(isObservedRow)).primary.map((r) => r.raw.id));

  const observedCitations = buildCitationRows({ rows, primaryIds });
  const total = observedCitations.reduce((sum, c) => sum + c.count, 0);
  assert.equal(total, 6, "every observed answer's citations are counted");
  assert.deepEqual(
    observedCitations.map((c) => c.domain).sort(),
    ["example.com", "reviews.io"],
    "a domain cited only by a parse_error answer is still a cited source"
  );

  // The round 3 narrowing: verdict rows only. Kept here as the regression it was.
  const verdictOnlyIds = new Set(rows.filter(isVerdictRow).map((r) => r.raw.id));
  const verdictOnly = buildCitationRows({ rows, primaryIds: verdictOnlyIds });
  assert.equal(verdictOnly.reduce((sum, c) => sum + c.count, 0), 4, "the narrowed set drops 2");
  assert.equal(verdictOnly.some((c) => c.domain === "reviews.io"), false, "and loses the domain whole");

  // Branded rows still belong to Brand Battle, and an errored answer is not an observation.
  const branded = row({ branded: true, citations: cite("brand.example", "/x") });
  const errored = row({ status: "error", answerText: null, citations: cite("gone.example", "/x") });
  const withExtras = [...rows, branded, errored];
  const extraIds = new Set(withExtras.map((r) => r.raw.id));
  const domains = buildCitationRows({ rows: withExtras, primaryIds: extraIds }).map((c) => c.domain);
  assert.equal(domains.includes("brand.example"), false, "branded prompts feed Brand Battle only");
  assert.equal(domains.includes("gone.example"), false, "an errored row is not an observation");

  // Owned-domain flag and the platform chip both still come from the row, not from the analysis.
  const owned = buildCitationRows({
    rows: parseErrors,
    primaryIds: new Set(parseErrors.map((r) => r.raw.id)),
    brandWebsiteUrl: "https://reviews.io",
    chipFor: () => "GPT",
  });
  assert.equal(owned[0].owned, true);
  assert.deepEqual(owned[0].platforms, ["GPT"]);
});

test("R4-U3: a topic with no scoreable answer is null, never a zero that 'needs attention'", () => {
  const at = "2026-09-14T08:00:00.000Z";
  const sample = (topic: string, indeterminate: boolean, mentioned = false) => ({
    platform: "chatgpt",
    topic,
    prompt: `${topic} prompt ${indeterminate ? "i" : "d"}${mentioned ? "m" : ""}`,
    brandMentioned: mentioned,
    position: mentioned ? 1 : null,
    indeterminate,
    sampledAt: at,
    citedUrls: [],
    competitorNames: [],
    collectionMethod: "browser_collector" as const,
    sourceId: `s-${topic}-${indeterminate}-${mentioned}`,
    sentiment: null,
  });
  const topics = buildTopicsFromSamples(
    [
      // Every answer in this topic is still pending or unusable.
      sample("Pending", true),
      sample("Pending", true),
      // This one has a real, genuinely low verdict.
      sample("Measured", false),
      sample("Measured", false, false),
    ],
    7,
    ["chatgpt"],
    NOW
  );

  const pending = topics.find((t) => t.name === "Pending");
  assert.ok(pending, "the topic is still listed, it just has no number");
  assert.equal(pending.score, null, "null stays null all the way to the card");
  assert.equal(pending.needsAttention, false, "nothing has been measured, so nothing needs attention");

  const measured = topics.find((t) => t.name === "Measured");
  assert.ok(measured);
  assert.equal(typeof measured.score, "number");
  assert.equal(measured.needsAttention, true, "a real zero-mention topic still needs attention");

  // Unscored topics sort last instead of tying with a genuine zero.
  assert.deepEqual(topics.map((t) => t.name), ["Measured", "Pending"]);

  // The detectors read needsAttention: a pending topic must not become a recommendation.
  assert.equal(
    topics.filter((t) => t.score !== null && t.needsAttention).map((t) => t.name).includes("Pending"),
    false
  );

  // The topic picker prints the bare name rather than "Pending · 0%".
  const options = buildTopicFilterOptions(topics);
  assert.equal(options.find((o) => o.label.startsWith("Pending"))?.label, "Pending");
  assert.match(options.find((o) => o.value === measured.id)?.label ?? "", /Measured · \d+%/);
});

// Counts must describe configured prompts and all sources, not only rows visible in capped lists.
test("configured prompt usage includes branded and unanswered prompts", () => {
  assert.equal(extras([], {prompts:{unbranded:6,branded:1}}).configuredPromptCount,7);
});

test("citation totals survive the eight-source display cap", () => {
  const r=row({mentioned:true});
  r.raw.citations=Array.from({length:12},(_,i)=>({url:`https://source${i}.example/page`,domain:`source${i}.example`,title:null}));
  const out=buildCitationSummary({rows:[r],primaryIds:new Set([r.raw.id])});
  assert.equal(out.rows.length,8);
  assert.equal(out.sourceCount,12);
  assert.equal(out.totalCount,12);
  assert.equal(out.ownedCount, 0);
});

test("citation summary counts owned occurrences, not only owned sources", () => {
  const r = row({ mentioned: true });
  r.raw.citations = [
    { url: "https://acme.example/a", domain: "acme.example", title: null },
    { url: "https://acme.example/a", domain: "acme.example", title: null },
    { url: "https://other.example/b", domain: "other.example", title: null },
  ];
  const out = buildCitationSummary({
    rows: [r],
    primaryIds: new Set([r.raw.id]),
    brandWebsiteUrl: "https://acme.example",
  });
  assert.equal(out.ownedCount, 2);
  assert.equal(out.totalCount, 3);
  assert.equal(out.ownedSourceCount, 1);
});
