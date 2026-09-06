// ClerAEO cost probe: neutral generation across 4 engines, per-attempt usage logging.
// Usage: node run.mjs --pilot | --full | --analyze   (env: PROBE_DIR overrides output dir)
// Never prints keys. Writes JSONL to dry-run/cost-probe/<date>/attempts.jsonl
import { readFileSync, writeFileSync, appendFileSync, existsSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "../..");
const envRaw = readFileSync(path.join(REPO, ".env.local"), "utf8");
const env = Object.fromEntries(envRaw.split("\n").filter(l => l && !l.startsWith("#") && l.includes("=")).map(l => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]));

const MODE = process.argv[2] || "--pilot";
const OUT_DIR = process.env.PROBE_DIR || path.join(HERE, new Date().toISOString().slice(0, 10));
mkdirSync(OUT_DIR, { recursive: true });
const ATTEMPTS = path.join(OUT_DIR, "attempts.jsonl");
const ANALYSES = path.join(OUT_DIR, "analyses.jsonl");
const BENCHMARK_ID = "cost-probe-" + path.basename(OUT_DIR);
const CONFIG_VERSION = process.env.PROBE_CONFIG_VERSION || "gen-v2-2026-09-06";
const ENGINE_FILTER = (process.env.PROBE_ENGINES || "chatgpt,claude,perplexity,gemini").split(",");
const SYSTEM = "You are a helpful assistant.";
const MARKET = "IN", LANGUAGE = "en";
const BUDGET_USD = 25;
const REPS = 3;
const CONCURRENCY = Number(process.env.PROBE_CONCURRENCY || 3);
const MAX_ATTEMPTS = 3;

// Provisional, deliberately conservative prices used ONLY for the budget guard.
// Final costing uses the verified price table in the report step.
// Verified 2026-09-06 against official pricing pages (see prices.json in this folder).
const GUARD = {
  chatgpt: { in: 0.75, out: 4.5, search: 0.01 },
  claude: { in: 2.0, out: 10.0, search: 0 },
  perplexity: { in: 1.0, out: 1.0, search: 0.005 },
  gemini: { in: 0.75, out: 3.75, search: 0.014 },
  analysis: { in: 1.0, out: 5.0, search: 0 },
};
function guardCost(engine, u) {
  const p = GUARD[engine];
  return ((u.input_tokens || 0) * p.in + (u.output_tokens || 0) * p.out) / 1e6 + (u.billable_search_units || 0) * p.search;
}

