export const OPENAI_MODEL = process.env.OPENAI_MODEL ?? "gpt-4.1-mini";
export const MAX_PROMPTS_PER_SCAN = 10;
export const MAX_TOKENS_PER_PROMPT = 400;

function parsePositiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

// Default to 1 to reduce burst rate-limit hits on smaller OpenAI tiers
export const OPENAI_CONCURRENCY = parsePositiveInt(
  process.env.OPENAI_CONCURRENCY,
  1
);

export const OPENAI_MAX_RETRIES = parsePositiveInt(
  process.env.OPENAI_MAX_RETRIES,
  3
);

export type ScanScheduleMode = "interval" | "daily";

export interface ScanScheduleConfig {
  mode: ScanScheduleMode;
  intervalHours: number;
  dailyHour: number | null;
  timezone: string;
}

export function getScanScheduleConfig(): ScanScheduleConfig {
  const dailyHourRaw = process.env.SCAN_DAILY_HOUR?.trim();
  const parsedDailyHour =
    dailyHourRaw !== undefined && dailyHourRaw !== ""
      ? Number.parseInt(dailyHourRaw, 10)
      : Number.NaN;
  const dailyHour =
    Number.isFinite(parsedDailyHour) &&
    parsedDailyHour >= 0 &&
    parsedDailyHour <= 23
      ? parsedDailyHour
      : null;

  return {
    mode: dailyHour !== null ? "daily" : "interval",
    intervalHours: parsePositiveInt(process.env.SCAN_INTERVAL_HOURS, 24),
    dailyHour,
    timezone: process.env.SCAN_TIMEZONE?.trim() || "UTC",
  };
}

export function getCronSecret(): string {
  return process.env.CRON_SECRET?.trim() ?? "";
}

export function getOpenAIApiKey(): string {
  const key = process.env.OPENAI_API_KEY?.trim() ?? "";
  if (!key) {
    throw new Error("OpenAI API key is not configured on the server");
  }
  if (!key.startsWith("sk-") && !key.startsWith("sk-proj-")) {
    throw new Error("OpenAI API key format looks invalid");
  }
  return key;
}
