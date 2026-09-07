import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  brandHitCopy,
  engineLogoId,
  entitledTiles,
  formatCoverage,
  formatMentionRate,
  formatSampleCount,
  formatScore,
  methodChangeMarkers,
  methodChangeTitle,
  missingEnginesCopy,
  onDemandCopy,
  runStatusCopy,
  sampleSentence,
  shortDate,
  tileStatusCopy,
} from "./ui-labels.ts";
import type { V3EngineTile } from "../../types.ts";

function tile(engine: string, status: V3EngineTile["status"], label = engine): V3EngineTile {
  return {
    engine,
    label,
    status,
    method: null,
    methodLabel: "API, IN",
    locationLabel: "IN",
    previewLabel: null,
    score: null,
    mentionRate: null,
    sampleCount: 0,
    expectedCount: 0,
    lastObservedAt: null,
    modelLabel: null,
    note: null,
  };
}

describe("tileStatusCopy", () => {
  it("names every status without inventing data", () => {
    assert.deepEqual(tileStatusCopy("active"), { label: "Active", detail: null, tone: "on", showsData: true });
    assert.equal(tileStatusCopy("pending").detail, "results in a few hours");
    assert.equal(tileStatusCopy("missing").detail, "no observation in this window");
    assert.equal(tileStatusCopy("no_surface", "ai_overview").detail, "no AI Overview shown");
    assert.equal(tileStatusCopy("no_surface", "copilot").detail, "no answer surface shown");
    assert.equal(tileStatusCopy("coming_soon").label, "Coming soon");
    assert.equal(tileStatusCopy("addon").showsData, false);
    assert.equal(tileStatusCopy("coming_soon").showsData, false);
    assert.equal(tileStatusCopy("not_configured").label, "Not configured");
  });
});

describe("formatSampleCount / formatScore / formatMentionRate", () => {
  it("prints n of N and never a bare zero for missing data", () => {
    assert.equal(formatSampleCount(12, 30), "12 of 30 samples");
    assert.equal(formatSampleCount(0, 0), "no samples yet");
    assert.equal(formatSampleCount(1, 0), "1 sample");
    assert.equal(formatScore(null), "not measured yet");
    assert.equal(formatScore(63.4), "63");
    assert.equal(formatMentionRate(null), "not measured yet");
    assert.equal(formatMentionRate(0.25), "25% of answers");
    assert.equal(formatMentionRate(40), "40% of answers");
  });
});

describe("formatCoverage", () => {
  it("rounds the ratio and refuses to print coverage for an empty denominator", () => {
    assert.equal(formatCoverage({ observed: 87, expected: 100, ratio: 0.87, windowDays: 28 }), "coverage 87% of expected observations");
    assert.equal(formatCoverage({ observed: 0, expected: 0, ratio: null, windowDays: 28 }), "coverage not measured yet");
    assert.equal(formatCoverage(null), "coverage not measured yet");
  });
});

describe("sampleSentence", () => {
  it("carries the sample count, engine count and window", () => {
    assert.equal(sampleSentence(412, 3, 28), "based on 412 answers across 3 engines, last 28 days");
    assert.equal(sampleSentence(1, 1, 14), "based on 1 answer across 1 engine, last 14 days");
    assert.equal(sampleSentence(0, 3, 28), "no answers stored yet for the last 28 days");
  });
});

describe("missingEnginesCopy", () => {
  it("lists engines without an observation, null when all reported", () => {
    assert.equal(missingEnginesCopy([tile("chatgpt", "active", "ChatGPT")]), null);
    assert.equal(
      missingEnginesCopy([tile("chatgpt", "missing", "ChatGPT"), tile("gemini", "pending", "Gemini"), tile("claude", "addon", "Claude")]),
      "ChatGPT and Gemini have no observation in this window yet"
    );
    assert.equal(missingEnginesCopy([tile("gemini", "missing", "Gemini")]), "Gemini has no observation in this window yet");
  });
});

describe("onDemandCopy", () => {
  it("prints remaining runs and the reset date", () => {
    assert.deepEqual(onDemandCopy({ used: 2, limit: 4, resetsOn: "2026-10-01" }), {
      text: "2 of 4 runs left this month, resets 1 Oct",
      remaining: 2,
      exhausted: false,
    });
    assert.deepEqual(onDemandCopy({ used: 4, limit: 4, resetsOn: "2026-10-01T00:00:00.000Z" }), {
      text: "No on-demand runs left this month, resets 1 Oct",
      remaining: 0,
      exhausted: true,
    });
    assert.equal(onDemandCopy({ used: 9, limit: 4, resetsOn: "2026-10-01" })?.remaining, 0);
    assert.equal(onDemandCopy(null), null);
    assert.equal(onDemandCopy({ used: 0, limit: 0, resetsOn: "2026-10-01" }), null);
  });
  it("shortDate is UTC and tolerant", () => {
    assert.equal(shortDate("2026-10-01T23:30:00Z"), "1 Oct");
    assert.equal(shortDate("nope"), "");
  });
});

describe("methodChangeTitle / methodChangeMarkers", () => {
  it("uses the human method labels", () => {
    assert.equal(
      methodChangeTitle({ engine: "chatgpt", from: "browser_collector", to: "api_fallback" }),
      "collection method changed: consumer interface to collected via API (ChatGPT)"
    );
  });
  it("places markers as an x fraction and drops out-of-window dates", () => {
    const trend = [
      { date: "2026-09-01", label: "1 Sep", score: 40 },
      { date: "2026-09-03", label: "3 Sep", score: 42 },
      { date: "2026-09-05", label: "5 Sep", score: 44 },
    ];
    const markers = methodChangeMarkers(trend, [
      { date: "2026-09-03", engine: "gemini", from: "browser_collector", to: "api_fallback" },
      { date: "2026-08-20", engine: "gemini", from: "api", to: "browser_collector" },
    ]);
    assert.equal(markers.length, 1);
    assert.ok(Math.abs(markers[0].x - 0.5) < 1e-9);
    assert.equal(markers[0].title, "collection method changed: consumer interface to collected via API (Gemini)");
    assert.deepEqual(methodChangeMarkers(trend.slice(0, 1), [{ date: "2026-09-01", engine: "gemini", from: "api", to: "api" }]), []);
  });
});

describe("runStatusCopy / brandHitCopy / engineLogoId / entitledTiles", () => {
  it("maps run statuses and the three brand-hit states", () => {
    assert.deepEqual(runStatusCopy("running"), { label: "collecting", tone: "wait" });
    assert.deepEqual(runStatusCopy("completed"), { label: "done", tone: "on" });
    assert.equal(runStatusCopy("weird").label, "weird");
    assert.equal(brandHitCopy(true), "brand hit: yes");
    assert.equal(brandHitCopy(false), "brand hit: no");
    assert.equal(brandHitCopy(null), "brand hit: analysing");
  });
  it("maps the Google surfaces to their logo ids", () => {
    assert.equal(engineLogoId("ai_overview"), "google-ai-overviews");
    assert.equal(engineLogoId("ai_mode"), "google-ai-mode");
    assert.equal(engineLogoId("chatgpt"), "chatgpt");
  });
  it("keeps only entitled engines as matrix columns", () => {
    const cols = entitledTiles([tile("chatgpt", "active"), tile("claude", "addon"), tile("copilot", "coming_soon"), tile("gemini", "missing")]);
    assert.deepEqual(cols.map((t) => t.engine), ["chatgpt", "gemini"]);
  });
});
