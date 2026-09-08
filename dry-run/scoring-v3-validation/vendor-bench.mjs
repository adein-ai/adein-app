/**
 * Head-to-head: Bright Data collector vs Cloro, ChatGPT only, at 30 and 60 prompts.
 *
 * Four runs, all four started at the same instant, exactly as a client pressing Run now would
 * experience it: clock starts at submit, stops when every answer for that run is in hand.
 * Pure vendor time on both sides — our analysis stage is identical for both and is excluded so
 * the comparison is apples to apples.
 */
import { writeFileSync } from "node:fs";
import { localEnv } from "../scan-v3-verification/local-env.mjs";
const cfg = localEnv({ vendors: true });

const { createClient } = await import("@supabase/supabase-js");
const { triggerCollectorJob, fetchCollectorProgress, fetchCollectorSnapshot } =
  await import("../../lib/visibility/v3/collector/client.ts");

const admin = createClient(cfg.API_URL, cfg.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const WS = "8393f92c-dc67-4dea-83dc-358b38427974";
const MARKET = "IN";
const CLORO_URL = "https://api.cloro.dev/v1/monitor/chatgpt";
const CLORO_CONCURRENCY = 10;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// localEnv only whitelists the five known vendor keys, so read this one directly.
const { readFileSync } = await import("node:fs");
const { parseEnv } = await import("node:util");
const cloroKey = String(parseEnv(readFileSync(".env.local", "utf8")).CHATGPT_COLLECTOR_ALT_KEY ?? "").trim();
if (!cloroKey) throw new Error("CHATGPT_COLLECTOR_ALT_KEY missing");

const { data: rows } = await admin.from("kb_prompts").select("id,prompt_text")
  .eq("workspace_id", WS).eq("is_branded", false).order("prompt_text");
const ALL = rows.map((r) => ({ promptId: r.id, promptText: r.prompt_text, promptHash: r.id }));
console.log(`[bench] ${ALL.length} prompts available`);

/** Bright Data: one job, then poll until the snapshot is ready. */
async function brightData(label, jobs) {
  const t = Date.now();
  const errors = [];
  try {
    const trig = await triggerCollectorJob({ engine: "chatgpt", jobs, market: MARKET, language: "en" });
    const jobId = trig.vendorJobId ?? trig.snapshotId ?? trig.id;
    for (let i = 0; i < 240; i += 1) {
      await sleep(5000);
      let done = false;
      try {
        const p = await fetchCollectorProgress(jobId);
        done = p.status === "ready" || p.status === "done" || p.ready === true;
      } catch (e) { errors.push(`progress: ${String(e).slice(0, 80)}`); }
      if (!done) continue;
      const snap = await fetchCollectorSnapshot(jobId);
      if (snap === null) continue;
      return { vendor: "brightdata", label, prompts: jobs.length, seconds: +((Date.now() - t) / 1000).toFixed(1),
        answers: snap.length, ok: snap.filter((r) => r && !r.error).length, errors: errors.slice(0, 3) };
    }
  } catch (e) { errors.push(String(e).slice(0, 150)); }
  return { vendor: "brightdata", label, prompts: jobs.length, seconds: +((Date.now() - t) / 1000).toFixed(1),
    answers: 0, ok: 0, status: "timeout_or_error", errors: errors.slice(0, 3) };
}

/** Cloro: one synchronous request per prompt, fired at a fixed concurrency. */
async function cloro(label, jobs) {
  const t = Date.now();
  const results = [];
  const errors = [];
  const queue = [...jobs];
  const perPrompt = [];
  async function worker() {
    while (queue.length) {
      const job = queue.shift();
      const started = Date.now();
      try {
        const res = await fetch(CLORO_URL, {
          method: "POST",
          headers: { Authorization: `Bearer ${cloroKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: job.promptText, country: MARKET, include: { markdown: true } }),
          signal: AbortSignal.timeout(180_000),
        });
        const body = await res.json().catch(() => ({}));
        const text = body?.result?.text ?? body?.result?.markdown ?? null;
        results.push({ ok: res.ok && Boolean(text), status: res.status, len: text ? text.length : 0 });
        if (!res.ok && errors.length < 3) errors.push(`HTTP ${res.status}: ${JSON.stringify(body).slice(0, 120)}`);
      } catch (e) {
        results.push({ ok: false, status: 0, len: 0 });
        if (errors.length < 3) errors.push(String(e).slice(0, 120));
      }
      perPrompt.push(+((Date.now() - started) / 1000).toFixed(1));
    }
  }
  await Promise.all(Array.from({ length: Math.min(CLORO_CONCURRENCY, jobs.length) }, worker));
  perPrompt.sort((a, b) => a - b);
  return { vendor: "cloro", label, prompts: jobs.length, seconds: +((Date.now() - t) / 1000).toFixed(1),
    answers: results.length, ok: results.filter((r) => r.ok).length, concurrency: CLORO_CONCURRENCY,
    perPromptMedianSeconds: perPrompt[Math.floor(perPrompt.length / 2)] ?? null,
    perPromptMaxSeconds: perPrompt[perPrompt.length - 1] ?? null, errors };
}

const t0 = Date.now();
console.log("[bench] firing all four runs simultaneously");
const out = await Promise.all([
  brightData("brightdata-30", ALL.slice(0, 30)),
  cloro("cloro-30", ALL.slice(0, 30)),
  brightData("brightdata-60", ALL.slice(0, 60)),
  cloro("cloro-60", ALL.slice(0, 60)),
]);
const report = { startedAt: new Date(t0).toISOString(), wallClockSeconds: +((Date.now() - t0) / 1000).toFixed(1), runs: out };
writeFileSync("dry-run/scoring-v3-validation/VENDOR-BENCH.json", JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
