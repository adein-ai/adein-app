import { writeFileSync } from "node:fs";
import { localEnv } from "../scan-v3-verification/local-env.mjs";
const cfg = localEnv({ vendors: true });
const { createClient } = await import("@supabase/supabase-js");
const { loadV3Samples } = await import("../../lib/visibility/v3/read-model.ts");
const { headlineEligibleRows, toObservations } = await import("../../lib/visibility/v3/headline.ts");
const { computeVisibility, computeProminence } = await import("../../lib/visibility/v3/metrics.ts");
const admin = createClient(cfg.API_URL, cfg.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const WS = "8393f92c-dc67-4dea-83dc-358b38427974";
const ENGINES = ["chatgpt", "gemini", "perplexity"];

const { data: runs } = await admin.from("visibility_runs")
  .select("id,batch_id,engine,status,scheduled_for,expected_count,delivered_count,created_at,completed_at")
  .eq("workspace_id", WS).order("scheduled_for");
const days = [...new Set(runs.map((r) => r.scheduled_for))].sort();
const rounds = [days.slice(0, 3), days.slice(3, 6), days.slice(6, 9)];

const loaded = await loadV3Samples(WS, 90, { supabase: admin, now: () => new Date() });
const { data: spend } = await admin.from("llm_spend_events").select("engine,stage,cost_estimate,run_id").eq("workspace_id", WS);

const out = { workspace: WS, engines: ENGINES, prompts: 40, rounds: [] };
for (let i = 0; i < rounds.length; i += 1) {
  const dayset = rounds[i];
  const roundRuns = runs.filter((r) => dayset.includes(r.scheduled_for) && ENGINES.includes(r.engine));
  const batchIds = [...new Set(roundRuns.map((r) => r.batch_id))];
  const runIds = new Set(roundRuns.map((r) => r.id));

  const rows = loaded.rows.filter((row) => batchIds.includes(row.run.batch_id) && ENGINES.includes(row.raw.engine));
  const obs = toObservations(headlineEligibleRows(rows));
  const vis = computeVisibility(obs);
  const prom = computeProminence(obs);

  const byEngine = {};
  for (const e of ENGINES) {
    const er = rows.filter((r) => r.raw.engine === e);
    const mentioned = er.filter((r) => r.analysis?.brand_mentioned).length;
    byEngine[e] = {
      method: er[0]?.raw.collection_method ?? "-",
      answers: er.length,
      mentioned,
      mentionRatePct: er.length ? Number(((mentioned / er.length) * 100).toFixed(2)) : null,
    };
  }
  const rSpend = spend.filter((s) => runIds.has(s.run_id));
  const spendByEngine = {};
  for (const s of rSpend) spendByEngine[s.engine] = Number(((spendByEngine[s.engine] ?? 0) + Number(s.cost_estimate ?? 0)).toFixed(4));

  const starts = roundRuns.map((r) => new Date(r.created_at).getTime());
  const ends = roundRuns.filter((r) => r.completed_at).map((r) => new Date(r.completed_at).getTime());
  out.rounds.push({
    round: i + 1,
    days: dayset,
    wallClockMinutes: ends.length ? Number(((Math.max(...ends) - Math.min(...starts)) / 60000).toFixed(2)) : null,
    visibilityPct: vis.visibility === null ? null : Number(vis.visibility.toFixed(2)),
    mentionedAnswers: vis.mentionedAnswers,
    analysedAnswers: vis.analysedAnswers,
    prominence: prom.prominence === null ? null : Number(prom.prominence.toFixed(2)),
    positionUnavailable: prom.positionUnavailable,
    byEngine,
    spendByEngine,
    roundSpendUsd: Number(rSpend.reduce((s, e) => s + Number(e.cost_estimate ?? 0), 0).toFixed(4)),
  });
}
out.totalSpendUsd = Number(out.rounds.reduce((s, r) => s + r.roundSpendUsd, 0).toFixed(4));
out.totalAnswers = out.rounds.reduce((s, r) => s + r.analysedAnswers, 0);
writeFileSync("dry-run/scoring-v3-validation/REPORT.json", JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
