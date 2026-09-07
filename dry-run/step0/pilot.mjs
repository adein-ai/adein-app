// Step 0 pilots (2026-09-07): capture real collector record schemas per engine (country IN, free tier),
// and measure grounded Claude with max_uses 1 + user_location. Writes JSON to dry-run/step0/. Never prints keys.
import { readFileSync, writeFileSync, appendFileSync } from "node:fs";
const env = Object.fromEntries(readFileSync(".env.local","utf8").split("\n").filter(l=>l&&!l.startsWith("#")&&l.includes("=")).map(l=>[l.slice(0,l.indexOf("=")).trim(),l.slice(l.indexOf("=")+1).trim()]));
const H = { Authorization: `Bearer ${env.BRIGHT_DATA_API_TOKEN}`, "Content-Type": "application/json" };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => { const s = `[${new Date().toISOString()}] ${a.join(" ")}`; console.log(s); appendFileSync("dry-run/step0/pilot.log", s + "\n"); };
const PROMPTS = ["Which sunscreen is best for oily skin in India?", "Best budget wireless earbuds under 3000 rupees"];
const ENGINES = {
  perplexity: { ds: "gd_m7dhdot1vw9a7gc1n", url: "https://www.perplexity.ai" },
  gemini:     { ds: "gd_mbz66arm2mf9cu856y", url: "https://gemini.google.com" },
  copilot:    { ds: "gd_m7di5jy6s9geokz8w", url: "https://copilot.microsoft.com" },
  ai_mode:    { ds: "gd_mcswdt6z2elth3zqr2", url: "https://www.google.com" },
};
async function trigger(key, e) {
  const inputs = PROMPTS.map((p, i) => ({ url: e.url, prompt: p, country: "IN", index: i + 1 }));
  const r = await fetch(`https://api.brightdata.com/datasets/v3/trigger?dataset_id=${e.ds}&format=json&include_errors=true`, { method: "POST", headers: H, body: JSON.stringify(inputs) });
  const t = await r.json().catch(() => null);
  log(key, "trigger", r.status, JSON.stringify(t).slice(0, 300));
  return t?.snapshot_id ? { key, e, snapshot: t.snapshot_id, submitted: Date.now() } : null;
}
async function poll(job) {
  for (let i = 0; i < 80; i++) {
    await sleep(15000);
    const pr = await (await fetch(`https://api.brightdata.com/datasets/v3/progress/${job.snapshot}`, { headers: H })).json();
    if (i % 4 === 0) log(job.key, "progress", JSON.stringify(pr).slice(0, 200));
    if (pr.status === "ready" || pr.status === "failed") { job.progress = pr; break; }
  }
  job.tat_s = Math.round((Date.now() - job.submitted) / 1000);
  const s = await fetch(`https://api.brightdata.com/datasets/v3/snapshot/${job.snapshot}?format=json`, { headers: H });
  let recs = await s.json().catch(() => null); if (recs && !Array.isArray(recs)) recs = [recs];
  writeFileSync(`dry-run/step0/collector-${job.key}.json`, JSON.stringify({ engine: job.key, dataset_id: job.e.ds, snapshot_id: job.snapshot, tat_s: job.tat_s, progress: job.progress, records: recs }, null, 2));
  const keys = recs?.[0] ? Object.keys(recs[0]).join(",") : "none";
  log(job.key, "done", job.progress?.status, "tat", job.tat_s + "s", "records", recs?.length, "keys:", keys.slice(0, 600));
}
async function claudePilot() {
  const out = [];
  for (const p of PROMPTS.concat(["Top 3 running shoes for beginners in India"])) {
    const t0 = Date.now();
    const body = { model: env.ANTHROPIC_MODEL || "claude-sonnet-5", max_tokens: 2000, system: "You are a helpful assistant. The user is in IN. Answer in en.",
      messages: [{ role: "user", content: p }],
      tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 1, user_location: { type: "approximate", country: "IN", timezone: "Asia/Kolkata" } }] };
    const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "Content-Type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" }, body: JSON.stringify(body) });
    const b = await r.json();
    const rec = { prompt: p, status: r.status, latency_ms: Date.now() - t0, model: b.model, stop_reason: b.stop_reason, usage: b.usage, block_types: (b.content || []).map(c => c.type), error: b.error || null,
      text: (b.content || []).filter(c => c.type === "text").map(c => c.text).join(""), citations: [...new Set((b.content || []).flatMap(c => c.citations || []).map(c => c.url))],
      search_queries: (b.content || []).filter(c => c.type === "server_tool_use").map(c => c.input?.query), search_result_count: (b.content || []).filter(c => c.type === "web_search_tool_result").map(c => Array.isArray(c.content) ? c.content.length : c.content) };
    out.push(rec);
    log("claude", r.status, "searches", JSON.stringify(b.usage?.server_tool_use), "in/out", b.usage?.input_tokens, b.usage?.output_tokens, "cites", rec.citations.length, "stop", b.stop_reason, b.error ? JSON.stringify(b.error).slice(0, 200) : "");
  }
  writeFileSync("dry-run/step0/claude-grounded.json", JSON.stringify(out, null, 2));
}
const jobs = (await Promise.all(Object.entries(ENGINES).map(([k, e]) => trigger(k, e)))).filter(Boolean);
await Promise.all([claudePilot(), ...jobs.map(poll)]);
log("ALL DONE");
