/** Perplexity alone, 40 prompts, global concurrency 10 — the exact setting that lost 21 of 40. */
import { randomUUID } from "node:crypto";
import { localEnv } from "../scan-v3-verification/local-env.mjs";
const cfg = localEnv({ vendors: true });
process.env.VISIBILITY_MONTHLY_SPEND_GUARD_USD = "200";
process.env.VISIBILITY_GENERATION_CONCURRENCY = "10";
process.env.VISIBILITY_ANALYSIS_CONCURRENCY = "10";
const { createClient } = await import("@supabase/supabase-js");
const { defaultDeps } = await import("../../lib/visibility/v3/deps.ts");
const { buildRunRow, insertRun } = await import("../../lib/visibility/v3/runs-store.ts");
const { executeRun, completeRun } = await import("../../lib/visibility/v3/worker.ts");
const { engineGenerationConcurrency } = await import("../../lib/visibility/v3/config.ts");
const admin = createClient(cfg.API_URL, cfg.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const deps = defaultDeps({ supabase: admin, extraTickJobs: [] });
const WS = "8393f92c-dc67-4dea-83dc-358b38427974";
process.env.VISIBILITY_V3_ENABLED = "false"; process.env.VISIBILITY_V3_WORKSPACES = WS;
console.log(`global=10, perplexity effective concurrency = ${engineGenerationConcurrency("perplexity")}`);
const { data: prompts } = await admin.from("kb_prompts").select("id").eq("workspace_id", WS).eq("is_branded", false).order("prompt_text");
const ids = prompts.slice(0, 40).map((p) => p.id);
const t0 = Date.now();
const { run } = await insertRun(buildRunRow({ workspaceId: WS, batchId: randomUUID(), kind: "on_demand", engine: "perplexity",
  collectionMethod: "api", vendor: null, market: "IN", language: "en", scheduledFor: new Date().toISOString().slice(0,10),
  runKey: `pplxfix:${randomUUID().slice(0,8)}`, promptIds: ids, expectedCount: ids.length }), deps);
for (let i = 0; i < 120; i += 1) {
  const { data: cur } = await admin.from("visibility_runs").select("*").eq("id", run.id).single();
  if (!["queued","submitted","running","analysing"].includes(cur.status)) {
    const { data: raw } = await admin.from("visibility_raw_answers").select("status,error").eq("run_id", run.id);
    const errs = (raw ?? []).filter((r) => r.error);
    console.log(`RESULT ${cur.status} ${cur.delivered_count}/40 in ${((Date.now()-t0)/1000).toFixed(1)}s`);
    console.log(`ok=${(raw??[]).filter(r=>r.status==="ok").length}  errors=${errs.length}  rateLimited=${errs.filter(e=>String(e.error).includes("rate_limit")).length}`);
    break;
  }
  if (cur.status === "queued") await executeRun(run.id, deps);
  else if (cur.status === "submitted") await completeRun(run.id, deps);
  else await new Promise(r => setTimeout(r, 4000));
}
await deps.paidJournal.flush();
