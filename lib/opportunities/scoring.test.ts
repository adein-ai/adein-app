import assert from "node:assert/strict";
import { test } from "node:test";
import type { VisibilitySampleInput } from "@/lib/visibility/types";
import type { OpportunityCandidate } from "./detectors";
import type { Grounding } from "./grounding/validate";
import {
  buildPromptStats,
  buildTopicOpportunities,
  controlFactor,
  intentWeight,
  scoreCandidates,
  topicLabel,
  topicOf,
} from "./scoring";
import { groundingDirectionChanged } from "./store";
import { actionLabelFor } from "./rec-types";

const NOW = new Date("2026-10-08T12:00:00Z");
const ENGINES = ["chatgpt", "claude", "gemini", "perplexity"];

function s(prompt: string, platform: string, mentioned: boolean, topic = "Educational", rivals = ["Qualtrics"]): VisibilitySampleInput {
  return {
    platform,
    topic,
    prompt,
    brandMentioned: mentioned,
    position: mentioned ? 1 : null,
    indeterminate: false,
    sampledAt: "2026-10-08T06:00:00Z",
    competitorNames: mentioned ? [] : rivals,
  };
}

/** A prompt lost on `lost` of the 4 engines and mentioned on the rest. */
function prompt(text: string, lost: number, topic: string): VisibilitySampleInput[] {
  return ENGINES.map((e, i) => s(text, e, i >= lost, topic));
}

function cand(over: Partial<OpportunityCandidate> & { grounding?: Partial<Grounding> }): OpportunityCandidate & { grounding?: Grounding } {
  return {
    recType: "competitor_prompt_mining",
    gapType: "citation",
    dedupKey: Math.random().toString(),
    title: "t",
    recommendation: "",
    whyThisExists: "",
    expectedOutcome: "",
    evidence: [],
    impact: 100,
    impactBreakdown: { affectedQueries: 1, competitorDominance: 1, visibilityGap: 1, finalImpact: 100 },
    confidence: "high",
    confidenceSources: "",
    affectedPrompts: [],
    detectorVersion: "v1",
    ...over,
    grounding: { criticalEligible: true, validation: { passed: true, failures: [] }, ...over.grounding } as Grounding,
  };
}

test("intent weights: topic first, then the prompt's own wording", () => {
  assert.equal(intentWeight("anything", "Buying Intent"), 1);
  assert.equal(intentWeight("anything", "Recommendations"), 0.8);
  assert.equal(intentWeight("anything", "Comparison"), 0.7);
  assert.equal(intentWeight("how do surveys work", "Educational"), 0.5);
  assert.equal(intentWeight("I want to buy a survey tool, what are my options?", "Your questions"), 1);
  assert.equal(intentWeight("What are the best AI survey platforms?", "Your questions"), 0.8);
  assert.equal(intentWeight("Typeform vs Qualtrics", "Your questions"), 0.7);
  assert.equal(intentWeight("What is a matrix question?", "Your questions"), 0.5);
});

test("prompt value = intent × engines lost × gap", () => {
  const stats = buildPromptStats([...prompt("buy now", 4, "Buying Intent"), ...prompt("learn", 2, "Educational")], 7, NOW);
  assert.equal(stats.engineCount, 4);
  assert.equal(stats.totalWeight, 1.5);
  assert.equal(stats.byPrompt.get("buy now")!.value, 1);
  assert.equal(stats.byPrompt.get("learn")!.value, 0.5 * 0.5 * 0.5);
});

test("buying-intent prompts lost everywhere rank first; scores spread instead of all 100", () => {
  const samples = [
    ...prompt("buy a", 4, "Buying Intent"),
    ...prompt("buy b", 4, "Buying Intent"),
    ...prompt("best c", 2, "Recommendations"),
    ...prompt("learn d", 1, "Educational"),
  ];
  const stats = buildPromptStats(samples, 7, NOW);
  const buying = cand({ affectedPrompts: ["buy a", "buy b"], grounding: { mode: "improve" } });
  const recs = cand({ affectedPrompts: ["best c"], grounding: { mode: "improve" } });
  const edu = cand({ affectedPrompts: ["learn d"], grounding: { mode: "create" } });
  const scores = scoreCandidates([edu, recs, buying], stats);
  assert.equal(scores.get(buying)!.impact, 100);
  assert.equal(scores.get(buying)!.priority, "Critical");
  assert.equal(scores.get(recs)!.impact, 10); // 0.8 × 2/4 engines × 0.5 gap = 0.2 of the top card's 2.0
  assert.equal(scores.get(edu)!.priority, "Lower impact");
  assert.ok(new Set([...scores.values()].map((v) => v.impact)).size === 3);
});

test("no cap on Critical: every card at 50% of the top or more is Critical; zero-value cards are Lower impact", () => {
  const samples = ["a", "b", "c", "d", "e"].flatMap((p) => prompt(p, 4, "Buying Intent"));
  const stats = buildPromptStats(samples, 7, NOW);
  const cards = ["a", "b", "c", "d", "e"].map((p) => cand({ affectedPrompts: [p], grounding: { mode: "improve" } }));
  const none = cand({ affectedPrompts: [] });
  const scores = scoreCandidates([...cards, none], stats);
  const labels = cards.map((c) => scores.get(c)!.priority);
  assert.equal(labels.filter((l) => l === "Critical").length, 5);
  assert.equal(scores.get(none)!.priority, "Lower impact");
  assert.equal(scores.get(none)!.impact, 0);
});

