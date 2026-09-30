import assert from "node:assert/strict";
import test from "node:test";
import { brandDay, firstScanDay, isScanDay, latestScanDay } from "./scan-days.mjs";

const dash = (...starts) => ({ v3: { publishedSeries: starts.map((periodStart) => ({ periodStart })) } });

test("each brand counts from its own first scan", () => {
  assert.equal(brandDay(dash("2026-09-28T20:30:30Z", "2026-09-28T21:27:18Z"), "2026-09-30"), 2);
  assert.equal(brandDay(dash("2026-09-29T03:42:53Z"), "2026-09-30"), 1);
  assert.equal(brandDay(dash("2026-09-29T03:42:53Z"), "2026-10-01"), 2);
});

test("the earliest scan wins, whatever order the series comes in", () => {
  assert.equal(firstScanDay(dash("2026-10-01T06:00:00Z", "2026-09-29T15:48:28Z")), "2026-09-29");
});

test("a brand with no scan has no day", () => {
  assert.equal(brandDay({ v3: { publishedSeries: [] } }, "2026-09-30"), null);
  assert.equal(brandDay({}, "2026-09-30"), null);
  assert.equal(brandDay(null, "2026-09-30"), null);
});

test("scan days are 0, 2, 4 ... 12", () => {
  assert.deepEqual([0, 1, 2, 3, 12, 13].map(isScanDay), [true, false, true, false, true, false]);
});

test("rescue mode finds the newest finished scan", () => {
  const series = { v3: { publishedSeries: [
    { periodStart: "2026-09-28T20:30:30Z", periodEnd: "2026-09-28T20:35:00Z" },
    { periodStart: "2026-09-30T06:00:13Z", periodEnd: "2026-09-30T08:07:19Z" },
  ] } };
  assert.equal(latestScanDay(series), "2026-09-30");
  assert.equal(latestScanDay({}), null);
});
