/**
 * Oxylabs Push-Pull, ChatGPT, 30 and 60 prompts.
 * Measured identically to Bright Data and Cloro: clock starts at first submit,
 * stops when every answer for that run is in hand.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { localEnv } from "../scan-v3-verification/local-env.mjs";
const cfg = localEnv({});
const env = parseEnv(readFileSync(".env.local", "utf8"));
const H = { Authorization: "Basic " + Buffer.from(`${env.OXYLABS_USERNAME}:${env.OXYLABS_PASSWORD}`).toString("base64"), "Content-Type": "application/json" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const { createClient } = await import("@supabase/supabase-js");
const admin = createClient(cfg.API_URL, cfg.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { data: rows } = await admin.from("kb_prompts").select("prompt_text")
  .eq("workspace_id", "8393f92c-dc67-4dea-83dc-358b38427974").eq("is_branded", false).order("prompt_text");
const PROMPTS = rows.map((r) => r.prompt_text);

async function run(label, prompts) {
  const t0 = Date.now();
  const ids = [];
  const submitErrors = [];
  // Submit all jobs first; the trial caps submission rate, not server-side execution.
  for (const prompt of prompts) {
    try {
      const res = await fetch("https://data.oxylabs.io/v1/queries", {
        method: "POST", headers: H,
        body: JSON.stringify({ source: "chatgpt", prompt, geo_location: "India", search: true, parse: true }),
      });
      const b = await res.json().catch(() => ({}));
      if (res.ok && b.id) ids.push(String(b.id));
      else if (submitErrors.length < 3) submitErrors.push(`${res.status}: ${JSON.stringify(b).slice(0, 120)}`);
    } catch (e) { if (submitErrors.length < 3) submitErrors.push(String(e).slice(0, 100)); }
  }
  const submitSeconds = +((Date.now() - t0) / 1000).toFixed(1);
  console.log(`[${label}] submitted ${ids.length}/${prompts.length} in ${submitSeconds}s`);

  const done = new Map();
  for (let pass = 0; pass < 180 && done.size < ids.length; pass += 1) {
    await sleep(5000);
    await Promise.all(ids.filter((id) => !done.has(id)).map(async (id) => {
      try {
        const st = await fetch(`https://data.oxylabs.io/v1/queries/${id}`, { headers: H });
        const s = await st.json().catch(() => ({}));
        if (s.status === "done" || s.status === "faulted") done.set(id, s.status);
      } catch { /* retry next pass */ }
    }));
    if (pass % 4 === 0) console.log(`[${label}] ${done.size}/${ids.length} after ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  const totalSeconds = +((Date.now() - t0) / 1000).toFixed(1);
  console.log(`[${label}] DONE ${done.size}/${ids.length} in ${totalSeconds}s`);
  return { label, prompts: prompts.length, submitted: ids.length, submitSeconds, totalSeconds,
    completed: done.size, ok: [...done.values()].filter((v) => v === "done").length, submitErrors };
}

const a = await run("oxylabs-30", PROMPTS.slice(0, 30));
const b = await run("oxylabs-60", PROMPTS.slice(0, 60));
writeFileSync("dry-run/scoring-v3-validation/OXYLABS-BENCH.json", JSON.stringify({ runs: [a, b] }, null, 2));
console.log(JSON.stringify({ runs: [a, b] }, null, 2));
