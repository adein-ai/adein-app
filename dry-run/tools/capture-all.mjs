// Dry-run capture for all seven brands: runs capture.mjs once per account and writes
// dry-run/brands/<brand>/day-NN/{data,screens}. Runs on GitHub Actions (no laptop needed) or locally.
//
// Accounts come from DRYRUN_ACCOUNTS (JSON: [{"brand":"...","email":"...","password":"..."}]),
// set as a GitHub secret, or locally from dry-run/accounts.local.csv (header row with brand, email,
// password columns; only the +dryrun01..07 rows are used).
// Each brand's day is counted from its own first scan (capture.mjs, scan-days.mjs): the brands were
// onboarded on different dates, so there is no shared Day 0. DAY=NN overrides the day for every
// brand; FORCE=1 captures on a non-scan day. Passwords are never logged.
import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { folderFor, parseAccountsJson, validateAccounts } from "./accounts.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const BASE = process.env.BASE_URL || "https://app.cleraeoai.com";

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
  const brandRoot = join(root, "brands", folderFor(acct.brand));
  return new Promise((resolve) => {
    const child = spawn("node", [join(here, "capture.mjs")], {
      env: { ...process.env, BASE_URL: BASE, EMAIL: acct.email, PASSWORD: acct.password, BRAND_ROOT: brandRoot, OUT_DIR: "", REQUIRE_TODAY: "1", WAIT_MINUTES: process.env.WAIT_MINUTES || "90" },
    });
    let tail = "";
    let day = null;
    let date = null;
    const keep = (chunk) => {
      const text = String(chunk);
      const match = text.match(/^DAY=(\d+)$/m);
      if (match) day = Number(match[1]);
      const dateMatch = text.match(/^DATE=(\d{4}-\d{2}-\d{2})$/m);
      if (dateMatch) date = dateMatch[1];
      tail = (tail + text).split("\n").slice(-10).join("\n");
    };
    child.stdout.on("data", keep);
    child.stderr.on("data", keep);
    const killer = setTimeout(() => child.kill("SIGKILL"), 100 * 60 * 1000);
    child.on("error", (err) => { clearTimeout(killer); resolve({ acct, brandRoot, day, date, code: 1, tail: `could not start capture: ${err.message}` }); });
    child.on("close", (code) => { clearTimeout(killer); resolve({ acct, brandRoot, day, date, code, tail }); });
  });
}

const SKIPPED = 3;
const results = await Promise.all(accounts.map(runCapture));
const summary = [];
const today = new Date().toISOString().slice(0, 10);
for (const { acct, brandRoot, day, date, code, tail } of results) {
  if (code === SKIPPED) {
    summary.push({ brand: acct.brand, day, status: "skipped" });
    console.log(`${acct.brand}: skipped${day === null ? "" : ` (day ${day})`}; ${tail.split("\n").filter((l) => l.includes("skip:")).pop()?.replace(/^.*skip: /, "") ?? ""}`);
    continue;
  }
  // capture.mjs exits 0 only once today's scan of the expected kind has finished.
  let lastScanAt = null;
  if (day !== null) {
    try { lastScanAt = JSON.parse(readFileSync(join(brandRoot, `day-${String(day).padStart(2, "0")}`, "data", "dashboard.json"), "utf8")).json?.lastScanAt ?? null; } catch {}
  }
  // Fresh = the capture shows the scan it was for (today's, or in rescue mode the brand's latest).
  const fresh = Boolean(lastScanAt && String(lastScanAt).slice(0, 10) === (date ?? today));
  const ok = code === 0 && fresh;
  summary.push({ brand: acct.brand, day, scanDate: date, status: ok ? "captured" : "failed", lastScanAt, scanMatches: fresh });
  console.log(`${acct.brand}: day ${day ?? "?"} capture ${ok ? "ok" : "FAILED"}; last scan ${lastScanAt ?? "none"}${fresh ? "" : " (not the expected scan)"}`);
  if (!ok) console.log(tail);
}
mkdirSync(join(root, "brands"), { recursive: true });
writeFileSync(join(root, "brands", `capture-${today}.json`), JSON.stringify({ date: today, capturedAt: new Date().toISOString(), summary }, null, 2));
if (summary.some((s) => s.status === "failed")) process.exit(1);
