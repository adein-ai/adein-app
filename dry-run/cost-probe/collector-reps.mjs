// One repeat of every collector path (Bright Data + Oxylabs, Gemini + Perplexity), 5-minute cap each.
// Usage: node collector-reps.mjs <dir> <rep>   (appends rows tagged with rep to <dir>/answers.jsonl)
// Anything still open at 5 minutes is cancelled (Bright Data) or abandoned (Oxylabs) and recorded as a timeout.
import { readFileSync, appendFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { oxylabsText, oxylabsCitations } from "./oxylabs-parse.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "../..");
const envRaw = readFileSync(path.join(REPO, ".env.local"), "utf8");
const env = Object.fromEntries(envRaw.split("\n").filter(l => l && !l.startsWith("#") && l.includes("=")).map(l => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]));

const DIR = path.resolve(HERE, process.argv[2] || "2026-09-26-collector-vs-api");
const REP = Number(process.argv[3]);
if (!Number.isInteger(REP) || REP < 2) throw new Error("rep must be an integer >= 2");
const input = JSON.parse(readFileSync(path.join(DIR, "input.json"), "utf8"));
const OUT = path.join(DIR, "answers.jsonl");
const RAW = path.join(DIR, "oxylabs-raw.jsonl");
const CAP_MS = 5 * 60 * 1000;
const MARKET = input.brand.market;
const BD = { gemini: "gd_mbz66arm2mf9cu856y", perplexity: "gd_m7dhdot1vw9a7gc1n" };
const BD_URLS = { gemini: "https://gemini.google.com", perplexity: "https://www.perplexity.ai" };
const BD_H = { Authorization: `Bearer ${env.BRIGHT_DATA_API_TOKEN}`, "Content-Type": "application/json" };
const OXY_Q = "https://data.oxylabs.io/v1/queries";
const OXY_H = { Authorization: "Basic " + Buffer.from(`${env.OXYLABS_USERNAME}:${env.OXYLABS_PASSWORD}`).toString("base64"), "Content-Type": "application/json" };
const PRICE = { collector: 0.0015, oxylabs: 0.00135 };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const write = row => appendFileSync(OUT, JSON.stringify({ rep: REP, ...row, at: new Date().toISOString() }) + "\n");

async function brightData(engine) {
  const t0 = Date.now();
  const rows = input.prompts.map((p, i) => ({ url: BD_URLS[engine], prompt: p.text, country: MARKET, index: i + 1 }));
  const tr = await fetch(`https://api.brightdata.com/datasets/v3/trigger?dataset_id=${BD[engine]}&format=json`, { method: "POST", headers: BD_H, body: JSON.stringify(rows) });
  const t = await tr.json().catch(() => ({}));
  if (!t.snapshot_id) { for (const p of input.prompts) write({ engine, method: "collector", prompt_id: p.id, ok: false, error: `trigger http ${tr.status}`, cost: 0 }); return; }
  let status = "running";
  while (Date.now() - t0 < CAP_MS) {
    await sleep(10000);
    status = (await fetch(`https://api.brightdata.com/datasets/v3/progress/${t.snapshot_id}`, { headers: BD_H }).then(r => r.json()).catch(() => ({}))).status ?? status;
    if (status === "ready" || status === "failed") break;
  }
  const tat = (Date.now() - t0) / 1000;
  if (status !== "ready") {
    if (status !== "failed") await fetch(`https://api.brightdata.com/datasets/v3/snapshot/${t.snapshot_id}/cancel`, { method: "POST", headers: BD_H }).catch(() => {});
    for (const p of input.prompts) write({ engine, method: "collector", prompt_id: p.id, ok: false, error: status === "failed" ? "snapshot failed" : "timeout 5m", cost: 0, latency_s: tat, snapshot_id: t.snapshot_id });
    console.log(`rep ${REP} ${engine} brightdata: ${status === "failed" ? "FAILED" : "TIMEOUT"} at ${Math.round(tat)}s`);
    return;
  }
  // "ready" can precede a downloadable snapshot by a few seconds: the body is then a status object,
  // not the record array. Retry until the array arrives rather than reading it as 20 empty records.
  let recs = null;
  for (let attempt = 0; attempt < 20 && !Array.isArray(recs); attempt++) {
    if (attempt) await sleep(3000);
    recs = await fetch(`https://api.brightdata.com/datasets/v3/snapshot/${t.snapshot_id}?format=json`, { headers: BD_H }).then(r => r.json()).catch(() => null);
  }
  if (!Array.isArray(recs)) {
    for (const p of input.prompts) write({ engine, method: "collector", prompt_id: p.id, ok: false, error: "snapshot not downloadable", cost: 0, latency_s: tat, snapshot_id: t.snapshot_id });
    console.log(`rep ${REP} ${engine} brightdata: snapshot never downloadable`);
    return;
  }
  const byIndex = new Map(recs.map(r => [Number(r.index ?? r.input?.index), r]));
  let ok = 0;
  input.prompts.forEach((p, i) => {
    const r = byIndex.get(i + 1) ?? recs.find(x => (x.prompt ?? x.input?.prompt) === p.text);
    const text = r?.answer_text ?? r?.answer_text_markdown ?? "";
    const good = !!text && !r?.error;
    if (good) ok++;
    write({ engine, method: "collector", prompt_id: p.id, ok: good, error: good ? undefined : (r?.error ?? "empty record"), text,
      citations: (r?.citations ?? r?.sources ?? []).map(c => (typeof c === "string" ? c : c?.url ?? c?.link)).filter(Boolean),
      model: r?.model ?? null, cost: good ? PRICE.collector : 0, latency_s: tat, snapshot_id: t.snapshot_id });
  });
  console.log(`rep ${REP} ${engine} brightdata: ${ok}/20 in ${Math.round(tat)}s`);
}

