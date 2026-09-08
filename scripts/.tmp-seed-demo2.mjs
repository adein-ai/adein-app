/** TEMP demo seeder v2 — entitlement + aligned history. Safe to delete. */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

function loadEnv() {
  const raw = readFileSync(resolve(process.cwd(), ".env.local"), "utf8");
  const env = {};
  for (const line of raw.split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i < 0) continue;
    env[t.slice(0, i)] = t.slice(i + 1);
  }
  return env;
}
const env = loadEnv();
const SCORE_VERSION = "v2_1_visibility";
const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const signIn = await fetch(`${env.SUPABASE_URL}/auth/v1/token?grant_type=password`, {
  method: "POST",
  headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, "Content-Type": "application/json" },
  body: JSON.stringify({ email: "dummy.cleraeo.test@example.com", password: "CleraEO-Test-123!" }),
});
const session = await signIn.json();
const token = session.access_token;

const { data: ws } = await admin.from("workspaces").select("id, slug").eq("slug", "acme-corp").single();
const workspaceId = ws.id;

// ── 1) entitlement: manual trial, pro, 30 days
{
  const trialEnds = new Date(); trialEnds.setDate(trialEnds.getDate() + 30);
  const { error } = await admin.from("entitlements").upsert({
    workspace_id: workspaceId,
    source: "manual",
    plan: "pro",
    trial_ends_at: trialEnds.toISOString(),
    stripe_status: null,
  }, { onConflict: "workspace_id" });
  console.log("entitlement:", error ? error.message : "ok (manual pro trial)");
}

// ── 2) wipe + reseed
for (const t of ["scan_prompt_results", "scan_platform_scores", "scan_citations",
                 "daily_visibility_snapshots", "daily_kpi_snapshots", "visibility_samples", "scans"]) {
  const { error } = await admin.from(t).delete().eq("workspace_id", workspaceId);
  if (error) console.warn("wipe", t, error.message);
}

const PLATFORMS = [
  { platform: "chatgpt", mention: 0.95 },
  { platform: "claude", mention: 0.87 },
];
const PROMPTS = [
  { topic: "Best running shoes", text: "What are the best running shoes for marathon training?" },
  { topic: "Brand comparison", text: "Acme vs RivalBrand: which is better for long distance running?" },
  { topic: "Durability", text: "What are the most durable running shoes in 2026?" },
  { topic: "Budget picks", text: "What are affordable alternatives to RivalBrand running shoes?" },
  { topic: "Trail running", text: "What are the best trail running shoes for beginners?" }, // deliberate gap
  { topic: "Stability", text: "Which running shoes are best for overpronation?" },
  { topic: "Racing", text: "What are the best carbon plate racing shoes?" },
  { topic: "Daily trainers", text: "What is the best daily trainer running shoe right now?" },
];
const COMP_FREQ = [["RivalBrand", 0.92], ["Globex Inc", 0.5], ["NorthPeak Co", 0.36], ["Tessera Labs", 0.24]];
const CITES = [
  ["runnersworld.com", "/best-running-shoes", false, 6],
  ["reddit.com", "/r/RunningShoeGeeks", false, 5],
  ["g2.com", "/products/acme", false, 4],
  ["example.com", "/shoes/marathon", true, 4],
  ["believeintherun.com", "/acme-review", false, 3],
  ["example.com", "/compare/rivalbrand", true, 3],
  ["wirecutter.com", "/best-running-shoes", false, 3],
  ["youtube.com", "/watch?v=acme-review", false, 3],
];
let rs = 7;
const rnd = () => { rs = (rs * 1103515245 + 12345) % 2 ** 31; return rs / 2 ** 31; };
const dstr = (d) => d.toISOString().slice(0, 10);
const daysAgo = (n) => { const d = new Date(); d.setUTCDate(d.getUTCDate() - n); return d; };

// samples: last 7 days, both slots for extra volume, chatgpt+claude only
const sampleRows = [];
for (let back = 6; back >= 0; back--) {
  const day = daysAgo(back);
  for (const slot of ["morning", "evening"]) {
    for (const p of PLATFORMS) {
      PROMPTS.forEach((pr, idx) => {
        const gap = idx === 4;
        const mentioned = gap ? false : rnd() < p.mention;
        const position = mentioned ? (rnd() < 0.62 ? 1 : rnd() < 0.8 ? 2 : 3) : null;
        const comps = COMP_FREQ.filter(([, f]) => rnd() < f).map(([n]) => n);
        const cited = mentioned ? CITES.slice(0, 2 + Math.floor(rnd() * 3)).map(([d, path]) => `https://${d}${path}`) : [];
        sampleRows.push({
          workspace_id: workspaceId, prompt_id: null,
          prompt_text: pr.text, topic: pr.topic, platform: p.platform,
          sample_date: dstr(day), sample_slot: slot, sample_index: 1,
          sampled_at: day.toISOString(),
          brand_mentioned: mentioned, position, indeterminate: false,
          cited_urls: cited, competitor_names: comps,
          score_version: SCORE_VERSION,
        });
      });
    }
  }
}
{
  const { error } = await admin.from("visibility_samples").upsert(sampleRows, {
    onConflict: "workspace_id,prompt_text,platform,sample_date,sample_slot,sample_index",
  });
  console.log("samples:", error ? error.message : sampleRows.length);
}

