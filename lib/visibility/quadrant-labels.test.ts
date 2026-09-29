import assert from "node:assert/strict";
import test from "node:test";
import { layoutQuadrantLabels, type Box } from "./quadrant-labels.ts";

const bounds: Box = { x: 60, y: 20, w: 632, h: 364 };
const corners: Box[] = [
  { x: 64, y: 22, w: 100, h: 22 },
  { x: 620, y: 22, w: 68, h: 22 },
  { x: 64, y: 360, w: 70, h: 22 },
  { x: 600, y: 360, w: 88, h: 22 },
];

function overlap(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

test("a crowded cluster: no pill overlaps another pill, a point or a corner caption, and all stay inside", () => {
  // Eight brands bunched in the low-visibility, high-strength corner, as on the Dermalist scan.
  const names = ["Dermalist", "Minimalist", "The Derma Co", "Plum", "Mama Earth", "Dot & Key", "Arata", "Re'equil"];
  const labels = names.map((name, i) => ({
    key: name,
    text: name,
    px: 150 + (i % 4) * 14,
    py: 60 + Math.floor(i / 4) * 12,
    priority: name === "Dermalist",
  }));
  const placed = layoutQuadrantLabels(labels, { bounds, obstacles: corners });
  assert.equal(placed.length, names.length);
  for (let i = 0; i < placed.length; i++) {
    const a = placed[i];
    assert.ok(a.x >= bounds.x && a.y >= bounds.y && a.x + a.w <= bounds.x + bounds.w && a.y + a.h <= bounds.y + bounds.h, `${a.key} inside`);
    for (const c of corners) assert.equal(overlap(a, c), false, `${a.key} clear of corner caption`);
    for (let j = 0; j < placed.length; j++) {
      if (i !== j) assert.equal(overlap(a, placed[j]), false, `${a.key} vs ${placed[j].key}`);
      const p = labels[j];
      assert.equal(overlap(a, { x: p.px - 9, y: p.py - 9, w: 18, h: 18 }), false, `${a.key} clear of ${p.key}'s point`);
    }
  }
  assert.ok(placed.some((p) => p.leader), "pills pushed away from their point get a connecting line");
});

test("an isolated point keeps its pill right beside it, with no connecting line", () => {
  const [placed] = layoutQuadrantLabels([{ key: "a", text: "Acme", px: 400, py: 200 }], { bounds });
  assert.equal(placed.leader, false);
  assert.ok(placed.x > 400 && placed.x - 400 < 20, "placed to the right, next to the point");
});

test("the brand is placed first and gets the spot nearest its point", () => {
  const labels = [
    { key: "rival", text: "Rival", px: 300, py: 200 },
    { key: "you", text: "You", px: 300, py: 200, priority: true },
  ];
  const placed = layoutQuadrantLabels(labels, { bounds });
  const you = placed.find((p) => p.key === "you")!;
  assert.equal(you.leader, false);
});
