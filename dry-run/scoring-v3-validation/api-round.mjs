/**
 * Single API-path round: 40 prompts x 4 engines.
 * on_demand kind, so every engine uses its API and Claude takes the DIRECT path
 * (isAsyncSubmission at worker.ts:287 only batches Claude when kind === "scheduled").
 */
import { writeFileSync } from "node:fs";
import { localEnv } from "../scan-v3-verification/local-env.mjs";
const cfg = localEnv({ vendors: true });
process.env.VISIBILITY_MONTHLY_SPEND_GUARD_USD = "60";
process.env.VISIBILITY_GENERATION_CONCURRENCY = "4";
process.env.VISIBILITY_ANALYSIS_CONCURRENCY = "8";

const { createClient } = await import("@supabase/supabase-js");
const { defaultDeps } = await import("../../lib/visibility/v3/deps.ts");
const { enqueueOnDemandBatch } = await import("../../lib/visibility/v3/on-demand.ts");
const { executeRun, completeRun } = await import("../../lib/visibility/v3/worker.ts");
const { loadV3Samples } = await import("../../lib/visibility/v3/read-model.ts");
const { toObservations } = await import("../../lib/visibility/v3/headline.ts");
const { computeVisibility, computeProminence } = await import("../../lib/visibility/v3/metrics.ts");
const { splitSeries, isObservedRow } = await import("../../lib/visibility/v3/read-model.ts");

const admin = createClient(cfg.API_URL, cfg.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const deps = defaultDeps({ supabase: admin, extraTickJobs: [] });
const WS = "8393f92c-dc67-4dea-83dc-358b38427974";
process.env.VISIBILITY_V3_ENABLED = "false";
process.env.VISIBILITY_V3_WORKSPACES = WS;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const startedAt = Date.now();
const { data: user } = await admin.from("workspace_members").select("user_id").eq("workspace_id", WS).limit(1).single();
const res = await enqueueOnDemandBatch({ workspaceId: WS, kind: "on_demand", requestedBy: user.user_id }, deps);
if (!res.ok) throw new Error(`enqueue failed: ${res.reason} ${res.message ?? ""}`);
console.log(`[api round] queued batch ${res.batchId}, ${res.runs} runs`);

const runsFor = async () => (await admin.from("visibility_runs").select("*").eq("batch_id", res.batchId)).data ?? [];
for (let pass = 1; pass <= 60; pass += 1) {
  const runs = await runsFor();
  const open = runs.filter((r) => ["queued", "submitted", "running", "analysing"].includes(r.status));
  console.log(`[api round] pass ${pass}: ${open.length} open · ` + runs.map((r) => `${r.engine}=${r.status}(${r.delivered_count}/${r.expected_count})`).join(" "));
  if (open.length === 0) break;
  for (const run of open) {
    try {
      if (run.status === "queued") await executeRun(run.id, deps);
      else if (run.status === "submitted") await completeRun(run.id, deps);
    } catch (e) { console.log(`  ${run.engine} error: ${String(e).slice(0, 120)}`); }
  }
  await sleep(10_000);
}
await deps.paidJournal.flush();
const elapsedMinutes = Number(((Date.now() - startedAt) / 60000).toFixed(2));

const loaded = await loadV3Samples(WS, 90, { supabase: admin, now: () => new Date() });
const rows = loaded.rows.filter((r) => r.run.batch_id === res.batchId);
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

const runIds = new Set((await runsFor()).map((r) => r.id));
const { data: spend } = await admin.from("llm_spend_events").select("engine,cost_estimate,run_id").eq("workspace_id", WS);
const rs = (spend ?? []).filter((s) => runIds.has(s.run_id));
const spendByEngine = {};
for (const s of rs) spendByEngine[s.engine] = Number(((spendByEngine[s.engine] ?? 0) + Number(s.cost_estimate ?? 0)).toFixed(4));
const total = Number(rs.reduce((a, b) => a + Number(b.cost_estimate ?? 0), 0).toFixed(4));

const out = { path: "api (on_demand)", elapsedMinutes, visibilityPct: vis.visibility === null ? null : Number(vis.visibility.toFixed(2)),
  mentionedAnswers: vis.mentionedAnswers, analysedAnswers: vis.analysedAnswers,
  prominence: prom.prominence === null ? null : Number(prom.prominence.toFixed(2)), positionUnavailable: prom.positionUnavailable,
  byEngine, spendByEngine, totalSpendUsd: total, perAnswerUsd: vis.analysedAnswers ? Number((total / vis.analysedAnswers).toFixed(4)) : null };
writeFileSync("dry-run/scoring-v3-validation/API-ROUND.json", JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
