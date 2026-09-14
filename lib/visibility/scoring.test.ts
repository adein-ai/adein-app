import assert from "node:assert/strict";
import test from "node:test";
import { aggregateVisibility, aggregateByPlatform } from "./aggregator.ts";
import { computeMentionRate } from "./scoring.ts";
import { parseBrandMention, isIndeterminateResponse } from "./parser.ts";
import { computeConfidence, formatDeltaDisplay } from "./confidence.ts";
import type { VisibilitySampleInput } from "./types.ts";

const now = new Date().toISOString();

function sample(
  overrides: Partial<VisibilitySampleInput> & Pick<VisibilitySampleInput, "platform">
): VisibilitySampleInput {
  return {
    topic: "Footwear",
    prompt: "best shoes",
    brandMentioned: false,
    position: null,
    indeterminate: false,
    sampledAt: now,
    ...overrides,
  };
}

test("mention rate is mentioned / analysed x 100, and 0 on an empty set", () => {
  assert.equal(computeMentionRate(12, 30), 40);
  assert.equal(computeMentionRate(0, 0), 0);
});

// Founder ruling 2026-09-08, applied everywhere 2026-09-14: the score IS the mention rate.
// Rank and engine coverage must not move it.
test("score equals the mention rate, with no position or coverage blended in", () => {
  const ranked: VisibilitySampleInput[] = [
    sample({ platform: "chatgpt", brandMentioned: true, position: 1 }),
    sample({ platform: "chatgpt", brandMentioned: true, position: 1, prompt: "p2" }),
    sample({ platform: "chatgpt", prompt: "p3" }),
    sample({ platform: "chatgpt", prompt: "p4" }),
    sample({ platform: "chatgpt", prompt: "p5" }),
  ];
  const buried = ranked.map((s) => (s.brandMentioned ? { ...s, position: 9 } : s));
  const opts = { windowDays: 7, trackedPlatforms: ["chatgpt", "claude", "gemini"] };
  const a = aggregateVisibility(ranked, opts);
  const b = aggregateVisibility(buried, opts);
  assert.equal(a.score, 40);
  assert.equal(b.score, 40);
});

test("score keeps two decimals of the mention rate", () => {
  const samples: VisibilitySampleInput[] = [
    sample({ platform: "chatgpt", brandMentioned: true, position: 1 }),
    sample({ platform: "chatgpt", prompt: "p2" }),
    sample({ platform: "chatgpt", prompt: "p3" }),
    sample({ platform: "chatgpt", prompt: "p4" }),
    sample({ platform: "chatgpt", prompt: "p5" }),
    sample({ platform: "chatgpt", prompt: "p6" }),
  ];
  assert.equal(aggregateVisibility(samples, { windowDays: 7 }).score, 16.67);
});

test("mention rate and coverage components", () => {
  const samples: VisibilitySampleInput[] = [
    sample({ platform: "chatgpt", brandMentioned: true, position: 2 }),
    sample({ platform: "claude" }),
    sample({ platform: "chatgpt", brandMentioned: true, position: 1, prompt: "p2" }),
    sample({ platform: "claude", prompt: "p2" }),
    sample({ platform: "perplexity", brandMentioned: true, position: 3, prompt: "p3" }),
  ];

  const result = aggregateVisibility(samples, {
    windowDays: 7,
    trackedPlatforms: ["chatgpt", "claude", "perplexity", "gemini", "copilot"],
    now: new Date(),
  });

  assert.equal(result.components.mentionRate, 60);
  assert.equal(result.score, 60);
  assert.equal(result.confidence, "medium");
});

test("indeterminate responses excluded from denominator", () => {
  const samples: VisibilitySampleInput[] = [
    sample({ platform: "chatgpt", indeterminate: true }),
    sample({ platform: "chatgpt", brandMentioned: true, position: 1, prompt: "p2" }),
    sample({ platform: "chatgpt", brandMentioned: true, position: 1, prompt: "p3" }),
    sample({ platform: "chatgpt", brandMentioned: true, position: 1, prompt: "p4" }),
    sample({ platform: "chatgpt", brandMentioned: true, position: 1, prompt: "p5" }),
    sample({ platform: "chatgpt", brandMentioned: true, position: 1, prompt: "p6" }),
  ];

  const result = aggregateVisibility(samples, { windowDays: 7 });
  assert.equal(result.eligibleCount, 5);
  assert.equal(result.components.mentionRate, 100);
});

test("parser detects indeterminate short response", () => {
  assert.equal(isIndeterminateResponse("I don't know."), true);
  assert.equal(
    isIndeterminateResponse(
      "Brooks and Asics are strong options for marathon training with different cushion profiles."
    ),
    false
  );
});

test("parser ranks by order of mention in essay responses", () => {
  const parsed = parseBrandMention(
    "Nike leads the market for performance runners. Acme is a solid second choice with durable cushioning. Adidas remains a popular third option.",
    ["Acme"],
    [],
    true,
    null,
    ["Nike", "Adidas"]
  );
  assert.equal(parsed.mentioned, true);
  assert.equal(parsed.position, 2);
});

test("parser uses best mention position", () => {
  const parsed = parseBrandMention(
    "Acme is a strong brand for runners. Later in the answer Acme appears again with more detail.",
    ["Acme"],
    [],
    true,
    3
  );
  assert.equal(parsed.mentioned, true);
  assert.equal(parsed.position, 3);
});

// Changed 2026-09-08: the 5-point dead band hid any real movement under five points entirely.
// The measured value is always shown; whether a direction is asserted is decided elsewhere.
test("delta display keeps the measured change, however small", () => {
  assert.deepEqual(formatDeltaDisplay(2.4), { value: 2.4, label: "up" });
  assert.deepEqual(formatDeltaDisplay(-6), { value: -6, label: "down" });
  assert.deepEqual(formatDeltaDisplay(0.004), { value: 0, label: "flat" });
  assert.deepEqual(formatDeltaDisplay(0), { value: 0, label: "flat" });
});

test("platform filter uses same aggregator", () => {
  const samples: VisibilitySampleInput[] = [
    sample({ platform: "chatgpt", brandMentioned: true, position: 1 }),
    sample({ platform: "claude" }),
    sample({ platform: "chatgpt", brandMentioned: true, position: 1, prompt: "p2" }),
    sample({ platform: "claude", prompt: "p2" }),
    sample({ platform: "chatgpt", brandMentioned: true, position: 2, prompt: "p3" }),
    sample({ platform: "chatgpt", brandMentioned: true, position: 1, prompt: "p4" }),
    sample({ platform: "chatgpt", brandMentioned: true, position: 1, prompt: "p5" }),
  ];

  const all = aggregateVisibility(samples, { windowDays: 7 });
  const chatgpt = aggregateByPlatform(samples, "chatgpt", { windowDays: 7 });
  assert.equal(chatgpt.components.mentionRate, 100);
  assert.notEqual(all.score, chatgpt.score);
});

test("confidence early estimate with enough samples", () => {
  const conf = computeConfidence(1, 10);
  assert.equal(conf.tier, "medium");
});
