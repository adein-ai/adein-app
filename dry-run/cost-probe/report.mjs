// Computes benchmark statistics from attempts.jsonl + analyses.jsonl using verified prices.
// Usage: node report.mjs <run-dir>  -> writes results.json and prints a summary
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.argv[2] || path.join(HERE, "2026-09-06-full");
const prices = JSON.parse(readFileSync(path.join(HERE, "prices.json"), "utf8"));
const prompts = JSON.parse(readFileSync(path.join(HERE, "prompts.json"), "utf8"));
const attempts = readFileSync(path.join(DIR, "attempts.jsonl"), "utf8").split("\n").filter(Boolean).map(JSON.parse);
const analyses = readFileSync(path.join(DIR, "analyses.jsonl"), "utf8").split("\n").filter(Boolean).map(JSON.parse);

const P = {
  chatgpt: { in: prices.openai["gpt-5.4-mini"].input_per_m, out: prices.openai["gpt-5.4-mini"].output_per_m, search: prices.openai["gpt-5.4-mini"].web_search_per_call, batch: null },
  claude: { in: prices.anthropic["claude-sonnet-5"].input_per_m, out: prices.anthropic["claude-sonnet-5"].output_per_m, search: 0, batch: 0.5 },
  perplexity: { in: prices.perplexity.sonar.input_per_m, out: prices.perplexity.sonar.output_per_m, search: prices.perplexity.sonar.request_fee_low_per_call, batch: null },
  gemini: { in: prices.google["gemini-3.8-flash"].input_per_m, out: prices.google["gemini-3.8-flash"].output_per_m, search: prices.google["gemini-3.8-flash"].grounding_per_query, batch: 0.5, batchSearch: 0 },
  analysis: { in: prices.anthropic["claude-haiku-4-5"].input_per_m, out: prices.anthropic["claude-haiku-4-5"].output_per_m },
};
function tokenCost(e, u) { return ((u?.input_tokens || 0) * P[e].in + (u?.output_tokens || 0) * P[e].out) / 1e6; }
function searchCost(e, units) { return (units || 0) * P[e].search; }

const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
const pct = (a, q) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)]; };
const r4 = x => x == null ? null : Math.round(x * 10000) / 10000;

const anByS = Object.fromEntries(analyses.map(a => [a.sample_id, a]));
const engines = ["chatgpt", "claude", "perplexity", "gemini"];
const samples = {};
for (const a of attempts) {
  const s = samples[a.sample_id] ||= { sample_id: a.sample_id, engine: a.engine, prompt_id: a.prompt_id, rep: a.rep, attempts: 0, errors: 0, ok: null };
  s.attempts++;
  if (a.status === "ok") s.ok = a; else s.errors++;
}
const rows = Object.values(samples).map(s => {
  const a = s.ok; const an = anByS[s.sample_id];
  const tc = a ? tokenCost(s.engine, a.usage) : 0;
  const sc = a ? searchCost(s.engine, a.billable_search_units) : 0;
  const calc = a ? tc + sc : 0;
  const provider = a?.provider_cost_usd ?? null;
  const gen = provider ?? calc;
  const anCost = an && an.status === "ok" ? ((an.usage.input_tokens * P.analysis.in + an.usage.output_tokens * P.analysis.out) / 1e6) : (an ? 0 : null);
  const usable = !!a && !a.truncated && an?.status === "ok" && !an?.missing_evidence;
  const pr = prompts.find(p => p.id === s.prompt_id);
  return { ...s, ok: !!a, model_id: a?.model_id ?? null, category: pr.category, complexity: pr.complexity, intent: pr.intent, input_tokens: a?.usage.input_tokens ?? null, output_tokens: a?.usage.output_tokens ?? null, reasoning_tokens: a?.usage.reasoning_tokens ?? null, search_used: a?.search_used ?? null, search_units: a?.billable_search_units ?? null, citations: a?.citation_count ?? null, truncated: a?.truncated ?? null, latency_ms: a?.latency_ms ?? null, token_cost: r4(tc), search_cost: r4(sc), calc_cost: r4(calc), provider_cost: provider, gen_cost: r4(gen), analysis_cost: anCost == null ? null : r4(anCost), analysis_status: an?.status ?? "missing", brands_found: an?.brands_found ?? null, usable, total_cost: r4(gen + (anCost || 0)) };
});