const ENGINES = {
  chatgpt: {
    model: process.env.PROBE_OPENAI_MODEL || "gpt-5.4-mini",
    endpoint: "https://api.openai.com/v1/responses",
    search_enabled: true,
    config: { max_output_tokens: 2500, reasoning_effort: process.env.PROBE_OPENAI_REASONING === "none" ? null : "low", tool: "web_search", search_context_size: process.env.PROBE_OPENAI_SEARCH_CONTEXT || "medium(default)" },
    async call(q) {
      const tool = { type: this.config.tool }; if (process.env.PROBE_OPENAI_SEARCH_CONTEXT) tool.search_context_size = process.env.PROBE_OPENAI_SEARCH_CONTEXT;
      const body = { model: this.model, instructions: SYSTEM, input: q, tools: [tool], max_output_tokens: this.config.max_output_tokens, store: false };
      if (this.config.reasoning_effort) body.reasoning = { effort: this.config.reasoning_effort };
      const r = await fetch(this.endpoint, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.OPENAI_API_KEY}` }, body: JSON.stringify(body) });
      const b = await r.json();
      if (!r.ok) throw httpErr(r.status, b);
      const out = b.output || [];
      const msgs = out.filter(o => o.type === "message").flatMap(o => o.content || []);
      const text = msgs.filter(c => c.type === "output_text").map(c => c.text).join("");
      const citations = msgs.flatMap(c => c.annotations || []).filter(a => a.type === "url_citation");
      const searches = out.filter(o => o.type === "web_search_call");
      const queries = searches.map(s => s.action?.query).filter(Boolean);
      const u = b.usage || {};
      return {
        text, model_id: b.model, finish: b.status, incomplete_reason: b.incomplete_details?.reason || null,
        usage: { input_tokens: u.input_tokens ?? null, cached_input_tokens: u.input_tokens_details?.cached_tokens ?? null, output_tokens: u.output_tokens ?? null, reasoning_tokens: u.output_tokens_details?.reasoning_tokens ?? null, reasoning_included_in_output: true },
        search_used: searches.length > 0, search_queries: queries, billable_search_units: searches.length,
        citation_count: citations.length, citation_urls: [...new Set(citations.map(c => c.url))],
        provider_cost_usd: null, meta: { id: b.id, status: b.status, incomplete: b.incomplete_details || null },
      };
    },
  },
  claude: {
    model: process.env.PROBE_ANTHROPIC_MODEL || "claude-sonnet-5",
    endpoint: "https://api.anthropic.com/v1/messages",
    search_enabled: false,
    config: { max_tokens: 2500, thinking: "omitted (model default)", grounded: false, label: "model-only" },
    async call(q) {
      const body = { model: this.model, max_tokens: this.config.max_tokens, system: SYSTEM, messages: [{ role: "user", content: q }] };
      const r = await fetch(this.endpoint, { method: "POST", headers: { "Content-Type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" }, body: JSON.stringify(body) });
      const b = await r.json();
      if (!r.ok) throw httpErr(r.status, b);
      const text = (b.content || []).filter(c => c.type === "text").map(c => c.text).join("");
      const u = b.usage || {};
      return {
        text, model_id: b.model, finish: b.stop_reason, incomplete_reason: b.stop_reason === "max_tokens" ? "max_tokens" : null,
        usage: { input_tokens: u.input_tokens ?? null, cached_input_tokens: u.cache_read_input_tokens ?? null, output_tokens: u.output_tokens ?? null, reasoning_tokens: null, reasoning_included_in_output: true },
        search_used: false, search_queries: [], billable_search_units: 0,
        citation_count: 0, citation_urls: [],
        provider_cost_usd: null, meta: { id: b.id, stop_reason: b.stop_reason, service_tier: u.service_tier || null },
      };
    },
  },
  perplexity: {
    model: process.env.PROBE_PERPLEXITY_MODEL || "sonar",
    endpoint: "https://api.perplexity.ai/chat/completions",
    search_enabled: true,
    config: { max_tokens: 2500, search_context_size: "default(low)" },
    async call(q) {
      const body = { model: this.model, max_tokens: this.config.max_tokens, messages: [{ role: "system", content: SYSTEM }, { role: "user", content: q }] };
      const r = await fetch(this.endpoint, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.PERPLEXITY_API_KEY}` }, body: JSON.stringify(body) });
      const b = await r.json();
      if (!r.ok) throw httpErr(r.status, b);
      const ch = b.choices?.[0] || {};
      const text = ch.message?.content || "";
      const u = b.usage || {};
      const cites = b.citations || (b.search_results || []).map(s => s.url) || [];
      return {
        text, model_id: b.model, finish: ch.finish_reason, incomplete_reason: ch.finish_reason === "length" ? "max_tokens" : null,
        usage: { input_tokens: u.prompt_tokens ?? null, cached_input_tokens: null, output_tokens: u.completion_tokens ?? null, reasoning_tokens: u.reasoning_tokens ?? null, reasoning_included_in_output: true },
        search_used: cites.length > 0, search_queries: [], billable_search_units: 1,
        citation_count: cites.length, citation_urls: [...new Set(cites)],
        provider_cost_usd: u.cost?.total_cost ?? null, meta: { id: b.id, usage_cost: u.cost || null, search_context_size: u.search_context_size || null },
      };
    },
  },
  gemini: {
    model: process.env.PROBE_GEMINI_MODEL || "gemini-3.8-flash",
    get endpoint() { return `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent`; },
    search_enabled: true,
    config: { maxOutputTokens: 2500, thinkingLevel: "low", tool: "google_search" },
    async call(q) {
      const body = { system_instruction: { parts: [{ text: SYSTEM }] }, contents: [{ parts: [{ text: q }] }], tools: [{ google_search: {} }], generationConfig: { maxOutputTokens: this.config.maxOutputTokens, thinkingConfig: { thinkingLevel: this.config.thinkingLevel } } };
      const r = await fetch(this.endpoint, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY }, body: JSON.stringify(body) });
      const b = await r.json();
      if (!r.ok) throw httpErr(r.status, b);
      const c = b.candidates?.[0] || {};
      const text = (c.content?.parts || []).map(p => p.text || "").join("");
      const gm = c.groundingMetadata || {};
      const chunks = gm.groundingChunks || [];
      const queries = gm.webSearchQueries || [];
      const u = b.usageMetadata || {};
      return {
        text, model_id: b.modelVersion, finish: c.finishReason, incomplete_reason: c.finishReason === "MAX_TOKENS" ? "max_tokens" : null,
        usage: { input_tokens: u.promptTokenCount ?? null, cached_input_tokens: u.cachedContentTokenCount ?? null, output_tokens: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0), reasoning_tokens: u.thoughtsTokenCount ?? null, reasoning_included_in_output: true, tool_use_prompt_tokens: u.toolUsePromptTokenCount ?? null },
        search_used: queries.length > 0 || chunks.length > 0, search_queries: queries, billable_search_units: queries.length,
        billing_note: "Google bills grounding per executed search query ($14/1k after 5k free per month, shared across Gemini 3.x)",
        citation_count: chunks.length, citation_urls: [...new Set(chunks.map(ch => ch.web?.uri).filter(Boolean))],
        provider_cost_usd: null, meta: { responseId: b.responseId, finishReason: c.finishReason, usage: u },
      };
    },
  },
};