test("overlap: prompts already claimed count half on lower cards", () => {
  const stats = buildPromptStats([...prompt("x", 4, "Buying Intent"), ...prompt("y", 4, "Buying Intent")], 7, NOW);
  const big = cand({ affectedPrompts: ["x", "y"], grounding: { mode: "improve" } });
  const dup = cand({ affectedPrompts: ["x"], grounding: { mode: "improve" } });
  const scores = scoreCandidates([dup, big], stats);
  assert.equal(scores.get(big)!.impact, 100);
  assert.equal(scores.get(dup)!.impact, 25); // half of one of two prompts
});

test("control: improve beats create; competitor sites and setup are 0; outreach below on-site", () => {
  const improve = controlFactor(cand({}), { mode: "improve" } as Grounding);
  const create = controlFactor(cand({}), { mode: "create" } as Grounding);
  assert.equal(improve, 1);
  assert.equal(create, 0.85);
  assert.equal(controlFactor(cand({ recType: "content_gap", gapType: "citation" }), { competitorSite: true } as Grounding), 0);
  assert.equal(controlFactor(cand({ recType: "prompt_recommendation" }), undefined), 0);
  assert.equal(controlFactor(cand({ recType: "content_gap", gapType: "citation" }), undefined), 0.5);
  assert.equal(controlFactor(cand({ recType: "citation_win" }), undefined), 0.7);
});

test("topics: tag by most common topic; opportunities list lost prompts; readable labels", () => {
  const stats = buildPromptStats([...prompt("buy a", 4, "Buying Intent"), ...prompt("q1", 0, "Your questions")], 7, NOW);
  assert.equal(topicOf(["buy a"], stats), "Buying Intent");
  const topics = buildTopicOpportunities(stats);
  assert.equal(topics[0].topic, "Buying Intent");
  assert.equal(topics[0].mentionRate, 0);
  assert.equal(topics[0].prompts[0].prompt, "buy a");
  assert.equal(topics[0].prompts[0].engines.length, 4);
  const own = topics.find((t) => t.topic === "Your questions")!;
  assert.equal(own.label, "Questions you added");
  assert.equal(own.prompts.length, 0);
  assert.equal(topicLabel("Reviews"), "Reviews");
});

test("action labels follow where the change happens", () => {
  assert.equal(actionLabelFor("prompt_recommendation", "citation"), "Setup");
  assert.equal(actionLabelFor("citation_win", "citation"), "Listing optimization");
  assert.equal(actionLabelFor("offsite_action", "citation"), "Community participation");
  assert.equal(actionLabelFor("content_gap", "citation"), "Earned media");
  assert.equal(actionLabelFor("competitor_prompt_mining", "citation"), "On-site improvement");
  assert.equal(actionLabelFor("onpage_rewrite", "geo_issue", "needs_customers"), "Customer advocacy");
});

test("a brief is outdated when grounding changes mode or target pages", () => {
  const g = (mode: Grounding["mode"], urls: string[]) => ({ mode, matchedUrls: urls }) as Grounding;
  assert.equal(groundingDirectionChanged({ mode: "create", matchedUrls: [] }, g("improve", ["/a"])), true);
  assert.equal(groundingDirectionChanged({ mode: "improve", matchedUrls: ["/a"] }, g("improve", ["/b"])), true);
  assert.equal(groundingDirectionChanged({ mode: "improve", matchedUrls: ["/a"] }, g("improve", ["/a"])), false);
  assert.equal(
    groundingDirectionChanged(
      { mode: "improve", matchedUrls: ["/a"], changes: ["Change the H1"] },
      { ...g("improve", ["/a"]), changes: ["Change the opening"] }
    ),
    true
  );
  assert.equal(
    groundingDirectionChanged(
      { mode: null, matchedUrls: [], placementUrls: ["https://example.com/old"] },
      { ...g(null, []), placementUrls: ["https://example.com/new"] }
    ),
    true
  );
  assert.equal(
    groundingDirectionChanged(
      { mode: "improve", matchedUrls: ["/a"], changes: ["Change the H1"], earlySignal: "Check the claim" },
      { ...g("improve", ["/a"]), changes: ["Change the H1"], earlySignal: "Check the product" }
    ),
    true
  );
  assert.equal(groundingDirectionChanged(null, g("improve", ["/a"])), true); // written before grounding
  assert.equal(groundingDirectionChanged(null, g(null, [])), false);
  assert.equal(groundingDirectionChanged({ mode: "improve" }, undefined), false);
});

test("early signals are shown, labelled, ranked below equal verified cards and never Critical", () => {
  const stats = buildPromptStats([...prompt("a", 4, "Buying Intent"), ...prompt("b", 4, "Buying Intent")], 7, NOW);
  const verified = cand({ affectedPrompts: ["a"] });
  const signal = cand({ affectedPrompts: ["b"], grounding: { earlySignal: "We could not read this page." } });
  const scores = scoreCandidates([signal, verified], stats);
  assert.equal(scores.get(signal)!.priority, "Early signal");
  assert.notEqual(scores.get(verified)!.priority, "Early signal");
  assert.ok(scores.get(signal)!.impact > 0);
  assert.ok(scores.get(signal)!.impact < scores.get(verified)!.impact);
});

test("a failed check is scored as an early signal even if a future caller forgets the label", () => {
  const stats = buildPromptStats(prompt("buy a", 4, "Buying Intent"), 7, NOW);
  const signal = cand({ affectedPrompts: ["buy a"], grounding: { validation: { passed: false, failures: ["missing_metric"] } } });
  const score = scoreCandidates([signal], stats).get(signal)!;
  assert.equal(score.priority, "Early signal");
  assert.ok(score.impact > 0);
});
