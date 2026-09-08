/**
 * FINAL: one Run now. Minimalist, IN, 40 unbranded prompts, four engines, fully parallel.
 *   ChatGPT   -> Oxylabs Push-Pull (geo_location: India)
 *   Gemini    -> API
 *   Perplexity-> API
 *   Claude    -> API, direct (kind on_demand, so no Message Batches)
 *
 * Oxylabs answers are stored and analysed through our own Stage 2, so visibility and prominence
 * are computed exactly as in every previous round and the numbers are comparable.
 * Clock starts at submit and stops when every answer is analysed: what the client waits for.
 */
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { localEnv } from "../scan-v3-verification/local-env.mjs";
const cfg = localEnv({ vendors: true });
process.env.VISIBILITY_MONTHLY_SPEND_GUARD_USD = "200";
process.env.VISIBILITY_GENERATION_CONCURRENCY = "10";
process.env.VISIBILITY_ANALYSIS_CONCURRENCY = "10";

const env = parseEnv(readFileSync(".env.local", "utf8"));
const OXY = { Authorization: "Basic " + Buffer.from(`${env.OXYLABS_USERNAME}:${env.OXYLABS_PASSWORD}`).toString("base64"), "Content-Type": "application/json" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const { createClient } = await import("@supabase/supabase-js");
const { defaultDeps } = await import("../../lib/visibility/v3/deps.ts");
const { buildRunRow, insertRun } = await import("../../lib/visibility/v3/runs-store.ts");
const { executeRun, completeRun } = await import("../../lib/visibility/v3/worker.ts");
const { analyseAnswer } = await import("../../lib/visibility/v3/analysis/index.ts");
const { loadBrandContext } = await import("../../lib/visibility/v3/brand-context.ts");
const { promptHash } = await import("../../lib/visibility/v3/hash.ts");
const { ANALYSIS_VERSION, GENERATION_VERSION } = await import("../../lib/visibility/v3/constants.ts");
const { loadV3Samples, splitSeries, isObservedRow } = await import("../../lib/visibility/v3/read-model.ts");
const { toObservations } = await import("../../lib/visibility/v3/headline.ts");
const { computeVisibility, computeProminence } = await import("../../lib/visibility/v3/metrics.ts");

const admin = createClient(cfg.API_URL, cfg.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const deps = defaultDeps({ supabase: admin, extraTickJobs: [] });
const WS = "8393f92c-dc67-4dea-83dc-358b38427974";
process.env.VISIBILITY_V3_ENABLED = "false";
process.env.VISIBILITY_V3_WORKSPACES = WS;

const { data: promptRows } = await admin.from("kb_prompts").select("id,prompt_text")
  .eq("workspace_id", WS).eq("is_branded", false).order("prompt_text");
const PROMPTS = promptRows.slice(0, 40);
const batchId = randomUUID();
const day = new Date().toISOString().slice(0, 10);
const timings = {};
console.log(`[final] ${PROMPTS.length} prompts, batch ${batchId}`);

const t0 = Date.now();

/** ChatGPT through Oxylabs: submit all, poll, store, analyse. */
async function chatgptViaOxylabs() {
  const started = Date.now();
  const { run } = await insertRun(buildRunRow({
    workspaceId: WS, batchId, kind: "on_demand", engine: "chatgpt",
    // visibility_runs.vendor is constrained to brightdata|anthropic|openai|google|perplexity,
    // so a new vendor needs a migration. Null for this benchmark; vendor_job_id still records it.
    collectionMethod: "browser_collector", vendor: null, market: "IN", language: "en",
    scheduledFor: day, runKey: `final:${day}:${randomUUID().slice(0, 8)}:chatgpt`,
    promptIds: PROMPTS.map((p) => p.id), expectedCount: PROMPTS.length,
  }), deps);

  const jobs = [];
  for (const p of PROMPTS) {
    const res = await fetch("https://data.oxylabs.io/v1/queries", {
      method: "POST", headers: OXY,
      body: JSON.stringify({ source: "chatgpt", prompt: p.prompt_text, geo_location: "India", search: true, parse: true }),
    });
    const b = await res.json().catch(() => ({}));
    if (res.ok && b.id) jobs.push({ id: String(b.id), prompt: p });
  }
  const submitSeconds = +((Date.now() - started) / 1000).toFixed(1);
  console.log(`[chatgpt/oxylabs] submitted ${jobs.length}/${PROMPTS.length} in ${submitSeconds}s`);

  const collected = [];
  const pending = new Map(jobs.map((j) => [j.id, j]));
  for (let pass = 0; pass < 180 && pending.size; pass += 1) {
    await sleep(5000);
    await Promise.all([...pending.values()].map(async (j) => {
      try {
        const st = await fetch(`https://data.oxylabs.io/v1/queries/${j.id}`, { headers: OXY });
        const s = await st.json().catch(() => ({}));
        if (s.status !== "done" && s.status !== "faulted") return;
        pending.delete(j.id);
        if (s.status === "faulted") return;
        const r = await fetch(`https://data.oxylabs.io/v1/queries/${j.id}/results`, { headers: OXY });
        const body = await r.json().catch(() => ({}));
        const c = body?.results?.[0]?.content ?? {};
        collected.push({ prompt: j.prompt, content: c, jobId: j.id });
      } catch { /* retry next pass */ }
    }));
  }
  const collectSeconds = +((Date.now() - started) / 1000).toFixed(1);
  console.log(`[chatgpt/oxylabs] collected ${collected.length}/${jobs.length} in ${collectSeconds}s`);

  // Store in our own shape, then analyse with our Stage 2.
  const brand = await loadBrandContext(WS, deps);
  const rows = collected.map(({ prompt, content, jobId }) => ({
    workspace_id: WS, run_id: run.id, prompt_id: prompt.id, prompt_text: prompt.prompt_text,
    prompt_hash: promptHash(prompt.prompt_text), is_branded: false,
    request_hash: promptHash(`oxylabs:${prompt.prompt_text}:IN`),
    engine: "chatgpt", model: content.llm_model ?? null, collection_method: "browser_collector",
    vendor: null, vendor_job_id: jobId, market: "IN", language: "en",
    status: content.response_text ? "ok" : "error", search_used: true, search_mode: "vendor_default",
    search_queries: (content.search_queries ?? []).map((q) => (typeof q === "string" ? q : q?.query ?? "")).filter(Boolean),
    citations: (content.citations ?? []).map((c, i) => ({
      url: c.url ?? "", domain: (() => { try { return new URL(c.url).hostname.replace(/^www\./, ""); } catch { return ""; } })(),
      title: c.title ?? null, position: i + 1, verified: true,
    })).filter((c) => c.url && c.domain),
    sources_consulted: [], shopping: (content.shopping_products ?? []).map((s) => ({
      title: s.title ?? s.name ?? "", seller: s.seller ?? null,
      price: typeof s.price === "number" ? s.price : null, currency: s.currency ?? null,
      link: s.url ?? s.link ?? null, rating: typeof s.rating === "number" ? s.rating : null,
    })).filter((s) => s.title),
    ads: [], answer_text: content.response_text ?? null, answer_markdown: content.markdown_text ?? null,
    answer_section_html: null, page_build_id: null, input_tokens: null, output_tokens: null,
    cached_input_tokens: null, search_units: null, cost_usd: 0, latency_ms: null,
    error: content.response_text ? null : "no_text", generation_version: GENERATION_VERSION,
    generated_at: new Date().toISOString(),
  }));
  const { data: stored } = await admin.from("visibility_raw_answers").insert(rows).select("id,prompt_text,answer_text,citations,shopping,status,engine");
  const analyses = [];
  for (let i = 0; i < (stored ?? []).length; i += 10) {
    const slice = stored.slice(i, i + 10);
    await Promise.all(slice.map(async (raw) => {
      const result = await analyseAnswer({ status: raw.status, prompt_text: raw.prompt_text, answer_text: raw.answer_text,
        citations: raw.citations ?? [], shopping: raw.shopping ?? [], ads: [], engine: raw.engine }, brand, {});
      analyses.push({ workspace_id: WS, raw_answer_id: raw.id, run_id: run.id, analysis_version: ANALYSIS_VERSION,
        status: result.status, brand_mentioned: result.brandMentioned, brand_position: result.brandPosition,
        brand_sentiment: result.brandSentiment, prose_mention: result.proseMention, card_presence: result.cardPresence,
        citation_presence: result.citationPresence, citation_verified: result.citationVerified,
        indeterminate: result.indeterminate, answer_type: result.answerType, brands: result.brands,
        competitor_names: result.competitorNames, mention_spans: result.mentionSpans,
        deterministic_hits: result.deterministicHits, model: result.model, input_tokens: result.inputTokens,
        output_tokens: result.outputTokens, cost_usd: result.costUsd, error: result.error });
    }));
  }
  if (analyses.length) await admin.from("visibility_analyses").insert(analyses);
  await admin.from("visibility_runs").update({ status: "completed", delivered_count: rows.length, ok_count: rows.filter((r) => r.status === "ok").length, completed_at: new Date().toISOString() }).eq("id", run.id);
  timings.chatgpt = { vendor: "oxylabs", submitSeconds, collectSeconds, totalSeconds: +((Date.now() - started) / 1000).toFixed(1), answers: rows.length };
  console.log(`[chatgpt/oxylabs] DONE ${rows.length} answers analysed in ${timings.chatgpt.totalSeconds}s`);
}

/** Gemini, Perplexity, Claude through the normal API path. */
async function apiEngine(engine) {
  const started = Date.now();
  const { run } = await insertRun(buildRunRow({
    workspaceId: WS, batchId, kind: "on_demand", engine, collectionMethod: "api", vendor: null,
    market: "IN", language: "en", scheduledFor: day,
    runKey: `final:${day}:${randomUUID().slice(0, 8)}:${engine}`,
    promptIds: PROMPTS.map((p) => p.id), expectedCount: PROMPTS.length,
  }), deps);
  for (let pass = 0; pass < 180; pass += 1) {
    const { data: cur } = await admin.from("visibility_runs").select("*").eq("id", run.id).single();
    if (!["queued", "submitted", "running", "analysing"].includes(cur.status)) {
      timings[engine] = { vendor: "api", totalSeconds: +((Date.now() - started) / 1000).toFixed(1), answers: cur.delivered_count, status: cur.status };
      console.log(`[${engine}/api] DONE ${cur.status} ${cur.delivered_count}/${PROMPTS.length} in ${timings[engine].totalSeconds}s`);
      return;
    }
    try {
      if (cur.status === "queued") await executeRun(run.id, deps);
      else if (cur.status === "submitted") { await completeRun(run.id, deps); await sleep(8000); }
      else await sleep(4000);
    } catch (e) { console.log(`[${engine}] ${String(e).slice(0, 90)}`); await sleep(5000); }
  }
}

await Promise.all([chatgptViaOxylabs(), apiEngine("gemini"), apiEngine("perplexity"), apiEngine("claude")]);
await deps.paidJournal.flush();
const totalSeconds = +((Date.now() - t0) / 1000).toFixed(1);

const loaded = await loadV3Samples(WS, 90, { supabase: admin, now: () => new Date() });
const rows = loaded.rows.filter((r) => r.run.batch_id === batchId);
const obs = toObservations(splitSeries(rows.filter(isObservedRow)).primary);
const vis = computeVisibility(obs);
const prom = computeProminence(obs);
const byEngine = {};
for (const row of rows) {
  const e = row.raw.engine;
  byEngine[e] = byEngine[e] ?? { method: row.raw.collection_method, vendor: e === "chatgpt" ? "oxylabs" : "api", answers: 0, mentioned: 0, citations: 0, shopping: 0 };
  byEngine[e].answers += 1;
  if (row.analysis?.brand_mentioned) byEngine[e].mentioned += 1;
  byEngine[e].citations += (row.raw.citations ?? []).length;
}
for (const e of Object.keys(byEngine)) byEngine[e].mentionRatePct = byEngine[e].answers ? +((byEngine[e].mentioned / byEngine[e].answers) * 100).toFixed(2) : null;
const { data: spend } = await admin.from("llm_spend_events").select("engine,cost_estimate,run_id").eq("workspace_id", WS);
const runIds = new Set(rows.map((r) => r.run.id));
const rs = (spend ?? []).filter((s) => runIds.has(s.run_id));
const spendByEngine = {};
for (const s of rs) spendByEngine[s.engine] = +(((spendByEngine[s.engine] ?? 0) + Number(s.cost_estimate ?? 0)).toFixed(4));

const out = { mode: "Run now: ChatGPT via Oxylabs (geo India), Gemini/Perplexity/Claude via API, all parallel",
  totalSeconds, totalMinutes: +(totalSeconds / 60).toFixed(2), perEngine: timings,
  visibilityPct: vis.visibility === null ? null : +vis.visibility.toFixed(2),
  mentionedAnswers: vis.mentionedAnswers, analysedAnswers: vis.analysedAnswers,
  prominence: prom.prominence === null ? null : +prom.prominence.toFixed(2),
  positionUnavailable: prom.positionUnavailable, byEngine, spendByEngine,
  pipelineSpendUsd: +rs.reduce((a, b) => a + Number(b.cost_estimate ?? 0), 0).toFixed(4) };
writeFileSync("dry-run/scoring-v3-validation/FINAL-ROUND.json", JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
