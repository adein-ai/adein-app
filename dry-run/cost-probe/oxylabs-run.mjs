// Oxylabs path for the collector comparison: Perplexity on all prompts, Gemini as a 1-prompt probe.
// Usage: node oxylabs-run.mjs <dir>   (appends method "oxylabs" rows to <dir>/answers.jsonl)
// Mirrors lib/visibility/v3/collector/oxylabs.ts: one job per prompt, submitted one at a time
// (2+ concurrent submits hit the ~10 req/s limit), status polled, parsed content read. Never prints keys.
import { readFileSync, appendFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "../..");
const envRaw = readFileSync(path.join(REPO, ".env.local"), "utf8");
const env = Object.fromEntries(envRaw.split("\n").filter(l => l && !l.startsWith("#") && l.includes("=")).map(l => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]));

const DIR = path.resolve(HERE, process.argv[2] || "2026-09-26-collector-vs-api");
const input = JSON.parse(readFileSync(path.join(DIR, "input.json"), "utf8"));
const OUT = path.join(DIR, "answers.jsonl");
const RAW = path.join(DIR, "oxylabs-raw.jsonl");
const URL_Q = "https://data.oxylabs.io/v1/queries";
const AUTH = { Authorization: "Basic " + Buffer.from(`${env.OXYLABS_USERNAME}:${env.OXYLABS_PASSWORD}`).toString("base64"), "Content-Type": "application/json" };
const PRICE = 0.00135; // JS-rendered rate, $1.35 per 1K results (oxylabs.io pricing, 2026-09-26)
const GEO = "India";
const sleep = ms => new Promise(r => setTimeout(r, ms));

function pickText(c) {
  for (const k of ["response_text", "markdown_text", "answer", "answer_text", "text"]) if (typeof c?.[k] === "string" && c[k].trim()) return c[k];
  return "";
}
function pickCitations(c) {
  const list = c?.citations ?? c?.sources ?? c?.references ?? [];
  return (Array.isArray(list) ? list : []).map(x => (typeof x === "string" ? x : x?.url ?? x?.link)).filter(Boolean);
}

async function run(engine, source, prompts) {
  const t0 = Date.now();
  const jobs = [];
  for (const p of prompts) { // one submit at a time, as production does
    const submittedAt = Date.now();
    const r = await fetch(URL_Q, { method: "POST", headers: AUTH, body: JSON.stringify({ source, prompt: p.text, geo_location: GEO, parse: true }) });
    const b = await r.json().catch(() => ({}));
    if (!r.ok || !b.id) {
      const error = `submit http ${r.status}: ${JSON.stringify(b).slice(0, 160)}`;
      console.log(`${engine} oxylabs ${p.id} ${error}`);
      appendFileSync(OUT, JSON.stringify({ engine, method: "oxylabs", prompt_id: p.id, ok: false, error, cost: 0, at: new Date().toISOString() }) + "\n");
      continue;
    }
    jobs.push({ p, id: b.id, submittedAt });
  }
  console.log(`${engine} oxylabs: ${jobs.length}/${prompts.length} submitted in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

  const open = new Set(jobs.map(j => j.id));
  const deadline = Date.now() + 15 * 60 * 1000;
  while (open.size && Date.now() < deadline) {
    await sleep(3000);
    const batch = jobs.filter(j => open.has(j.id));
    for (let i = 0; i < batch.length; i += 8) { // status reads 8 at a time, as production does
      await Promise.all(batch.slice(i, i + 8).map(async j => {
        const s = await fetch(`${URL_Q}/${j.id}`, { headers: AUTH }).then(r => r.json()).catch(() => ({}));
        if (s.status !== "done" && s.status !== "faulted") return;
        open.delete(j.id);
        const finishedAt = Date.now();
        if (s.status === "faulted") {
          appendFileSync(OUT, JSON.stringify({ engine, method: "oxylabs", prompt_id: j.p.id, ok: false, error: "faulted", cost: 0,
            latency_s: (finishedAt - j.submittedAt) / 1000, since_start_s: (finishedAt - t0) / 1000, at: new Date().toISOString() }) + "\n");
          console.log(`${engine} oxylabs ${j.p.id} FAULTED`);
          return;
        }
        const res = await fetch(`${URL_Q}/${j.id}/results`, { headers: AUTH }).then(r => r.json()).catch(() => ({}));
        const content = res?.results?.[0]?.content ?? {};
        appendFileSync(RAW, JSON.stringify({ engine, prompt_id: j.p.id, job_id: j.id, content_keys: Object.keys(content), content }) + "\n");
        const text = pickText(content);
        const ok = text.length > 0;
        appendFileSync(OUT, JSON.stringify({ engine, method: "oxylabs", prompt_id: j.p.id, ok, error: ok ? undefined : "empty content",
          text, citations: pickCitations(content), model: content.llm_model ?? null, cost: ok ? PRICE : 0,
          latency_s: (finishedAt - j.submittedAt) / 1000, since_start_s: (finishedAt - t0) / 1000, at: new Date().toISOString() }) + "\n");
        console.log(`${engine} oxylabs ${j.p.id} ${ok ? "ok" : "EMPTY"} ${((finishedAt - j.submittedAt) / 1000).toFixed(1)}s`);
      }));
    }
  }
  for (const j of jobs.filter(j => open.has(j.id))) {
    appendFileSync(OUT, JSON.stringify({ engine, method: "oxylabs", prompt_id: j.p.id, ok: false, error: "timeout 15m", cost: 0, at: new Date().toISOString() }) + "\n");
  }
  console.log(`${engine} oxylabs done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

// Gemini first as a 1-prompt probe: if Oxylabs refuses the source, only one submit is spent.
await run("gemini", "gemini", input.prompts.slice(0, 1));
await run("perplexity", "perplexity", input.prompts);
