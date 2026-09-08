/** End-to-end: 5 prompts through the REAL worker with Oxylabs routing. Proves the adapter works
 *  inside the pipeline, not just under unit tests. */
import { randomUUID } from "node:crypto";
import { localEnv } from "../scan-v3-verification/local-env.mjs";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
const cfg = localEnv({ vendors: true });
const env = parseEnv(readFileSync(".env.local", "utf8"));
process.env.OXYLABS_USERNAME = env.OXYLABS_USERNAME;
process.env.OXYLABS_PASSWORD = env.OXYLABS_PASSWORD;
process.env.VISIBILITY_MONTHLY_SPEND_GUARD_USD = "200";

const { createClient } = await import("@supabase/supabase-js");
const { defaultDeps } = await import("../../lib/visibility/v3/deps.ts");
const { buildRunRow, insertRun } = await import("../../lib/visibility/v3/runs-store.ts");
const { executeRun, completeRun } = await import("../../lib/visibility/v3/worker.ts");
const { collectorVendorFor } = await import("../../lib/visibility/v3/config.ts");

const admin = createClient(cfg.API_URL, cfg.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const deps = defaultDeps({ supabase: admin, extraTickJobs: [] });
const WS = "8393f92c-dc67-4dea-83dc-358b38427974";
process.env.VISIBILITY_V3_ENABLED = "false"; process.env.VISIBILITY_V3_WORKSPACES = WS;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

console.log("routing: chatgpt/IN ->", collectorVendorFor("chatgpt", "IN"));
const { data: prompts } = await admin.from("kb_prompts").select("id").eq("workspace_id", WS).eq("is_branded", false).order("prompt_text");
const ids = prompts.slice(0, 5).map((p) => p.id);
const batchId = randomUUID();
const t0 = Date.now();
const { run } = await insertRun(buildRunRow({
  workspaceId: WS, batchId, kind: "on_demand", engine: "chatgpt",
  collectionMethod: "browser_collector", vendor: null, market: "IN", language: "en",
  scheduledFor: new Date().toISOString().slice(0, 10),
  runKey: `oxylive2:${randomUUID().slice(0, 8)}`, promptIds: ids, expectedCount: ids.length,
}), deps);

await executeRun(run.id, deps);
let cur = (await admin.from("visibility_runs").select("*").eq("id", run.id).single()).data;
console.log(`after submit: status=${cur.status} vendor=${cur.vendor} ids=${(cur.vendor_job_ids || []).length} jobId=${cur.vendor_job_id}`);

for (let i = 0; i < 60 && ["submitted", "running", "analysing"].includes(cur.status); i += 1) {
  await sleep(10000);
  await completeRun(run.id, deps);
  cur = (await admin.from("visibility_runs").select("*").eq("id", run.id).single()).data;
  if (i % 3 === 0) console.log(`  ${Math.round((Date.now() - t0) / 1000)}s status=${cur.status} delivered=${cur.delivered_count}/${cur.expected_count}`);
}
await deps.paidJournal.flush();

const { data: raw } = await admin.from("visibility_raw_answers").select("status,engine,collection_method,vendor_job_id,model,citations,shopping,answer_text").eq("run_id", run.id);
const { data: an } = await admin.from("visibility_analyses").select("brand_mentioned,brand_position,mention_spans").eq("run_id", run.id);
console.log(`\nRESULT status=${cur.status} in ${Math.round((Date.now() - t0) / 1000)}s`);
console.log(`answers=${raw.length} ok=${raw.filter((r) => r.status === "ok").length} citations=${raw.reduce((a, r) => a + (r.citations || []).length, 0)} shopping=${raw.reduce((a, r) => a + (r.shopping || []).length, 0)}`);
console.log(`models=${[...new Set(raw.map((r) => r.model))].join(",")} distinctJobIds=${new Set(raw.map((r) => r.vendor_job_id)).size}`);
console.log(`analyses=${an.length} mentioned=${an.filter((a) => a.brand_mentioned).length} withEvidence=${an.filter((a) => (a.mention_spans || []).some((s) => s.evidence)).length}`);
const { data: ops } = await admin.from("visibility_paid_operations").select("state").eq("run_id", run.id);
console.log(`paid ops: ${JSON.stringify(ops.reduce((m, o) => ({ ...m, [o.state]: (m[o.state] || 0) + 1 }), {}))} (nothing should be stuck in 'reserved')`);
