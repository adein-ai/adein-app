// Daily capture: log in through the app's own auth API, dump the dashboard
// JSON the product serves, and screenshot the dashboard sections.
// Env: BASE_URL, EMAIL, PASSWORD, and either OUT_DIR (fixed folder) or BRAND_ROOT (dry run: the
// folder is BRAND_ROOT/day-NN, NN counted from this brand's own first scan, the same start the
// scheduler uses). WAIT_FOR_SCAN=1 and CHROME optional. With BRAND_ROOT: DAY=NN overrides the day and
// FORCE=1 captures on a non-scan day. RESCUE=1 captures the brand's latest scan when today is not a
// scan day (a missed capture recovered before the next scan). Exit code 3 = skipped (not onboarded,
// no scan yet, or nothing to capture). Prints "DAY=NN" and "DATE=YYYY-MM-DD" once they are known.
import puppeteer from "puppeteer-core";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { brandDay, firstScanDay, isScanDay, latestScanDay } from "./scan-days.mjs";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const EMAIL = process.env.EMAIL;
const PASSWORD = process.env.PASSWORD;
const BRAND_ROOT = process.env.BRAND_ROOT;
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
if (!EMAIL || !PASSWORD || (!process.env.OUT_DIR && !BRAND_ROOT)) {
  console.error("EMAIL, PASSWORD and OUT_DIR or BRAND_ROOT required");
  process.exit(1);
}
const SKIP_EXIT = 3;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString(), ...a);

const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox", "--window-size=1440,900"] });
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });

