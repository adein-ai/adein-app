"use client";

import { apiFetch } from "@/lib/auth-client";
import type { CitationGapRow } from "@/lib/citation-analysis";
import type { OpportunityRow } from "@/lib/opportunities/store";
import { useCallback, useEffect, useRef, useState } from "react";

/*
 * Read-only data the new shell needs on more than one surface (header CTA, sidebar badge, Overview
 * lists). Same endpoints the existing panels already call; nothing new on the server.
 */

export type Loadable<T> = { status: "loading" } | { status: "error" } | { status: "ok"; data: T };

const OPEN_STATUSES = new Set(["detected", "viewed", "in_progress"]);

export interface Recommendation {
  id: string;
  lastSeenAt: string | null;
  title: string;
  /** "/products/x · Content"; null parts are left out. */
  meta: string;
  impact: "high" | "medium" | "low";
  impactLabel: string;
  affectedUrl: string | null;
  page: string | null;
}

function pathOf(url: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.pathname === "/" ? u.hostname : u.pathname;
  } catch {
    return url;
  }
}

function toRecommendation(row: OpportunityRow): Recommendation {
  const page = pathOf(row.affectedUrl);
  const impact = row.displayPriority === "Critical" ? "high" : row.displayPriority === "Strategic" ? "medium" : "low";
  const impactLabel = impact === "high" ? "High impact" : impact === "medium" ? "Medium impact" : row.displayPriority === "Early signal" ? "Early signal" : "Lower impact";
  const meta = [page, row.category].filter(Boolean).join(" · ");
  return { id: row.id, lastSeenAt: row.lastSeenAt ?? null, title: row.title, meta, impact, impactLabel, affectedUrl: row.affectedUrl, page };
}

/** Open (to do + in progress), unlocked recommendations, highest impact first. */
export function useRecommendations(workspaceKey: string, refreshKey: unknown = null) {
  const [state, setState] = useState<Loadable<Recommendation[]>>({ status: "loading" });
  const seq = useRef(0);
  const load = useCallback(async () => {
    // Only the newest request may write: a slow answer for an older workspace or scan is dropped.
    const mine = ++seq.current;
    setState({ status: "loading" });
    try {
      const res = await apiFetch("/api/workspace/opportunities");
      if (!res.ok) throw new Error("status");
      const json = (await res.json()) as { active?: OpportunityRow[] };
      const rows = (json.active ?? [])
        .filter((r) => OPEN_STATUSES.has(r.status) && !r.locked)
        .sort((a, b) => (b.critical === a.critical ? b.impact - a.impact : b.critical ? 1 : -1))
        .map(toRecommendation);
      if (mine === seq.current) setState({ status: "ok", data: rows });
    } catch {
      if (mine === seq.current) setState({ status: "error" });
    }
  }, []);
  useEffect(() => {
    if (!workspaceKey) return;
    void load();
  }, [workspaceKey, refreshKey, load]);
  return { state, reload: load };
}

/** "Fix 2 pages" / "Review 3 fixes": count first, then the outcome. At most 20 characters. */
export function ctaLabels(recs: Recommendation[]): { rest: string; roll: string; aria: string } {
  const n = recs.length;
  const pages = recs.filter((r) => r.page).length;
  const rest = n === 1 ? "Recommendation" : "Recommendations";
  let roll: string;
  if (pages === n) roll = n === 1 ? "Fix 1 page" : `Fix ${n} pages`;
  else roll = n === 1 ? "Review the fix" : `Review ${n} fixes`;
  const aria = `${n} ${n === 1 ? "recommendation" : "recommendations"}: ${recs
    .slice(0, 3)
    .map((r) => r.title)
    .join("; ")}${n > 3 ? "; and more" : ""}`;
  return { rest, roll, aria };
}

export interface SourcesSummary {
  gaps: CitationGapRow[];
}

/** Domains cited for competitors but not for you (Sources page data, displayed rows only). */
export function useCitationGaps(workspaceKey: string, windowDays: number) {
  const [state, setState] = useState<Loadable<SourcesSummary>>({ status: "loading" });
  useEffect(() => {
    if (!workspaceKey) return;
    const controller = new AbortController();
    setState({ status: "loading" });
    void (async () => {
      try {
        const res = await apiFetch(`/api/workspace/sources?windowDays=${windowDays}`, { signal: controller.signal });
        if (!res.ok) throw new Error("status");
        const json = (await res.json()) as { gap?: CitationGapRow[] };
        const gaps = (Array.isArray(json.gap) ? json.gap : []).filter((g) => g.displayed && g.competitorCitations > 0);
        setState({ status: "ok", data: { gaps } });
      } catch {
        if (!controller.signal.aborted) setState({ status: "error" });
      }
    })();
    return () => controller.abort();
  }, [workspaceKey, windowDays]);
  return state;
}