const perEngine = {};
for (const e of engines) {
  const rs = rows.filter(r => r.engine === e);
  const oks = rs.filter(r => r.ok);
  const usable = rs.filter(r => r.usable);
  const costs = oks.map(r => r.total_cost);
  const maxRow = oks.reduce((m, r) => (!m || r.total_cost > m.total_cost ? r : m), null);
  const totalSpend = oks.reduce((s, r) => s + r.total_cost, 0);
  perEngine[e] = {
    model_id: oks[0]?.model_id ?? null, grounded: e !== "claude" ? "grounded" : "model-only",
    samples: rs.length, attempts: rs.reduce((s, r) => s + r.attempts, 0), successful: oks.length, usable: usable.length,
    retry_rate: r4(rs.reduce((s, r) => s + r.errors, 0) / rs.reduce((s, r) => s + r.attempts, 0)), sample_failure_rate: r4(rs.filter(r => !r.ok).length / rs.length),
    truncation_rate: r4(oks.filter(r => r.truncated).length / oks.length), analysis_failure_rate: r4(oks.filter(r => r.analysis_status !== "ok").length / oks.length),
    missing_evidence_rate: r4(oks.filter(r => r.brands_found === 0).length / oks.length),
    mean_input_tokens: Math.round(mean(oks.map(r => r.input_tokens))), mean_output_tokens: Math.round(mean(oks.map(r => r.output_tokens))), mean_reasoning_tokens: e === "claude" ? null : Math.round(mean(oks.map(r => r.reasoning_tokens || 0))),
    grounding_rate: e === "claude" ? null : r4(oks.filter(r => r.search_used).length / oks.length), mean_searches: e === "claude" ? null : r4(mean(oks.map(r => r.search_units))), mean_citations: r4(mean(oks.map(r => r.citations))),
    mean_latency_ms: Math.round(mean(oks.map(r => r.latency_ms))),
    mean_gen_cost: r4(mean(oks.map(r => r.gen_cost))), mean_token_cost: r4(mean(oks.map(r => r.token_cost))), mean_search_cost: r4(mean(oks.map(r => r.search_cost))), mean_analysis_cost: r4(mean(oks.map(r => r.analysis_cost || 0))),
    mean_cost: r4(mean(costs)), median_cost: r4(pct(costs, 0.5)), p95_cost: r4(pct(costs, 0.95)), max_cost: r4(maxRow?.total_cost), max_cost_prompt: maxRow?.prompt_id ?? null,
    cost_per_attempted_sample: r4(totalSpend / rs.length), cost_per_usable_sample: r4(totalSpend / (usable.length || 1)),
    total_spend_usd: r4(totalSpend), provider_reported: e === "perplexity",
  };
}
const byCat = {}, byCx = {};
for (const r of rows.filter(r => r.ok)) { (byCat[r.category] ||= {})[r.engine] ||= []; byCat[r.category][r.engine].push(r.total_cost); (byCx[r.complexity] ||= {})[r.engine] ||= []; byCx[r.complexity][r.engine].push(r.total_cost); }
const agg = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([e, c]) => [e, r4(mean(c))]))]));

