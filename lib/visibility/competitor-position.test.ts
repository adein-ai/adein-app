// Competitor average position must come from where the competitor appears in the answer (Day 0
// finding 2026-09-29): list order made the first tracked competitor "position 1" every time.
import assert from "node:assert/strict";
import test from "node:test";
import { buildRankingFromSamples } from "./dashboard-builder.ts";
import { competitorPositionInSample } from "./parser.ts";
import type { VisibilitySampleInput } from "./types.ts";

const sample = (p: Partial<VisibilitySampleInput>): VisibilitySampleInput => ({
  platform: "chatgpt", topic: "General", prompt: "q", brandMentioned: false, position: null,
  indeterminate: false, sampledAt: "2026-09-28T20:30:00.000Z", ...p,
});

test("v3 samples use the text position, legacy samples keep list order", () => {
  const v3 = sample({ competitorNames: ["Typeform", "Qualtrics"], competitorPositions: [{ name: "Qualtrics", position: 1 }, { name: "Typeform", position: 5 }] });
  assert.equal(competitorPositionInSample(v3, "Typeform"), 5);
  assert.equal(competitorPositionInSample(v3, "Qualtrics"), 1);
  assert.equal(competitorPositionInSample(sample({ competitorNames: ["Typeform", "Qualtrics"] }), "Qualtrics"), 2);
  // Named but not locatable in the text: no position, never a fabricated 1.
  assert.equal(competitorPositionInSample(sample({ competitorNames: ["Typeform"], competitorPositions: [] }), "Typeform"), null);
});

test("ranking table: a competitor named last is not shown ahead of the brand named first", () => {
  const rows = buildRankingFromSamples({
    brandName: "Acme",
    competitors: [{ name: "Typeform", count: 1 }],
    samples: [sample({ brandMentioned: true, position: 1, competitorNames: ["Typeform"], competitorPositions: [{ name: "Typeform", position: 4 }] })],
  });
  assert.equal(rows.find((r) => r.isYou)!.position, 1);
  assert.equal(rows.find((r) => r.name === "Typeform")!.position, 4);
});
