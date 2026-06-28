import type { ScanScheduleConfig } from "@/lib/config";
import { getScanScheduleConfig } from "@/lib/config";
import { runWorkspaceScan } from "@/lib/run-workspace-scan";
import { getSupabaseAdmin } from "@/lib/supabase/server";

interface WorkspaceScanCandidate {
  workspaceId: string;
  workspaceSlug: string;
  lastScanAt: string | null;
}

export interface ScheduledScanRunResult {
  workspaceId: string;
  workspaceSlug: string;
  status: "completed" | "skipped" | "failed";
  reason?: string;
  scanId?: string;
}

export interface ScheduledScanBatchResult {
  checkedAt: string;
  schedule: ScanScheduleConfig;
  scanned: number;
  skipped: number;
  failed: number;
  results: ScheduledScanRunResult[];
}

function zonedDateKey(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function zonedHour(date: Date, timeZone: string): number {
  const hour = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "2-digit",
    hour12: false,
  }).format(date);
  return Number.parseInt(hour, 10);
}

export function isScanDue(
  lastScanAt: string | null,
  now: Date,
  schedule: ScanScheduleConfig
): boolean {
  if (!lastScanAt) return true;

  const lastScan = new Date(lastScanAt);
  if (Number.isNaN(lastScan.getTime())) return true;

  if (schedule.mode === "daily" && schedule.dailyHour !== null) {
    const currentHour = zonedHour(now, schedule.timezone);
    if (currentHour !== schedule.dailyHour) return false;

    const todayKey = zonedDateKey(now, schedule.timezone);
    const lastKey = zonedDateKey(lastScan, schedule.timezone);
    return lastKey !== todayKey;
  }

  const intervalMs = schedule.intervalHours * 60 * 60 * 1000;
  return now.getTime() - lastScan.getTime() >= intervalMs;
}

async function listScanCandidates(): Promise<WorkspaceScanCandidate[]> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return [];

  const { data: workspaces, error } = await supabase
    .from("workspaces")
    .select("id, slug, onboarding_states!inner(completed_at)")
    .eq("status", "active")
    .not("onboarding_states.completed_at", "is", null);

  if (error || !workspaces) return [];

  const candidates: WorkspaceScanCandidate[] = [];

  for (const workspace of workspaces) {
    const workspaceId = workspace.id as string;
    const workspaceSlug = String(workspace.slug);

    const { data: latestScan } = await supabase
      .from("scans")
      .select("completed_at, created_at")
      .eq("workspace_id", workspaceId)
      .eq("status", "completed")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    candidates.push({
      workspaceId,
      workspaceSlug,
      lastScanAt: latestScan
        ? String(latestScan.completed_at ?? latestScan.created_at ?? "")
        : null,
    });
  }

  return candidates;
}

export async function runDueScheduledScans(): Promise<ScheduledScanBatchResult> {
  const schedule = getScanScheduleConfig();
  const now = new Date();
  const candidates = await listScanCandidates();
  const results: ScheduledScanRunResult[] = [];

  for (const candidate of candidates) {
    if (!isScanDue(candidate.lastScanAt, now, schedule)) {
      results.push({
        workspaceId: candidate.workspaceId,
        workspaceSlug: candidate.workspaceSlug,
        status: "skipped",
        reason: "not due yet",
      });
      continue;
    }

    try {
      const { scanId } = await runWorkspaceScan({
        workspaceId: candidate.workspaceId,
        source: "scheduled",
      });
      results.push({
        workspaceId: candidate.workspaceId,
        workspaceSlug: candidate.workspaceSlug,
        status: "completed",
        scanId,
      });
    } catch (err) {
      results.push({
        workspaceId: candidate.workspaceId,
        workspaceSlug: candidate.workspaceSlug,
        status: "failed",
        reason: err instanceof Error ? err.message : "Scan failed",
      });
    }
  }

  return {
    checkedAt: now.toISOString(),
    schedule,
    scanned: results.filter((item) => item.status === "completed").length,
    skipped: results.filter((item) => item.status === "skipped").length,
    failed: results.filter((item) => item.status === "failed").length,
    results,
  };
}
