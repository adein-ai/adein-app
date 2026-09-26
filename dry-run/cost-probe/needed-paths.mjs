// Prints the collector paths that still need a run: fewer than 3 successful repeat runs (rep >= 2)
// and fewer than 6 attempts. Successful = no timeouts inside the 5-minute cap and >= 18/20 delivered.
import { readFileSync } from "node:fs";
import path from "node:path";
const DIR = path.resolve(process.argv[2]);
const input = JSON.parse(readFileSync(path.join(DIR, "input.json"), "utf8"));
const promptText = new Map(input.prompts.map(p => [p.id, p.text]));
const bare = s => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const rows = readFileSync(path.join(DIR, "answers.jsonl"), "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)).filter(r => (r.rep ?? 1) >= 2)
  .map(r => (r.ok && bare(r.text) === bare(promptText.get(r.prompt_id)) ? { ...r, ok: false } : r)); // prompt echo = no answer
const PATHS = { "bd:gemini": ["gemini", "collector"], "bd:perplexity": ["perplexity", "collector"], "oxy:gemini": ["gemini", "oxylabs"], "oxy:perplexity": ["perplexity", "oxylabs"] };
const need = [], status = [];
for (const [key, [engine, method]] of Object.entries(PATHS)) {
  const mine = rows.filter(r => r.engine === engine && r.method === method);
  const reps = [...new Set(mine.map(r => r.rep))];
  const good = reps.filter(rep => { const rs = mine.filter(r => r.rep === rep); return !rs.some(r => /timeout/.test(r.error ?? "")) && rs.filter(r => r.ok).length >= 18; });
  status.push(`${key} ${good.length}/3 ok of ${reps.length} tries`);
  if (good.length < 3 && reps.length < 6) need.push(key);
}
console.error(status.join(" | "));
console.log(need.join(","));
