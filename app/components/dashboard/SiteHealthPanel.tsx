"use client";

import type React from "react";

import { apiFetch } from "@/lib/auth-client";
import type { AuditResult } from "@/lib/geo-audit/types";
import { useEffect, useState } from "react";
import { loadSessionAudit, saveSessionAudit, storedToResult } from "./audit-shared";
import { QuickTaskButton } from "@/app/components/dashboard/QuickTaskButton";

const DIMENSION_LABELS: Record<string, string> = {
  crawlability: "Crawlability",
  schema: "Schema",
  structure: "Structure",
  authority: "Authority",
  freshness: "Freshness",
  entity: "Entity",
};

// Known API error codes → founder-readable copy, keyed on json.error (the
// code), not json.message (the prose). Site Health has no Verify control of
// its own, domain ownership is proven on the Brand page only.
const AUDIT_ERROR_COPY: Record<string, string> = {
  domain_not_verified:
    "Your website domain isn't verified yet. Verification lives on one page only: open Workspace → Brand, add the DNS TXT record or meta tag shown under Domain ownership, press Verify domain there, then come back and run the audit.",
};

function scoreColor(score: number): string {
  if (score >= 70) return "var(--pos)";
  if (score >= 40) return "var(--warn)";
  return "var(--neg)";
}

