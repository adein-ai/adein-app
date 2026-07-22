"use client";

import { apiFetch } from "@/lib/auth-client";
import { IndustryRankingCard } from "@/app/components/dashboard/IndustryRankingCard";
import { VisibilityScoreCard } from "@/app/components/dashboard/VisibilityScoreCard";
import type { DashboardPayload } from "@/lib/types";
import { useEffect, useState } from "react";

interface OverviewPanelProps {
  viewData: DashboardPayload | null;
  dateRangeLabel: string;
  greetingBrand: string;
  onOpen: (hub: string, tab: string) => void;
}

interface NotificationItem {
  type: string;
  title: string;
  at: string;
  href: string;
}

export function OverviewPanel({ viewData, dateRangeLabel, greetingBrand, onOpen }: OverviewPanelProps) {
  const [fixes, setFixes] = useState<{ id: string; title: string; impact: number }[]>([]);
  const [recent, setRecent] = useState<NotificationItem[]>([]);

  useEffect(() => {
    void (async () => {
      try {
        const [oppRes, notifRes] = await Promise.all([
          apiFetch("/api/workspace/opportunities"),
          apiFetch("/api/workspace/notifications"),
        ]);
        if (oppRes.ok) {
          const json = await oppRes.json();
          const rows = (json.opportunities ?? json.rows ?? []) as Array<{ id: string; title: string; impact: number }>;
          setFixes(rows.slice(0, 3).map((r) => ({ id: r.id, title: r.title, impact: r.impact })));
        }
        if (notifRes.ok) {
          const json = await notifRes.json();
          setRecent(((json.notifications ?? []) as NotificationItem[]).slice(0, 6));
        }
      } catch {
        // best-effort
      }
    })();
  }, []);

  if (!viewData) {
    return (
      <div className="dash-stub">
        <h1 className="dash-page-title">Welcome{greetingBrand ? `, ${greetingBrand}` : ""}</h1>
        <p className="dash-page-sub">Run your first scan to populate your Overview.</p>
      </div>
    );
  }

  return (
    <div className="dash-prompts-page">
      <header className="dash-page-header">
        <h1 className="dash-page-title">Overview</h1>
        <p className="dash-page-sub">Your AI visibility at a glance for {viewData.brandName}.</p>
      </header>

      <div className="dash-row-2">
        <VisibilityScoreCard
          score={viewData.score}
          scoreDisplay={viewData.scoreDisplay}
          confidence={viewData.confidence}
          delta={viewData.delta}
          deltaDisplay={viewData.deltaDisplay}
          trend={viewData.trend}
          dateRangeLabel={dateRangeLabel}
          scoreVersion={viewData.scoreVersion}
        />
        <IndustryRankingCard rows={viewData.ranking} onViewAll={() => onOpen("insights", "competitors")} />
      </div>

      <div className="dash-row-2">
        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <div className="dash-card-title">Needs attention</div>
              <div className="dash-card-sub">Your highest-impact fixes right now</div>
            </div>
            <button type="button" className="dash-btn" onClick={() => onOpen("actions", "recommendations")}>View all →</button>
          </div>
          {fixes.length === 0 ? (
            <p className="dash-page-sub">No open recommendations — you're on top of things.</p>
          ) : (
            fixes.map((f) => (
              <button key={f.id} type="button" className="dash-overview-fix" onClick={() => onOpen("actions", "recommendations")}>
                <span className="dash-overview-fix-impact">{f.impact}</span>
                <span className="dash-overview-fix-title">{f.title}</span>
              </button>
            ))
          )}
        </div>

        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <div className="dash-card-title">Recent activity</div>
              <div className="dash-card-sub">What changed lately</div>
            </div>
          </div>
          {recent.length === 0 ? (
            <p className="dash-page-sub">Nothing new yet.</p>
          ) : (
            recent.map((n, i) => (
              <div key={i} className="dash-overview-activity">
                <span className="dash-overview-activity-title">{n.title}</span>
                <span className="dash-overview-activity-at">{new Date(n.at).toLocaleDateString()}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
