"use client";

import { apiFetch } from "@/lib/auth-client";
import type { AuditResult, CannibalPair } from "@/lib/geo-audit/types";
import { useEffect, useState } from "react";
import { loadSessionAudit } from "./audit-shared";
import { QuickTaskButton } from "@/app/components/dashboard/QuickTaskButton";

const PRIORITY_CLASS: Record<string, string> = {
  critical: "sh-sev sh-sev-critical",
  high: "sh-sev sh-sev-high",
  medium: "sh-sev sh-sev-medium",
  low: "sh-sev sh-sev-low",
};

export function IssuesPanel() {
  const [audit, setAudit] = useState<AuditResult | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [dismissing, setDismissing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const cached = loadSessionAudit();
    if (cached) {
      setAudit(cached);
    }
    setLoaded(true);
  }, []);

  async function dismissPair(pair: CannibalPair) {
    const key = `${pair.urlA}|${pair.urlB}`;
    setDismissing(key);
    setError(null);
    try {
      const res = await apiFetch("/api/workspace/audit/dismiss-pair", {
        method: "POST",
        body: JSON.stringify({ urlA: pair.urlA, urlB: pair.urlB }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Could not dismiss");
      setAudit((prev) =>
        prev
          ? {
              ...prev,
              cannibalization: prev.cannibalization.filter(
                (p) => `${p.urlA}|${p.urlB}` !== key
              ),
            }
          : prev
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not dismiss");
    } finally {
      setDismissing(null);
    }
  }

  return (
    <div className="dash-prompts-page">
      <header className="dash-page-header">
        <h1 className="dash-page-title">Issues</h1>
        <p className="dash-page-sub">
          Prioritized fixes from your latest AI Search Health Audit — cited
          pages first.
        </p>
      </header>

      {error ? <p className="dash-prompts-error">{error}</p> : null}

      {loaded && !audit ? (
        <div className="dash-card">
          <p className="dash-page-sub">
            No audit in this session — run one from the Site Health page first.
          </p>
        </div>
      ) : null}

      {audit ? (
        <>
          <div className="dash-card">
            <div className="dash-card-title">
              Fix list ({audit.issues.length})
            </div>
            {audit.issues.length === 0 ? (
              <p className="dash-page-sub">No issues found — great shape.</p>
            ) : (
              audit.issues.slice(0, 50).map((issue, index) => (
                <div key={`${issue.ruleId}-${issue.url}-${index}`} className="dash-gap-group">
                  <div className="dash-gap-head">
                    <span className={PRIORITY_CLASS[issue.priority] ?? "sh-sev sh-sev-low"}>
                      {issue.priority}
                    </span>
                    <strong>{issue.issue}</strong>
                    <QuickTaskButton
                      context={{
                        title: `Fix: ${issue.issue}${issue.url ? ` (${issue.url})` : ""}`,
                        originSection: "site-health",
                        originLabel: "Site Health · audit issue",
                        originSignature: `site-health:${issue.ruleId}:${issue.url}`,
                      }}
                    />
                    {issue.isCited ? (
                      <span className="dash-source-tag">cited page</span>
                    ) : null}
                    <span className="dash-page-sub">
                      {issue.effort} · {issue.estimatedImpact} impact
                    </span>
                  </div>
                  <p className="dash-issue-rec">→ {issue.recommendation}</p>
                  <p className="dash-source-path">{issue.url}</p>
                  <p className="dash-issue-why">{issue.whyThisMatters}</p>
                </div>
              ))
            )}
          </div>

          <div className="dash-card">
            <div className="dash-card-header">
              <div className="dash-card-title">
                Cannibalization ({audit.cannibalization.length})
              </div>
              <div className="dash-card-sub">
                Your own pages competing against each other in AI answers.
              </div>
            </div>
            {audit.cannibalization.length === 0 ? (
              <p className="dash-page-sub">No competing page pairs found.</p>
            ) : (
              audit.cannibalization.map((pair) => {
                const key = `${pair.urlA}|${pair.urlB}`;
                return (
                  <div key={key} className="dash-gap-group">
                    <div className="dash-gap-head">
                      <span className="dash-source-tag">
                        {pair.trigger === "citation"
                          ? `cited together${pair.prompt ? `: "${pair.prompt}"` : ""}`
                          : `${Math.round((pair.similarity ?? 0) * 100)}% similar content`}
                      </span>
                    </div>
                    <p className="dash-source-path">{pair.urlA}</p>
                    <p className="dash-source-path">{pair.urlB}</p>
                    <p className="dash-issue-rec">
                      Options: <strong>Consolidate</strong> (redirect the weaker
                      page) · <strong>Differentiate</strong> (retarget one page)
                      · or dismiss if intentional.
                    </p>
                    <button
                      type="button"
                      className="dash-btn"
                      onClick={() => void dismissPair(pair)}
                      disabled={dismissing === key}
                    >
                      {dismissing === key ? "Dismissing…" : "Dismiss — pages serve different purposes"}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
