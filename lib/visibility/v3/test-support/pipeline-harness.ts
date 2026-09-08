// Collector routing now asks whether the serving vendor is credentialed, so the harness needs a
// credentialed environment or every collector engine falls back to the API and the lifecycle
// tests stop exercising the collector at all.
process.env.BRIGHT_DATA_API_TOKEN = process.env.BRIGHT_DATA_API_TOKEN || "test-bd-token";
process.env.BRIGHT_DATA_SERP_ZONE = process.env.BRIGHT_DATA_SERP_ZONE || "test-zone";
process.env.OXYLABS_USERNAME = process.env.OXYLABS_USERNAME || "test-user";
process.env.OXYLABS_PASSWORD = process.env.OXYLABS_PASSWORD || "test-pass";

import { fakePaidJournal } from "./paid-journal";
// Fake PipelineDeps for the operations tests (canary, shadow, alerts). Nothing here touches the
// network or Supabase: every stage function is an in-memory stub and the store is FakeDb.
import { randomUUID } from "node:crypto";
import type { PipelineDeps } from "../deps";
import type { AnalysisResult, EngineAnswer, SpendEvent } from "../types";
import { FakeDb, fakeSupabase } from "./fake-supabase";

export function okAnswer(text: string, generatedAt: Date, extra: Partial<EngineAnswer> = {}): EngineAnswer {
  return {
    status: "ok",
    model: "test-model",
    searchUsed: true,
    searchMode: "model_chosen",
    searchQueries: [],
    citations: [],
    sourcesConsulted: [],
    shopping: [],
    ads: [],
    answerText: text,
    answerMarkdown: null,
    answerSectionHtml: null,
    pageBuildId: null,
    inputTokens: 10,
    outputTokens: 20,
    cachedInputTokens: 0,
    searchUnits: 1,
    costUsd: 0.001,
    latencyMs: 5,
    error: null,
    vendorJobId: null,
    generatedAt: generatedAt.toISOString(),
    ...extra,
  };
}

export function okAnalysis(): AnalysisResult {
  return {
    status: "ok",
    brandMentioned: false,
    brandPosition: null,
    brandSentiment: null,
    proseMention: false,
    cardPresence: false,
    citationPresence: false,
    citationVerified: false,
    indeterminate: false,
    answerType: "list",
    brands: [],
    competitorNames: [],
    mentionSpans: [],
    deterministicHits: {},
    model: "analysis-model",
    inputTokens: 5,
    outputTokens: 5,
    costUsd: 0.0001,
    error: null,
  };
}

/** "Brands: A, B, C" in an answer becomes the extracted brand list; anything else extracts nothing. */
export function brandsFromText(text: string): string[] {
  const m = text.match(/Brands:\s*(.+)$/m);
  if (!m) return [];
  return m[1].split(",").map((s) => s.trim()).filter(Boolean);
}

export interface Harness {
  db: FakeDb;
  deps: PipelineDeps;
  clock: { now: Date };
  calls: string[];
  spend: SpendEvent[];
}

export interface HarnessOptions {
  /** Answer text per collection method; defaults differ so overlap is measurable. */
  apiText?: string;
  collectorText?: string;
  collectorPageBuildId?: string | null;
  overrides?: Partial<PipelineDeps>;
}

