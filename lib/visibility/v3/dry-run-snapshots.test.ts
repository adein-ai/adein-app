import assert from "node:assert/strict";
import test from "node:test";
import { summariseScan, type SnapshotAnswer } from "./dry-run-snapshots.ts";

const answer = (engine: string, method: string, mentioned: boolean, extra: Partial<SnapshotAnswer> = {}): SnapshotAnswer => ({
  engine, method, rawStatus: "ok", costUsd: 0.01, isBranded: false, promptText: "best serum",
  analysis: { status: "ok", mentioned, position: mentioned ? 1 : null, indeterminate: false }, ...extra,
});

test("a scan is summarised the way the dashboard reads it: blended visibility, per engine", () => {
  const answers = [
    answer("claude", "api", true),
    answer("claude", "api", false),
    answer("claude", "api", true, { isBranded: true, promptText: "is Acme good" }),
  ];
  const m = summariseScan(answers);
  // Discovery 1 of 2 = 50%, Branded 1 of 1 = 100%, no Comparison: (0.8 x 50 + 0.1 x 100) / 0.9.
  assert.equal(Number(m.visibility!.toFixed(2)), 55.56);
  assert.equal(m.engines.claude.method, "api");
  assert.equal(m.analysedAnswers, 3);
  assert.equal(m.costUsd, 0.03);
});

test("one method per engine: collector answers win; a fallback-only engine reads from its fallback", () => {
  const answers = [
    answer("chatgpt", "browser_collector", true),
    answer("chatgpt", "api_fallback", false),
    // Gemini's collector run failed without an analysed answer, so the fallback is its reading.
    answer("gemini", "browser_collector", false, { rawStatus: "error", analysis: null }),
    answer("gemini", "api_fallback", true),
  ];
  const m = summariseScan(answers);
  assert.equal(m.engines.chatgpt.method, "browser_collector");
  assert.equal(m.engines.chatgpt.visibility, 100);
  assert.equal(m.engines.gemini.method, "api_fallback");
  assert.equal(m.engines.gemini.errorAnswers, 1);
  assert.deepEqual(m.fallbackEngines, ["gemini"]);
});

test("unanalysed and indeterminate answers are not counted; no_surface counts as not mentioned", () => {
  const m = summariseScan([
    answer("perplexity", "api", true),
    answer("perplexity", "api", true, { analysis: null }),
    answer("perplexity", "api", true, { analysis: { status: "ok", mentioned: true, position: 1, indeterminate: true } }),
    answer("perplexity", "api", false, { rawStatus: "no_surface", analysis: null }),
  ]);
  assert.equal(m.analysedAnswers, 2);
  assert.equal(m.visibility, 50);
});
