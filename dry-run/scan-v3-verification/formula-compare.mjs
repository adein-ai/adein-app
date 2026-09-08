#!/usr/bin/env node
// Standalone OLD vs NEW scoring comparison for ClerAEO scan v3.
// Reads the retained local Supabase data. Writes no product code, changes no rows.
// Usage: node formula-compare.mjs > REPORT.md

import { execFileSync } from "node:child_process";

const CONTAINER = "supabase_db_scan-v3-supabase";

// The comparable neutral-prompt batches, reconstructed to match the published COMPARISON.md.
const BATCHES = {
  "ee8d89c6-9d3a-4420-a32f-1a87aedcc479": { brand: "Dot & Key", label: "onboarding (API)" },
  "54d918b1-7324-4179-96f6-a22d93897ccb": { brand: "Dot & Key", label: "API only" },
  "bf87f2c3-09c7-4af0-aef7-9566f7f858ba": { brand: "Dot & Key", label: "hybrid round 1" },
  "b9403dfc-979d-427d-8090-87b6297f38e3": { brand: "Dot & Key", label: "hybrid round 2" },
  "cba502be-44bb-4219-b736-75e504b41dfa": { brand: "Minimalist", label: "onboarding (API)" },
  "15ecbcfc-b19e-4178-8890-4c34adeadde2": { brand: "Minimalist", label: "hybrid round 1" },
  "85aeaae4-a106-4c6e-b75e-1d99bb43e35e": { brand: "Minimalist", label: "hybrid round 2" },
};

// Retroactive rosters. No roster was seeded during the original run, so closed-denominator SoV
// cannot be computed without one. These are constructed from brands the AI actually named.
const ROSTERS = {
  "Indian D2C peers": ["Minimalist", "The Derma Co", "Plum", "Aqualogica", "Re'equil", "Dr. Sheth's", "Dot & Key"],
  "Top 5 most-named": ["Cetaphil", "CeraVe", "Minimalist", "Neutrogena", "La Roche-Posay", "Dot & Key"],
  "Global derm brands": ["Cetaphil", "CeraVe", "La Roche-Posay", "Neutrogena", "Bioderma", "Avène"],
};

function q(sql) {
  const out = execFileSync("docker", [
    "exec", CONTAINER, "psql", "-U", "postgres", "-d", "postgres", "-t", "-A", "-c", sql,
  ], { encoding: "utf8", maxBuffer: 1024 * 1024 * 64 });
  return JSON.parse(out.trim() || "[]");
}

const ids = Object.keys(BATCHES).map((b) => `'${b}'`).join(",");
const rows = q(`
select coalesce(jsonb_agg(t), '[]'::jsonb) from (
  select r.batch_id::text as batch,
         bp.brand_name    as target,
         r.engine         as engine,
         a.brand_mentioned as mentioned,
         a.brand_position  as position,
         a.brands          as brands
  from visibility_analyses a
  join visibility_raw_answers ra on ra.id = a.raw_answer_id
  join brand_profiles bp on bp.workspace_id = a.workspace_id
  join visibility_runs r  on r.id = a.run_id
  where a.status = 'ok' and not a.indeterminate and ra.is_branded = false
    and r.batch_id::text in (${ids})
) t;`);

// ---------- formulas ----------

// OLD, as shipped: lib/visibility/scoring.ts + aggregator.ts
const W_MENTION = 0.5, W_POSITION = 0.3, W_COVERAGE = 0.2;
function oldScore(set) {
  const eligible = set.length;
  const mentioned = set.filter((r) => r.mentioned);
  const mentionRate = eligible > 0 ? (mentioned.length / eligible) * 100 : 0;
  // NOTE: positions come from mentioned answers only. This is the conditioning defect.
  const positions = mentioned.map((r) => r.position).filter((p) => p !== null && p > 0);
  const positionQuality = positions.length > 0
    ? positions.reduce((s, p) => s + 100 / p, 0) / positions.length
    : 0;
  const engines = new Set(set.map((r) => r.engine));
  const enginesWithMention = new Set(mentioned.map((r) => r.engine));
  const coverage = engines.size > 0 ? (enginesWithMention.size / engines.size) * 100 : 0;
  const composite = mentionRate * W_MENTION + positionQuality * W_POSITION + coverage * W_COVERAGE;
  return { mentionRate, positionQuality, coverage, composite: Number(composite.toFixed(1)) };
}

// NEW, proposed: mention rate headline, plain mean rank, coverage as a count, closed SoV.
function newScore(set, roster) {
  const analysed = set.length;
  const mentioned = set.filter((r) => r.mentioned);
  const visibility = analysed > 0 ? (mentioned.length / analysed) * 100 : null;
  const positions = mentioned.map((r) => r.position).filter((p) => p !== null && p > 0);
  const avgPosition = positions.length > 0
    ? positions.reduce((s, p) => s + p, 0) / positions.length
    : null; // null, never 0
  const engines = new Set(set.map((r) => r.engine));
  const enginesWithMention = new Set(mentioned.map((r) => r.engine));

  // One mention per entity per answer.
  const target = set[0]?.target;
  const rosterSet = new Set((roster || []).filter((n) => n !== target));
  let brandMentions = 0, competitorMentions = 0;
  for (const r of set) {
    const named = new Set((r.brands || []).map((b) => b.name));
    if (r.mentioned) brandMentions += 1;
    for (const c of rosterSet) if (named.has(c)) competitorMentions += 1;
  }
  const denom = brandMentions + competitorMentions;
  const sovClosed = rosterSet.size >= 3 && denom > 0 ? (brandMentions / denom) * 100 : null;

  // Open denominator, for reference only.
  let allBrandMentions = 0;
  for (const r of set) allBrandMentions += new Set((r.brands || []).map((b) => b.name)).size;
  const sovOpen = allBrandMentions > 0 ? (brandMentions / allBrandMentions) * 100 : null;

  return {
    analysed, mentions: mentioned.length, visibility, avgPosition,
    enginesWithMention: enginesWithMention.size, enginesTotal: engines.size,
    sovClosed, sovOpen, competitorMentions,
  };
}

