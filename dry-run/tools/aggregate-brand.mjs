// After Day 12: compile one brand's captured days into series.json for the report.
// Usage: node dry-run/tools/aggregate-brand.mjs <brand-folder>   (e.g. dry-run/brands/acme)
// Reads day-NN/data/dashboard.json from every captured day; missing days are listed, never filled in.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
if (!dir || !existsSync(dir)) { console.error("usage: aggregate-brand.mjs <brand-folder>"); process.exit(1); }
const EXPECTED = [0, 2, 4, 6, 8, 10, 12];
const days = readdirSync(dir).filter((d) => /^day-\d{2}$/.test(d)).sort();
const read = (p) => { try { return JSON.parse(readFileSync(p, "utf8")).json ?? null; } catch { return null; } };

const series = [];
for (const d of days) {
  const dash = read(join(dir, d, "data", "dashboard.json"));
  if (!dash) { series.push({ day: Number(d.slice(4)), missing: "dashboard.json" }); continue; }
  series.push({
    day: Number(d.slice(4)),
    lastScanAt: dash.lastScanAt ?? null,
    score: dash.score ?? null,
    scoreDisplay: dash.scoreDisplay ?? null,
    platformScores: dash.platformScores ?? null,
    ranking: dash.ranking ?? null,
    scanCount: dash.scanCount ?? null,
    screens: existsSync(join(dir, d, "screens")) ? readdirSync(join(dir, d, "screens")).filter((f) => f.endsWith(".png")).map((f) => join(d, "screens", f)) : [],
  });
}
const captured = series.filter((s) => !s.missing).map((s) => s.day);
const missingDays = EXPECTED.filter((n) => !captured.includes(n));
writeFileSync(join(dir, "series.json"), JSON.stringify({ brandFolder: dir, capturedDays: captured, missingDays, series }, null, 2));
console.log(`${dir}: ${captured.length} days captured${missingDays.length ? `, missing ${missingDays.join(", ")}` : ""}`);
