// Orchestration dependencies. This is the ONLY orchestration file that imports the sibling
// stage modules (engines/, collector/, analysis/) and the shared app services, so a missing
// or renamed sibling breaks one file and every other module stays unit-testable with fakes.
import { createPaidJournal, type PaidJournal } from "./paid-work";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getWorkspaceAccess } from "@/lib/billing/entitlements";
import { getWorkspacePlan, type WorkspacePlan } from "@/lib/plan";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { analyseAnswer, extractBrandsWithLlm, type LlmExtraction } from "./analysis";
import { canaryTickJobs } from "./canary";
import {
  fetchCollectorProgress,
  fetchCollectorSnapshot,
  isCollectorEngineConfigured,
  mapSnapshotToJobs,
  runSerpAiOverview,
  triggerCollectorJob,
} from "./collector";
import { fetchOxylabsRecords, submitOxylabsJobs, type OxylabsSubmission } from "./collector/oxylabs";
import type { EngineId } from "./constants";
import { generateAnswer, isApiEngineConfigured } from "./engines";
import { buildBatchRequest, fetchBatchResults, fetchBatchStatus, submitBatch } from "./engines/anthropic";
import { monthlySpend, recordSpend, type SpendSummary } from "./spend";
import type {
  AnalysisResult,
  BrandContext,
  CollectorJobRecord,
  CollectorProgress,
  CollectorTriggerResult,
  EngineAnswer,
  NeutralRequest,
  PromptJob,
  RawAnswerRow,
  SpendEvent,
} from "./types";

// ---- Shapes of the sibling stage functions (local mirrors so the other files never import siblings) ----

export interface BatchRequestItem {
  custom_id: string;
  params: Record<string, unknown>;
}

export interface BatchStatus {
  processingStatus: "in_progress" | "ended" | "canceling";
  resultsUrl: string | null;
  counts: { processing: number; succeeded: number; errored: number; canceled: number; expired: number };
}

export interface BatchResultItem {
  customId: string;
  answer: EngineAnswer;
}

export interface CollectorTriggerInput {
  engine: EngineId;
  jobs: PromptJob[];
  market: string;
  language: string;
  webhook?: { url: string; authHeader: string };
}

export interface MapContext {
  engine: EngineId;
  market: string;
  language: string;
  vendorJobId: string | null;
}

export type AnalyseInput = Pick<
  RawAnswerRow,
  "status" | "prompt_text" | "answer_text" | "citations" | "shopping" | "ads" | "engine"
>;

export interface WorkspaceAccessLite {
  active: boolean;
  plan: WorkspacePlan;
}

export interface PipelineDeps {
  paidJournal: PaidJournal;
  // Stage 1: API engines (Agent A)
  generateAnswer: (request: NeutralRequest) => Promise<EngineAnswer>;
  isApiEngineConfigured: (engine: EngineId) => boolean;
  buildBatchRequest: (request: NeutralRequest, customId: string) => BatchRequestItem;
  submitBatch: (requests: BatchRequestItem[]) => Promise<{ batchId: string }>;
  fetchBatchStatus: (batchId: string) => Promise<BatchStatus>;
  fetchBatchResults: (resultsUrl: string, batchId: string | null) => Promise<BatchResultItem[]>;
  // Stage 1: browser collector (Agent B)
  triggerCollectorJob: (input: CollectorTriggerInput) => Promise<CollectorTriggerResult>;
  fetchCollectorProgress: (vendorJobId: string) => Promise<CollectorProgress>;
  fetchCollectorSnapshot: (vendorJobId: string) => Promise<CollectorJobRecord[] | null>;
  /** Oxylabs is one job per prompt, so these take and return lists rather than one snapshot id. */
  submitOxylabsJobs: (jobs: PromptJob[], market: string, callbackUrl?: string) => Promise<OxylabsSubmission>;
  fetchOxylabsRecords: (jobIds: string[], market: string, options?: { allowPartial?: boolean }) => Promise<CollectorJobRecord[] | null>;
  mapSnapshotToJobs: (
    records: CollectorJobRecord[],
    jobs: PromptJob[],
    context: MapContext
  ) => Array<{ job: PromptJob; answer: EngineAnswer | null }>;
  runSerpAiOverview: (input: { promptText: string; market: string; language: string }) => Promise<EngineAnswer>;
  isCollectorEngineConfigured: (engine: EngineId) => boolean;
  // Stage 2: analysis (Agent C)
  analyseAnswer: (raw: AnalyseInput, brand: BrandContext) => Promise<AnalysisResult>;
  /** Brand-agnostic extraction used by the canary; optional so the orchestration fakes stay small. */
  extractBrands?: (input: { promptText: string; answerText: string }) => Promise<LlmExtraction>;
  // Shared services
  recordSpend: (event: SpendEvent) => Promise<boolean>;
  monthlySpend: (workspaceId?: string, now?: Date) => Promise<SpendSummary | null>;
  getWorkspacePlan: (workspaceId: string) => Promise<WorkspacePlan>;
  getWorkspaceAccess: (workspaceId: string) => Promise<WorkspaceAccessLite>;
  /** Only alerts use this; tests leave it undefined so nothing can reach the network. */
  fetchImpl?: typeof fetch;
  now: () => Date;
  supabase: SupabaseClient | null;
  /** Identifies this process in locked_by. */
  runnerId?: string;
  /** Canary trigger + evaluation jobs; the tick awaits each one best-effort. */
  extraTickJobs?: Array<(now: Date) => Promise<void>>;
}

/** Production wiring. Every sibling call drops its optional per-call deps so adapters use real fetch. */
export function defaultDeps(overrides: Partial<PipelineDeps> = {}): PipelineDeps {
  const deps: PipelineDeps = {
    paidJournal: createPaidJournal(() => deps.supabase),
    generateAnswer: (request) => generateAnswer(request),
    isApiEngineConfigured,
    buildBatchRequest,
    submitBatch: (requests) => submitBatch(requests),
    fetchBatchStatus: (batchId) => fetchBatchStatus(batchId),
    fetchBatchResults: (resultsUrl, batchId) => fetchBatchResults(resultsUrl, {}, batchId),
    triggerCollectorJob: (input) => triggerCollectorJob(input),
    fetchCollectorProgress: (vendorJobId) => fetchCollectorProgress(vendorJobId),
    fetchCollectorSnapshot: (vendorJobId) => fetchCollectorSnapshot(vendorJobId),
    submitOxylabsJobs: (jobs, market, callbackUrl) => submitOxylabsJobs(jobs, market, {}, "chatgpt", { callbackUrl }),
    fetchOxylabsRecords: (jobIds, market, options) => fetchOxylabsRecords(jobIds, market, {}, options),
    mapSnapshotToJobs,
    runSerpAiOverview: (input) => runSerpAiOverview(input),
    isCollectorEngineConfigured,
    analyseAnswer: (raw, brand) => analyseAnswer(raw, brand),
    extractBrands: (input) => extractBrandsWithLlm(input),
    recordSpend,
    monthlySpend,
    getWorkspacePlan,
    getWorkspaceAccess: async (workspaceId) => {
      const access = await getWorkspaceAccess(workspaceId);
      return { active: access.active, plan: access.plan };
    },
    fetchImpl: fetch,
    now: () => new Date(),
    supabase: getSupabaseAdmin(),
    runnerId: `runner-${process.pid}-${Date.now()}`,
    ...overrides,
  };
  // The canary jobs close over the finished deps object so they run with the same wiring as the tick.
  if (!overrides.extraTickJobs) deps.extraTickJobs = canaryTickJobs(deps);
  return deps;
}
