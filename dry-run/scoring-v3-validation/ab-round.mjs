/**
 * A/B Run Now, same 40 prompts, Minimalist (IN), four engines, all engines in parallel.
 *   Round A  ChatGPT via Oxylabs collector; Gemini, Perplexity, Claude via API.
 *   Round B  all four via API.
 * Both go through the real worker, so this is what the button does.
 * Rounds run sequentially: concurrently they would double Perplexity's load past its rate limit.
 */
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { localEnv } from "../scan-v3-verification/local-env.mjs";
const cfg = localEnv({ vendors: true });
const env = parseEnv(readFileSync(".env.local", "utf8"));
process.env.OXYLABS_USERNAME = env.OXYLABS_USERNAME;
process.env.OXYLABS_PASSWORD = env.OXYLABS_PASSWORD;
process.env.VISIBILITY_MONTHLY_SPEND_GUARD_USD = "200";
process.env.VISIBILITY_GENERATION_CONCURRENCY = "10"; // chatgpt and perplexity are capped to 4 in config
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
process.env.VISIBILITY_V3_ENABLED = "false"; process.env.VISIBILITY_V3_WORKSPACES = WS;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const { data: promptRows } = await admin.from("kb_prompts").select("id").eq("workspace_id", WS).eq("is_branded", false).order("prompt_text");
const PROMPT_IDS = promptRows.slice(0, 40).map((p) => p.id);

/** One engine, driven independently so no engine waits on another. */
async function driveEngine(run, label, timings) {
  const started = Date.now();
  for (let pass = 0; pass < 200; pass += 1) {
    const { data: cur } = await admin.from("visibility_runs").select("*").eq("id", run.id).single();
    if (!["queued", "submitted", "running", "analysing"].includes(cur.status)) {
      timings[run.engine] = { seconds: +((Date.now() - started) / 1000).toFixed(1), status: cur.status, delivered: cur.delivered_count, method: cur.collection_method, vendor: cur.vendor ?? "api" };
      console.log(`[${label}] ${run.engine} ${cur.status} ${cur.delivered_count}/${cur.expected_count} in ${timings[run.engine].seconds}s`);
      return;
    }
    try {
      if (cur.status === "queued") await executeRun(run.id, deps);
      else if (cur.status === "submitted") { await completeRun(run.id, deps); await sleep(8000); }
      else await sleep(4000);
    } catch (e) { console.log(`[${label}] ${run.engine}: ${String(e).slice(0, 90)}`); await sleep(5000); }
  }
  timings[run.engine] = { seconds: +((Date.now() - started) / 1000).toFixed(1), status: "timeout", delivered: 0 };
}

async function round(label, spec) {
  const batchId = randomUUID();
  const day = new Date().toISOString().slice(0, 10);
  const t0 = Date.now();
  const runs = [];
  for (const s of spec) {
    const { run } = await insertRun(buildRunRow({
      workspaceId: WS, batchId, kind: "on_demand", engine: s.engine,
      collectionMethod: s.method, vendor: null, market: "IN", language: "en", scheduledFor: day,
      runKey: `final:${label}:${randomUUID().slice(0, 8)}:${s.engine}`,
      promptIds: PROMPT_IDS, expectedCount: PROMPT_IDS.length,
    }), deps);
    if (run) runs.push(run);
  }
  console.log(`\n[${label}] ${runs.length} runs x ${PROMPT_IDS.length} prompts, all engines firing together`);
  const timings = {};
  await Promise.all(runs.map((r) => driveEngine(r, label, timings)));
  await deps.paidJournal.flush();
  const totalSeconds = +((Date.now() - t0) / 1000).toFixed(1);

  const loaded = await loadV3Samples(WS, 90, { supabase: admin, now: () => new Date() });
  const rows = loaded.rows.filter((r) => r.run.batch_id === batchId);
  const obs = toObservations(splitSeries(rows.filter(isObservedRow)).primary);
  const vis = computeVisibility(obs);
  const prom = computeProminence(obs);
  const byEngine = {};
  for (const row of rows) {
    const e = row.raw.engine;
    byEngine[e] = byEngine[e] ?? { method: row.raw.collection_method, answers: 0, mentioned: 0, citations: 0, shopping: 0 };
    byEngine[e].answers += 1;
    if (row.analysis?.brand_mentioned) byEngine[e].mentioned += 1;
    byEngine[e].citations += (row.raw.citations ?? []).length;
    byEngine[e].shopping += (row.raw.shopping ?? []).length;
  }
  for (const e of Object.keys(byEngine)) byEngine[e].mentionRatePct = byEngine[e].answers ? +((byEngine[e].mentioned / byEngine[e].answers) * 100).toFixed(2) : null;
  const runIds = new Set(runs.map((r) => r.id));
  const { data: spend } = await admin.from("llm_spend_events").select("engine,cost_estimate,run_id").eq("workspace_id", WS);
  const rs = (spend ?? []).filter((s) => runIds.has(s.run_id));
  const spendByEngine = {};
  for (const s of rs) spendByEngine[s.engine] = +(((spendByEngine[s.engine] ?? 0) + Number(s.cost_estimate ?? 0)).toFixed(4));
  const total = +rs.reduce((a, b) => a + Number(b.cost_estimate ?? 0), 0).toFixed(4);

  const out = { label, totalSeconds, totalMinutes: +(totalSeconds / 60).toFixed(2), perEngineSeconds: timings,
    visibilityPct: vis.visibility === null ? null : +vis.visibility.toFixed(2), mentionedAnswers: vis.mentionedAnswers,
    analysedAnswers: vis.analysedAnswers, prominence: prom.prominence === null ? null : +prom.prominence.toFixed(2),
    positionUnavailable: prom.positionUnavailable, byEngine, spendByEngine, spendUsd: total,
    perAnswerUsd: vis.analysedAnswers ? +(total / vis.analysedAnswers).toFixed(4) : null };
  console.log(`[${label}] DONE ${out.totalMinutes} min | visibility ${out.visibilityPct}% | prominence ${out.prominence} | $${total}`);
  return out;
}

const A = await round("A-oxylabs", [
  { engine: "chatgpt", method: "browser_collector" },
  { engine: "gemini", method: "api" },
  { engine: "perplexity", method: "api" },
  { engine: "claude", method: "api" },
]);
const B = await round("B-all-api", [
  { engine: "chatgpt", method: "api" },
  { engine: "gemini", method: "api" },
  { engine: "perplexity", method: "api" },
  { engine: "claude", method: "api" },
]);
writeFileSync("dry-run/scoring-v3-validation/FINAL-AB.json", JSON.stringify({ rounds: [A, B] }, null, 2));
console.log("\n=== COMPARISON ===");
console.log(JSON.stringify({ rounds: [A, B] }, null, 2));