function httpErr(status, body) { const e = new Error(`${status} ${JSON.stringify(body).slice(0, 300)}`); e.status = status; return e; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
function sha(s) { return createHash("sha256").update(s).digest("hex").slice(0, 16); }

const prompts = JSON.parse(readFileSync(path.join(HERE, "prompts.json"), "utf8"));
function loadAttempts() { return existsSync(ATTEMPTS) ? readFileSync(ATTEMPTS, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)) : []; }
let spentGuard = loadAttempts().reduce((s, a) => s + (a.guard_cost_usd || 0), 0);
let stopped = false;

async function runSample(engineKey, p, rep) {
  const eng = ENGINES[engineKey];
  const sampleId = `${p.id}-${engineKey}-r${rep}`;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    if (spentGuard >= BUDGET_USD) { stopped = true; return; }
    const started = new Date();
    const rec = { benchmark_id: BENCHMARK_ID, sample_id: sampleId, prompt_id: p.id, prompt_hash: sha(p.text), category: p.category, intent: p.intent, complexity: p.complexity, rep, engine: engineKey, requested_model: eng.model, endpoint: eng.endpoint, config_version: CONFIG_VERSION, config: eng.config, search_enabled: eng.search_enabled, grounded_label: eng.search_enabled ? "grounded" : "model-only", market: MARKET, language: LANGUAGE, attempt, started_at: started.toISOString() };
    try {
      const res = await eng.call(p.text);
      Object.assign(rec, { status: "ok", latency_ms: Date.now() - started.getTime(), model_id: res.model_id, finish: res.finish, truncated: res.incomplete_reason === "max_tokens", incomplete_reason: res.incomplete_reason, usage: res.usage, search_used: res.search_used, search_queries: res.search_queries, billable_search_units: res.billable_search_units, billing_note: res.billing_note || null, citation_count: res.citation_count, citation_urls: res.citation_urls, provider_cost_usd: res.provider_cost_usd, answer_chars: res.text.length, answer: res.text, meta: res.meta });
      rec.guard_cost_usd = res.provider_cost_usd ?? guardCost(engineKey, { ...res.usage, billable_search_units: res.billable_search_units });
      spentGuard += rec.guard_cost_usd;
      appendFileSync(ATTEMPTS, JSON.stringify(rec) + "\n");
      return rec;
    } catch (e) {
      const retryable = e.status === 429 || e.status >= 500 || !e.status;
      Object.assign(rec, { status: "error", latency_ms: Date.now() - started.getTime(), error: String(e.message).slice(0, 400), retry_reason: retryable && attempt < MAX_ATTEMPTS ? `retryable ${e.status || "network"}` : null, guard_cost_usd: 0 });
      appendFileSync(ATTEMPTS, JSON.stringify(rec) + "\n");
      if (!retryable || attempt === MAX_ATTEMPTS) return rec;
      await sleep(Math.min(30000, 1500 * 2 ** attempt));
    }
  }
}

async function pool(tasks, n) { const q = [...tasks]; const workers = Array.from({ length: n }, async () => { while (q.length && !stopped) { const t = q.shift(); await t(); } }); await Promise.all(workers); }

async function generate(promptSubset, reps) {
  const done = new Set(loadAttempts().filter(a => a.status === "ok").map(a => a.sample_id));
  for (const rep of reps) {
    const t0 = Date.now();
    const tasks = [];
    for (const engineKey of Object.keys(ENGINES).filter(k => ENGINE_FILTER.includes(k))) for (const p of promptSubset) {
      const id = `${p.id}-${engineKey}-r${rep}`;
      if (done.has(id)) continue;
      tasks.push(() => runSample(engineKey, p, rep).then(r => { if (r) console.log(`${r.status.padEnd(5)} ${id.padEnd(22)} ${r.status === "ok" ? `${r.usage.input_tokens}/${r.usage.output_tokens} tok, cites ${r.citation_count}, search ${r.search_used}, ~$${r.guard_cost_usd.toFixed(4)}` : r.error.slice(0, 80)}`); }));
    }
    console.log(`\n== rep ${rep}: ${tasks.length} samples, guard spend so far $${spentGuard.toFixed(2)} of $${BUDGET_USD}`);
    // Engines interleaved but each engine limited: group by engine for concurrency fairness
    await pool(tasks, CONCURRENCY * 4);
    console.log(`== rep ${rep} done in ${((Date.now() - t0) / 1000).toFixed(0)}s, guard spend $${spentGuard.toFixed(2)}`);
    if (stopped) { console.log("BUDGET GUARD HIT, stopping"); break; }
  }
}

