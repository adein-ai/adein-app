import { test } from "node:test";
import assert from "node:assert/strict";
import { buildDailySeries } from "@/lib/ga4";

const now = new Date("2026-11-25T10:00:00Z");
const row = (date: string, source: string, visits: number) => ({
  dimensionValues: [{ value: date }, { value: source }],
  metricValues: [{ value: String(visits) }],
});

test("61 days, oldest first, ending today", () => {
  const s = buildDailySeries([], now);
  assert.equal(s.length, 61);
  assert.equal(s[0].date, "2026-09-26");
  assert.equal(s[60].date, "2026-11-25");
});

test("sums AI sources per day, zero-fills missing days, ignores non-AI and bad dates", () => {
  const s = buildDailySeries(
    [row("20261124", "chatgpt.com", 5), row("20261124", "perplexity.ai", 2), row("20261124", "google", 99), row("bad", "chatgpt.com", 7)],
    now
  );
  assert.equal(s.find((d) => d.date === "2026-11-24")?.visits, 7);
  assert.equal(s.find((d) => d.date === "2026-11-23")?.visits, 0);
  assert.equal(s.reduce((n, d) => n + d.visits, 0), 7);
});
