#!/usr/bin/env node
// Why does a brand's visibility swing between identical runs, and what kills it?
// Uses ONLY real vendor answers. Three replicate pairs: the same prompts and engines run twice.
// For every brand the AI named (not just the target), we ask: did it survive into the second run,
// and does its POSITION in the first run predict that?

import { execFileSync } from "node:child_process";
const CONTAINER = "supabase_db_scan-v3-supabase";

const PAIRS = [
  { brand: "Minimalist", a: "15ecbcfc-b19e-4178-8890-4c34adeadde2", b: "85aeaae4-a106-4c6e-b75e-1d99bb43e35e", label: "hybrid r1 vs r2" },
  { brand: "Dot & Key",  a: "bf87f2c3-09c7-4af0-aef7-9566f7f858ba", b: "b9403dfc-979d-427d-8090-87b6297f38e3", label: "hybrid r1 vs r2" },
  { brand: "CeraVe",     a: "71c2055b-3859-4955-a040-5959c644cb66", b: "bc346931-ce7d-4f34-8117-75d8acab5d6c", label: "onboarding vs run-now (both API)" },
];

function q(sql) {
  const out = execFileSync("docker", ["exec", CONTAINER, "psql", "-U", "postgres", "-d", "postgres",
    "-t", "-A", "-c", sql], { encoding: "utf8", maxBuffer: 1024 * 1024 * 256 });
  return JSON.parse(out.trim() || "[]");
}

const all = PAIRS.flatMap((p) => [p.a, p.b]).map((b) => `'${b}'`).join(",");
const rows = q(`
select coalesce(jsonb_agg(t),'[]'::jsonb) from (
  select r.batch_id::text as batch, ra.prompt_hash as prompt, r.engine as engine,
         a.brands as brands, length(ra.answer_text) as chars, ra.search_used as search_used
  from visibility_analyses a
  join visibility_raw_answers ra on ra.id=a.raw_answer_id
  join visibility_runs r on r.id=a.run_id
  where a.status='ok' and not a.indeterminate and ra.is_branded=false
    and r.batch_id::text in (${all})
) t;`);

const idx = new Map(); // batch|prompt|engine -> {brands:Map(name->pos), n, chars}
for (const r of rows) {
  const key = `${r.batch}|${r.prompt}|${r.engine}`;
  const m = new Map();
  for (const b of r.brands || []) if (!m.has(b.name)) m.set(b.name, b.position ?? null);
  idx.set(key, { brands: m, n: (r.brands || []).length, chars: r.chars, search: r.search_used });
}

// Build brand-cell observations across replicate pairs.
const obs = []; // {posA, survived, listA, listB, engine, brand}
const listPairs = [];
for (const p of PAIRS) {
  for (const key of idx.keys()) {
    if (!key.startsWith(p.a + "|")) continue;
    const rest = key.slice(p.a.length + 1);
    const A = idx.get(key), B = idx.get(`${p.b}|${rest}`);
    if (!B) continue;
    const engine = rest.split("|")[1];
    listPairs.push({ engine, a: A.n, b: B.n, charsA: A.chars, charsB: B.chars, searchA: A.search, searchB: B.search });
    for (const [name, pos] of A.brands) {
      obs.push({ brand: name, engine, posA: pos, survived: B.brands.has(name) });
    }
  }
}

const out = [];
out.push("# Why visibility swings between identical runs\n");
out.push(`Real vendor answers only. ${listPairs.length} (prompt x engine) cells, each run twice with identical inputs.`);
out.push(`${obs.length} brand observations tracked across the two runs.\n`);

// ---- 1. survival by position ----
out.push("## 1. Position in run 1 predicts whether you survive into run 2\n");
const bands = [[1,1,"1st"],[2,2,"2nd"],[3,3,"3rd"],[4,5,"4th-5th"],[6,8,"6th-8th"],[9,99,"9th or lower"]];
out.push("| Position in run 1 | Brand observations | Still there in run 2 | Dropped out |");
out.push("|---|---:|---:|---:|");
for (const [lo, hi, label] of bands) {
  const set = obs.filter((o) => o.posA !== null && o.posA >= lo && o.posA <= hi);
  if (!set.length) continue;
  const kept = set.filter((o) => o.survived).length;
  out.push(`| ${label} | ${set.length} | ${((kept/set.length)*100).toFixed(0)}% | **${(((set.length-kept)/set.length)*100).toFixed(0)}%** |`);
}
const withPos = obs.filter((o) => o.posA !== null);
const keptAll = withPos.filter((o) => o.survived).length;
out.push(`| **All** | ${withPos.length} | ${((keptAll/withPos.length)*100).toFixed(0)}% | **${(((withPos.length-keptAll)/withPos.length)*100).toFixed(0)}%** |`);

// ---- 2. list length volatility ----
out.push("\n## 2. The answer names a different number of brands each time\n");
const deltas = listPairs.map((l) => Math.abs(l.a - l.b));
const meanDelta = deltas.reduce((s,x)=>s+x,0)/deltas.length;
const sameLen = deltas.filter((d)=>d===0).length;
out.push(`| Metric | Value |`);
out.push(`|---|---:|`);
out.push(`| Mean change in brand-list length between identical runs | **${meanDelta.toFixed(1)} brands** |`);
out.push(`| Cells where the list length was identical | ${((sameLen/deltas.length)*100).toFixed(0)}% |`);
out.push(`| Largest swing observed | ${Math.max(...deltas)} brands |`);

// ---- 3. per engine ----
out.push("\n## 3. Which engines are unstable\n");
out.push("| Engine | Brand observations | Dropped out between runs | Mean list-length change |");
out.push("|---|---:|---:|---:|");
const engines = [...new Set(obs.map((o)=>o.engine))].sort();
for (const e of engines) {
  const set = obs.filter((o)=>o.engine===e && o.posA!==null);
  const dropped = set.filter((o)=>!o.survived).length;
  const ls = listPairs.filter((l)=>l.engine===e);
  const md = ls.length ? ls.reduce((s,l)=>s+Math.abs(l.a-l.b),0)/ls.length : 0;
  out.push(`| ${e} | ${set.length} | **${set.length?((dropped/set.length)*100).toFixed(0):0}%** | ${md.toFixed(1)} |`);
}

// ---- 4. degenerate answers ----
out.push("\n## 4. Degenerate answers polluting the denominator\n");
const degen = [];
for (const [key, v] of idx) if (v.chars < 600) degen.push({ key, chars: v.chars, search: v.search, n: v.n });
out.push(`Answers under 600 characters: **${degen.length}** of ${idx.size} cells.`);
if (degen.length) {
  out.push("\n| Engine | Chars | Search used | Brands named |");
  out.push("|---|---:|---|---:|");
  for (const d of degen.slice(0, 10)) {
    const parts = d.key.split("|");
    out.push(`| ${parts[2]} | ${d.chars} | ${d.search === null ? "unknown" : d.search ? "yes" : "**no**"} | ${d.n} |`);
  }
}
out.push("\nThese count as a legitimate 'brand not mentioned' today. They are not comparable observations.");

console.log(out.join("\n"));
