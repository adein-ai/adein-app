// Gemini + Perplexity: API vs Bright Data collector, same prompts, same market, same day.
// Usage: node collector-vs-api.mjs <dir>   (dir holds input.json; writes answers.jsonl + summary.json)
// API bodies mirror lib/visibility/v3/engines/{gemini,perplexity}.ts. Never prints keys.
import { readFileSync, writeFileSync, appendFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "../..");
const envRaw = readFileSync(path.join(REPO, ".env.local"), "utf8");
const env = Object.fromEntries(envRaw.split("\n").filter(l => l && !l.startsWith("#") && l.includes("=")).map(l => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]));

const DIR = path.resolve(HERE, process.argv[2] || "2026-09-26-collector-vs-api");
const input = JSON.parse(readFileSync(path.join(DIR, "input.json"), "utf8"));
const OUT = path.join(DIR, "answers.jsonl");
const MARKET = input.brand.market, LANGUAGE = input.brand.language;
const SYSTEM = `You are a helpful assistant. The user is in ${MARKET}. Answer in ${LANGUAGE}.`;
const DATASETS = { gemini: "gd_mbz66arm2mf9cu856y", perplexity: "gd_m7dhdot1vw9a7gc1n" };
const START_URLS = { gemini: "https://gemini.google.com", perplexity: "https://www.perplexity.ai" };
const COLLECTOR_PRICE = 0.0015;
const BUDGET_USD = 3; // hard stop: the plan is ~$0.67
const sleep = ms => new Promise(r => setTimeout(r, ms));
let spent = 0;

const done = new Set(existsSync(OUT) ? readFileSync(OUT, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)).filter(a => a.ok).map(a => `${a.engine}|${a.method}|${a.prompt_id}`) : []);
const record = row => { appendFileSync(OUT, JSON.stringify(row) + "\n"); };

// ---- API paths ------------------------------------------------------------------------------
async function geminiApi(p) {
  const t0 = Date.now();
  const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent", {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
    body: JSON.stringify({ system_instruction: { parts: [{ text: SYSTEM }] }, contents: [{ parts: [{ text: p.text }] }],
      tools: [{ google_search: {} }], generationConfig: { maxOutputTokens: 2500, thinkingConfig: { thinkingLevel: "low" } } }) });
  const b = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, error: `http ${r.status}`, latency_s: (Date.now() - t0) / 1000 };
  const c = b.candidates?.[0] ?? {};
  const text = (c.content?.parts ?? []).map(x => x.text ?? "").join("");
  const g = c.groundingMetadata ?? {};
  const searches = (g.webSearchQueries ?? []).length;
  const u = b.usageMetadata ?? {};
  const outTok = (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0);
  const cost = ((u.promptTokenCount ?? 0) * 0.75 + outTok * 3.75) / 1e6 + searches * 0.014;
  return { ok: text.length > 0, text, citations: (g.groundingChunks ?? []).map(x => x.web?.uri).filter(Boolean), searches, cost, latency_s: (Date.now() - t0) / 1000 };
}

