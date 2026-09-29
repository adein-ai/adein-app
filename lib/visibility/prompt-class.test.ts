import assert from "node:assert/strict";
import test from "node:test";
import { aggregateVisibility } from "./aggregator.ts";
import { buildRankingFromSamples } from "./dashboard-builder.ts";
import {
  combineByClass,
  countByClass,
  meanOf,
  promptMixChangeError,
  promptMixError,
  promptMixLimits,
  rateOf,
  weightedByClass,
  type PromptClass,
} from "./prompt-class.ts";
import type { VisibilitySampleInput } from "./types.ts";
import { classifyPrompt, promptClassFromFlag } from "./v3/prompt-classifier.ts";

const NOW = new Date("2026-09-29T12:00:00Z");

function sample(promptClass: PromptClass | undefined, brandMentioned: boolean, position: number | null = null): VisibilitySampleInput {
  return {
    platform: "chatgpt",
    topic: "General",
    prompt: `p-${Math.random()}`,
    brandMentioned,
    position: brandMentioned ? position : null,
    indeterminate: false,
    sampledAt: "2026-09-29T08:00:00Z",
    promptClass,
  };
}

// ---- weighting -----------------------------------------------------------------------------------

test("Market Visibility blends Discovery 80%, Comparison 10%, Branded 10%", () => {
  assert.equal(Number(combineByClass({ discovery: 20, comparison: 40, branded: 100 })!.toFixed(10)), 30);
  // Floor: a brand never named on Discovery but always named when asked by name reads 20%.
  assert.equal(Number(combineByClass({ discovery: 0, comparison: 100, branded: 100 })!.toFixed(10)), 20);
});

test("a class with nothing to measure drops out and the other weights scale up", () => {
  // No Comparison prompts: (0.8 x 20 + 0.1 x 100) / 0.9.
  assert.equal(Number(combineByClass({ discovery: 20, comparison: null, branded: 100 })!.toFixed(4)), 28.8889);
  assert.equal(combineByClass({ discovery: 42.5, comparison: null, branded: null }), 42.5, "one class is its own figure, exactly");
  assert.equal(combineByClass({ discovery: null, comparison: null, branded: null }), null);
});

test("weightedByClass returns the blend and its parts; unclassed items read as Discovery", () => {
  const items = [
    { cls: undefined, hit: true },
    { cls: undefined, hit: false },
    { cls: "comparison" as const, hit: false },
    { cls: "branded" as const, hit: true },
  ];
  const result = weightedByClass(items, (i) => i.cls, (group) => rateOf(group, (i) => i.hit));
  assert.deepEqual(result.byClass, { discovery: 50, comparison: 0, branded: 100 });
  assert.equal(Number(result.value!.toFixed(10)), 50);
});

test("meanOf ignores missing and non-positive positions", () => {
  assert.equal(meanOf([1, null, 3, undefined, 0]), 2);
  assert.equal(meanOf([null]), null);
});

test("aggregateVisibility scores the blend and reports each class's mention rate", () => {
  const samples = [
    sample("discovery", true, 2),
    sample("discovery", false),
    sample("discovery", false),
    sample("discovery", false),
    sample("comparison", true, 1),
    sample("comparison", false),
    sample("branded", true, 1),
  ];
  const agg = aggregateVisibility(samples, { windowDays: 7, now: NOW, allowSliceScore: true });
  assert.deepEqual(agg.byClass, { discovery: 25, comparison: 50, branded: 100 });
  assert.equal(agg.score, 35, "0.8 x 25 + 0.1 x 50 + 0.1 x 100");
  assert.equal(agg.eligibleCount, 7, "counts are unchanged, only the percentage is blended");
});

test("legacy samples without a class score exactly as the plain mention rate", () => {
  const samples = [sample(undefined, true, 1), sample(undefined, false), sample(undefined, false)];
  const agg = aggregateVisibility(samples, { windowDays: 7, now: NOW, allowSliceScore: true });
  assert.equal(agg.score, 33.33);
});

// ---- classification ------------------------------------------------------------------------------