async function oxylabs(engines) {
  const t0 = Date.now();
  const jobs = [];
  for (const engine of engines) for (const p of input.prompts) { // one submit at a time, as production does
    const submittedAt = Date.now();
    const r = await fetch(OXY_Q, { method: "POST", headers: OXY_H, body: JSON.stringify({ source: engine, prompt: p.text, geo_location: "India", parse: true }) });
    const b = await r.json().catch(() => ({}));
    if (!r.ok || !b.id) { write({ engine, method: "oxylabs", prompt_id: p.id, ok: false, error: `submit http ${r.status}`, cost: 0 }); continue; }
    jobs.push({ engine, p, id: b.id, submittedAt });
  }
  const open = new Set(jobs.map(j => j.id));
  while (open.size && Date.now() - t0 < CAP_MS) {
    await sleep(3000);
    const pending = jobs.filter(j => open.has(j.id));
    for (let i = 0; i < pending.length; i += 8) {
      await Promise.all(pending.slice(i, i + 8).map(async j => {
        const s = await fetch(`${OXY_Q}/${j.id}`, { headers: OXY_H }).then(r => r.json()).catch(() => ({}));
        if (s.status !== "done" && s.status !== "faulted") return;
        open.delete(j.id);
        const done = Date.now();
        const timing = { latency_s: (done - j.submittedAt) / 1000, since_start_s: (done - t0) / 1000 };
        if (s.status === "faulted") { write({ engine: j.engine, method: "oxylabs", prompt_id: j.p.id, ok: false, error: "faulted", cost: 0, ...timing }); return; }
        const content = (await fetch(`${OXY_Q}/${j.id}/results`, { headers: OXY_H }).then(r => r.json()).catch(() => ({}))).results?.[0]?.content ?? {};
        appendFileSync(RAW, JSON.stringify({ rep: REP, engine: j.engine, prompt_id: j.p.id, job_id: j.id, content }) + "\n");
        const text = oxylabsText(content);
        write({ engine: j.engine, method: "oxylabs", prompt_id: j.p.id, ok: !!text, error: text ? undefined : "empty content", text,
          citations: oxylabsCitations(content), model: content.model ?? content.llm_model ?? null, cost: text ? PRICE.oxylabs : 0, ...timing });
      }));
    }
  }
  for (const j of jobs.filter(j => open.has(j.id))) write({ engine: j.engine, method: "oxylabs", prompt_id: j.p.id, ok: false, error: "timeout 5m", cost: 0, latency_s: CAP_MS / 1000 });
  const got = e => jobs.filter(j => j.engine === e && !open.has(j.id)).length;
  console.log(`rep ${REP} oxylabs: ${engines.map(e => `${e} ${got(e)}/20`).join(", ")} settled in ${Math.round((Date.now() - t0) / 1000)}s (${open.size} timed out)`);
}

// Which paths to run this rep: "bd:gemini,bd:perplexity,oxy:gemini,oxy:perplexity" (default: all four).
const PATHS = (process.argv[4] || "bd:gemini,bd:perplexity,oxy:gemini,oxy:perplexity").split(",").filter(Boolean);
const oxyEngines = PATHS.filter(p => p.startsWith("oxy:")).map(p => p.slice(4));
await Promise.all([
  ...PATHS.filter(p => p.startsWith("bd:")).map(p => brightData(p.slice(3))),
  ...(oxyEngines.length ? [oxylabs(oxyEngines)] : []),
]);