export function makeHarness(options: HarnessOptions = {}): Harness {
  const clock = { now: new Date("2026-09-07T09:00:00.000Z") };
  const db = new FakeDb(() => clock.now);
  const calls: string[] = [];
  const spend: SpendEvent[] = [];
  const apiText = options.apiText ?? "Brands: Alpha, Beta, Gamma";
  const collectorText = options.collectorText ?? "Brands: Beta, Gamma, Delta";
  const pageBuildId = options.collectorPageBuildId === undefined ? "build-a" : options.collectorPageBuildId;
  const deps: PipelineDeps = {
    paidJournal: fakePaidJournal(() => deps),
    generateAnswer: async (request) => {
      calls.push(`generate:${request.engine}`);
      return okAnswer(apiText, clock.now);
    },
    isApiEngineConfigured: () => true,
    buildBatchRequest: (request, customId) => ({ custom_id: customId, params: { prompt: request.promptHash } }),
    submitBatch: async () => ({ batchId: "msgbatch_test" }),
    fetchBatchStatus: async () => ({
      processingStatus: "ended",
      resultsUrl: "https://results.test/x",
      counts: { processing: 0, succeeded: 1, errored: 0, canceled: 0, expired: 0 },
    }),
    fetchBatchResults: async () => [],
    triggerCollectorJob: async (input) => {
      calls.push(`trigger:${input.engine}`);
      return { vendorJobId: "sd_testjob0001", submittedAt: clock.now.toISOString() };
    },
    fetchCollectorProgress: async () => ({ status: "ready", records: null, errors: null, raw: {} }),
    fetchCollectorSnapshot: async () => Array.from({ length: 50 }, (_, i) => ({ index: i + 1, raw: {} })),
    // Oxylabs: one job id per prompt, indexes aligned with the submitted jobs.
    submitOxylabsJobs: async (jobs) => {
      calls.push(`oxylabs:submit:${jobs.length}`);
      return { jobIds: jobs.map((_, i) => `70000000000000000${i}`), submittedAt: clock.now.toISOString() };
    },
    fetchOxylabsRecords: async (jobIds: string[]) => jobIds.map((_, i) => ({ index: i + 1, raw: {} })),
    mapSnapshotToJobs: (records, jobs) =>
      jobs.map((job, i) => ({
        job,
        answer: records[i] ? okAnswer(collectorText, clock.now, { pageBuildId, searchMode: "forced" }) : null,
      })),
    runSerpAiOverview: async (input) => okAnswer(`Overview ${input.promptText}`, clock.now),
    isCollectorEngineConfigured: () => true,
    analyseAnswer: async () => {
      calls.push("analyse");
      return okAnalysis();
    },
    extractBrands: async ({ answerText }) => {
      calls.push("extract");
      return {
        brands: brandsFromText(answerText).map((name) => ({ name, position: null, sentiment: null })),
        answerType: "list",
        complete: true,
        model: "extract-model",
        inputTokens: 3,
        outputTokens: 3,
        costUsd: 0.0002,
        status: "ok",
        error: null,
      };
    },
    recordSpend: async (event) => {
      spend.push(event);
      return true;
    },
    monthlySpend: async () => ({ totalUsd: 0, byMethod: {}, byEngine: {}, events: 0 }),
    getWorkspacePlan: async () => "pro",
    getWorkspaceAccess: async () => ({ active: true, plan: "pro" }),
    now: () => clock.now,
    supabase: fakeSupabase(db),
    runnerId: "runner-test",
    ...(options.overrides ?? {}),
  };
  return { db, deps, clock, calls, spend };
}

export function seedWorkspace(
  db: FakeDb,
  opts: { prompts?: string[]; addons?: string[]; markets?: string[]; brandProfile?: boolean } = {}
): string {
  const workspaceId = randomUUID();
  db.rows("workspaces").push({ id: workspaceId, status: "active", plan: "pro" });
  if (opts.brandProfile !== false) {
    db.rows("brand_profiles").push({
      workspace_id: workspaceId,
      brand_name: "Acme",
      brand_aliases: [],
      website_url: "https://www.acme.com",
      domain_variations: [],
      market: "IN",
      markets: opts.markets ?? ["IN"],
      language: "en",
      collector_opt_out: false,
    });
  }
  db.rows("entitlements").push({ workspace_id: workspaceId, plan: "pro", addons: opts.addons ?? [] });
  const prompts = opts.prompts ?? ["best crm for small teams", "top project tools 2026", "which sunscreen for oily skin"];
  for (const [i, text] of prompts.entries()) {
    db.rows("kb_prompts").push({
      id: randomUUID(),
      workspace_id: workspaceId,
      kb_node_id: randomUUID(),
      prompt_text: text,
      is_branded: false,
      created_at: new Date(2026, 0, 1 + i).toISOString(),
    });
  }
  return workspaceId;
}
