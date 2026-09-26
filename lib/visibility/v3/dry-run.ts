// Dry-run schedule (founder call 2026-09-27): seven brands, every prompt on every entitled engine,
// on Days 2, 4, 6, 8, 10 and 12 after the brand's onboarding scan (Day 0). Applies only to manual
// grants whose reason starts with "dry-run"; every other workspace keeps its plan's rolling cadence.
import type { PipelineDeps } from "./deps";

export const DRY_RUN_REASON = /^dry-run\b/i;
export const DRY_RUN_PROMPT_CAP = 20;

/** A dry-run brand must have exactly DRY_RUN_PROMPT_CAP scannable prompts, or it does not scan at all:
    a brand on 18 or 23 would not be comparable with the others (review 2026-09-27). */
export class DryRunPromptCountError extends Error {
  constructor(readonly count: number) {
    super(`This dry-run brand has ${count} scannable prompts; it needs exactly ${DRY_RUN_PROMPT_CAP} (at most 6 branded).`);
    this.name = "DryRunPromptCountError";
  }
}
/** The four engines every dry-run brand is granted (Standard + the Claude add-on). */
export const DRY_RUN_ENGINES: readonly string[] = ["chatgpt", "claude", "gemini", "perplexity"];
export const DRY_RUN_SCAN_DAYS: readonly number[] = [2, 4, 6, 8, 10, 12];

type Db = NonNullable<PipelineDeps["supabase"]>;

export function isDryRunReason(reason: unknown): boolean {
  return DRY_RUN_REASON.test(String(reason ?? ""));
}

/** Whole UTC days from `startDay` to `day`, both YYYY-MM-DD. */
export function dayOffset(startDay: string, day: string): number {
  return Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${startDay}T00:00:00Z`)) / 86_400_000);
}

export function isDryRunScanDay(offset: number): boolean {
  return DRY_RUN_SCAN_DAYS.includes(offset);
}

/** Reporting reads treat an unreadable grant as "not dry-run". The scheduler passes strict so a read
    fault skips the brand for this tick instead of scanning a dry-run brand on the normal slice. */
export async function isDryRunWorkspace(supabase: Db, workspaceId: string, options: { strict?: boolean } = {}): Promise<boolean> {
  const { data, error } = await supabase.from("entitlements").select("grant_reason").eq("workspace_id", workspaceId).maybeSingle();
  if (error && options.strict) throw new Error(`entitlement unreadable: ${error.code ?? "unknown"}`);
  return isDryRunReason((data as { grant_reason?: unknown } | null)?.grant_reason);
}

/**
 * Day 0 for a dry-run brand: the UTC day of its first onboarding run. Null means the brand has not
 * had its onboarding scan yet, so nothing is scheduled for it. Throws on a read error so the caller
 * skips the brand for this tick instead of guessing a start day.
 */
export async function dryRunStartDay(supabase: Db, workspaceId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("visibility_runs")
    .select("created_at")
    .eq("workspace_id", workspaceId)
    .eq("kind", "onboarding")
    .order("created_at", { ascending: true })
    .limit(1);
  if (error) throw new Error(`dry-run start day unreadable: ${error.code ?? "unknown"}`);
  const first = (data as Array<{ created_at?: unknown }> | null)?.[0]?.created_at;
  return typeof first === "string" ? first.slice(0, 10) : null;
}
