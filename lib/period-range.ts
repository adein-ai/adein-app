/**
 * The dashboard Period menu: preset lengths ending now, or a custom day range. Pure so the route
 * and the tests share one reading of the query string.
 */

export const PERIOD_PRESETS = [7, 30, 60, 90] as const;
/** The longest custom range we read; older answers are not kept in the window loads. */
export const MAX_CUSTOM_DAYS = 365;

/** Previous comparison period has exactly the same elapsed time as the chosen period. */
export function previousPeriodStart(range: { start: Date; end: Date }): Date {
  return new Date(range.start.getTime() - (range.end.getTime() - range.start.getTime()));
}

const DAY = 86_400_000;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

function parseDay(value: string | null): Date | null {
  if (!value || !ISO_DAY.test(value)) return null;
  const d = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value ? null : d;
}

/** null means "use the plan window". */
export function parsePeriodRange(params: URLSearchParams, now: Date): { start: Date; end: Date } | null {
  const preset = Number(params.get("period"));
  if ((PERIOD_PRESETS as readonly number[]).includes(preset)) {
    return { start: new Date(now.getTime() - preset * DAY), end: now };
  }
  const from = parseDay(params.get("from"));
  const to = parseDay(params.get("to"));
  if (!from || !to) return null;
  // `to` is inclusive: the range runs to the end of that day, never past now.
  const end = new Date(Math.min(to.getTime() + DAY, now.getTime()));
  if (from.getTime() >= end.getTime()) return null;
  if (end.getTime() - from.getTime() > MAX_CUSTOM_DAYS * DAY) return null;
  return { start: from, end };
}