let exitCode = 0;
try {
  await page.goto(`${BASE}/auth`, { waitUntil: "networkidle2" });
  const login = await page.evaluate(async (email, password) => {
    const r = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
    return { status: r.status, body: await r.text() };
  }, EMAIL, PASSWORD);
  log("login", login.status);
  if (login.status !== 200) throw new Error(`login failed: ${login.body}`);

  const getJson = async (path) => page.evaluate(async (p) => {
    const r = await fetch(p);
    const t = await r.text();
    try { return { status: r.status, json: JSON.parse(t) }; } catch { return { status: r.status, raw: t.slice(0, 500) }; }
  }, path);

  const me = await getJson("/api/workspace/me");
  const slug = me.json?.workspaceSlug;
  log("workspace", slug, "onboardingCompleted", me.json?.onboardingCompleted);

  // Where this capture goes, and whether today is this brand's scan day.
  let OUT = process.env.OUT_DIR;
  let skipReason = null;
  // The scan this capture is for: today's, or in rescue mode the brand's latest.
  let targetDate = new Date().toISOString().slice(0, 10);
  if (BRAND_ROOT) {
    if (!slug) {
      skipReason = "not onboarded yet";
    } else {
      const first = await getJson(`/api/dashboard?workspaceSlug=${encodeURIComponent(slug)}`);
      const today = new Date().toISOString().slice(0, 10);
      const forced = process.env.DAY !== undefined && process.env.DAY !== "";
      let day = forced ? Number(process.env.DAY) : brandDay(first.json, today);
      if (!forced && day !== null && !isScanDay(day) && process.env.RESCUE === "1") {
        const latest = latestScanDay(first.json);
        const start = firstScanDay(first.json);
        if (latest && start) {
          targetDate = latest;
          day = Math.round((Date.parse(`${latest}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000);
          log(`rescue: capturing the latest scan, ${latest} (day ${day})`);
        }
      }
      if (day === null || !Number.isInteger(day) || day < 0) {
        skipReason = "no scan yet";
      } else {
        console.log(`DAY=${day}`);
        console.log(`DATE=${targetDate}`);
        if (!isScanDay(day) && process.env.FORCE !== "1") {
          skipReason = `day ${day} is not a scan day`;
        } else {
          OUT = join(BRAND_ROOT, `day-${String(day).padStart(2, "0")}`);
          process.env.EXPECT_KIND = day === 0 ? "onboarding" : "scheduled";
        }
      }
    }
  } else if (!slug) {
    throw new Error("no workspace slug; onboarding not complete");
  }

  if (skipReason) {
    log(`skip: ${skipReason}`);
    exitCode = SKIP_EXIT;
  } else {
    mkdirSync(join(OUT, "data"), { recursive: true });
    mkdirSync(join(OUT, "screens"), { recursive: true });
    writeFileSync(join(OUT, "data", "me.json"), JSON.stringify(me, null, 2));

    // WAIT_FOR_SCAN=1: wait until a scan exists. REQUIRE_TODAY=1 (dry run): wait until an answer from
    // today (UTC) exists AND no scan is still open, so a late or half-finished scan is never captured
    // as if it were today's. Times out (non-zero exit) rather than saving stale screenshots.
    if (process.env.WAIT_FOR_SCAN === "1" || process.env.REQUIRE_TODAY === "1") {
      const requireToday = process.env.REQUIRE_TODAY === "1";
      const deadline = Date.now() + Number(process.env.WAIT_MINUTES || 15) * 60 * 1000;
      for (;;) {
        const d = await getJson(`/api/dashboard?workspaceSlug=${encodeURIComponent(slug)}`);
        const sc = d.json?.scanCount ?? 0;
        const last = d.json?.lastScanAt ?? null;
        const open = Boolean(d.json?.v3?.activeBatch);
        const today = targetDate;
        // EXPECT_KIND (dry run): the target day's answers must come from that kind of scan ("scheduled", or
        // "onboarding" on Day 0), so a Run Now pressed on a scan day is never taken as proof.
        const kind = process.env.EXPECT_KIND || "";
        const verbatim = Array.isArray(d.json?.v3?.verbatim) ? d.json.v3.verbatim : [];
        const kindToday = !kind || verbatim.some((a) => a?.runKind === kind && String(a?.generatedAt ?? "").slice(0, 10) === today);
        const ready = requireToday
          ? Boolean(last && String(last).slice(0, 10) === today && !open && kindToday)
          : sc > 0 && Boolean(last);
        log("waiting for scan… scanCount", sc, "lastScanAt", last, "open", open, kind ? `${kind} today ${kindToday}` : "");
        if (ready) break;
        if (Date.now() > deadline) throw new Error(requireToday ? `no finished ${process.env.EXPECT_KIND || ""} scan from today`.replace("  ", " ") : "timed out waiting for scan");
        await sleep(20000);
      }
    }

    const endpoints = {
      dashboard: `/api/dashboard?workspaceSlug=${encodeURIComponent(slug)}`,
      mentions: "/api/workspace/mentions",
      sources: "/api/workspace/sources",
      competitors_analysis: "/api/workspace/competitors-analysis",
      competitors: "/api/workspace/competitors",
      opportunities: "/api/workspace/opportunities",
      prompts: "/api/workspace/prompts",
      prompts_portfolio: "/api/workspace/prompts/portfolio",
      tasks: "/api/workspace/tasks",
      insights: "/api/workspace/insights",
      brand_profile: "/api/workspace/brand-profile",
      scan_live: "/api/workspace/scan-live",
    };
    for (const [name, path] of Object.entries(endpoints)) {
      const r = await getJson(path);
      writeFileSync(join(OUT, "data", `${name}.json`), JSON.stringify(r, null, 2));
      log("data", name, r.status);
    }

    const shots = [
      ["01-overview", "/app?section=overview"],
      ["02-visibility", "/app?section=insights&tab=visibility"],
      ["03-competitors", "/app?section=insights&tab=competitors"],
      ["04-mentions", "/app?section=insights&tab=mentions"],
      ["05-sources", "/app?section=insights&tab=sources"],
      ["06-recommendations", "/app?section=actions&tab=recommendations"],
      ["07-prompts", "/app?section=actions&tab=prompts"],
    ];
    for (const [name, path] of shots) {
      await page.goto(`${BASE}${path}`, { waitUntil: "networkidle2", timeout: 60000 });
      // Panels lazy-load after mount; wait until no "Loading …" placeholder remains.
      try {
        await page.waitForFunction(() => !/Loading (dashboard|answers|sources|analysis|opportunities|prompts|tasks)/i.test(document.body.innerText), { timeout: 45000, polling: 500 });
      } catch { log("warn: loading text still present on", name); }
      await sleep(Number(process.env.SETTLE_MS || 2500));
      await page.screenshot({ path: join(OUT, "screens", `${name}.png`), fullPage: true });
      log("shot", name);
    }
    writeFileSync(join(OUT, "capture-meta.json"), JSON.stringify({ capturedAt: new Date().toISOString(), base: BASE, email: EMAIL, slug }, null, 2));
    log("done");
  }
} finally {
  await browser.close();
}
process.exit(exitCode);
