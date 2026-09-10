process.env.OXYLABS_USERNAME = "u"; process.env.OXYLABS_PASSWORD = "p";
process.env.OPENAI_API_KEY = "k"; process.env.ANTHROPIC_API_KEY = "k";
process.env.GEMINI_API_KEY = "k"; process.env.PERPLEXITY_API_KEY = "k";
process.env.VISIBILITY_ENGINE_DISABLED = "ai_overview,ai_mode,copilot";
process.env.VISIBILITY_V3_ENABLED = "false";
delete process.env.BRIGHT_DATA_API_TOKEN;
delete process.env.BRIGHT_DATA_WEBHOOK_SECRET;
delete process.env.BRIGHT_DATA_SERP_ZONE;

import { randomUUID } from "node:crypto";
import { makeHarness, seedWorkspace } from "../lib/visibility/v3/test-support/pipeline-harness.ts";
import { createBatch, getRun } from "../lib/visibility/v3/runs-store.ts";
import { executeRun, expireRun } from "../lib/visibility/v3/worker.ts";
import { promptHash } from "../lib/visibility/v3/hash.ts";
import { submitOxylabsJobs } from "../lib/visibility/v3/collector/oxylabs.ts";

const h: any = makeHarness();
// Oxylabs is credentialed but rejects every submit (expired key / 401 / account suspended).
h.deps.submitOxylabsJobs = (jobs: any, market: string) =>
  submitOxylabsJobs(jobs, market, { fetchImpl: (async () => new Response('{"message":"Invalid credentials"}', { status: 401 })) as any });

const ws = seedWorkspace(h.db, { prompts: ["q1", "q2", "q3"] });
const jobs = h.db.rows("kb_prompts").filter((r: any) => r.workspace_id === ws)
  .map((r: any) => ({ promptId: r.id, promptText: r.prompt_text, promptHash: promptHash(r.prompt_text), isBranded: false }));

// Exactly what the scheduler produces in the stated prod config: primary market IN, ChatGPT -> oxylabs.
const input: any = { workspaceId: ws, kind: "scheduled",
  engines: [{ engine: "chatgpt", collectionMethod: "browser_collector", vendor: "oxylabs" }],
  market: "IN", language: "en", scheduledFor: "2026-09-10", promptJobs: jobs, runKeyPrefix: "oxy:" + randomUUID() };
const run = (await createBatch(input, h.deps)).runs[0];

for (let i = 1; i <= 5; i++) {
  try { i === 1 ? await executeRun(run.id, h.deps) : await expireRun(run.id, h.deps); }
  catch (e: any) { console.log(`tick ${i} threw ${e.name}`); }
  const r: any = await getRun(run.id, h.deps);
  const fb = h.db.rows("visibility_runs").filter((x: any) => x.collection_method === "api_fallback");
  console.log(`tick ${i}: status=${r?.status} error=${r?.error} storage_attempt=${r?.storage_attempt} OPENAI_FALLBACK_RUNS=${fb.length}`);
  h.clock.advance?.(3600 * 1000);
}
const alerts = h.db.rows("visibility_alerts") ?? [];
console.log("alerts:", alerts.length, alerts.map((a: any) => a.kind + "/" + a.severity));
console.log("raw answers stored:", (h.db.rows("visibility_raw_answers") ?? []).length);
