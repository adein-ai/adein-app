// Rebuild run 1: tag rows rep 1, re-parse Oxylabs rows from saved raw content, record timeouts.
import { readFileSync, writeFileSync, copyFileSync } from "node:fs";
import path from "node:path";
import { oxylabsText, oxylabsCitations } from "./oxylabs-parse.mjs";
const DIR = path.resolve(process.argv[2]);
const OUT = path.join(DIR, "answers.jsonl");
copyFileSync(OUT, OUT + ".run1-backup");
const input = JSON.parse(readFileSync(path.join(DIR, "input.json"), "utf8"));
const rows = readFileSync(OUT, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)).map(r => ({ rep: 1, ...r }));
const raw = new Map(readFileSync(path.join(DIR, "oxylabs-raw.jsonl"), "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)).filter(x => !x.rep).map(x => [`${x.engine}|${x.prompt_id}`, x.content]));
const fixed = rows.map(r => {
  if (r.method !== "oxylabs" || r.rep !== 1) return r;
  const c = raw.get(`${r.engine}|${r.prompt_id}`);
  if (!c) return r;
  const text = oxylabsText(c);
  return { ...r, ok: !!text, error: text ? undefined : "empty content", text, citations: oxylabsCitations(c), model: c.model ?? c.llm_model ?? null, cost: text ? 0.00135 : 0 };
});
const have = new Set(fixed.map(r => `${r.engine}|${r.method}|${r.prompt_id}`));
const add = [];
for (const p of input.prompts) {
  if (!have.has(`perplexity|oxylabs|${p.id}`)) add.push({ rep: 1, engine: "perplexity", method: "oxylabs", prompt_id: p.id, ok: false, error: "stopped at 4m46s (run 1)", cost: 0 });
  if (!have.has(`perplexity|collector|${p.id}`)) add.push({ rep: 1, engine: "perplexity", method: "collector", prompt_id: p.id, ok: false, error: "timeout, cancelled after 9m", cost: 0, latency_s: 540 });
}
writeFileSync(OUT, [...fixed, ...add].map(r => JSON.stringify(r)).join("\n") + "\n");
const count = {}; for (const r of [...fixed, ...add]) { const k = `${r.engine} ${r.method}`; count[k] ??= { ok: 0, fail: 0 }; r.ok ? count[k].ok++ : count[k].fail++; }
console.log(count);
