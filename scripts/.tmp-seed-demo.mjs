/**
 * TEMP demo seeder for website screenshots. Safe to delete.
 * Creates/reuses the repo's e2e fixture user, onboards "Acme Corp"
 * (running footwear, matching the marketing mock), then backfills
 * 14 days of consistent history across every table the dashboard reads.
 * Run: node scripts/.tmp-seed-demo.mjs
 */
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
const appBase = "http://localhost:3000";
const SCORE_VERSION = "v2_1_visibility";

// Same fixture identity the repo's own e2e script uses
const testEmail = "dummy.cleraeo.test@example.com";
const testPassword = "CleraEO-Test-123!";

const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const PLATFORMS = [
  { platform: "chatgpt", score: 78, mentionRate: 0.9, avgPosition: 1.8 },
  { platform: "claude", score: 71, mentionRate: 0.85, avgPosition: 2.1 },
  { platform: "perplexity", score: 65, mentionRate: 0.8, avgPosition: 2.3 },
  { platform: "gemini", score: 58, mentionRate: 0.7, avgPosition: 2.6 },
  { platform: "copilot", score: 52, mentionRate: 0.65, avgPosition: 2.9 },
];

const PROMPTS = [
  { topic: "Best running shoes", text: "What are the best running shoes for marathon training?" },
  { topic: "Brand comparison", text: "Acme vs RivalBrand: which is better for long distance running?" },
  { topic: "Durability", text: "What are the most durable running shoes in 2026?" },
  { topic: "Budget picks", text: "What are affordable alternatives to RivalBrand running shoes?" },
  { topic: "Trail running", text: "What are the best trail running shoes for beginners?" },
  { topic: "Stability", text: "Which running shoes are best for overpronation?" },
  { topic: "Racing", text: "What are the best carbon plate racing shoes?" },
  { topic: "Daily trainers", text: "What is the best daily trainer running shoe right now?" },
];

const COMPETITORS = ["RivalBrand", "Globex Inc", "NorthPeak Co", "Tessera Labs"];
const CITE_DOMAINS = [
  ["runnersworld.com", "/best-running-shoes", false, 6],
  ["reddit.com", "/r/RunningShoeGeeks", false, 5],
  ["g2.com", "/products/acme", false, 4],
  ["example.com", "/shoes/marathon", true, 4],
  ["believeintherun.com", "/acme-review", false, 3],
  ["example.com", "/compare/rivalbrand", true, 3],
  ["wirecutter.com", "/best-running-shoes", false, 3],
  ["youtube.com", "/watch?v=acme-review", false, 3],
];

function iso(d) { return d.toISOString(); }
function dateStr(d) { return d.toISOString().slice(0, 10); }
function daysAgo(n) { const d = new Date(); d.setUTCDate(d.getUTCDate() - n); return d; }
// deterministic pseudo-random so re-runs are stable
let rs = 42;
function rnd() { rs = (rs * 1103515245 + 12345) % 2 ** 31; return rs / 2 ** 31; }

