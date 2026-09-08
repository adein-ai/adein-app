/**
 * Does sharding the collector job cut wall clock?
 * Baseline: one ChatGPT collector job of 40 prompts = 189s.
 * Test: four ChatGPT collector jobs of 10 prompts, submitted and polled concurrently.
 */
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { localEnv } from "../scan-v3-verification/local-env.mjs";
const cfg = localEnv({ vendors: true });
process.env.VISIBILITY_MONTHLY_SPEND_GUARD_USD = "200";
process.env.VISIBILITY_GENERATION_CONCURRENCY = "10";
process.env.VISIBILITY_ANALYSIS_CONCURRENCY = "10";

const { createClient } = await import("@supabase/supabase-js");
const { defaultDeps } = await import("../../lib/visibility/v3/deps.ts");
const { buildRunRow, insertRun } = await import("../../lib/visibility/v3/runs-store.ts");
const { executeRun, completeRun } = await import("../../lib/visibility/v3/worker.ts");

const admin = createClient(cfg.API_URL, cfg.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const deps = defaultDeps({ supabase: admin, extraTickJobs: [] });
const WS = "8393f92c-dc67-4dea-83dc-358b38427974";
process.env.VISIBILITY_V3_ENABLED = "false";
process.env.VISIBILITY_V3_WORKSPACES = WS;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const { data: prompts } = await admin.from("kb_prompts").select("id").eq("workspace_id", WS).eq("is_branded", false);
const ids = prompts.map((p) => p.id);
const SHARDS = 4;
const size = Math.ceil(ids.length / SHARDS);
const shards = Array.from({ length: SHARDS }, (_, i) => ids.slice(i * size, (i + 1) * size)).filter((s) => s.length);
const batchId = randomUUID();
const day = new Date().toISOString().slice(0, 10);

const t0 = Date.now();
const runs = [];
for (const [i, promptIds] of shards.entries()) {
  const { run } = await insertRun(
    buildRunRow({
      workspaceId: WS, batchId, kind: "on_demand", engine: "chatgpt",
      collectionMethod: "browser_collector", vendor: "brightdata", market: "IN", language: "en",
      scheduledFor: day, runKey: `shard:${day}:${randomUUID().slice(0, 8)}:${i}`,
      promptIds, expectedCount: promptIds.length,
    }),
    deps
  );
  if (run) runs.push({ run, shard: i, size: promptIds.length });
}
console.log(`[shard] ${runs.length} ChatGPT collector jobs of ~${size} prompts each`);

const results = {};
async function drive({ run, shard, size }) {
  const started = Date.now();
  for (let pass = 1; pass <= 120; pass += 1) {
    const { data: cur } = await admin.from("visibility_runs").select("*").eq("id", run.id).single();
    if (!["queued", "submitted", "running", "analysing"].includes(cur.status)) {
      results[`shard${shard}`] = { prompts: size, seconds: Number(((Date.now() - started) / 1000).toFixed(1)), status: cur.status, delivered: cur.delivered_count };
      console.log(`[shard] ${shard} (${size} prompts) ${cur.status} ${cur.delivered_count}/${size} in ${results[`shard${shard}`].seconds}s`);
      return;
    }
    try {
      if (cur.status === "queued") await executeRun(run.id, deps);
      else if (cur.status === "submitted") { await completeRun(run.id, deps); await sleep(8000); }
      else await sleep(4000);
    } catch (e) { console.log(`[shard] ${shard} error: ${String(e).slice(0, 90)}`); await sleep(5000); }
  }
  results[`shard${shard}`] = { prompts: size, seconds: Number(((Date.now() - started) / 1000).toFixed(1)), status: "timeout", delivered: 0 };
}
await Promise.all(runs.map(drive));
await deps.paidJournal.flush();
const totalSeconds = Number(((Date.now() - t0) / 1000).toFixed(1));

const { data: raw } = await admin.from("visibility_raw_answers").select("status").in("run_id", runs.map((r) => r.run.id));
const out = { test: "sharded chatgpt collector", shards: shards.length, promptsPerShard: size,
  baselineSingleJobSeconds: 189, totalSeconds, totalMinutes: Number((totalSeconds / 60).toFixed(2)),
  answers: (raw ?? []).length, ok: (raw ?? []).filter((r) => r.status === "ok").length, perShard: results,
  speedupVsBaseline: Number((189 / totalSeconds).toFixed(2)) };
writeFileSync("dry-run/scoring-v3-validation/SHARD-TEST.json", JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
