// Client-safe wording for the free trial scans. Pure: no server imports, so the dashboard can use it.
import type { FreeScanStepState, FreeScanSummary } from "./free-scans";

export interface ScanAllowance {
  text: string;
  /** True when no scan can be started now (the Run Now control is disabled). */
  exhausted: boolean;
}

/** "9 Dec, 04:30" in the viewer's own time zone: the re-check opens at an exact moment (day 0 + 7×24 h),
 *  so a date alone (or a UTC date) can name a day on which a click is still refused. */
function shortDay(iso: string | null): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms);
  const day = d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
  return `${day}, ${time}`;
}

/**
 * The Run Now hint for a workspace without an active plan. `summary` null = the free-scan state could
 * not be read: say nothing about counts (never a made-up number) and leave the server to decide.
 */
export function freeScanAllowance(summary: FreeScanSummary | null): ScanAllowance {
  if (!summary) return { text: "Subscribe to run fresh checks.", exhausted: false };
  if (!summary.eligible) return { text: "Subscribe to run fresh checks.", exhausted: true };
  if (summary.next === "first") return { text: "Your first free scan is ready to run.", exhausted: false };
  if (summary.next === "recheck") return { text: "Your day-7 free scan is ready to run.", exhausted: false };
  if (summary.first.state === "running" || summary.recheck.state === "running") {
    return { text: "Your free scan is running.", exhausted: true };
  }
  const day = shortDay(summary.recheck.availableAt);
  if (summary.recheck.state === "waiting" && day) {
    return { text: `Next free scan opens ${day}.`, exhausted: true };
  }
  return { text: "Both free scans used. Subscribe to run more.", exhausted: true };
}

export function freeScanStepLabel(state: FreeScanStepState, availableAt: string | null = null): string {
  switch (state) {
    case "done":
      return "Done";
    case "running":
      return "Running";
    case "available":
      return "Ready";
    case "exhausted":
      return "Didn't complete";
    case "waiting": {
      const day = shortDay(availableAt);
      return day ? `Opens ${day}` : "After scan 1";
    }
  }
}