// Projections
const perAnswer = Object.fromEntries(engines.map(e => [e, perEngine[e].mean_cost]));
const perAnswerGen = Object.fromEntries(engines.map(e => [e, perEngine[e].mean_gen_cost]));
const sum4 = engines.reduce((s, e) => s + perAnswer[e], 0);
const plans = { standard: { price: 29, prompts: 30, cadence_days: 7 }, pro: { price: 59, prompts: 60, cadence_days: 3 } };
function monthly(plan, days) { const p = plans[plan]; const runs = days / p.cadence_days; const perEngineSamples = p.prompts * runs; return { runs, samples_per_engine: perEngineSamples, total_samples: perEngineSamples * 4, llm_cost: perEngineSamples * sum4, by_engine: Object.fromEntries(engines.map(e => [e, r4(perEngineSamples * perAnswer[e])])) }; }
// Stress: +50% output tokens on all, gemini searches +1 per answer, retries 10% regenerations
const stressPerAnswer = Object.fromEntries(engines.map(e => { const pe = perEngine[e]; const out = pe.mean_output_tokens * 1.5; const inp = pe.mean_input_tokens; let c = (inp * P[e].in + out * P[e].out) / 1e6; if (e === "gemini") c += (pe.mean_searches + 1) * P.gemini.search; else if (e !== "claude") c += pe.mean_search_cost; c += pe.mean_analysis_cost; return [e, r4(c * 1.1)]; }));
const stress4 = engines.reduce((s, e) => s + stressPerAnswer[e], 0);
// Batch savings where verified: claude tokens 50%, gemini tokens 50% (search fee unchanged), analysis (haiku batch) 50%
const batchPerAnswer = Object.fromEntries(engines.map(e => { const pe = perEngine[e]; let c = pe.mean_gen_cost; if (e === "claude") c = pe.mean_token_cost * 0.5; if (e === "gemini") c = pe.mean_token_cost * 0.5 + pe.mean_search_cost; c += pe.mean_analysis_cost * 0.5; return [e, r4(c)]; }));
const batch4 = engines.reduce((s, e) => s + batchPerAnswer[e], 0);

const out = { benchmark_id: attempts[0].benchmark_id, config: JSON.parse(readFileSync(path.join(DIR, "config.json"), "utf8")), prices_verified_on: prices.verified_on, totals: { samples: rows.length, attempts: attempts.length, successful: rows.filter(r => r.ok).length, usable: rows.filter(r => r.usable).length, generation_spend_usd: r4(rows.reduce((s, r) => s + (r.gen_cost || 0), 0)), analysis_spend_usd: r4(rows.reduce((s, r) => s + (r.analysis_cost || 0), 0)), total_spend_usd: r4(rows.reduce((s, r) => s + (r.total_cost || 0), 0)) }, per_engine: perEngine, by_category: agg(byCat), by_complexity: agg(byCx), per_answer_cost: { base: perAnswer, base_generation_only: perAnswerGen, stress: stressPerAnswer, batch_verified_only: batchPerAnswer, four_engine_base: r4(sum4), four_engine_stress: r4(stress4), four_engine_batch: r4(batch4) }, projections: { standard_30d: monthly("standard", 30), standard_31d: monthly("standard", 31), standard_avg_month: monthly("standard", 30.44), pro_30d: monthly("pro", 30), pro_31d: monthly("pro", 31), formulas: { samples_per_engine: "prompts * (days / cadence_days)", llm_cost: "samples_per_engine * sum(mean_cost per engine incl. analysis)", stress: "output tokens x1.5, gemini +1 search/answer, x1.1 retry regenerations", batch: "50% on Claude and Gemini tokens and Haiku analysis only; OpenAI and Perplexity unchanged; Gemini search fee unchanged" } }, samples: rows };
writeFileSync(path.join(DIR, "results.json"), JSON.stringify(out, null, 2));
console.log(JSON.stringify({ totals: out.totals, per_engine: Object.fromEntries(engines.map(e => [e, (({ model_id, successful, usable, mean_cost, median_cost, p95_cost, max_cost, max_cost_prompt, mean_input_tokens, mean_output_tokens, mean_reasoning_tokens, mean_searches, grounding_rate, mean_citations, truncation_rate, retry_rate, mean_analysis_cost, cost_per_usable_sample, mean_latency_ms }) => ({ model_id, successful, usable, mean_cost, median_cost, p95_cost, max_cost, max_cost_prompt, mean_input_tokens, mean_output_tokens, mean_reasoning_tokens, mean_searches, grounding_rate, mean_citations, truncation_rate, retry_rate, mean_analysis_cost, cost_per_usable_sample, mean_latency_ms }))(perEngine[e])])), by_category: out.by_category, by_complexity: out.by_complexity, per_answer: out.per_answer_cost, projections: { standard_avg: out.projections.standard_avg_month, standard_31: out.projections.standard_31d.llm_cost, pro_30: out.projections.pro_30d, pro_31: out.projections.pro_31d.llm_cost } }, null, 1));
