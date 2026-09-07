import { createHash } from "node:crypto";

export function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

/** Prompt identity: whitespace-collapsed, lowercase, trimmed. Same text on any engine = same hash. */
export function promptHash(promptText: string): string {
  return sha256(promptText.replace(/\s+/g, " ").trim().toLowerCase()).slice(0, 32);
}

/** Stable JSON (sorted keys) for request hashing. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const obj = value as Record<string, unknown>;
  return `{${Object.keys(obj)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`)
    .join(",")}}`;
}

export function utcDay(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function utcMonthStart(date: Date = new Date()): string {
  return `${date.toISOString().slice(0, 7)}-01T00:00:00.000Z`;
}

/** First day of the next UTC month, YYYY-MM-DD: when monthly quotas reset. */
export function nextUtcMonthStart(date: Date = new Date()): string {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);
}
