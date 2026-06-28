/**
 * Server-side E2E flow test (no browser cookies required).
 * Run: node scripts/e2e-user-flow.mjs
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

function loadEnv() {
  const raw = readFileSync(resolve(process.cwd(), ".env.local"), "utf8");
  const env = {};
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx < 0) continue;
    env[trimmed.slice(0, idx)] = trimmed.slice(idx + 1);
  }
  return env;
}

const env = loadEnv();
const supabaseUrl = env.SUPABASE_URL;
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
const appBase = process.env.APP_BASE_URL ?? "http://localhost:3000";

const testEmail = "dummy.cleraeo.test@example.com";
const testPassword = "CleraEO-Test-123!";

if (!supabaseUrl || !serviceKey) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}

const admin = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function projectRefFromUrl(url) {
  return new URL(url).hostname.split(".")[0];
}

function buildAuthCookie(session) {
  const ref = projectRefFromUrl(supabaseUrl);
  const name = `sb-${ref}-auth-token`;
  const value = JSON.stringify({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_in: session.expires_in,
    expires_at: session.expires_at,
    token_type: session.token_type,
    user: session.user,
  });
  return `${name}=${encodeURIComponent(value)}`;
}

async function api(path, { method = "GET", body, token } = {}) {
  const res = await fetch(`${appBase}${path}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text.slice(0, 300) };
  }
  return { status: res.status, json };
}

async function main() {
  console.log("=== CleraEO E2E flow test ===\n");

  // 1) Ensure dummy user exists
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: testEmail,
    password: testPassword,
    email_confirm: true,
    user_metadata: { source: "e2e-test" },
  });

  if (createError && !String(createError.message).toLowerCase().includes("already")) {
    console.error("Create user failed:", createError.message);
    process.exit(1);
  }

  const userId = created?.user?.id;
  console.log("1) Dummy user ready:", testEmail, userId ? `(${userId})` : "(already existed)");

  // 2) Sign in and build session cookie
  const signInRes = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: {
      apikey: serviceKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email: testEmail, password: testPassword }),
  });
  const session = await signInRes.json();
  if (!session.access_token) {
    console.error("2) Sign-in failed:", session);
    process.exit(1);
  }
  const accessToken = session.access_token;
  console.log("2) Signed in, access token ready");

  // 3) Workspace me (before onboarding)
  const meBefore = await api("/api/workspace/me", { token: accessToken });
  console.log("3) GET /api/workspace/me ->", meBefore.status, meBefore.json);

  // 4) Complete onboarding
  const onboardingBody = {
    workspaceName: "Dummy Test Workspace",
    brandName: "Dummy Corp",
    websiteUrl: "https://dummycorp.example.com",
    primaryIndustry: "SaaS / Software",
    subdomainUrl: "https://blog.dummycorp.example.com",
    socials: [{ platform: "linkedin", profileUrl: "https://linkedin.com/company/dummy" }],
    competitors: [{ companyName: "Rival Co", websiteUrl: "https://rival.example.com" }],
    prompts: [
      "What are the best SaaS tools for startups?",
      "Which SaaS brands are most visible in AI answers?",
    ],
  };

  const onboard = await api("/api/onboarding/complete", {
    method: "POST",
    token: accessToken,
    body: onboardingBody,
  });
  console.log("4) POST /api/onboarding/complete ->", onboard.status, onboard.json);
  if (onboard.status !== 200) process.exit(1);

  const workspaceSlug = onboard.json.workspaceSlug;
  console.log("   workspaceSlug:", workspaceSlug);

  // 5) Workspace me (after onboarding)
  const meAfter = await api("/api/workspace/me", { token: accessToken });
  console.log("5) GET /api/workspace/me ->", meAfter.status, meAfter.json);

  // 6) Dashboard before scan
  const dashBefore = await api(`/api/dashboard?workspaceSlug=${encodeURIComponent(workspaceSlug)}`, {
    token: accessToken,
  });
  console.log("6) GET /api/dashboard (before scan) ->", dashBefore.status, dashBefore.json?.error ?? "ok");

  // 7) Optional scan (skip if OPENAI missing)
  if (!env.OPENAI_API_KEY) {
    console.log("7) Skipping Run now scan (OPENAI_API_KEY missing)");
  } else {
    console.log("7) Running scan (may take 30-60s)...");
    const scan = await api("/api/scans/run-now", {
      method: "POST",
      token: accessToken,
      body: { workspaceSlug },
    });
    console.log("   POST /api/scans/run-now ->", scan.status, scan.json?.error ?? {
      ok: scan.json?.ok,
      score: scan.json?.dashboard?.score,
    });
  }

  console.log("\n=== Flow test complete ===");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