async function perplexityApi(p) {
  const t0 = Date.now();
  const body = { model: "sonar", max_tokens: 2500, messages: [{ role: "system", content: SYSTEM }, { role: "user", content: p.text }],
    web_search_options: { user_location: { country: MARKET } } };
  let r;
  for (let attempt = 0; attempt < 4; attempt++) {
    r = await fetch("https://api.perplexity.ai/chat/completions", { method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.PERPLEXITY_API_KEY}` }, body: JSON.stringify(body) });
    if (r.status !== 429) break;
    await sleep(3000 * (attempt + 1));
  }
  const b = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, error: `http ${r.status}`, latency_s: (Date.now() - t0) / 1000 };
  const text = b.choices?.[0]?.message?.content ?? "";
  const u = b.usage ?? {};
  const cost = ((u.prompt_tokens ?? 0) + (u.completion_tokens ?? 0)) / 1e6 + 0.005;
  const citations = Array.isArray(b.citations) ? b.citations : (b.search_results ?? []).map(s => s.url).filter(Boolean);
  return { ok: text.length > 0, text, citations, searches: 1, cost, latency_s: (Date.now() - t0) / 1000 };
}

async function runApi(engine, fn, concurrency) {
  const queue = input.prompts.filter(p => !done.has(`${engine}|api|${p.id}`));
  const worker = async () => {
    for (let p = queue.shift(); p; p = queue.shift()) {
      if (spent >= BUDGET_USD) { console.log(`budget stop at $${spent.toFixed(3)}`); return; }
      const res = await fn(p).catch(e => ({ ok: false, error: String(e.message ?? e).slice(0, 120) }));
      spent += res.cost ?? 0;
      record({ engine, method: "api", prompt_id: p.id, ...res, at: new Date().toISOString() });
      console.log(`${engine} api ${p.id} ${res.ok ? "ok" : "FAIL " + res.error} ${(res.latency_s ?? 0).toFixed(1)}s $${(res.cost ?? 0).toFixed(4)}`);
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
}

// ---- Collector path -------------------------------------------------------------------------
async function runCollector(engine) {
  const pending = input.prompts.filter(p => !done.has(`${engine}|collector|${p.id}`));
  if (!pending.length) return;
  const H = { Authorization: `Bearer ${env.BRIGHT_DATA_API_TOKEN}`, "Content-Type": "application/json" };
  const rows = pending.map((p, i) => ({ url: START_URLS[engine], prompt: p.text, country: MARKET, index: i + 1 }));
  const t0 = Date.now();
  const tr = await fetch(`https://api.brightdata.com/datasets/v3/trigger?dataset_id=${DATASETS[engine]}&format=json`, { method: "POST", headers: H, body: JSON.stringify(rows) });
  const t = await tr.json().catch(() => ({}));
  if (!t.snapshot_id) { console.log(`${engine} collector trigger failed: http ${tr.status} ${JSON.stringify(t).slice(0, 200)}`); return; }
  console.log(`${engine} collector: ${rows.length} prompts, snapshot ${t.snapshot_id}`);
  let status = null;
  for (let i = 0; i < 100; i++) { // 25 min ceiling
    await sleep(15000);
    const pr = await fetch(`https://api.brightdata.com/datasets/v3/progress/${t.snapshot_id}`, { headers: H }).then(r => r.json()).catch(() => ({}));
    status = pr.status;
    if (i % 4 === 0) console.log(`${engine} collector progress: ${status} (${Math.round((Date.now() - t0) / 1000)}s)`);
    if (status === "ready" || status === "failed") break;
  }
  const tat = (Date.now() - t0) / 1000;
  if (status !== "ready") { console.log(`${engine} collector ended: ${status}`); for (const p of pending) record({ engine, method: "collector", prompt_id: p.id, ok: false, error: `snapshot ${status}`, latency_s: tat }); return; }
  let recs = await fetch(`https://api.brightdata.com/datasets/v3/snapshot/${t.snapshot_id}?format=json`, { headers: H }).then(r => r.json());
  if (!Array.isArray(recs)) recs = [recs];
  const byIndex = new Map(recs.map(r => [Number(r.index ?? r.input?.index), r]));
  pending.forEach((p, i) => {
    const r = byIndex.get(i + 1) ?? recs.find(x => (x.prompt ?? x.input?.prompt) === p.text);
    const text = r?.answer_text ?? r?.answer_text_markdown ?? "";
    const citations = (r?.citations ?? r?.sources ?? []).map(c => (typeof c === "string" ? c : c?.url ?? c?.link)).filter(Boolean);
    const ok = !!text && !r?.error;
    if (ok) spent += COLLECTOR_PRICE;
    record({ engine, method: "collector", prompt_id: p.id, ok, error: r?.error ?? (text ? undefined : "empty record"), text, citations,
      cost: ok ? COLLECTOR_PRICE : 0, latency_s: tat, model: r?.model ?? null, at: new Date().toISOString() });
  });
  console.log(`${engine} collector done in ${Math.round(tat)}s, ${recs.length} records`);
}

// ---- Run all four paths at once -------------------------------------------------------------
await Promise.all([
  runApi("gemini", geminiApi, 4),
  runApi("perplexity", perplexityApi, 1),
  runCollector("gemini"),
  runCollector("perplexity"),
]);

// ---- Score: deterministic alias matching, identical for every path ----------------------------
const norm = s => ` ${String(s).toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ")} `;
const has = (text, names) => names.some(n => norm(text).includes(norm(n)));
const brandNames = input.brand.aliases;
const namesBrand = new Set(input.prompts.filter(p => has(p.text, brandNames)).map(p => p.id));
const rows = readFileSync(OUT, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l));
const latest = new Map(); for (const r of rows) latest.set(`${r.engine}|${r.method}|${r.prompt_id}`, r);
const summary = {};
for (const engine of ["gemini", "perplexity"]) for (const method of ["api", "collector"]) {
  const rs = input.prompts.map(p => latest.get(`${engine}|${method}|${p.id}`)).filter(Boolean);
  const ok = rs.filter(r => r.ok);
  const unprompted = ok.filter(r => !namesBrand.has(r.prompt_id));
  const compHits = ok.map(r => input.competitors.filter(c => has(r.text, [c])).length);
  summary[`${engine}_${method}`] = {
    delivered: `${ok.length}/${input.prompts.length}`,
    brand_mention_rate_all: ok.length ? +(100 * ok.filter(r => has(r.text, brandNames)).length / ok.length).toFixed(1) : null,
    brand_mention_rate_unprompted: unprompted.length ? +(100 * unprompted.filter(r => has(r.text, brandNames)).length / unprompted.length).toFixed(1) : null,
    unprompted_answers: unprompted.length,
    avg_competitors_named: ok.length ? +(compHits.reduce((a, b) => a + b, 0) / ok.length).toFixed(2) : null,
    avg_answer_chars: ok.length ? Math.round(ok.reduce((a, r) => a + r.text.length, 0) / ok.length) : null,
    avg_citations: ok.length ? +(ok.reduce((a, r) => a + (r.citations?.length ?? 0), 0) / ok.length).toFixed(1) : null,
    cost_usd: +rs.reduce((a, r) => a + (r.cost ?? 0), 0).toFixed(4),
    cost_per_answer: ok.length ? +(rs.reduce((a, r) => a + (r.cost ?? 0), 0) / ok.length).toFixed(5) : null,
    latency_s: method === "api" ? (ok.length ? +(ok.reduce((a, r) => a + r.latency_s, 0) / ok.length).toFixed(1) : null) : (rs[0]?.latency_s ?? null),
    errors: rs.filter(r => !r.ok).map(r => `${r.prompt_id}: ${r.error}`),
  };
}
// Per-prompt agreement between the two paths on "is the brand mentioned"
for (const engine of ["gemini", "perplexity"]) {
  let same = 0, n = 0;
  for (const p of input.prompts) {
    const a = latest.get(`${engine}|api|${p.id}`), c = latest.get(`${engine}|collector|${p.id}`);
    if (a?.ok && c?.ok) { n++; if (has(a.text, brandNames) === has(c.text, brandNames)) same++; }
  }
  summary[`${engine}_agreement`] = { prompts_compared: n, same_brand_verdict_pct: n ? +(100 * same / n).toFixed(1) : null };
}
summary.total_spent_usd = +spent.toFixed(4);
writeFileSync(path.join(DIR, "summary.json"), JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
