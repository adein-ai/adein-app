"use client";

import { apiFetch } from "@/lib/auth-client";
import type { AuditResult, CannibalPair } from "@/lib/geo-audit/types";
import { useEffect, useState } from "react";
import { loadSessionAudit, storedToResult } from "./audit-shared";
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
  const [openRule, setOpenRule] = useState<string | null>(null);
  const [showAllPairs, setShowAllPairs] = useState(false);

  useEffect(() => {
    const cached = loadSessionAudit();
    if (cached) {
      setAudit(cached);
      setLoaded(true);
      return;
    }
    // No in-session audit → restore the stored one (issues persisted).
    void (async () => {
      try {
        const res = await apiFetch("/api/workspace/audit");
        const json = await res.json();
        if (res.ok && json.audit) {
          setAudit(storedToResult(json.audit, json.pages ?? []));
        }
      } catch {
        // empty state
      } finally {
        setLoaded(true);
      }
    })();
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
            No audit yet — run one from the Site Health page first.
          </p>
        </div>
      ) : null}

      {loaded && audit?.issuesOmitted ? (
        <div className="dash-card">
          <p className="dash-page-sub">
            This audit predates issue storage — re-run it from Site Health to
            rebuild the fix list.
          </p>
        </div>
      ) : null}

      {audit ? (
        <>
          {(() => {
            const fixes = new Set(audit.issues.map((i) => i.ruleId)).size;
            const criticalFixes = new Set(
              audit.issues
                .filter((i) => i.priority === "critical")
                .map((i) => i.ruleId)
            ).size;
            const cited = audit.issues.filter((i) => i.isCited).length;
            return audit.issues.length > 0 ? (
              <div className="cb-verdict">
                <div className="cb-verdict-main">
                  <span
                    className="cb-verdict-rank"
                    style={{
                      color:
                        criticalFixes > 0 ? "var(--neg)" : "var(--warn)",
                    }}
                  >
                    {fixes}
                  </span>
                  <span className="cb-verdict-copy">
                    fix{fixes === 1 ? "" : "es"} cover all{" "}
                    {audit.issues.length} findings from the latest audit
                    {criticalFixes > 0
                      ? ` — start with the ${criticalFixes} critical`
                      : ""}
                    {cited > 0
                      ? ` · ${cited} finding${cited === 1 ? " sits" : "s sit"} on pages AI already cites, so they cost you directly`
                      : ""}
                  </span>
                </div>
              </div>
            ) : null;
          })()}

          <div className="dash-card">
            <div className="dash-card-title">
              Fix list ({audit.issues.length})
            </div>
            {audit.issues.length === 0 ? (
              <p className="dash-page-sub">No issues found — great shape.</p>
            ) : (
              (() => {
                // One row per rule (Searchable-style): a fix is one job, not
                // one job per page. A rule whose findings span priorities
                // (cited pages escalate) is shown ONCE at its highest priority
                // so group counts always sum to the verdict's fix count.
                const order = ["critical", "high", "medium", "low"] as const;
                const byRule = new Map<string, typeof audit.issues>();
                for (const issue of audit.issues) {
                  const list = byRule.get(issue.ruleId) ?? [];
                  list.push(issue);
                  byRule.set(issue.ruleId, list);
                }
                const prioOf = (issues: typeof audit.issues) =>
                  order.find((p) => issues.some((i) => i.priority === p)) ?? "low";
                return order.map((prio) => {
                const rules = [...byRule.entries()]
                  .filter(([, issues]) => prioOf(issues) === prio)
                  .sort((a, b) => b[1].length - a[1].length);
                if (rules.length === 0) return null;
                const all = rules.flatMap(([, issues]) => issues);
                return (
                  <div key={prio} className="sh-issue-group">
                    <h3 className="sh-issue-group-title">
                      <span className={PRIORITY_CLASS[prio] ?? "sh-sev sh-sev-low"}>
                        {prio}
                      </span>
                      <span>
                        {rules.length} fix{rules.length === 1 ? "" : "es"} ·{" "}
                        {all.length} finding{all.length === 1 ? "" : "s"}
                      </span>
                    </h3>
                    {rules.map(([ruleId, issues]) => {
                      const first = issues[0];
                      const pages = issues.filter((i) => i.url);
                      const cited = issues.filter((i) => i.isCited).length;
                      const ruleKey = `${prio}:${ruleId}`;
                      const open = openRule === ruleKey;
                      const siteWide = pages.length === 0;
                      return (
                        <div
                          key={ruleKey}
                          className={`dash-gap-group sh-prio-${prio}`}
                        >
                          <div className="dash-gap-head">
                            <strong>{first.issue}</strong>
                            <span className="dash-source-tag">
                              {siteWide
                                ? "site-wide"
                                : `${pages.length} page${pages.length === 1 ? "" : "s"}`}
                            </span>
                            {cited > 0 ? (
                              <span
                                className="dash-source-tag"
                                title="Pages AI already cites — fixing these pays off immediately"
                              >
                                {cited} cited
                              </span>
                            ) : null}
                            <span className="dash-page-sub">
                              {first.effort} · {first.estimatedImpact} impact
                            </span>
                            <span className="sh-task-right">
                              <QuickTaskButton
                                context={{
                                  title: `Fix: ${first.issue}${siteWide ? "" : ` (${pages.length} page${pages.length === 1 ? "" : "s"})`}`,
                                  originSection: "site-health",
                                  originLabel: "Site Health · audit fix",
                                  originSignature: `site-health:rule:${ruleId}`,
                                  affectedPrompts: [],
                                }}
                              />
                            </span>
                          </div>
                          <p className="dash-issue-rec">→ {first.recommendation}</p>
                          <p className="dash-issue-why">{first.whyThisMatters}</p>
                          {!siteWide ? (
                            <button
                              type="button"
                              className="sh-rule-toggle"
                              aria-expanded={open}
                              onClick={() => setOpenRule(open ? null : ruleKey)}
                            >
                              {open
                                ? "Hide affected pages"
                                : `Show affected page${pages.length === 1 ? "" : "s"} (${pages.length})`}
                            </button>
                          ) : null}
                          {open && !siteWide ? (
                            <ul className="sh-rule-pages">
                              {pages.map((i, idx) => (
                                <li key={`${i.url}-${idx}`}>
                                  <span className="dash-source-path">{i.url}</span>
                                  {i.isCited ? (
                                    <span className="dash-source-tag">cited</span>
                                  ) : null}
                                  {i.recommendation !== first.recommendation ? (
                                    <span className="dash-page-sub">
                                      → {i.recommendation}
                                    </span>
                                  ) : null}
                                </li>
                              ))}
                            </ul>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                );
                });
              })()
            )}
          </div>

          {/* Zero pairs = zero pixels; the card earns its place only with data. */}
          {audit.cannibalization.length > 0 ? (
          <div className="dash-card">
            <div className="dash-card-header">
              <div className="dash-card-title">
                Cannibalization ({audit.cannibalization.length})
              </div>
              <div className="dash-card-sub">
                Your own pages competing against each other in AI answers —
                consolidate or differentiate so AI picks one clear winner.
              </div>
            </div>
            {(showAllPairs
              ? audit.cannibalization
              : audit.cannibalization.slice(0, 3)
            ).map((pair) => {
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
              })}
            {audit.cannibalization.length > 3 ? (
              <button
                type="button"
                className="sh-rule-toggle"
                aria-expanded={showAllPairs}
                onClick={() => setShowAllPairs((v) => !v)}
              >
                {showAllPairs
                  ? "− Show less"
                  : `+ Show all ${audit.cannibalization.length} pairs`}
              </button>
            ) : null}
          </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
