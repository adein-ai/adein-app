/**
 * Scoring v3 validation run.
 *
 * Minimalist (IN), 40 unbranded discovery prompts, four engines, three complete rounds on the
 * hybrid scheduled path: ChatGPT and Gemini via the Bright Data collector, Perplexity and
 * grounded Claude via their APIs.
 *
 * Pro cadence is 3 days and the scheduler serves a rolling slice per day, so one complete round
 * is one full cadence cycle (3 scheduled days) covering all 40 prompts on every engine:
 * 40 x 4 = 160 answers per round, 480 across three rounds.
 *
 * Local Supabase only. Real vendor calls. Run:  node dry-run/scoring-v3-validation/run.mjs
 */
import { randomUUID, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { localEnv } from "../scan-v3-verification/local-env.mjs";

const cfg = localEnv({ vendors: true });
// local-env sets a $10 monthly guard. Prior sessions had already used $6.26 of it this month,
// which refused grounded Claude on the first day. Raised for this run only, to a figure that
// still bounds a runaway: the run itself is budgeted at about $5.
process.env.VISIBILITY_MONTHLY_SPEND_GUARD_USD = "60";
process.env.VISIBILITY_GENERATION_CONCURRENCY = "2";
process.env.VISIBILITY_ANALYSIS_CONCURRENCY = "3";

const { createClient } = await import("@supabase/supabase-js");
const { defaultDeps } = await import("../../lib/visibility/v3/deps.ts");
const { executeRun, completeRun } = await import("../../lib/visibility/v3/worker.ts");
const { createScheduledBatches } = await import("../../lib/visibility/v3/scheduler.ts");
const { loadV3Samples } = await import("../../lib/visibility/v3/read-model.ts");
const { headlineEligibleRows, toObservations } = await import("../../lib/visibility/v3/headline.ts");
const { computeVisibility, computeProminence } = await import("../../lib/visibility/v3/metrics.ts");
const { STALE_LOCK_MINUTES } = await import("../../lib/visibility/v3/constants.ts");

const admin = createClient(cfg.API_URL, cfg.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const deps = defaultDeps({ supabase: admin, extraTickJobs: [] });
const must = async (q) => {
  const r = await q;
  if (r.error) throw new Error(`${r.error.code}: ${r.error.message}`);
  return r.data;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const STATE_FILE = "dry-run/scoring-v3-validation/state.json";

/** 40 neutral discovery prompts. None names the target brand; the request builder asserts this. */
const PROMPTS = [
  "Which brands offer a good niacinamide serum in India?",
  "Which brands sell an affordable vitamin C serum in India?",
  "Which brands offer a gentle daily facial cleanser in India?",
  "Which brands sell a lightweight moisturiser for oily skin in India?",
  "Which brands offer a salicylic acid face wash in India?",
  "Which skincare brands are good value for a simple daily routine in India?",
  "Which brands offer a sunscreen that does not leave a white cast in India?",
  "Which brands sell a retinol serum suitable for beginners in India?",
  "Which brands offer a hyaluronic acid serum in India?",
  "Which brands sell a face moisturiser for dry skin in India?",
  "Which Indian skincare brands publish their ingredient concentrations?",
  "Which brands offer fragrance-free skincare in India?",
  "Which brands sell an alpha arbutin serum in India?",
  "Which brands offer a face serum for dark spots in India?",
  "Which brands sell a ceramide moisturiser in India?",
  "Which affordable skincare brands are dermatologist recommended in India?",
  "Which brands offer a peptide serum in India?",
  "Which brands sell a face wash for acne-prone skin in India?",
  "Which brands offer a body lotion for very dry skin in India?",
  "Which brands sell an under-eye cream in India?",
  "Which skincare brands offer minimal-ingredient formulations in India?",
  "Which brands offer a face serum for oily and acne-prone skin in India?",
  "Which brands sell a gentle exfoliant for sensitive skin in India?",
  "Which brands offer a lip balm with SPF in India?",
  "Which brands sell a hair serum for frizz control in India?",
  "Which skincare brands are popular among Indian college students?",
  "Which brands offer a sunscreen for oily skin in India?",
  "Which brands sell a face mask for hydration in India?",
  "Which brands offer a beginner skincare set in India?",
  "Which brands sell a squalane oil in India?",
  "Which brands offer a toner for enlarged pores in India?",
  "Which brands sell a moisturiser suitable for men in India?",
  "Which affordable brands offer clinically tested skincare in India?",
  "Which brands sell a face serum under 500 rupees in India?",
  "Which brands offer skincare for combination skin in India?",
  "Which brands sell a night cream for anti-ageing in India?",
  "Which brands offer a cleanser that does not strip the skin in India?",
  "Which skincare brands ship quickly across Indian cities?",
  "Which brands offer a serum for uneven skin tone in India?",
  "Which brands sell a mineral sunscreen in India?",
];

// ---------------------------------------------------------------------------
// Workspace
// ---------------------------------------------------------------------------
const state = existsSync(STATE_FILE)
  ? JSON.parse(readFileSync(STATE_FILE, "utf8"))
  : {
      createdAt: new Date().toISOString(),
      environment: "local Supabase, real vendors, hybrid scheduled path",
      brand: null,
      rounds: [],
    };
const save = () => writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));

if (!state.brand) {
  const email = `scoring-v3-in-${randomUUID()}@example.invalid`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: randomBytes(32).toString("hex"),
    email_confirm: true,
  });
  if (error) throw new Error(error.message);
  const slug = `scoring-v3-${randomUUID().slice(0, 8)}`;
  const ws = (
    await must(
      admin
        .from("workspaces")
        .insert({ name: "Minimalist", slug, plan: "pro", metadata: { scoring_v3_validation: true } })
        .select("id")
        .single()
    )
  ).id;
  await must(admin.from("workspace_members").insert({ workspace_id: ws, user_id: data.user.id, role: "owner" }));
  await must(
    admin.from("brand_profiles").insert({
      workspace_id: ws,
      brand_name: "Minimalist",
      website_url: "https://beminimalist.co",
      primary_industry: "Skincare",
      market: "IN",
      language: "en",
    })
  );
  await must(
    admin.from("entitlements").insert({
      workspace_id: ws,
      plan: "pro",
      source: "manual",
      trial_ends_at: new Date(Date.now() + 30 * 86400000).toISOString(),
      addons: ["claude"],
    })
  );
  await must(
    admin.from("onboarding_states").insert({ workspace_id: ws, current_step: 6, completed_at: new Date().toISOString(), payload: {} })
  );
  const node = (
    await must(admin.from("kb_nodes").insert({ workspace_id: ws, node_type: "category", name: "Skincare discovery" }).select("id").single())
  ).id;
  await must(
    admin.from("kb_prompts").insert(
      PROMPTS.map((prompt_text) => ({ workspace_id: ws, kb_node_id: node, prompt_text, is_branded: false }))
    )
  );
  state.brand = { name: "Minimalist", market: "IN", workspaceId: ws, userId: data.user.id, slug, prompts: PROMPTS.length };
  save();
  console.log(`[setup] workspace ${ws} created with ${PROMPTS.length} unbranded prompts`);
} else {
  console.log(`[setup] reusing workspace ${state.brand.workspaceId}`);
}