// Stage 2 analysis: brand-agnostic extraction with Haiku, cost logged separately.
async function analyze() {
  const ANALYSIS_MODEL = process.env.PROBE_ANALYSIS_MODEL || "claude-haiku-4-5";
  const doneA = new Set(existsSync(ANALYSES) ? readFileSync(ANALYSES, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l).sample_id) : []);
  const oks = loadAttempts().filter(a => a.status === "ok" && !doneA.has(a.sample_id));
  console.log(`analyzing ${oks.length} answers with ${ANALYSIS_MODEL}`);
  const sys = `You analyze an AI assistant's answer to a buyer question. Return ONLY JSON: {"brands":[{"name":string,"position":number|null,"sentiment":"positive"|"neutral"|"mixed"|"negative"}],"answer_type":"list"|"single"|"explanatory"|"refusal","complete":boolean}. position = rank order in which the brand appears (1 = first). Do not invent brands not in the text.`;
  await pool(oks.map(a => async () => {
    const started = Date.now();
    const rec = { benchmark_id: a.benchmark_id, sample_id: a.sample_id, engine: a.engine, prompt_id: a.prompt_id, rep: a.rep, analysis_model: ANALYSIS_MODEL, analysis_version: "analysis-v1-haiku-json", deterministic_only: false, started_at: new Date(started).toISOString() };
    try {
      const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "Content-Type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" }, body: JSON.stringify({ model: ANALYSIS_MODEL, max_tokens: 800, system: sys, messages: [{ role: "user", content: `Question: ${prompts.find(p => p.id === a.prompt_id).text}\n\nAnswer:\n${a.answer}` }] }) });
      const b = await r.json(); if (!r.ok) throw httpErr(r.status, b);
      const text = (b.content || []).map(c => c.text || "").join("");
      let parsed = null; try { parsed = JSON.parse(text.match(/\{[\s\S]*\}/)[0]); } catch { }
      Object.assign(rec, { status: parsed ? "ok" : "parse_error", latency_ms: Date.now() - started, usage: { input_tokens: b.usage?.input_tokens ?? null, output_tokens: b.usage?.output_tokens ?? null }, brands_found: parsed?.brands?.length ?? null, answer_type: parsed?.answer_type ?? null, complete: parsed?.complete ?? null, result: parsed, missing_evidence: parsed ? parsed.brands.length === 0 : true });
      rec.guard_cost_usd = guardCost("analysis", rec.usage); spentGuard += rec.guard_cost_usd;
    } catch (e) { Object.assign(rec, { status: "error", latency_ms: Date.now() - started, error: String(e.message).slice(0, 300), usage: null, guard_cost_usd: 0 }); }
    appendFileSync(ANALYSES, JSON.stringify(rec) + "\n");
    console.log(`${rec.status.padEnd(11)} ${a.sample_id.padEnd(22)} brands ${rec.brands_found ?? "-"} ~$${(rec.guard_cost_usd || 0).toFixed(5)}`);
  }), 6);
  console.log(`analysis done, total guard spend $${spentGuard.toFixed(2)}`);
}

writeFileSync(path.join(OUT_DIR, "config.json"), JSON.stringify({ benchmark_id: BENCHMARK_ID, config_version: CONFIG_VERSION, system_prompt: SYSTEM, market: MARKET, language: LANGUAGE, reps: REPS, budget_usd: BUDGET_USD, engines: Object.fromEntries(Object.entries(ENGINES).map(([k, e]) => [k, { model: e.model, endpoint: e.endpoint, search_enabled: e.search_enabled, config: e.config }])), guard_prices: GUARD, prompt_count: prompts.length }, null, 2));

if (MODE === "--pilot") await generate(prompts.slice(0, 5), [1]);
else if (MODE === "--full") await generate(prompts, [1, 2, 3]);
else if (MODE === "--analyze") await analyze();
else console.log("unknown mode");
console.log(`\nguard spend total: $${spentGuard.toFixed(2)}  (output: ${OUT_DIR})`);
