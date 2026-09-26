// Daily dry-run status email: engine lines, problems and the rendered subject. No network.
import assert from "node:assert/strict";
import test from "node:test";
import { brandProblems, renderStatusEmail, sendStatusEmail, summariseEngines, type StatusRun } from "./dry-run-status.ts";

const run = (p: Partial<StatusRun>): StatusRun => ({
  engine: "gemini", kind: "scheduled", status: "completed", collection_method: "browser_collector",
  expected_count: 20, ok_count: 20, fallback_of: null, ...p,
});

test("a failed collector run rescued by its API fallback reads as ok via fallback", () => {
  const lines = summariseEngines([
    run({ status: "failed", ok_count: 0 }),
    run({ status: "completed", collection_method: "api_fallback", fallback_of: "x", ok_count: 20 }),
  ], ["gemini"]);
  assert.deepEqual(lines, [{ engine: "gemini", ok: 20, expected: 20, state: "ok", viaFallback: true }]);
});

test("short, failed and still-running engines are each reported", () => {
  const lines = summariseEngines([
    run({ engine: "chatgpt", ok_count: 17 }),
    run({ engine: "claude", status: "failed", ok_count: 0 }),
    run({ engine: "perplexity", status: "submitted", ok_count: 0 }),
  ], ["chatgpt", "claude", "perplexity"]);
  assert.deepEqual(lines.map((l) => l.state), ["short", "failed", "running"]);
  const problems = brandProblems({ name: "A", day: 2, scanDay: true, engines: lines, spendUsd: 3 });
  assert.deepEqual(problems, ["chatgpt 17/20 answers", "claude failed", "perplexity still running at report time"]);
});

test("a scan day with no runs, no onboarding yet, and spend near the cap are problems", () => {
  assert.deepEqual(brandProblems({ name: "A", day: 4, scanDay: true, engines: [], spendUsd: 16.5 }), [
    "scan day but no scan was created", "spend at 83% of cap",
  ]);
  assert.deepEqual(brandProblems({ name: "B", day: null, scanDay: false, engines: [], spendUsd: 0 }), ["no onboarding scan yet"]);
  assert.deepEqual(brandProblems({ name: "C", day: 3, scanDay: false, engines: [], spendUsd: 20 }), ["spend cap reached ($20.00)"]);
});

test("subject says all good only when nothing needs a look", () => {
  const good = { name: "A", day: 2, scanDay: true, engines: summariseEngines([run({})], ["gemini"]), spendUsd: 2, problems: [] };
  assert.match(renderStatusEmail("2026-09-30", [good]).subject, /all good \(1 of 1 brands scanned today\)/);
  const bad = { ...good, name: "B", problems: ["claude failed"] };
  const email = renderStatusEmail("2026-09-30", [good, bad]);
  assert.match(email.subject, /ATTENTION, 1 brand needs a look/);
  assert.match(email.text, /^NEEDS A LOOK\n- B: claude failed/);
  assert.match(email.text, /Fleet spend: \$4\.00 of \$140/);
});

