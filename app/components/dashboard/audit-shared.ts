import type { AuditResult } from "@/lib/geo-audit/types";

// Last in-session audit result. Lets the Issues panel show fresh results even
// when persistence is unavailable (migration not applied yet).
const KEY = "cleraeo.audit.latest";

export function saveSessionAudit(audit: AuditResult): void {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(audit));
  } catch {
    // best-effort
  }
}

export function loadSessionAudit(): AuditResult | null {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as AuditResult) : null;
  } catch {
    return null;
  }
}