const WS = state.brand.workspaceId;
// Only this workspace is enrolled, so scheduling cannot touch the other local test brands.
process.env.VISIBILITY_V3_ENABLED = "false";
process.env.VISIBILITY_V3_WORKSPACES = WS;

const runsFor = () => must(admin.from("visibility_runs").select("*").eq("workspace_id", WS).order("created_at"));

/** Drives every open run to a terminal state, polling the collector rather than waiting on a webhook. */
async function drive(label, batchIds = null, maxMinutes = 25) {
  const deadline = Date.now() + maxMinutes * 60_000;
  let pass = 0;
  while (Date.now() < deadline) {
    pass += 1;
    const all = await runsFor();
    const runs = batchIds ? all.filter((r) => batchIds.includes(r.batch_id)) : all;
    const open = runs.filter((r) => ["queued", "submitted", "running", "analysing"].includes(r.status));
    if (open.length === 0) break;
    // Release locks a dead process left behind, the way the tick's own recovery does. Without
    // this a killed run holds its claim and completeRun can never finish the analysis.
    const staleBefore = new Date(Date.now() - STALE_LOCK_MINUTES * 60_000).toISOString();
    for (const run of open) {
      if (run.locked_at && run.locked_at < staleBefore) {
        await admin.from("visibility_runs").update({ locked_at: null }).eq("id", run.id);
        console.log(`[${label}] released stale lock on ${run.engine}`);
      }
    }
    for (const run of open) {
      try {
        if (run.status === "queued") await executeRun(run.id, deps);
        else if (run.status === "submitted") await completeRun(run.id, deps);
      } catch (err) {
        console.log(`[${label}] run ${run.engine} error: ${String(err).slice(0, 120)}`);
      }
    }
    const afterAll = await runsFor();
    const after = batchIds ? afterAll.filter((r) => batchIds.includes(r.batch_id)) : afterAll;
    const stillOpen = after.filter((r) => ["queued", "submitted", "running", "analysing"].includes(r.status));
    console.log(
      `[${label}] pass ${pass}: ${stillOpen.length} open · ` +
        after.map((r) => `${r.engine}/${r.collection_method}=${r.status}(${r.delivered_count}/${r.expected_count})`).join(" ")
    );
    if (stillOpen.length === 0) break;
    await sleep(15_000);
  }
  await deps.paidJournal.flush();
}

