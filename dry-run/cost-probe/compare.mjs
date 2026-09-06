// Compares variant runs against the baseline run per engine: cost, usage, brand overlap, consistency.
// Usage: node compare.mjs  -> writes downgrade-comparison.json and prints a table
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const prices = JSON.parse(readFileSync(path.join(HERE, "prices.json"), "utf8"));
const PRICE = {
  "gpt-5.4-mini": { in: 0.75, out: 4.5, search: 0.01 }, "gpt-4.1-mini": { in: 0.40, out: 1.60, search: 0.01 },
  "claude-sonnet-5": { in: 2, out: 10, search: 0 }, "claude-haiku-4-5": { in: 1, out: 5, search: 0 },
};
const HAIKU = { in: 1, out: 5 };
const RUNS = [
  { key: "chatgpt_baseline", engine: "chatgpt", label: "gpt-5.4-mini, search medium, reasoning low (baseline)", dir: "2026-09-06-full", price: "gpt-5.4-mini" },
  { key: "chatgpt_searchlow", engine: "chatgpt", label: "gpt-5.4-mini, search low, reasoning low", dir: "2026-09-06-chatgpt-low", price: "gpt-5.4-mini" },
  { key: "chatgpt_noreasoning", engine: "chatgpt", label: "gpt-5.4-mini, search medium, no reasoning param", dir: "2026-09-06-chatgpt-54mini-noreasoning", price: "gpt-5.4-mini" },
  { key: "chatgpt_41mini", engine: "chatgpt", label: "gpt-4.1-mini, search medium", dir: "2026-09-06-chatgpt-41mini", price: "gpt-4.1-mini" },
  { key: "chatgpt_collector", engine: "chatgpt", label: "chatgpt.com via Bright Data collector, country IN", dir: "2026-09-06-brightdata-pilot", price: "collector" },
  { key: "claude_baseline", engine: "claude", label: "claude-sonnet-5, model-only (baseline)", dir: "2026-09-06-full", price: "claude-sonnet-5" },
  { key: "claude_haiku", engine: "claude", label: "claude-haiku-4-5, model-only", dir: "2026-09-06-claude-haiku", price: "claude-haiku-4-5" },
];
const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\b(the|inc|ltd|co|company|india)\b/g, "").trim();
const load = (dir, f) => existsSync(path.join(HERE, dir, f)) ? readFileSync(path.join(HERE, dir, f), "utf8").split("\n").filter(Boolean).map(JSON.parse) : [];
const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
const r4 = x => x == null ? null : Math.round(x * 10000) / 10000;
const jac = (A, B) => { const a = new Set(A), b = new Set(B); if (!a.size && !b.size) return 1; let i = 0; for (const x of a) if (b.has(x)) i++; return i / (a.size + b.size - i); };