// Wilson 95% interval for a proportion.
function wilson(k, n) {
  if (n === 0) return null;
  const z = 1.96, p = k / n, d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return { lo: Math.max(0, (c - h) * 100), hi: Math.min(100, (c + h) * 100) };
}

// ---------- report ----------

const byBatch = new Map();
for (const r of rows) {
  if (!byBatch.has(r.batch)) byBatch.set(r.batch, []);
  byBatch.get(r.batch).push(r);
}

const f = (v, d = 1) => (v === null || v === undefined ? "n/a" : v.toFixed(d));
const out = [];
out.push("# Scoring formula comparison: current vs proposed\n");
out.push(`Generated ${new Date().toISOString()}. Source: retained local Supabase, neutral prompts only.`);
out.push("No product code was changed and no rows were modified. Scores are recomputed from stored answers.\n");

out.push("## Headline comparison\n");
out.push("| Brand | Round | n | Mentions | OLD composite | NEW visibility | 95% interval |");
out.push("|---|---|---:|---:|---:|---:|---|");
for (const [batch, meta] of Object.entries(BATCHES)) {
  const set = byBatch.get(batch) || [];
  if (!set.length) continue;
  const o = oldScore(set), nw = newScore(set, null);
  const ci = wilson(nw.mentions, nw.analysed);
  out.push(`| ${meta.brand} | ${meta.label} | ${nw.analysed} | ${nw.mentions} | **${f(o.composite)}** | **${f(nw.visibility)}%** | ${ci ? `${f(ci.lo)} to ${f(ci.hi)}` : "n/a"} |`);
}

out.push("\n## What the old formula was adding\n");
out.push("| Brand | Round | Mention rate | Position quality (100/pos) | Coverage % | OLD composite | Inflation vs mention rate |");
out.push("|---|---|---:|---:|---:|---:|---:|");
for (const [batch, meta] of Object.entries(BATCHES)) {
  const set = byBatch.get(batch) || [];
  if (!set.length) continue;
  const o = oldScore(set);
  out.push(`| ${meta.brand} | ${meta.label} | ${f(o.mentionRate)} | ${f(o.positionQuality)} | ${f(o.coverage)} | ${f(o.composite)} | ${f(o.composite - o.mentionRate)} |`);
}

out.push("\n## Position, reported honestly\n");
out.push("| Brand | Round | Mentions | OLD position quality | NEW average rank |");
out.push("|---|---|---:|---:|---|");
for (const [batch, meta] of Object.entries(BATCHES)) {
  const set = byBatch.get(batch) || [];
  if (!set.length) continue;
  const o = oldScore(set), nw = newScore(set, null);
  out.push(`| ${meta.brand} | ${meta.label} | ${nw.mentions} | ${f(o.positionQuality)} | ${nw.avgPosition === null ? "not mentioned" : `${f(nw.avgPosition)}th`} |`);
}

out.push("\n## Closed-denominator SoV, and how much the roster choice moves it\n");
out.push("No roster existed in this data, so these use retroactive rosters built from brands the AI named.\n");
const rosterNames = Object.keys(ROSTERS);
out.push(`| Brand | Round | ${rosterNames.join(" | ")} | Open denominator |`);
out.push(`|---|---|${rosterNames.map(() => "---:").join("|")}|---:|`);
for (const [batch, meta] of Object.entries(BATCHES)) {
  const set = byBatch.get(batch) || [];
  if (!set.length) continue;
  const cells = rosterNames.map((rn) => {
    const s = newScore(set, ROSTERS[rn]);
    return s.sovClosed === null ? "n/a" : `${f(s.sovClosed)}%`;
  });
  const open = newScore(set, null).sovOpen;
  out.push(`| ${meta.brand} | ${meta.label} | ${cells.join(" | ")} | ${f(open)}% |`);
}

out.push("\n## Run-to-run stability (the number that decides whether we can sell trends)\n");
const groups = {};
for (const [batch, meta] of Object.entries(BATCHES)) {
  const set = byBatch.get(batch) || [];
  if (!set.length) continue;
  const key = `${meta.brand}|${meta.label.startsWith("hybrid") ? "hybrid" : "api"}`;
  (groups[key] ||= []).push({ label: meta.label, old: oldScore(set), nw: newScore(set, null) });
}
out.push("| Brand | Method | Rounds | OLD composite spread | NEW visibility spread |");
out.push("|---|---|---:|---:|---:|");
for (const [key, list] of Object.entries(groups)) {
  if (list.length < 2) continue;
  const [brand, method] = key.split("|");
  const olds = list.map((x) => x.old.composite);
  const news = list.map((x) => x.nw.visibility);
  const spread = (a) => Math.max(...a) - Math.min(...a);
  out.push(`| ${brand} | ${method} | ${list.length} | ${f(spread(olds))} pts | ${f(spread(news))} pts |`);
}

console.log(out.join("\n"));