async function api(path, { method = "GET", body, token } = {}) {
  const res = await fetch(`${appBase}${path}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch { json = {}; }
  return { status: res.status, json };
}

async function main() {
  // 1) fixture user
  const { data: created, error: cErr } = await admin.auth.admin.createUser({
    email: testEmail, password: testPassword, email_confirm: true,
    user_metadata: { source: "demo-seed" },
  });
  if (cErr && !String(cErr.message).toLowerCase().includes("already")) throw cErr;
  console.log("user:", created?.user?.id ?? "existing");

  // 2) sign in
  const signIn = await fetch(`${env.SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ email: testEmail, password: testPassword }),
  });
  const session = await signIn.json();
  if (!session.access_token) throw new Error("sign-in failed: " + JSON.stringify(session).slice(0, 200));
  const token = session.access_token;
  const userId = session.user.id;
  console.log("signed in");

  // 3) workspace: reuse if the fixture user already has one, else onboard Acme Corp
  let slug = null;
  const me = await api("/api/workspace/me", { token });
  const existing = me.json?.workspaces ?? me.json?.workspace ?? null;
  if (Array.isArray(existing) && existing.length) slug = existing[0].slug;
  else if (existing?.slug) slug = existing.slug;

  if (!slug) {
    const onboard = await api("/api/onboarding/complete", {
      method: "POST", token,
      body: {
        workspaceName: "Acme Corp",
        brandName: "Acme Corp",
        websiteUrl: "https://example.com",
        primaryIndustry: "Running footwear",
        subdomainUrl: "https://example.com/blog",
        socials: [{ platform: "linkedin", profileUrl: "https://linkedin.com/company/acmecorp" }],
        competitors: COMPETITORS.map((c) => ({
          companyName: c,
          websiteUrl: `https://example.com/${c.toLowerCase().replace(/[^a-z]/g, "")}`,
        })),
        prompts: PROMPTS.map((p) => ({ topic: p.topic, text: p.text })),
      },
    });
    if (onboard.status !== 200) throw new Error("onboarding failed: " + JSON.stringify(onboard.json).slice(0, 300));
    slug = onboard.json.workspaceSlug;
  }
  console.log("workspace slug:", slug);

  const { data: ws } = await admin.from("workspaces").select("id").eq("slug", slug).single();
  const workspaceId = ws.id;

  // 4) wipe any prior seeded history for idempotency
  for (const t of ["scan_prompt_results", "scan_platform_scores", "scan_citations",
                   "daily_visibility_snapshots", "daily_kpi_snapshots", "visibility_samples", "scans"]) {
    const { error } = await admin.from(t).delete().eq("workspace_id", workspaceId);
    if (error) console.warn("wipe", t, error.message);
  }

  // 5) 14 days of history: score ramps 71 -> 86.8, rank 4 -> 2
  const DAYS = 14;
  const scores = Array.from({ length: DAYS }, (_, i) => {
    const t = i / (DAYS - 1);
    return Math.round((71 + t * 15.8 + (rnd() - 0.5) * 1.6) * 10) / 10;
  });
  scores[DAYS - 1] = 86.8;

  for (let i = 0; i < DAYS; i++) {
    const day = daysAgo(DAYS - 1 - i);
    const isLatest = i === DAYS - 1;
    const t = i / (DAYS - 1);
    const score = scores[i];
    const mentionRate = Math.min(0.92, 0.62 + t * 0.28);
    const avgPosition = Math.round((3.1 - t * 1.0) * 10) / 10;
    const rank = i < 4 ? 4 : i < 9 ? 3 : 2;
    const sov = Math.round((26 + t * 8) * 10) / 10;
    const citations = Math.round(18 + t * 13);

    const breakdown = {
      presencePoints: Math.round(score * 0.4 * 10) / 10,
      positionPoints: Math.round(score * 0.25 * 10) / 10,
      sentimentPoints: Math.round(score * 0.15 * 10) / 10,
      coveragePoints: Math.round(score * 0.2 * 10) / 10,
      llmCoverage: 5,
      totalScore: score,
      scoreVersion: SCORE_VERSION,
    };
    const topCompetitors = [
      { name: "RivalBrand", count: 34 - Math.round(t * 3) },
      { name: "Globex Inc", count: 26 },
      { name: "NorthPeak Co", count: 21 },
      { name: "Tessera Labs", count: 14 },
    ];

    const { data: scanRow, error: sErr } = await admin.from("scans").insert({
      workspace_id: workspaceId,
      source: "scheduled",
      status: "running",
      model: "gpt-4o-mini",
      brand_name: "Acme Corp",
      category: "Running footwear",
      score,
      mention_rate: mentionRate,
      avg_position: avgPosition,
      sentiment: "positive",
      prompt_count: PROMPTS.length,
      breakdown,
      top_competitors: topCompetitors,
      missing_topics: ["Best trail running shoes for beginners"],
      why_this_score: [
        "Mentioned in " + Math.round(mentionRate * 100) + "% of tracked prompts",
        "Average position " + avgPosition + " across engines",
        "Strong citations from runnersworld.com and reddit.com",
      ],
      score_version: SCORE_VERSION,
      started_at: iso(day),
      completed_at: iso(day),
      created_at: iso(day),
      metadata: { seeded: true },
    }).select("id").single();
    if (sErr) throw new Error("scan insert: " + sErr.message);
    const scanId = scanRow.id;

    // children only for the latest scan (that's all the dashboard reads)
    if (isLatest) {
      const promptRows = [];
      const sampleRows = [];
      for (const p of PLATFORMS) {
        PROMPTS.forEach((pr, idx) => {
          // the "trail running" prompt is the deliberate gap — never mentioned
          const gap = idx === 4;
          const mentioned = gap ? false : rnd() < p.mentionRate + 0.05;
          const position = mentioned ? (rnd() < 0.5 ? 1 : rnd() < 0.75 ? 2 : 3) : null;
          const sentiment = mentioned ? (rnd() < 0.7 ? "positive" : "neutral") : "neutral";
          const cited = mentioned
            ? CITE_DOMAINS.slice(0, 2 + Math.floor(rnd() * 3)).map(([d, path]) => `https://${d}${path}`)
            : [];
          promptRows.push({
            scan_id: scanId,
            workspace_id: workspaceId,
            platform: p.platform,
            prompt: pr.text,
            topic: pr.topic,
            mentioned,
            position,
            sentiment,
            competitors: COMPETITORS.slice(0, 2 + Math.floor(rnd() * 3)),
            competitor_details: null,
            answer_summary: mentioned
              ? `Acme Corp recommended${position === 1 ? " first" : ` at position ${position}`} for ${pr.topic.toLowerCase()}.`
              : `Acme Corp not mentioned; ${COMPETITORS[0]} and ${COMPETITORS[1]} lead this answer.`,
            evidence: mentioned
              ? "“Acme is a strong pick for most runners, with standout cushioning at this price.”"
              : "“For trail beginners, RivalBrand and NorthPeak are the usual recommendations.”",
          });
          sampleRows.push({
            workspace_id: workspaceId,
            prompt_id: null,
            prompt_text: pr.text,
            topic: pr.topic,
            platform: p.platform,
            sample_date: dateStr(day),
            sample_slot: "morning",
            sample_index: 1,
            sampled_at: iso(day),
            brand_mentioned: mentioned,
            position,
            indeterminate: false,
            cited_urls: cited,
            competitor_names: COMPETITORS.slice(0, 2),
            score_version: SCORE_VERSION,
          });
        });
      }
      let r = await admin.from("scan_prompt_results").insert(promptRows);
      if (r.error) throw new Error("prompt results: " + r.error.message);

      r = await admin.from("scan_platform_scores").insert(
        PLATFORMS.map((p) => ({
          scan_id: scanId,
          workspace_id: workspaceId,
          platform: p.platform,
          visibility_score: p.score,
          mention_rate: p.mentionRate,
          avg_position: p.avgPosition,
          prompt_count: PROMPTS.length,
        }))
      );
      if (r.error) throw new Error("platform scores: " + r.error.message);

      r = await admin.from("scan_citations").insert(
        CITE_DOMAINS.map(([domain, path, owned, count]) => ({
          scan_id: scanId,
          workspace_id: workspaceId,
          domain,
          url_path: path,
          platform: "chatgpt",
          citation_count: count,
          is_owned: owned,
        }))
      );
      if (r.error) throw new Error("citations: " + r.error.message);

      r = await admin.from("visibility_samples").upsert(sampleRows, {
        onConflict: "workspace_id,prompt_text,platform,sample_date,sample_slot,sample_index",
      });
      if (r.error) console.warn("samples:", r.error.message);
    }

    await admin.from("scans").update({ status: "completed" }).eq("id", scanId);

    let r2 = await admin.from("daily_visibility_snapshots").upsert({
      workspace_id: workspaceId,
      snapshot_date: dateStr(day),
      platform: "all",
      score,
      mention_rate: mentionRate,
      avg_position: avgPosition,
      score_version: SCORE_VERSION,
    }, { onConflict: "workspace_id,snapshot_date,platform" });
    if (r2.error) console.warn("snapshot:", r2.error.message);

    r2 = await admin.from("daily_kpi_snapshots").upsert({
      workspace_id: workspaceId,
      snapshot_date: dateStr(day),
      rank,
      sov,
      citations,
      brand_mentions: Math.round(mentionRate * PROMPTS.length * PLATFORMS.length),
      score_version: SCORE_VERSION,
    }, { onConflict: "workspace_id,snapshot_date" });
    if (r2.error) console.warn("kpi:", r2.error.message);
  }

  // 6) verify through the app's own read path
  const dash = await api(`/api/dashboard?workspaceSlug=${encodeURIComponent(slug)}`, { token });
  console.log("dashboard read:", dash.status,
    dash.status === 200
      ? { score: dash.json?.score ?? dash.json?.latestScan?.score, platforms: (dash.json?.platformScores ?? []).length }
      : dash.json);
  console.log("DONE — slug:", slug);
}

main().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
