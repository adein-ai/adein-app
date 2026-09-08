/**
 * One round, four engines, fully parallel.
 * ChatGPT via the Bright Data collector; Gemini, Perplexity and Claude via their APIs.
 * kind = on_demand so Claude takes the DIRECT path, not Message Batches.
 *
 * Runs are created with explicit collection methods (methodFor would put Gemini on the
 * collector too), then executed and polled concurrently: no engine waits for another.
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
const { loadV3Samples, splitSeries, isObservedRow } = await import("../../lib/visibility/v3/read-model.ts");
const { toObservations } = await import("../../lib/visibility/v3/headline.ts");
const { computeVisibility, computeProminence } = await import("../../lib/visibility/v3/metrics.ts");

const admin = createClient(cfg.API_URL, cfg.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const deps = defaultDeps({ supabase: admin, extraTickJobs: [] });
const WS = "8393f92c-dc67-4dea-83dc-358b38427974";
process.env.VISIBILITY_V3_ENABLED = "false";
process.env.VISIBILITY_V3_WORKSPACES = WS;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const { data: prompts } = await admin.from("kb_prompts").select("id").eq("workspace_id", WS).eq("is_branded", false);
const promptIds = prompts.map((p) => p.id);
const batchId = randomUUID();
const day = new Date().toISOString().slice(0, 10);
const SPEC = [
  { engine: "chatgpt", collectionMethod: "browser_collector", vendor: "brightdata" },
  { engine: "gemini", collectionMethod: "api", vendor: null },
  { engine: "perplexity", collectionMethod: "api", vendor: null },
  { engine: "claude", collectionMethod: "api", vendor: null },
];

const t0 = Date.now();
const created = [];
for (const s of SPEC) {
  const { run } = await insertRun(
    buildRunRow({
      workspaceId: WS, batchId, kind: "on_demand", engine: s.engine,
      collectionMethod: s.collectionMethod, vendor: s.vendor, market: "IN", language: "en",
      scheduledFor: day, runKey: `parallel:${day}:${randomUUID().slice(0, 8)}:${s.engine}`,
      promptIds, expectedCount: promptIds.length,
    }),
    deps
  );
  if (run) created.push(run);
}
console.log(`[parallel] ${created.length} runs, ${promptIds.length} prompts each, batch ${batchId}`);

const timings = {};
/** One engine, driven to completion independently of the others. */
async function driveEngine(run) {
  const started = Date.now();
  let id = run.id;
  for (let pass = 1; pass <= 90; pass += 1) {
    const { data: cur } = await admin.from("visibility_runs").select("*").eq("id", id).single();
    if (!["queued", "submitted", "running", "analysing"].includes(cur.status)) {
      timings[run.engine] = { seconds: Number(((Date.now() - started) / 1000).toFixed(1)), status: cur.status, delivered: cur.delivered_count };
      console.log(`[parallel] ${run.engine} ${cur.status} ${cur.delivered_count}/${cur.expected_count} in ${timings[run.engine].seconds}s`);
      return;
    }
    try {
      if (cur.status === "queued") await executeRun(id, deps);
      else if (cur.status === "submitted") {
        // Collector snapshot may not be ready; completeRun returns fast, so pace the polling
        // rather than spinning through the pass budget in seconds.
        await completeRun(id, deps);
        await sleep(10_000);
      } else await sleep(5000);
    } catch (e) {
      console.log(`[parallel] ${run.engine} error: ${String(e).slice(0, 100)}`);
      await sleep(5000);
    }
  }
  timings[run.engine] = { seconds: Number(((Date.now() - started) / 1000).toFixed(1)), status: "timeout", delivered: 0 };
}

// Every engine at once. This is the whole point of the run.
await Promise.all(created.map(driveEngine));
await deps.paidJournal.flush();
const totalSeconds = Number(((Date.now() - t0) / 1000).toFixed(1));

const loaded = await loadV3Samples(WS, 90, { supabase: admin, now: () => new Date() });
const rows = loaded.rows.filter((r) => r.run.batch_id === batchId);
const obs = toObservations(splitSeries(rows.filter(isObservedRow)).primary);
const vis = computeVisibility(obs);
const prom = computeProminence(obs);
const byEngine = {};
for (const row of rows) {
  const e = row.raw.engine;
  byEngine[e] = byEngine[e] ?? { method: row.raw.collection_method, answers: 0, mentioned: 0 };
  byEngine[e].answers += 1;
  if (row.analysis?.brand_mentioned) byEngine[e].mentioned += 1;
}
for (const e of Object.keys(byEngine)) byEngine[e].mentionRatePct = byEngine[e].answers ? Number(((byEngine[e].mentioned / byEngine[e].answers) * 100).toFixed(2)) : null;
const runIds = new Set(created.map((r) => r.id));
const { data: spend } = await admin.from("llm_spend_events").select("engine,cost_estimate,run_id").eq("workspace_id", WS);
const rs = (spend ?? []).filter((s) => runIds.has(s.run_id));
const spendByEngine = {};
for (const s of rs) spendByEngine[s.engine] = Number(((spendByEngine[s.engine] ?? 0) + Number(s.cost_estimate ?? 0)).toFixed(4));
const total = Number(rs.reduce((a, b) => a + Number(b.cost_estimate ?? 0), 0).toFixed(4));

const out = { mode: "parallel, chatgpt=collector, rest=api", totalSeconds, totalMinutes: Number((totalSeconds / 60).toFixed(2)),
  perEngineSeconds: timings, visibilityPct: vis.visibility === null ? null : Number(vis.visibility.toFixed(2)),
  mentionedAnswers: vis.mentionedAnswers, analysedAnswers: vis.analysedAnswers,
  prominence: prom.prominence === null ? null : Number(prom.prominence.toFixed(2)), positionUnavailable: prom.positionUnavailable,
  byEngine, spendByEngine, totalSpendUsd: total, perAnswerUsd: vis.analysedAnswers ? Number((total / vis.analysedAnswers).toFixed(4)) : null };
writeFileSync("dry-run/scoring-v3-validation/PARALLEL-ROUND.json", JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
