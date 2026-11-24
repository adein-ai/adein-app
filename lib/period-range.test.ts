import assert from "node:assert/strict";
import { test } from "node:test";
import { parsePeriodRange, previousPeriodStart } from "./period-range";

const now = new Date("2026-11-22T12:00:00.000Z");
const q = (s: string) => new URLSearchParams(s);
const DAY = 86_400_000;

test("presets end now", () => {
  for (const n of [7, 30, 60, 90]) {
    const r = parsePeriodRange(q(`period=${n}`), now);
    assert.ok(r);
    assert.equal(r.end.getTime(), now.getTime());
    assert.equal(r.end.getTime() - r.start.getTime(), n * DAY);
  }
});

test("unknown preset or nothing means plan window", () => {
  assert.equal(parsePeriodRange(q("period=14"), now), null);
  assert.equal(parsePeriodRange(q(""), now), null);
});

test("custom range is inclusive of the end day and capped at now", () => {
  const r = parsePeriodRange(q("from=2026-11-01&to=2026-11-10"), now);
  assert.ok(r);
  assert.equal(r.start.toISOString(), "2026-11-01T00:00:00.000Z");
  assert.equal(r.end.toISOString(), "2026-11-11T00:00:00.000Z");
  const today = parsePeriodRange(q("from=2026-11-20&to=2026-11-22"), now);
  assert.equal(today?.end.getTime(), now.getTime());
});

test("bad custom ranges fall back to the plan window", () => {
  assert.equal(parsePeriodRange(q("from=2026-11-10&to=2026-11-01"), now), null);
  assert.equal(parsePeriodRange(q("from=2026-02-30&to=2026-03-01"), now), null);
  assert.equal(parsePeriodRange(q("from=2024-01-01&to=2026-11-01"), now), null);
  assert.equal(parsePeriodRange(q("from=2026-12-01&to=2026-12-05"), now), null);
  assert.equal(parsePeriodRange(q("from=junk&to=2026-11-01"), now), null);
});

test("previous period preserves a partial-day custom duration", () => {
  const range = {
    start: new Date("2026-11-20T00:00:00.000Z"),
    end: new Date("2026-11-21T06:00:00.000Z"),
  };
  assert.equal(previousPeriodStart(range).toISOString(), "2026-11-18T18:00:00.000Z");
});
