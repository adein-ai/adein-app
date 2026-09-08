/**
 * Cloro via the async batch queue: submit once, poll task ids.
 * This sidesteps the concurrency-1 limit, which applies to synchronous calls, not batch submits.
 * Measured the same way as Bright Data: clock starts at submit, stops when every answer is in hand.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { localEnv } from "../scan-v3-verification/local-env.mjs";
const cfg = localEnv({});
const key = String(parseEnv(readFileSync(".env.local", "utf8")).CHATGPT_COLLECTOR_ALT_KEY ?? "").trim();
const H = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const { createClient } = await import("@supabase/supabase-js");
const admin = createClient(cfg.API_URL, cfg.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { data: rows } = await admin.from("kb_prompts").select("prompt_text")
  .eq("workspace_id", "8393f92c-dc67-4dea-83dc-358b38427974").eq("is_branded", false).order("prompt_text");
const PROMPTS = rows.map((r) => r.prompt_text);

async function run(label, prompts) {
  const t0 = Date.now();
  const res = await fetch("https://api.cloro.dev/v1/async/task/batch", {
    method: "POST", headers: H,
    body: JSON.stringify(prompts.map((p) => ({ taskType: "CHATGPT", payload: { prompt: p, country: "IN" } }))),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) return { label, prompts: prompts.length, error: `submit ${res.status}: ${JSON.stringify(body).slice(0, 200)}` };
  const submitSeconds = +((Date.now() - t0) / 1000).toFixed(1);
  const ids = (body.results ?? []).map((r) => r?.task?.id).filter(Boolean);

  const done = new Map();
  const latencies = [];
  for (let pass = 0; pass < 200 && done.size < ids.length; pass += 1) {
    await sleep(5000);
    // Poll only what is still outstanding.
    await Promise.all(ids.filter((id) => !done.has(id)).map(async (id) => {
      try {
        const r = await fetch(`https://api.cloro.dev/v1/async/task/${id}`, { headers: H });
        const b = await r.json().catch(() => ({}));
        const st = b?.task?.status;
        if (st === "COMPLETED" || st === "FAILED") {
          const text = b?.response?.text ?? null;
          done.set(id, { status: st, ok: Boolean(text), len: text ? text.length : 0 });
          if (b?.task?.latencyMs) latencies.push(Math.round(b.task.latencyMs / 1000));
        }
      } catch { /* keep polling */ }
    }));
    if (pass % 6 === 0) console.log(`[${label}] ${done.size}/${ids.length} after ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  latencies.sort((a, b) => a - b);
  const vals = [...done.values()];
  return { label, prompts: prompts.length, submitSeconds,
    totalSeconds: +((Date.now() - t0) / 1000).toFixed(1),
    completed: done.size, ok: vals.filter((v) => v.ok).length,
    perTaskMedianSeconds: latencies[Math.floor(latencies.length / 2)] ?? null,
    perTaskMaxSeconds: latencies[latencies.length - 1] ?? null,
    creditsCharged: prompts.length * 5 };
}

const a = await run("cloro-batch-30", PROMPTS.slice(0, 30));
console.log(JSON.stringify(a));
const b = await run("cloro-batch-60", PROMPTS.slice(0, 60));
console.log(JSON.stringify(b));
writeFileSync("dry-run/scoring-v3-validation/CLORO-BATCH.json", JSON.stringify({ runs: [a, b] }, null, 2));
