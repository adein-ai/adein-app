// Dry-run scan days, per brand (fix 2026-09-29): each brand's Day 0 is its own first scan, the same
// start the scheduler counts from (lib/visibility/v3/dry-run.ts dryRunStartDay). The seven brands
// were onboarded on different dates, so one shared DRYRUN_DAY0 captured the wrong days.
export const SCAN_DAYS = [0, 2, 4, 6, 8, 10, 12];

export function isScanDay(day) {
  return SCAN_DAYS.includes(day);
}

/** UTC date (YYYY-MM-DD) of this brand's first scan, from the dashboard payload; null when it has none. */
export function firstScanDay(dashboard) {
  const series = dashboard?.v3?.publishedSeries;
  if (!Array.isArray(series)) return null;
  const days = series
    .map((point) => String(point?.periodStart ?? "").slice(0, 10))
    .filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day))
    .sort();
  return days[0] ?? null;
}

/** Whole days from this brand's first scan to `today` (both UTC dates); null when it has no scan. */
export function brandDay(dashboard, today) {
  const start = firstScanDay(dashboard);
  if (!start) return null;
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000);
}

/** UTC date of this brand's newest finished scan, from the dashboard payload; null when it has none. */
export function latestScanDay(dashboard) {
  const series = dashboard?.v3?.publishedSeries;
  if (!Array.isArray(series)) return null;
  const days = series
    .map((point) => String(point?.periodEnd ?? point?.periodStart ?? "").slice(0, 10))
    .filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day))
    .sort();
  return days.at(-1) ?? null;
}
