#!/usr/bin/env node
/**
 * Reads .env.local and writes:
 * 1. postman/theAEO-Local.generated.postman_environment.json (import in Postman)
 * 2. Updates variable defaults in postman/theAEO-Local.postman_collection.json
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const envPath = join(root, ".env.local");
const outPath = join(root, "postman", "theAEO-Local.generated.postman_environment.json");
const collectionPath = join(root, "postman", "theAEO-Local.postman_collection.json");

function parseEnv(text) {
  const out = {};
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const i = trimmed.indexOf("=");
    if (i === -1) continue;
    const key = trimmed.slice(0, i).trim();
    let value = trimmed.slice(i + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

let raw;
try {
  raw = readFileSync(envPath, "utf8");
} catch {
  console.error("Missing .env.local — copy .env.example and fill values first.");
  process.exit(1);
}

const env = parseEnv(raw);

const supabaseUrl = (
  env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
  env.SUPABASE_URL?.trim() ||
  ""
).replace(/\/$/, "");
const supabaseApiKey =
  env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
  env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
  "";
const supabaseServiceKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
const apiUrl = (
  env.NEXT_PUBLIC_API_URL?.trim() ||
  env.NEXT_PUBLIC_VISIBILITY_API_URL?.trim() ||
  "http://localhost:8080"
).replace(/\/$/, "");
const cronSecret = env.VISIBILITY_CRON_SECRET?.trim() || "";
const testEmail = env.POSTMAN_TEST_EMAIL?.trim() || "postman-test@example.com";
const testPassword = env.POSTMAN_TEST_PASSWORD?.trim() || "PostmanTest123!";

if (!supabaseUrl) {
  console.error(".env.local missing SUPABASE_URL or NEXT_PUBLIC_SUPABASE_URL");
  process.exit(1);
}
if (!supabaseApiKey) {
  console.error(
    ".env.local missing NEXT_PUBLIC_SUPABASE_ANON_KEY or SUPABASE_SERVICE_ROLE_KEY"
  );
  process.exit(1);
}

const usingServiceRole = !env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

const postmanVars = {
  apiUrl,
  supabaseUrl,
  supabaseApiKey,
  supabaseServiceKey,
  testEmail,
  testPassword,
  cronSecret,
};

const postmanEnv = {
  id: "theaeo-local-generated",
  name: "theAEO Local (from .env.local)",
  values: [
    { key: "apiUrl", value: apiUrl, type: "default", enabled: true },
    { key: "supabaseUrl", value: supabaseUrl, type: "default", enabled: true },
    { key: "supabaseApiKey", value: supabaseApiKey, type: "secret", enabled: true },
    { key: "supabaseServiceKey", value: supabaseServiceKey, type: "secret", enabled: true },
    { key: "testEmail", value: testEmail, type: "default", enabled: true },
    { key: "testPassword", value: testPassword, type: "secret", enabled: true },
    { key: "accessToken", value: "", type: "secret", enabled: true },
    { key: "workspaceSlug", value: "", type: "default", enabled: true },
    { key: "promptId", value: "", type: "default", enabled: true },
    { key: "cronSecret", value: cronSecret, type: "secret", enabled: true },
    {
      key: "openaiConfigured",
      value: env.OPENAI_API_KEY?.trim() ? "yes" : "no",
      type: "default",
      enabled: true,
    },
    {
      key: "anthropicConfigured",
      value: env.ANTHROPIC_API_KEY?.trim() ? "yes" : "no",
      type: "default",
      enabled: true,
    },
    {
      key: "openaiModel",
      value: env.OPENAI_MODEL?.trim() || "gpt-4.1-mini",
      type: "default",
      enabled: true,
    },
    {
      key: "anthropicModel",
      value: env.ANTHROPIC_MODEL?.trim() || "claude-sonnet-4-6",
      type: "default",
      enabled: true,
    },
  ],
  _postman_variable_scope: "environment",
  _postman_exported_at: new Date().toISOString(),
  _postman_exported_using: "postman/sync-env.mjs",
  _meta: {
    source: ".env.local",
    note: usingServiceRole
      ? "Using SUPABASE_SERVICE_ROLE_KEY for Postman auth (no anon key in .env.local)."
      : "Using NEXT_PUBLIC_SUPABASE_ANON_KEY for Postman auth.",
  },
};

writeFileSync(outPath, JSON.stringify(postmanEnv, null, 2) + "\n");
console.log(`Wrote ${outPath}`);

try {
  const collection = JSON.parse(readFileSync(collectionPath, "utf8"));
  const preserveEmpty = new Set(["accessToken", "workspaceSlug", "promptId"]);
  if (Array.isArray(collection.variable)) {
    for (const item of collection.variable) {
      if (!item?.key || preserveEmpty.has(item.key)) continue;
      if (item.key in postmanVars) {
        item.value = postmanVars[item.key];
      }
    }
  }
  writeFileSync(collectionPath, JSON.stringify(collection, null, 2) + "\n");
  console.log(`Updated collection variables in ${collectionPath}`);
  console.log(`  supabaseUrl: ${supabaseUrl}`);
} catch (err) {
  console.warn(`Could not update collection file: ${err.message}`);
}

if (env.OPENAI_API_KEY?.trim()) {
  console.log("  openai: configured (used by npm run api)");
} else {
  console.warn("  openai: missing — Run Scan Now will fail until OPENAI_API_KEY is set");
}
if (env.ANTHROPIC_API_KEY?.trim()) {
  console.log("  anthropic: configured (used by npm run api)");
} else {
  console.log("  anthropic: not set — Claude scans skipped");
}
if (usingServiceRole) {
  console.log("  supabase auth: using service role key for Postman token request");
}
