// Bright Data ChatGPT collector pilot: 30 prompts x N reps, country IN, async jobs, TAT logged.
// Usage: node bd-run.mjs [reps]   -> dry-run/cost-probe/2026-09-06-brightdata-pilot/attempts.jsonl (same shape as API attempts)
import { readFileSync, writeFileSync, appendFileSync, existsSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "../..");
const envRaw = readFileSync(path.join(REPO, ".env.local"), "utf8");
const env = Object.fromEntries(envRaw.split("\n").filter(l => l && !l.startsWith("#") && l.includes("=")).map(l => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]));
const H = { Authorization: `Bearer ${env.BRIGHT_DATA_API_TOKEN}`, "Content-Type": "application/json" };
const DS = "gd_m7aof0k82r803d5bjm";
const OUT_DIR = process.env.PROBE_DIR || path.join(HERE, "2026-09-06-brightdata-pilot");
mkdirSync(OUT_DIR, { recursive: true });
const ATTEMPTS = path.join(OUT_DIR, "attempts.jsonl");
const JOBS = path.join(OUT_DIR, "jobs.jsonl");
const REPS = Number(process.argv[2] || 3);
const COUNTRY = "IN";
const CONFIG_VERSION = "chatgpt-collector-brightdata-v1";
const PRICE_PER_RECORD = 0.0015;
const prompts = JSON.parse(readFileSync(path.join(HERE, "prompts.json"), "utf8"));
const sha = s => createHash("sha256").update(s).digest("hex").slice(0, 16);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const done = new Set(existsSync(ATTEMPTS) ? readFileSync(ATTEMPTS, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)).filter(a => a.status === "ok").map(a => a.sample_id) : []);

writeFileSync(path.join(OUT_DIR, "config.json"), JSON.stringify({ benchmark_id: "cost-probe-brightdata-pilot", config_version: CONFIG_VERSION, vendor: "Bright Data", dataset_id: DS, country: COUNTRY, web_search: true, reps: REPS, price_per_record_usd: PRICE_PER_RECORD, free_tier_records_per_month: 5000, prompt_count: prompts.length }, null, 2));

for (let rep = 1; rep <= REPS; rep++) {
  const pending = prompts.filter(p => !done.has(`${p.id}-chatgpt-r${rep}`));
  if (!pending.length) { console.log(`rep ${rep}: already complete`); continue; }
  const inputs = pending.map((p, i) => ({ url: "https://chatgpt.com/", prompt: p.text, country: COUNTRY, web_search: true, index: Number(p.id.slice(1)) }));
  const submitted = new Date();
  const r = await fetch(`https://api.brightdata.com/datasets/v3/trigger?dataset_id=${DS}&format=json`, { method: "POST", headers: H, body: JSON.stringify(inputs) });
  const t = await r.json();
  if (!t.snapshot_id) { console.log(`rep ${rep}: trigger failed`, JSON.stringify(t).slice(0, 300)); continue; }
  console.log(`rep ${rep}: submitted ${inputs.length} prompts, snapshot ${t.snapshot_id} at ${submitted.toISOString()}`);
  let records = null, progress = null;
  for (let i = 0; i < 240; i++) {
    await sleep(15000);
    const pr = await fetch(`https://api.brightdata.com/datasets/v3/progress/${t.snapshot_id}`, { headers: H });
    progress = await pr.json();
    if (progress.status === "ready" || progress.status === "failed") break;
    if (i % 8 === 0) console.log(`  rep ${rep}: ${progress.status} ${((Date.now() - submitted) / 1000).toFixed(0)}s`);
  }
  const ready = new Date();
  if (progress?.status === "ready") { const s = await fetch(`https://api.brightdata.com/datasets/v3/snapshot/${t.snapshot_id}?format=json`, { headers: H }); records = await s.json(); if (!Array.isArray(records)) records = [records]; }
  const job = { rep, snapshot_id: t.snapshot_id, submitted_at: submitted.toISOString(), ready_at: ready.toISOString(), tat_seconds: Math.round((ready - submitted) / 1000), inputs: inputs.length, progress };
  appendFileSync(JOBS, JSON.stringify(job) + "\n");
  console.log(`rep ${rep}: ${progress?.status} in ${job.tat_seconds}s, records ${progress?.records}, errors ${progress?.errors}`);
  const byIndex = new Map((records || []).map(x => [Number(x.index ?? x.input?.index), x]));
  for (const p of pending) {
    const rec = byIndex.get(Number(p.id.slice(1)));
    const base = { benchmark_id: "cost-probe-brightdata-pilot", sample_id: `${p.id}-chatgpt-r${rep}`, prompt_id: p.id, prompt_hash: sha(p.text), category: p.category, intent: p.intent, complexity: p.complexity, rep, engine: "chatgpt", collection_method: "browser_collector", vendor: "brightdata", requested_model: "chatgpt.com consumer interface", endpoint: "brightdata datasets/v3 " + DS, config_version: CONFIG_VERSION, config: { country: COUNTRY, web_search: true }, search_enabled: true, market: COUNTRY, language: "en", attempt: 1, started_at: submitted.toISOString(), snapshot_id: t.snapshot_id, job_tat_seconds: job.tat_seconds };
    if (!rec || rec.error || !(rec.answer_text || "").length) {
      appendFileSync(ATTEMPTS, JSON.stringify({ ...base, status: "error", error: rec ? String(rec.error || rec.warning || "empty answer").slice(0, 300) : "no record returned", guard_cost_usd: 0 }) + "\n"); continue;
    }
    const cites = (rec.citations || []).map(c => c.url).filter(Boolean);
    const row = { ...base, status: "ok", latency_ms: job.tat_seconds * 1000, model_id: rec.model || null, finish: "complete", truncated: false, incomplete_reason: null,
      usage: { input_tokens: null, cached_input_tokens: null, output_tokens: null, reasoning_tokens: null, note: "collector does not report tokens" },
      search_used: !!rec.web_search_triggered, search_queries: rec.web_search_query ? [rec.web_search_query] : [], billable_search_units: null, citation_count: cites.length, citation_urls: [...new Set(cites)], search_sources_count: (rec.search_sources || []).length,
      shopping_visible: !!rec.shopping_visible, shopping_items: Array.isArray(rec.shopping) ? rec.shopping.length : null, ads: Array.isArray(rec.ads) ? rec.ads.length : null, is_map: !!rec.is_map, country_returned: rec.country ?? null, prompt_sent_at: rec.prompt_sent_at ?? null,
      provider_cost_usd: PRICE_PER_RECORD, guard_cost_usd: PRICE_PER_RECORD, answer_chars: rec.answer_text.length, answer: rec.answer_text, answer_markdown: rec.answer_text_markdown ?? null, grounded_label: rec.web_search_triggered ? "grounded" : "model-only" };
    appendFileSync(ATTEMPTS, JSON.stringify(row) + "\n");
  }
  if (rep < REPS) { console.log("  waiting 3 minutes before next repetition"); await sleep(180000); }
}
const all = readFileSync(ATTEMPTS, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l));
console.log(`done: ${all.filter(a => a.status === "ok").length} ok, ${all.filter(a => a.status === "error").length} errors, records billed at list ${(all.filter(a => a.status === "ok").length * PRICE_PER_RECORD).toFixed(3)} USD (free tier)`);