test("prompt classes: Discovery, Comparison (head to head), Branded", () => {
  const ctx = { brandName: "Dermalist", aliases: [], competitorNames: ["Minimalist"] };
  assert.equal(classifyPrompt("best serum for oily skin in India", ctx), "discovery");
  assert.equal(classifyPrompt("alternatives to Minimalist for acne", ctx), "discovery", "a competitor without comparison stays Discovery");
  assert.equal(classifyPrompt("Dermalist vs Minimalist for acne", ctx), "comparison");
  assert.equal(classifyPrompt("Minimalist compared to Dermalist", ctx), "comparison");
  assert.equal(classifyPrompt("Minimalist versus Plum", ctx), "comparison", "a tracked competitor head to head");
  assert.equal(classifyPrompt("is Dermalist good for sensitive skin", ctx), "branded");
  assert.equal(classifyPrompt("honest review of Dermalist", ctx), "branded", "a review of the brand is not a comparison");
  assert.equal(classifyPrompt("best cleanser", ctx, true), "branded", "a stored branded flag is kept");
});

test("stored answers read the same class from their branded flag", () => {
  assert.equal(promptClassFromFlag(false, "Dermalist vs Minimalist"), "discovery");
  assert.equal(promptClassFromFlag(null, "anything"), "discovery");
  assert.equal(promptClassFromFlag(true, "Dermalist vs Minimalist"), "comparison");
  assert.equal(promptClassFromFlag(true, "is Dermalist good"), "branded");
});

// ---- limits --------------------------------------------------------------------------------------

test("prompt limits for 25 prompts: at least 13 Discovery, at most 6 Branded, at most 6 Comparison", () => {
  assert.deepEqual(promptMixLimits(25), { minDiscovery: 13, maxComparison: 6, maxBranded: 6 });
  assert.deepEqual(promptMixLimits(20), { minDiscovery: 10, maxComparison: 5, maxBranded: 5 });
  assert.equal(promptMixError({ discovery: 13, comparison: 6, branded: 6 }), null);
  assert.match(promptMixError({ discovery: 12, comparison: 6, branded: 7 })!, /at least 13 of 25 prompts must be Discovery \(you have 12\)/);
  assert.match(promptMixError({ discovery: 12, comparison: 6, branded: 7 })!, /at most 6 of 25 prompts can be Branded \(you have 7\)/);
  assert.match(promptMixError({ discovery: 14, comparison: 7, branded: 4 })!, /at most 6 of 25 prompts can be Comparison \(you have 7\)/);
});

test("an edit is refused only when it moves the prompt set further past a limit", () => {
  const compliant = countByClass([...Array(13).fill("discovery"), ...Array(6).fill("comparison"), ...Array(5).fill("branded")]);
  // Adding a 6th Branded prompt to 24 -> 25 stays within limits.
  assert.equal(promptMixChangeError(compliant, { ...compliant, branded: 6 }), null);
  // Adding a Branded prompt past the limit is refused.
  const full = { discovery: 13, comparison: 6, branded: 6 };
  assert.match(promptMixChangeError(full, { ...full, branded: 7 })!, /Branded/);
  // Deleting a Discovery prompt below 50% is refused.
  const edge = { discovery: 10, comparison: 5, branded: 5 };
  assert.match(promptMixChangeError(edge, { ...edge, discovery: 9 })!, /Discovery/);
  // A set already over a limit still accepts the edits that fix it.
  const over = { discovery: 13, comparison: 7, branded: 5 };
  assert.equal(promptMixChangeError(over, { ...over, discovery: 14 }), null, "adding Discovery is allowed");
  assert.equal(promptMixChangeError(over, { ...over, comparison: 6 }), null, "removing a Comparison is allowed");
  assert.match(promptMixChangeError(over, { ...over, comparison: 8 })!, /Comparison/, "making it worse is not");
});

// ---- first mention -------------------------------------------------------------------------------

test("first mention counts every analysed answer, so one lucky answer cannot read as a perfect score", () => {
  const samples = [
    sample("discovery", true, 1),
    ...Array.from({ length: 9 }, () => sample("discovery", false)),
    sample("branded", true, 1),
    sample("comparison", true, 2),
  ];
  const ranking = buildRankingFromSamples({ brandName: "Acme", samples, competitors: [], windowDays: 7, now: NOW });
  const you = ranking.find((r) => r.isYou)!;
  // Discovery 1 of 10 = 10%, Branded 1 of 1 = 100%, Comparison 0 of 1 = 0%: 0.8 x 10 + 0.1 x 100 + 0.1 x 0.
  assert.equal(you.firstMentionShare, 18);
});