export function SiteHealthPanel() {
  const [audit, setAudit] = useState<AuditResult | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [showAllPages, setShowAllPages] = useState(false);

  useEffect(() => {
    const cached = loadSessionAudit();
    if (cached) {
      setAudit(cached);
      setLoaded(true);
      return;
    }
    void (async () => {
      try {
        const res = await apiFetch("/api/workspace/audit");
        const json = await res.json();
        if (res.ok && json.audit) {
          // Stored rows → full-fidelity restore (issues + pages persisted).
          setAudit(storedToResult(json.audit, json.pages ?? []));
        }
      } catch {
        // show empty state
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  async function runAudit() {
    setRunning(true);
    setError(null);
    try {
      const res = await apiFetch("/api/workspace/audit/run", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        // Match on the code; codes without their own copy (billing) still have
        // a written message from the API, so fall back to that.
        const code = typeof json.error === "string" ? json.error : "";
        throw new Error(
          AUDIT_ERROR_COPY[code] || json.message || code || "Audit failed"
        );
      }
      setAudit(json.audit as AuditResult);
      saveSessionAudit(json.audit as AuditResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Audit failed");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="dash-prompts-page">
      <header className="dash-page-header">
        <h1 className="dash-page-title">Site Health</h1>
        <p className="dash-page-sub">
          AI Search Health Score, how ready your site is to be read, understood
          and cited by AI assistants. Static HTML analysis.
        </p>
      </header>

      {error ? <p className="dash-prompts-error">{error}</p> : null}

      {!audit && loaded ? (
        <div className="dash-card">
          <div className="dash-stub">
            <h2 className="dash-card-title">No audit yet</h2>
            <p className="dash-page-sub">
              Run your first AI Search Health Audit, about 2 minutes.
            </p>
            <button
              type="button"
              className="dash-btn dash-btn-primary"
              onClick={() => void runAudit()}
              disabled={running}
            >
              {running ? "Auditing…" : "Run Audit"}
            </button>
          </div>
        </div>
      ) : null}

      {audit ? (
        <>
          {audit.warning ? (
            <p className="dash-prompts-error">{audit.warning}</p>
          ) : null}

          {(() => {
            // Restored audits don't persist the issue list, never claim a
            // clean bill of health from missing data.
            const issuesKnown = !audit.issuesOmitted;
            const critical = audit.issues.filter((i) => i.priority === "critical").length;
            const high = audit.issues.filter((i) => i.priority === "high").length;
            const top = audit.issues.find((i) => i.priority === "critical") ?? audit.issues[0];
            const score = audit.healthScore;
            const weakest = Object.entries(audit.dimensionScores).sort(
              ([, a], [, b]) => a - b
            )[0];
            const weakestNote =
              weakest && weakest[1] < 70
                ? ` ${DIMENSION_LABELS[weakest[0]] ?? weakest[0]} is your weakest point (${weakest[1]}/100).`
                : "";
            const verdictSentence =
              score === null
                ? "Audit incomplete, re-run to get a score."
                : score >= 80
                  ? "Your site is in good shape for AI, assistants can read, understand and cite it."
                  : score >= 55
                    ? "AI can read your site, but avoidable issues are costing you citations."
                    : "Your site is hard for AI to read, fixing the basics below is the fastest visibility win available.";
            return (
              <div className="cb-verdict">
                <div className="cb-verdict-main">
                  <span
                    className="cb-verdict-rank"
                    style={{ color: score === null ? "var(--ink-400)" : scoreColor(score) }}
                  >
                    {score ?? "—"}
                  </span>
                  <span className="cb-verdict-copy">
                    {verdictSentence}
                    {weakestNote}
                    {issuesKnown
                      ? ` ${audit.issues.length} open issue${audit.issues.length === 1 ? "" : "s"}${critical > 0 ? `, ${critical} critical` : high > 0 ? `, ${high} high priority` : ""}.`
                      : ""}
                  </span>
                </div>
                {top ? (
                  <span className="src-verdict-note">
                    <i className="ti ti-alert-triangle" aria-hidden="true" />
                    Top fix: {top.issue}
                    <QuickTaskButton
                      context={{
                        title: `Fix: ${top.issue}${top.url ? ` (${top.url})` : ""}`,
                        originSection: "site-health",
                        originLabel: "Site Health · top fix",
                        originSignature: `site-health:${top.ruleId}:${top.url}`,
                      }}
                    />
                  </span>
                ) : issuesKnown ? (
                  <span className="cb-verdict-clear">
                    <i className="ti ti-shield-check" aria-hidden="true" />
                    No open issues
                  </span>
                ) : (
                  <span className="cb-verdict-pending">
                    Re-run the audit to refresh the fix list
                  </span>
                )}
              </div>
            );
          })()}

          <div className="dash-card">
            <div className="dash-card-header">
              <div>
                <div className="dash-card-title">Executive summary</div>
                <div className="dash-card-sub">
                  Audit Confidence: {audit.auditConfidence}%, based on{" "}
                  {audit.crawlStats.pagesScanned} pages,{" "}
                  {audit.entityCheckedCount} entity checks, and{" "}
                  {audit.robotsEvaluated} AI bots ·{" "}
                  {new Date(audit.auditDate).toLocaleString()}
                </div>
              </div>
              <button
                type="button"
                className="dash-btn dash-btn-primary"
                onClick={() => void runAudit()}
                disabled={running}
              >
                {running ? "Auditing…" : "Re-run Audit"}
              </button>
            </div>

            <div className="dash-exec-grid">
              <div className="dash-health-ring">
                <svg viewBox="0 0 110 110" width="110" height="110" aria-hidden="true">
                  <circle cx="55" cy="55" r="48" fill="none" stroke="var(--ink-100)" strokeWidth="8" />
                  <circle
                    cx="55"
                    cy="55"
                    r="48"
                    fill="none"
                    stroke={audit.healthScore === null ? "var(--ink-300)" : scoreColor(audit.healthScore)}
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={`${(301.6 * (audit.healthScore ?? 0)) / 100} 301.6`}
                    transform="rotate(-90 55 55)"
                    style={{
                      filter:
                        audit.healthScore === null
                          ? undefined
                          : `drop-shadow(0 0 6px color-mix(in srgb, ${scoreColor(audit.healthScore)} 45%, transparent))`,
                    }}
                  />
                </svg>
                <div className="dash-health-ring-num">
                  <strong>{audit.healthScore ?? "—"}</strong>
                  <span>/ 100</span>
                </div>
              </div>
              <div className="dash-exec-cols">
                <div>
                  <h3>Strengths</h3>
                  <ul>
                    {audit.executiveSummary.strengths.length > 0 ? (
                      audit.executiveSummary.strengths.map((s) => <li key={s}>✓ {s}</li>)
                    ) : (
                      <li>—</li>
                    )}
                  </ul>
                </div>
                <div>
                  <h3>Needs attention</h3>
                  <ul>
                    {audit.executiveSummary.needsAttention.length > 0 ? (
                      audit.executiveSummary.needsAttention.map((s) => <li key={s}>• {s}</li>)
                    ) : (
                      <li>—</li>
                    )}
                  </ul>
                </div>
                <div>
                  <h3>Open issues</h3>
                  <ul>
                    {audit.issuesOmitted ? (
                      <li>Re-run the audit to see issue counts</li>
                    ) : audit.executiveSummary.criticalCount === 0 &&
                      audit.executiveSummary.highCount === 0 ? (
                      <li style={{ color: "var(--pos)" }}>
                        No critical or high-priority issues
                      </li>
                    ) : (
                      <>
                        {audit.executiveSummary.criticalCount > 0 ? (
                          <li style={{ color: "var(--neg)", fontWeight: 700 }}>
                            Critical: {audit.executiveSummary.criticalCount}
                          </li>
                        ) : null}
                        {audit.executiveSummary.highCount > 0 ? (
                          <li style={{ color: "var(--warn)", fontWeight: 700 }}>
                            High priority: {audit.executiveSummary.highCount}
                          </li>
                        ) : null}
                      </>
                    )}
                  </ul>
                </div>
              </div>
            </div>

            {audit.scoreDrivers.length > 0 ? (
              <p className="dash-page-sub">
                Score impact:{" "}
                {audit.scoreDrivers
                  .map((d) => `${DIMENSION_LABELS[d.dimension]} ${d.deduction}`)
                  .join(" · ")}
              </p>
            ) : null}
          </div>

          <div className="dash-card">
            <div className="dash-card-header">
              <div className="dash-card-title">Dimensions</div>
              <div className="dash-card-sub">
                Weakest first, the badge shows how many points each weakness
                costs your score
              </div>
            </div>
            <div className="dash-dim-bars">
              {Object.entries(audit.dimensionScores)
                .sort(([, a], [, b]) => a - b)
                .map(([dim, score]) => {
                  const driver = audit.scoreDrivers.find((d) => d.dimension === dim);
                  return (
                    <div key={dim} className="dash-dim-row">
                      <span>
                        {DIMENSION_LABELS[dim] ?? dim}
                        {driver ? (
                          <em
                            className="sh-deduction"
                            title={`${DIMENSION_LABELS[dim] ?? dim} deducts ${Math.abs(driver.deduction)} points from your health score`}
                          >
                            −{Math.abs(driver.deduction)} pts
                          </em>
                        ) : null}
                      </span>
                      <div className="dash-dim-track">
                        <div
                          className="dash-dim-fill"
                          style={{ width: `${score}%`, "--bar-c": scoreColor(score) } as React.CSSProperties}
                        />
                      </div>
                      <em>{score}</em>
                    </div>
                  );
                })}
            </div>
            {audit.positives.length > 0 ? (
              <div className="dash-positives">
                <h3>What&apos;s working well</h3>
                <ul>
                  {audit.positives.map((p) => (
                    <li key={p.finding}>
                      <strong>✓ {p.finding}</strong>, {p.detail}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>

          {audit.pages.length > 0 ? (
            <div className="dash-card">
              <div className="dash-card-header">
                <div>
                  <div className="dash-card-title">
                    Pages · {audit.pages.length} audited
                  </div>
                  <div className="dash-card-sub">
                    Weakest first, pages AI already cites are flagged; fix
                    those before anything else
                  </div>
                </div>
              </div>
              <div className="sh-pages">
                {[...audit.pages]
                  .sort((a, b) => {
                    const sa = a.fullScore ?? a.bulkScore;
                    const sb = b.fullScore ?? b.bulkScore;
                    if (sa === null && sb === null) return 0;
                    if (sa === null) return 1;
                    if (sb === null) return -1;
                    return sa - sb;
                  })
                  .slice(0, showAllPages ? audit.pages.length : 5)
                  .map((page) => {
                    const s = page.fullScore ?? page.bulkScore;
                    return (
                      <div key={page.url} className="sh-page-row">
                        <span
                          className="sh-page-score"
                          style={{ color: s === null ? "var(--ink-400)" : scoreColor(s) }}
                          title={
                            s === null
                              ? page.fetchError
                                ? `Could not audit: ${page.fetchError}`
                                : "Not scored"
                              : `Page readiness ${s}/100 (${page.fullScore !== null ? "full audit" : "bulk check"})`
                          }
                        >
                          {s ?? "—"}
                        </span>
                        <span className="sh-page-main">
                          <span className="sh-page-title">
                            {page.title || page.url}
                          </span>
                          {page.title ? (
                            <span className="sh-page-url">{page.url}</span>
                          ) : null}
                        </span>
                        {page.isCited ? (
                          <span className="dash-source-tag" title="AI assistants already cite this page, issues here cost you directly">
                            cited page
                          </span>
                        ) : null}
                        {s !== null && s < 70 ? (
                          <QuickTaskButton
                            context={{
                              title: `Improve AI readiness of ${page.url} (score ${s}/100)`,
                              originSection: "site-health",
                              originLabel: "Site Health · weak page",
                              originSignature: `site-health:page:${page.url}`,
                            }}
                          />
                        ) : null}
                      </div>
                    );
                  })}
              </div>
              {audit.pages.length > 5 ? (
                <button
                  type="button"
                  className="sh-rule-toggle"
                  aria-expanded={showAllPages}
                  onClick={() => setShowAllPages((v) => !v)}
                >
                  {showAllPages
                    ? "− Show less"
                    : `+ Show all ${audit.pages.length} pages`}
                </button>
              ) : null}
            </div>
          ) : audit.issuesOmitted ? (
            <div className="dash-card">
              <div className="dash-card-title">Pages</div>
              <p className="dash-page-sub">
                Per-page results aren&apos;t stored between sessions, re-run
                the audit to see them.
              </p>
            </div>
          ) : null}

          <div className="dash-card">
            <div className="dash-card-header">
              <div>
                <div className="dash-card-title">llms.txt</div>
                <div className="dash-card-sub">
                  {audit.llmsTxt.detected
                    ? "Detected on your site."
                    : "Not detected on your site, generate and upload it to your site root."}
                </div>
              </div>
              <a className="dash-btn dash-btn-primary" href="/api/workspace/audit/llms-txt">
                Download llms.txt
              </a>
            </div>
            <pre className="dash-llms-preview">{audit.llmsTxt.generated.slice(0, 600)}</pre>
          </div>

          <div className="dash-card">
            <div className="dash-card-header">
              <div>
                <div className="dash-card-title">AI crawler access (robots.txt)</div>
                <div className="dash-card-sub">
                  {(() => {
                    const blocked = audit.robotsMatrix.filter((r) => r.status === "blocked");
                    const totalBots = audit.robotsMatrix.length;
                    if (totalBots === 0) return "No robots.txt data from this audit.";
                    if (blocked.length === 0)
                      return `All ${totalBots} AI crawlers can read your site.`;
                    return `${blocked.length} of ${totalBots} AI crawlers are blocked, a blocked crawler can never cite you.`;
                  })()}
                </div>
              </div>
            </div>
            <div className="dash-table-wrap">
              <table className="dash-table">
                <thead>
                  <tr>
                    <th>Bot</th>
                    <th>Type</th>
                    <th>Status</th>
                    <th>Rule</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.robotsMatrix.map((row) => (
                    <tr key={row.bot} className="dash-table-row">
                      <td>{row.bot}</td>
                      <td>
                        <span className="dash-source-tag">{row.type}</span>
                      </td>
                      <td>
                        <span
                          className={
                            row.status === "allowed"
                              ? "dash-check-yes"
                              : row.status === "blocked"
                                ? "dash-check-no"
                                : "dash-check-na"
                          }
                          title={row.reason}
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="dash-source-path" title={`${row.matchedGroup}`}>
                        <span className="sh-rule-cell">
                          <span>{row.matchedRule}</span>
                          {row.status === "blocked" ? (
                            <span className="sh-task-right">
                              <QuickTaskButton
                                context={{
                                  title: `Unblock ${row.bot} in robots.txt so it can read and cite the site`,
                                  originSection: "site-health",
                                  originLabel: `Site Health · ${row.bot} blocked`,
                                  originSignature: `site-health:robots:${row.bot}`,
                                }}
                              />
                            </span>
                          ) : null}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
