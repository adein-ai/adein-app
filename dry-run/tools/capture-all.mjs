// Dry-run capture for all seven brands: runs capture.mjs once per account and writes
// dry-run/brands/<brand>/day-NN/{data,screens}. Runs on GitHub Actions (no laptop needed) or locally.
//
// Accounts come from DRYRUN_ACCOUNTS (JSON: [{"brand":"...","email":"...","password":"..."}]),
// set as a GitHub secret, or locally from dry-run/accounts.local.csv (header row with brand, email,
// password columns; only the +dryrun01..07 rows are used).
// DRYRUN_DAY0 = YYYY-MM-DD (UTC) of the onboarding scans. DAY=NN overrides the computed day.
// Passwords are never logged.
import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { folderFor, parseAccountsJson, validateAccounts } from "./accounts.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const BASE = process.env.BASE_URL || "https://app.cleraeoai.com";
const SCAN_DAYS = [0, 2, 4, 6, 8, 10, 12];

function loadAccounts() {
  if (process.env.DRYRUN_ACCOUNTS) return parseAccountsJson(process.env.DRYRUN_ACCOUNTS);
  const csv = join(root, "accounts.local.csv");
  if (!existsSync(csv)) throw new Error("no DRYRUN_ACCOUNTS and no dry-run/accounts.local.csv");
  const [header, ...rows] = readFileSync(csv, "utf8").trim().split(/\r?\n/);
  const cols = header.split(",").map((c) => c.trim().toLowerCase());
  return rows.filter(Boolean).map((line) => {
    const cells = line.split(",").map((c) => c.trim());
    const get = (name) => cells[cols.indexOf(name)] ?? "";
    return { brand: get("brand") || get("alias"), email: get("email"), password: get("password") };
  }).filter((a) => /\+dryrun0[1-7]@/.test(a.email));
}

function dayNumber() {
  if (process.env.DAY) {
    const n = Number(process.env.DAY);
    if (!Number.isInteger(n) || n < 0 || n > 30) throw new Error("DAY must be a whole number from 0 to 30");
    return n;
  }
  const day0 = process.env.DRYRUN_DAY0;
  if (!day0 || !/^\d{4}-\d{2}-\d{2}$/.test(day0) || Number.isNaN(Date.parse(`${day0}T00:00:00Z`))) {
    throw new Error("DRYRUN_DAY0 (YYYY-MM-DD) or DAY is required");
  }
  const today = new Date().toISOString().slice(0, 10);
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${day0}T00:00:00Z`)) / 86_400_000);
}

const day = dayNumber();
if (!SCAN_DAYS.includes(day) && process.env.FORCE !== "1") {
  console.log(`day ${day} is not a scan day; nothing to capture (FORCE=1 to capture anyway)`);
  process.exit(0);
}

let accounts;
try {
  accounts = loadAccounts();
} catch (err) {
  console.error(err instanceof Error ? err.message : "account list unreadable");
  process.exit(1);
}
const accountErrors = validateAccounts(accounts);
if (accountErrors.length) {
  console.error(`account list rejected:\n- ${accountErrors.join("\n- ")}`);
  process.exit(1);
}
// All seven in parallel (review 2026-09-27): a slow scan on one brand must not eat the others'
// time budget. Each waits up to WAIT_MINUTES for today's finished scan.
function runCapture(acct) {
  const out = join(root, "brands", folderFor(acct.brand), `day-${String(day).padStart(2, "0")}`);
  mkdirSync(out, { recursive: true });
  return new Promise((resolve) => {
    const child = spawn("node", [join(here, "capture.mjs")], {
      env: { ...process.env, BASE_URL: BASE, EMAIL: acct.email, PASSWORD: acct.password, OUT_DIR: out, REQUIRE_TODAY: "1", EXPECT_KIND: day === 0 ? "onboarding" : "scheduled", WAIT_MINUTES: process.env.WAIT_MINUTES || "90" },
    });
    let tail = "";
    const keep = (chunk) => { tail = (tail + chunk).split("\n").slice(-10).join("\n"); };
    child.stdout.on("data", keep);
    child.stderr.on("data", keep);
    const killer = setTimeout(() => child.kill("SIGKILL"), 100 * 60 * 1000);
    child.on("error", (err) => { clearTimeout(killer); resolve({ acct, out, code: 1, tail: `could not start capture: ${err.message}` }); });
    child.on("close", (code) => { clearTimeout(killer); resolve({ acct, out, code, tail }); });
  });
}

const results = await Promise.all(accounts.map(runCapture));
const summary = [];
const today = new Date().toISOString().slice(0, 10);
for (const { acct, out, code, tail } of results) {
  // capture.mjs exits 0 only once today's scan of the expected kind has finished.
  const ok = code === 0;
  let lastScanAt = null;
  try { lastScanAt = JSON.parse(readFileSync(join(out, "data", "dashboard.json"), "utf8")).json?.lastScanAt ?? null; } catch {}
  const fresh = Boolean(lastScanAt && String(lastScanAt).slice(0, 10) === today);
  summary.push({ brand: acct.brand, ok: ok && fresh, lastScanAt, scannedToday: fresh });
  console.log(`${acct.brand}: capture ${ok && fresh ? "ok" : "FAILED"}; last scan ${lastScanAt ?? "none"}${fresh ? "" : " (not today)"}`);
  if (!ok) console.log(tail);
}
writeFileSync(join(root, "brands", `capture-day-${String(day).padStart(2, "0")}.json`), JSON.stringify({ day, capturedAt: new Date().toISOString(), summary }, null, 2));
if (summary.some((s) => !s.ok)) process.exit(1);
