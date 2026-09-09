/**
 * Concurrency sweep: ChatGPT (API) and Perplexity, 40 prompts, at 4 / 10 / uncapped.
 * Phases run sequentially so a setting is never measured against itself; within a phase the two
 * engines run together, since they are different vendors with independent limits.
 */
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { localEnv } from "../scan-v3-verification/local-env.mjs";
const cfg = localEnv({ vendors: true });
const env = parseEnv(readFileSync(".env.local", "utf8"));
process.env.OXYLABS_USERNAME = env.OXYLABS_USERNAME;
process.env.OXYLABS_PASSWORD = env.OXYLABS_PASSWORD;
process.env.VISIBILITY_MONTHLY_SPEND_GUARD_USD = "200";
process.env.VISIBILITY_ANALYSIS_CONCURRENCY = "10";
process.env.VISIBILITY_GENERATION_CONCURRENCY = "40";

const { createClient } = await import("@supabase/supabase-js");
const { defaultDeps } = await import("../../lib/visibility/v3/deps.ts");
const { buildRunRow, insertRun } = await import("../../lib/visibility/v3/runs-store.ts");
const { executeRun } = await import("../../lib/visibility/v3/worker.ts");
const admin = createClient(cfg.API_URL, cfg.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const deps = defaultDeps({ supabase: admin, extraTickJobs: [] });
const WS = "8393f92c-dc67-4dea-83dc-358b38427974";
process.env.VISIBILITY_V3_ENABLED = "false"; process.env.VISIBILITY_V3_WORKSPACES = WS;

const { data: promptRows } = await admin.from("kb_prompts").select("id").eq("workspace_id", WS).eq("is_branded", false).order("prompt_text");
const IDS = promptRows.slice(0, 40).map((p) => p.id);

async function one(engine, concurrency, tag) {
  // Per-engine override; "uncapped" means every prompt fired at once.
  process.env[`VISIBILITY_GENERATION_CONCURRENCY_${engine.toUpperCase()}`] = String(concurrency);
  const started = Date.now();
  const { run } = await insertRun(buildRunRow({
    workspaceId: WS, batchId: randomUUID(), kind: "on_demand", engine,
    collectionMethod: "api", vendor: null, market: "IN", language: "en",
    scheduledFor: new Date().toISOString().slice(0, 10),
    runKey: `sweep:${tag}:${engine}:${randomUUID().slice(0, 6)}`, promptIds: IDS, expectedCount: IDS.length,
  }), deps);
  await executeRun(run.id, deps);
  const seconds = +((Date.now() - started) / 1000).toFixed(1);
  const { data: cur } = await admin.from("visibility_runs").select("*").eq("id", run.id).single();
  const { data: raw } = await admin.from("visibility_raw_answers").select("status,error").eq("run_id", run.id);
  const rows = raw ?? [];
  const ok = rows.filter((r) => r.status === "ok").length;
  const rateLimited = rows.filter((r) => String(r.error ?? "").includes("rate_limit")).length;
  const { data: sp } = await admin.from("llm_spend_events").select("cost_estimate").eq("run_id", run.id);
  const cost = +(sp ?? []).reduce((a, b) => a + Number(b.cost_estimate ?? 0), 0).toFixed(4);
  const r = { engine, concurrency, seconds, delivered: ok, rateLimited, status: cur.status,
    secPerAnswer: ok ? +(seconds / ok).toFixed(2) : null, costUsd: cost };
  console.log(`  ${engine.padEnd(11)} c=${String(concurrency).padEnd(3)} ${String(seconds).padStart(6)}s  ${ok}/40 ok  ${rateLimited} rate-limited  ${r.secPerAnswer}s/answer  $${cost}`);
  return r;
}

const results = [];
for (const [tag, c] of [["cap4", 4], ["cap10", 10], ["uncapped", 40]]) {
  console.log(`\n--- ${tag} (concurrency ${c}) ---`);
  // Different vendors, independent limits: safe to run together.
  results.push(...await Promise.all([one("chatgpt", c, tag), one("perplexity", c, tag)]));
}
await deps.paidJournal.flush();
writeFileSync("dry-run/scoring-v3-validation/CAP-SWEEP.json", JSON.stringify({ results }, null, 2));
console.log("\n=== SWEEP COMPLETE ===");
for (const e of ["chatgpt", "perplexity"]) {
  console.log(`\n${e}:`);
  for (const r of results.filter((x) => x.engine === e)) {
    console.log(`  c=${String(r.concurrency).padEnd(3)} ${String(r.seconds).padStart(6)}s  ${r.delivered}/40  ${r.rateLimited} 429s  ${r.secPerAnswer}s/answer  $${r.costUsd}`);
  }
}