test("send is skipped without configuration and never throws", async () => {
  const saved = { k: process.env.RESEND_API_KEY, t: process.env.DRY_RUN_STATUS_EMAIL };
  delete process.env.RESEND_API_KEY;
  assert.equal(await sendStatusEmail({ subject: "s", text: "t" }), false);
  process.env.RESEND_API_KEY = "k"; process.env.DRY_RUN_STATUS_EMAIL = "a@b.c";
  assert.equal(await sendStatusEmail({ subject: "s", text: "t" }, (async () => { throw new Error("down"); }) as typeof fetch), false);
  let body = "";
  assert.equal(await sendStatusEmail({ subject: "s", text: "t" }, (async (_u: unknown, init?: RequestInit) => { body = String(init?.body); return new Response("{}", { status: 200 }); }) as typeof fetch), true);
  assert.deepEqual(JSON.parse(body).to, ["a@b.c"]);
  if (saved.k === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = saved.k;
  if (saved.t === undefined) delete process.env.DRY_RUN_STATUS_EMAIL; else process.env.DRY_RUN_STATUS_EMAIL = saved.t;
});

test("loader reads only dry-run brands, today's runs and spend since the cap started", async () => {
  const { makeHarness, seedWorkspace } = await import("./test-support/pipeline-harness.ts");
  const { loadDryRunStatus } = await import("./dry-run-status.ts");
  const h = makeHarness();
  const dry = seedWorkspace(h.db);
  const normal = seedWorkspace(h.db);
  h.db.rows("entitlements").find((r) => r.workspace_id === dry)!.grant_reason = "dry-run 2026-09 a@b.c";
  const bp = h.db.rows("brand_profiles").find((r) => r.workspace_id === dry)!;
  bp.brand_name = "Brand A"; bp.spend_cap_since = "2026-09-28T00:00:00.000Z";
  h.db.rows("visibility_runs").push(
    { id: "o", workspace_id: dry, kind: "onboarding", engine: "gemini", status: "completed", collection_method: "browser_collector", expected_count: 20, ok_count: 20, fallback_of: null, created_at: "2026-09-28T14:00:00.000Z" },
    { id: "s", workspace_id: dry, kind: "scheduled", engine: "gemini", status: "completed", collection_method: "browser_collector", expected_count: 20, ok_count: 19, fallback_of: null, created_at: "2026-09-30T06:01:00.000Z" },
  );
  h.db.rows("llm_spend_events").push(
    { workspace_id: dry, cost_estimate: 1.5, created_at: "2026-09-29T00:00:00.000Z" },
    { workspace_id: dry, cost_estimate: 9, created_at: "2026-09-01T00:00:00.000Z" },
    { workspace_id: normal, cost_estimate: 5, created_at: "2026-09-29T00:00:00.000Z" },
  );
  const { brands } = await loadDryRunStatus(h.deps.supabase!, new Date("2026-09-30T09:00:00.000Z"));
  assert.equal(brands.length, 1);
  assert.equal(brands[0].name, "Brand A");
  assert.equal(brands[0].day, 2);
  assert.equal(brands[0].scanDay, true);
  assert.equal(brands[0].spendUsd, 1.5);
  assert.deepEqual(brands[0].problems, ["chatgpt did not run", "claude did not run", "gemini 19/20 answers", "perplexity did not run"]);
});

test("an expected engine that never started is reported as did not run", () => {
  const lines = summariseEngines([run({ engine: "chatgpt" }), run({ engine: "gemini" }), run({ engine: "perplexity" })]);
  assert.deepEqual(lines.map((l) => [l.engine, l.state]), [["chatgpt", "ok"], ["claude", "missing"], ["gemini", "ok"], ["perplexity", "ok"]]);
  const problems = brandProblems({ name: "A", day: 2, scanDay: true, engines: lines, spendUsd: 1 });
  assert.deepEqual(problems, ["claude did not run"]);
  const email = renderStatusEmail("2026-09-30", [{ name: "A", day: 2, scanDay: true, engines: lines, spendUsd: 1, problems }]);
  assert.match(email.subject, /ATTENTION/);
  assert.match(email.text, /claude: did not run/);
});

test("no runs at all gives no engine lines (the scan-day check reports it instead)", () => {
  assert.deepEqual(summariseEngines([]), []);
});

test("unreadable spend shows as unknown and forces ATTENTION, never $0 or all good", () => {
  const partial = { name: "A", day: 2, scanDay: true, engines: summariseEngines([run({ engine: "chatgpt" }), run({ engine: "claude" }), run({}), run({ engine: "perplexity" })]), spendUsd: null, readErrors: ["spend"] };
  const problems = brandProblems(partial);
  assert.deepEqual(problems, ["could not read spend"]);
  const email = renderStatusEmail("2026-09-30", [{ ...partial, problems }]);
  assert.match(email.subject, /ATTENTION/);
  assert.match(email.text, /spend unknown \(unreadable\)/);
  assert.match(email.text, /Fleet spend: at least \$0\.00/);
});

test("loader turns failed reads into read errors instead of zeros", async () => {
  const { makeHarness, seedWorkspace } = await import("./test-support/pipeline-harness.ts");
  const { loadDryRunStatus } = await import("./dry-run-status.ts");
  const h = makeHarness();
  const dry = seedWorkspace(h.db);
  h.db.rows("entitlements").find((r) => r.workspace_id === dry)!.grant_reason = "dry-run 2026-09 a@b.c";
  const real = h.deps.supabase!;
  const failing = new Set(["llm_spend_events", "visibility_runs"]);
  const db = {
    ...real,
    from(table: string) {
      if (!failing.has(table)) return real.from(table);
      const q: Record<string, unknown> = {};
      const fail = { data: null, error: { code: "57P01" } };
      Object.assign(q, { select: () => q, eq: () => q, in: () => q, gte: () => q, order: () => q, limit: () => q, range: () => q, then: (r: (v: unknown) => unknown) => Promise.resolve(fail).then(r) });
      return q as unknown as ReturnType<typeof real.from>;
    },
  } as typeof real;
  const { brands } = await loadDryRunStatus(db, new Date("2026-09-30T09:00:00.000Z"));
  assert.equal(brands[0].spendUsd, null);
  assert.deepEqual(brands[0].problems, ["could not read scan history", "could not read today's scans", "could not read spend"]);
});

test("spend is summed across pages, a Run Now or off-day scan is flagged", async () => {
  const { makeHarness, seedWorkspace } = await import("./test-support/pipeline-harness.ts");
  const { loadDryRunStatus } = await import("./dry-run-status.ts");
  const h = makeHarness();
  const dry = seedWorkspace(h.db);
  h.db.rows("entitlements").find((r) => r.workspace_id === dry)!.grant_reason = "dry-run 2026-09 a@b.c";
  for (let i = 0; i < 1500; i++) h.db.rows("llm_spend_events").push({ id: `e${String(i).padStart(5, "0")}`, workspace_id: dry, cost_estimate: 0.01, created_at: "2026-09-29T00:00:00.000Z" });
  h.db.rows("visibility_runs").push(
    { id: "o", workspace_id: dry, kind: "onboarding", engine: "gemini", status: "completed", collection_method: "api", expected_count: 20, ok_count: 20, fallback_of: null, created_at: "2026-09-28T14:00:00.000Z" },
    { id: "r", workspace_id: dry, kind: "on_demand", engine: "gemini", status: "completed", collection_method: "api", expected_count: 20, ok_count: 20, fallback_of: null, created_at: "2026-09-29T08:00:00.000Z" },
    { id: "s", workspace_id: dry, kind: "scheduled", engine: "gemini", status: "completed", collection_method: "api", expected_count: 20, ok_count: 20, fallback_of: null, created_at: "2026-09-29T06:01:00.000Z" },
  );
  const { brands } = await loadDryRunStatus(h.deps.supabase!, new Date("2026-09-29T12:00:00.000Z"));
  assert.equal(Number(brands[0].spendUsd!.toFixed(2)), 15);
  assert.equal(brands[0].scanDay, false);
  assert.ok(brands[0].problems.includes("a Run Now scan ran today"));
  assert.ok(brands[0].problems.includes("a scan ran on a non-scan day"));
});

test("brands on different Day 0s are flagged even when each brand looks fine", () => {
  const ok = (name: string, day: number) => ({ name, day, scanDay: false, engines: [], spendUsd: 1, problems: [] });
  const email = renderStatusEmail("2026-09-30", [ok("A", 2), ok("B", 1)]);
  assert.match(email.subject, /ATTENTION, the fleet needs a look/);
  assert.match(email.text, /started on different days/);
  assert.match(renderStatusEmail("2026-09-30", [ok("A", 2), ok("B", 2)]).subject, /all good/);
});
