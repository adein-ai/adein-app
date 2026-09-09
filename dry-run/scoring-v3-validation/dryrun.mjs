/**
 * FINAL DRY RUN. Minimalist (IN), 30 prompts, one round each, all engines in parallel.
 *   Round 1  3 engines: ChatGPT via Oxylabs, Gemini + Perplexity via API.
 *   Round 2  4 engines: the same plus grounded Claude via API (direct path, not Message Batches).
 * Rounds run sequentially so Perplexity's limit is never measured against itself.
 * Per-engine concurrency caps come from config (chatgpt 4, perplexity 4).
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
process.env.VISIBILITY_V3_ENABLED = "false"; process.env.VISIBILITY_V3_WORKSPACES = WS;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TAG = randomUUID().slice(0, 8);           // unique per invocation: no run_key collisions

const { data: promptRows } = await admin.from("kb_prompts").select("id").eq("workspace_id", WS).eq("is_branded", false).order("prompt_text");
const IDS = promptRows.slice(0, 30).map((p) => p.id);
if (IDS.length !== 30) throw new Error(`expected 30 prompts, got ${IDS.length}`);

async function driveEngine(run, label, timings) {
  const started = Date.now();
  for (let pass = 0; pass < 200; pass += 1) {
    const { data: cur } = await admin.from("visibility_runs").select("*").eq("id", run.id).single();
    if (!["queued", "submitted", "running", "analysing"].includes(cur.status)) {
      timings[run.engine] = { seconds: +((Date.now() - started) / 1000).toFixed(1), status: cur.status, delivered: cur.delivered_count, method: cur.collection_method, vendor: cur.vendor ?? "api" };
      console.log(`[${label}] ${run.engine.padEnd(11)} ${cur.status.padEnd(9)} ${cur.delivered_count}/${cur.expected_count} in ${timings[run.engine].seconds}s`);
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
  const t0 = Date.now();
  const runs = [];
  for (const s of spec) {
    const { run } = await insertRun(buildRunRow({
      workspaceId: WS, batchId, kind: "on_demand", engine: s.engine,
      collectionMethod: s.method, vendor: null, market: "IN", language: "en",
      scheduledFor: new Date().toISOString().slice(0, 10),
      runKey: `dry${TAG}:${label}:${s.engine}`, promptIds: IDS, expectedCount: IDS.length,
    }), deps);
    if (run) runs.push(run);
  }
  console.log(`\n[${label}] ${runs.length} engines x ${IDS.length} prompts, firing together`);
  const timings = {};
  await Promise.all(runs.map((r) => driveEngine(r, label, timings)));
  await deps.paidJournal.flush();
  const totalSeconds = +((Date.now() - t0) / 1000).toFixed(1);

  const loaded = await loadV3Samples(WS, 90, { supabase: admin, now: () => new Date() });
  const rows = loaded.rows.filter((r) => r.run.batch_id === batchId);
  const obs = toObservations(splitSeries(rows.filter(isObservedRow)).primary);
  const vis = computeVisibility(obs);
  const prom = computeProminence(obs);

  // shopping and citations come from the DB: the read model Omits `shopping` from its projection.
  const runIds = runs.map((r) => r.id);
  const { data: raw } = await admin.from("visibility_raw_answers")
    .select("engine,status,citations,shopping,model").in("run_id", runIds);
  const byEngine = {};
  for (const r of raw ?? []) {
    const e = r.engine;
    byEngine[e] = byEngine[e] ?? { answers: 0, ok: 0, citations: 0, shopping: 0, mentioned: 0, model: r.model };
    byEngine[e].answers += 1;
    if (r.status === "ok") byEngine[e].ok += 1;
    byEngine[e].citations += (r.citations ?? []).length;
    byEngine[e].shopping += (r.shopping ?? []).length;
  }
  for (const row of rows) {
    const e = row.raw.engine;
    if (byEngine[e] && row.analysis?.brand_mentioned) byEngine[e].mentioned += 1;
  }
  for (const e of Object.keys(byEngine)) {
    byEngine[e].method = timings[e]?.method ?? "?";
    byEngine[e].vendor = e === "chatgpt" && timings[e]?.method === "browser_collector" ? "oxylabs" : "api";
    byEngine[e].mentionRatePct = byEngine[e].ok ? +((byEngine[e].mentioned / byEngine[e].ok) * 100).toFixed(2) : null;
  }
  const { data: sp } = await admin.from("llm_spend_events").select("engine,cost_estimate,run_id").in("run_id", runIds);
  const spendByEngine = {};
  for (const s of sp ?? []) spendByEngine[s.engine] = +(((spendByEngine[s.engine] ?? 0) + Number(s.cost_estimate ?? 0)).toFixed(4));
  const spendUsd = +(sp ?? []).reduce((a, b) => a + Number(b.cost_estimate ?? 0), 0).toFixed(4);

  const out = { label, engines: spec.length, prompts: IDS.length, totalSeconds, totalMinutes: +(totalSeconds / 60).toFixed(2),
    perEngineSeconds: timings, visibilityPct: vis.visibility === null ? null : +vis.visibility.toFixed(2),
    mentionedAnswers: vis.mentionedAnswers, analysedAnswers: vis.analysedAnswers,
    prominence: prom.prominence === null ? null : +prom.prominence.toFixed(2),
    positionUnavailable: prom.positionUnavailable, byEngine, spendByEngine, spendUsd,
    perAnswerUsd: vis.analysedAnswers ? +(spendUsd / vis.analysedAnswers).toFixed(4) : null };
  console.log(`[${label}] DONE ${out.totalMinutes} min | visibility ${out.visibilityPct}% | prominence ${out.prominence} | $${spendUsd}`);
  return out;
}

const R1 = await round("R1-3engines", [
  { engine: "chatgpt", method: "browser_collector" },
  { engine: "gemini", method: "api" },
  { engine: "perplexity", method: "api" },
]);
const R2 = await round("R2-4engines", [
  { engine: "chatgpt", method: "browser_collector" },
  { engine: "gemini", method: "api" },
  { engine: "perplexity", method: "api" },
  { engine: "claude", method: "api" },
]);
writeFileSync("dry-run/scoring-v3-validation/DRYRUN.json", JSON.stringify({ tag: TAG, rounds: [R1, R2] }, null, 2));
console.log("\n=== DRY RUN COMPLETE ===");