const data = {};
for (const run of RUNS) {
  const att = load(run.dir, "attempts.jsonl").filter(a => a.status === "ok" && a.engine === run.engine);
  const an = Object.fromEntries(load(run.dir, "analyses.jsonl").filter(a => a.engine === run.engine).map(a => [a.sample_id, a]));
  if (!att.length) { data[run.key] = { ...run, missing: true }; continue; }
  const rows = att.map(a => { const x = an[a.sample_id]; const p = PRICE[run.price]; const gen = run.price === "collector" ? (a.provider_cost_usd ?? 0.0015) : (a.usage.input_tokens * p.in + a.usage.output_tokens * p.out) / 1e6 + (a.billable_search_units || 0) * p.search; const anc = x?.status === "ok" ? (x.usage.input_tokens * HAIKU.in + x.usage.output_tokens * HAIKU.out) / 1e6 : 0; const brands = x?.status === "ok" ? (x.result?.brands || []).map(b => ({ n: norm(b.name), pos: b.position })) : []; return { pid: a.prompt_id, rep: a.rep, gen, anc, total: gen + anc, inp: a.usage.input_tokens || 0, out: a.usage.output_tokens || 0, reasoning: a.usage.reasoning_tokens || 0, tat: a.job_tat_seconds || null, shopping: a.shopping_visible ? 1 : 0, sources: a.search_sources_count ?? null, search: !!a.search_used, units: a.billable_search_units || 0, cites: a.citation_count, chars: a.answer_chars, trunc: !!a.truncated, brands, top: brands.slice().sort((p, q) => (p.pos ?? 99) - (q.pos ?? 99))[0]?.n ?? null, anOk: x?.status === "ok" }; });
  // per-prompt brand sets across reps
  const byP = {}; for (const r of rows) (byP[r.pid] ||= []).push(r);
  const promptSets = Object.fromEntries(Object.entries(byP).map(([pid, rs]) => [pid, { union: [...new Set(rs.flatMap(r => r.brands.map(b => b.n)))], reps: rs.map(r => r.brands.map(b => b.n)), tops: rs.map(r => r.top) }]));
  const withinRep = mean(Object.values(promptSets).flatMap(s => { const o = []; for (let i = 0; i < s.reps.length; i++) for (let j = i + 1; j < s.reps.length; j++) o.push(jac(s.reps[i], s.reps[j])); return o; }));
  data[run.key] = { ...run, samples: rows.length, mean_gen_cost: r4(mean(rows.map(r => r.gen))), mean_analysis_cost: r4(mean(rows.map(r => r.anc))), mean_total_cost: r4(mean(rows.map(r => r.total))), mean_input_tokens: Math.round(mean(rows.map(r => r.inp))), mean_output_tokens: Math.round(mean(rows.map(r => r.out))), mean_reasoning_tokens: Math.round(mean(rows.map(r => r.reasoning))), search_rate: r4(mean(rows.map(r => r.search ? 1 : 0))), mean_search_units: r4(mean(rows.map(r => r.units))), mean_citations: r4(mean(rows.map(r => r.cites))), mean_answer_chars: Math.round(mean(rows.map(r => r.chars))), truncation_rate: r4(mean(rows.map(r => r.trunc ? 1 : 0))), analysis_ok_rate: r4(mean(rows.map(r => r.anOk ? 1 : 0))), mean_brands_per_answer: r4(mean(rows.map(r => r.brands.length))), zero_brand_rate: r4(mean(rows.map(r => r.brands.length === 0 ? 1 : 0))), within_config_rep_consistency: r4(withinRep), mean_job_tat_seconds: r4(mean(rows.map(r => r.tat).filter(x => x != null))), shopping_panel_rate: r4(mean(rows.map(r => r.shopping))), mean_search_sources: r4(mean(rows.map(r => r.sources).filter(x => x != null))), promptSets };
}
// overlap vs baseline
for (const run of RUNS) {
  const d = data[run.key]; if (d.missing || run.key.endsWith("_baseline")) continue;
  const base = data[run.engine + "_baseline"];
  const pids = Object.keys(base.promptSets).filter(p => d.promptSets[p]);
  const recall = mean(pids.map(p => { const b = base.promptSets[p].union; if (!b.length) return null; const v = new Set(d.promptSets[p].union); return b.filter(x => v.has(x)).length / b.length; }).filter(x => x != null));
  const jaccard = mean(pids.map(p => jac(base.promptSets[p].union, d.promptSets[p].union)));
  const topAgree = mean(pids.map(p => { const bt = base.promptSets[p].tops.filter(Boolean), vt = d.promptSets[p].tops.filter(Boolean); if (!bt.length || !vt.length) return null; const mode = a => [...a.reduce((m, x) => m.set(x, (m.get(x) || 0) + 1), new Map())].sort((x, y) => y[1] - x[1])[0][0]; return mode(bt) === mode(vt) ? 1 : 0; }).filter(x => x != null));
  const newBrands = mean(pids.map(p => { const b = new Set(base.promptSets[p].union); return d.promptSets[p].union.filter(x => !b.has(x)).length; }));
  Object.assign(d, { vs_baseline: { brand_recall_of_baseline: r4(recall), brand_jaccard: r4(jaccard), top_brand_agreement: r4(topAgree), mean_new_brands_not_in_baseline: r4(newBrands), prompts_compared: pids.length } });
}
// monthly deltas
for (const run of RUNS) { const d = data[run.key]; if (d.missing) continue; const base = data[run.engine + "_baseline"]; d.monthly = { standard_130: r4(d.mean_total_cost * 130.46), pro_600: r4(d.mean_total_cost * 600), pro_saving_vs_baseline: r4((base.mean_total_cost - d.mean_total_cost) * 600), standard_saving_vs_baseline: r4((base.mean_total_cost - d.mean_total_cost) * 130.46) }; }
const out = Object.fromEntries(Object.entries(data).map(([k, v]) => { const { promptSets, ...rest } = v; return [k, rest]; }));
writeFileSync(path.join(HERE, "downgrade-comparison.json"), JSON.stringify(out, null, 2));
for (const [k, v] of Object.entries(out)) console.log(k, v.missing ? "MISSING" : JSON.stringify({ label: v.label, n: v.samples, total: v.mean_total_cost, gen: v.mean_gen_cost, inp: v.mean_input_tokens, out: v.mean_output_tokens, search: v.search_rate, units: v.mean_search_units, cites: v.mean_citations, chars: v.mean_answer_chars, brands: v.mean_brands_per_answer, zero: v.zero_brand_rate, consist: v.within_config_rep_consistency, vs: v.vs_baseline, monthly: v.monthly }));