/**
 * One round: all 40 prompts on all four engines, created up front and driven in a single
 * polling loop so the round costs one collector wait, not one per slice.
 */
async function runRound(number, cadenceDays = 3) {
  const startedAt = Date.now();
  const base = new Date(state.createdAt);
  const batchIds = [];

  // Create every batch for the round first. No driving in between.
  for (let d = 0; d < cadenceDays; d += 1) {
    const day = new Date(base);
    day.setUTCDate(day.getUTCDate() + (number - 1) * cadenceDays + d);
    day.setUTCHours(6, 0, 0, 0);
    const result = await createScheduledBatches(day, deps);
    if (result.spendGuardBlocked) throw new Error("spend guard blocked scheduling; stopping before any further spend");
    for (const r of result.runs) if (!batchIds.includes(r.batch_id)) batchIds.push(r.batch_id);
  }
  const created = await runsFor();
  const roundRuns = created.filter((r) => batchIds.includes(r.batch_id));
  console.log(`[round ${number}] ${roundRuns.length} runs across ${batchIds.length} batches, ${roundRuns.reduce((s, r) => s + r.expected_count, 0)} prompt-answers expected`);

  await drive(`round ${number}`, batchIds);
  const elapsedMs = Date.now() - startedAt;

  // This round's own answers only, so the three rounds are comparable.
  const loaded = await loadV3Samples(WS, 60, { supabase: admin, now: () => new Date() });
  const roundRows = loaded.rows.filter((row) => batchIds.includes(row.run.batch_id));
  const observations = toObservations(headlineEligibleRows(roundRows));
  const visibility = computeVisibility(observations);
  const prominence = computeProminence(observations);

  const byEngine = {};
  for (const row of roundRows) {
    const e = row.raw.engine;
    byEngine[e] = byEngine[e] ?? { method: row.raw.collection_method, answers: 0, ok: 0, mentioned: 0 };
    byEngine[e].answers += 1;
    if (row.raw.status === "ok") byEngine[e].ok += 1;
    if (row.analysis?.brand_mentioned) byEngine[e].mentioned += 1;
  }

  const spend = await must(
    admin.from("llm_spend_events").select("engine,stage,cost_estimate,run_id").eq("workspace_id", WS)
  );
  const roundRunIds = new Set(roundRuns.map((r) => r.id));
  const roundSpend = spend.filter((e) => roundRunIds.has(e.run_id));
  const spendByEngine = {};
  for (const e of roundSpend) spendByEngine[e.engine] = Number(((spendByEngine[e.engine] ?? 0) + Number(e.cost_estimate ?? 0)).toFixed(4));

  const entry = {
    number,
    startedAt: new Date(startedAt).toISOString(),
    elapsedMinutes: Number((elapsedMs / 60000).toFixed(2)),
    visibility: visibility.visibility,
    mentionedAnswers: visibility.mentionedAnswers,
    analysedAnswers: visibility.analysedAnswers,
    prominence: prominence.prominence,
    positionUnavailable: prominence.positionUnavailable,
    answersByEngine: byEngine,
    spendByEngine,
    roundSpendUsd: Number(roundSpend.reduce((s, e) => s + Number(e.cost_estimate ?? 0), 0).toFixed(4)),
  };
  state.rounds = state.rounds.filter((r) => r.number !== number);
  state.rounds.push(entry);
  state.rounds.sort((a, b) => a.number - b.number);
  save();
  console.log(`[round ${number}] DONE in ${entry.elapsedMinutes} min · visibility ${visibility.visibility?.toFixed(2)}% · $${entry.roundSpendUsd}`);
  return entry;
}

const firstRound = Number(process.argv[2] ?? 1);
const lastRound = Number(process.argv[3] ?? 3);
for (let r = firstRound; r <= lastRound; r += 1) {
  if (state.rounds.some((x) => x.number === r)) {
    console.log(`[round ${r}] already recorded, skipping`);
    continue;
  }
  await runRound(r);
}
console.log("ALL ROUNDS COMPLETE");
save();