// ── 3) read the app's own computed numbers
async function readDash() {
  const res = await fetch(`http://localhost:3000/api/dashboard?workspaceSlug=acme-corp`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.json();
}
let dash = await readDash();
const computed = Number(process.env.SEED_SCORE ?? dash?.score ?? dash?.latestScan?.score ?? 80);
console.log("computed score:", computed, "| keys:", Object.keys(dash ?? {}).slice(0, 14).join(","));

// ── 4) scans + snapshots ramp ending exactly at computed score
const DAYS = 14;
for (let i = 0; i < DAYS; i++) {
  const day = daysAgo(DAYS - 1 - i);
  const isLatest = i === DAYS - 1;
  const t = i / (DAYS - 1);
  const score = isLatest ? computed : Math.round((computed - 12 + t * 12 + (rnd() - 0.5) * 1.4) * 10) / 10;
  const mentionRate = Math.min(0.93, 0.68 + t * 0.24);
  const avgPosition = Math.round((2.8 - t * 1.0) * 10) / 10;
  const breakdown = {
    presencePoints: Math.round(score * 0.4 * 10) / 10,
    positionPoints: Math.round(score * 0.25 * 10) / 10,
    sentimentPoints: Math.round(score * 0.15 * 10) / 10,
    coveragePoints: Math.round(score * 0.2 * 10) / 10,
    llmCoverage: 2, totalScore: score, scoreVersion: SCORE_VERSION,
  };
  const { data: scanRow, error: sErr } = await admin.from("scans").insert({
    workspace_id: workspaceId, source: "scheduled", status: "running",
    model: "gpt-4o-mini", brand_name: "Acme Corp", category: "Running footwear",
    score, mention_rate: mentionRate, avg_position: avgPosition,
    sentiment: "positive", prompt_count: PROMPTS.length,
    breakdown, top_competitors: [
      { name: "RivalBrand", count: 36 }, { name: "Globex Inc", count: 19 },
      { name: "NorthPeak Co", count: 14 }, { name: "Tessera Labs", count: 9 },
    ],
    missing_topics: ["Best trail running shoes for beginners"],
    why_this_score: [
      `Mentioned in ${Math.round(mentionRate * 100)}% of tracked prompts`,
      `Average position ${avgPosition} across engines`,
      "Strong citations from runnersworld.com and reddit.com",
    ],
    score_version: SCORE_VERSION,
    started_at: day.toISOString(), completed_at: day.toISOString(), created_at: day.toISOString(),
    metadata: { seeded: true },
  }).select("id").single();
  if (sErr) { console.error("scan insert:", sErr.message); process.exit(1); }
  const scanId = scanRow.id;

  if (isLatest) {
    const promptRows = [];
    for (const p of PLATFORMS) {
      PROMPTS.forEach((pr, idx) => {
        const gap = idx === 4;
        const mentioned = gap ? false : rnd() < p.mention;
        const position = mentioned ? (rnd() < 0.62 ? 1 : 2) : null;
        promptRows.push({
          scan_id: scanId, workspace_id: workspaceId, platform: p.platform,
          prompt: pr.text, topic: pr.topic, mentioned, position,
          sentiment: mentioned ? (rnd() < 0.7 ? "positive" : "neutral") : "neutral",
          competitors: COMP_FREQ.filter(([, f]) => rnd() < f).map(([n]) => n),
          competitor_details: null,
          answer_summary: mentioned
            ? `Acme Corp recommended${position === 1 ? " first" : ` at position ${position}`} for ${pr.topic.toLowerCase()}.`
            : `Acme Corp not mentioned; RivalBrand leads this answer.`,
          evidence: mentioned
            ? "“Acme is a strong pick for most runners, with standout cushioning at this price.”"
            : "“For trail beginners, RivalBrand and NorthPeak are the usual recommendations.”",
        });
      });
    }
    let r = await admin.from("scan_prompt_results").insert(promptRows);
    if (r.error) console.warn("prompt results:", r.error.message);
    r = await admin.from("scan_platform_scores").insert([
      { scan_id: scanId, workspace_id: workspaceId, platform: "chatgpt", visibility_score: 87, mention_rate: 0.95, avg_position: 1.6, prompt_count: 8 },
      { scan_id: scanId, workspace_id: workspaceId, platform: "claude", visibility_score: 79, mention_rate: 0.87, avg_position: 1.9, prompt_count: 8 },
    ]);
    if (r.error) console.warn("platform scores:", r.error.message);
    r = await admin.from("scan_citations").insert(CITES.map(([domain, path, owned, count]) => ({
      scan_id: scanId, workspace_id: workspaceId, domain, url_path: path,
      platform: "chatgpt", citation_count: count, is_owned: owned,
    })));
    if (r.error) console.warn("citations:", r.error.message);
  }
  await admin.from("scans").update({ status: "completed" }).eq("id", scanId);

  let r2 = await admin.from("daily_visibility_snapshots").upsert({
    workspace_id: workspaceId, snapshot_date: dstr(day), platform: "all",
    score, mention_rate: mentionRate, avg_position: avgPosition, score_version: SCORE_VERSION,
  }, { onConflict: "workspace_id,snapshot_date,platform" });
  if (r2.error) console.warn("snapshot:", r2.error.message);

  r2 = await admin.from("daily_kpi_snapshots").upsert({
    workspace_id: workspaceId, snapshot_date: dstr(day),
    rank: i < 5 ? 4 : i < 10 ? 3 : 2,
    sov: Math.round((24 + t * 10) * 10) / 10,
    citations: Math.round(18 + t * 13),
    brand_mentions: Math.round(mentionRate * 16),
    score_version: SCORE_VERSION,
  }, { onConflict: "workspace_id,snapshot_date" });
  if (r2.error) console.warn("kpi:", r2.error.message);
}

dash = await readDash();
console.log("final dashboard score:", dash?.score ?? dash?.latestScan?.score, "| delta ok?");
console.log("DONE");
