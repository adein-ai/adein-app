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
import { executeRun } from "../lib/visibility/v3/worker.ts";
import { promptHash } from "../lib/visibility/v3/hash.ts";

const h: any = makeHarness();
// production wiring for the collector trigger, so we see the real config accessor fire
const { triggerCollectorJob } = await import("../lib/visibility/v3/collector/client.ts");
h.deps.triggerCollectorJob = (input: any) => triggerCollectorJob(input, { fetchImpl: (async () => { throw new Error("NETWORK REACHED"); }) as any });

const ws = seedWorkspace(h.db, { prompts: ["q1", "q2"] });
const jobs = h.db.rows("kb_prompts").filter((r: any) => r.workspace_id === ws)
  .map((r: any) => ({ promptId: r.id, promptText: r.prompt_text, promptHash: promptHash(r.prompt_text), isBranded: false }));

// Exactly what scheduler.ts:150-165 produces for a Pro brand primary=IN, extra market=ES:
// engines computed from roster.market ("IN") -> vendor "oxylabs", but the run's market is "ES".
const input: any = { workspaceId: ws, kind: "scheduled",
  engines: [{ engine: "chatgpt", collectionMethod: "browser_collector", vendor: "oxylabs" }],
  market: "ES", language: "en", scheduledFor: "2026-09-10", promptJobs: jobs, runKeyPrefix: "probe:" + randomUUID() };
const run = (await createBatch(input, h.deps)).runs[0];
console.log("created run:", { market: run.market, vendor: run.vendor, method: run.collection_method });

try {
  await executeRun(run.id, h.deps);
  console.log("executeRun returned without throwing");
} catch (e: any) {
  console.log("executeRun THREW:", e.name, "|", e.message);
}
const after = await getRun(run.id, h.deps);
console.log("run after:", { status: after?.status, error: after?.error, vendor_job_id: after?.vendor_job_id, submission_uncertain: after?.submission_uncertain, locked_by: after?.locked_by });
console.log("alerts:", h.db.rows("visibility_alerts")?.map((a: any) => ({ kind: a.kind, severity: a.severity, message: a.message })) ?? "n/a");
console.log("paid ops:", h.db.rows("visibility_paid_operations")?.map((r: any) => ({ key: r.operation_key, state: r.state, ceiling: r.ceiling_usd ?? r.reserved_usd })) ?? "n/a");
console.log("fallback runs:", h.db.rows("visibility_runs").filter((r: any) => r.collection_method === "api_fallback").length);

for (let i = 2; i <= 9; i++) {
  h.clock.advance?.(60 * 60 * 1000);
  try { const { expireRun } = await import("../lib/visibility/v3/worker.ts"); await expireRun(run.id, h.deps); } catch (e: any) { console.log(`tick ${i} threw`, e.name); }
  const r = await getRun(run.id, h.deps);
  console.log(`tick ${i}: status=${r?.status} error=${r?.error} fallbacks=${h.db.rows("visibility_runs").filter((x: any) => x.collection_method === "api_fallback").length}`);
}
const fin = await getRun(run.id, h.deps);
console.log("FINAL:", { status: fin?.status, error: fin?.error, storage_attempt: (fin as any)?.storage_attempt, attempt: fin?.attempt, deadline_at: fin?.deadline_at });
const { recoverClosedRuns } = await import("../lib/visibility/v3/worker.ts");
h.clock.advance?.(10 * 60 * 1000);
for (let i = 0; i < 3; i++) {
  try { const n = await recoverClosedRuns(h.deps); console.log("recovered:", n); } catch (e: any) { console.log("recover threw", e.message); }
  const r: any = await getRun(run.id, h.deps);
  console.log(`  -> status=${r?.status} error=${r?.error} delivered=${r?.delivered_count} ok=${r?.ok_count} recovery_attempt=${r?.recovery_attempt}`);
  h.clock.advance?.(2 * 3600 * 1000);
}
