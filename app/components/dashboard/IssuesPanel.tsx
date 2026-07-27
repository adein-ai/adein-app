"use client";

import { apiFetch } from "@/lib/auth-client";
import type {
  AuditResult,
  CannibalPair,
  PageAuditResult,
} from "@/lib/geo-audit/types";
import { useEffect, useState } from "react";
import { loadSessionAudit, storedToResult } from "./audit-shared";
import { QuickTaskButton } from "@/app/components/dashboard/QuickTaskButton";

/* Cannibalization verdict — we check both pages so the user doesn't have to.
   Winner = higher audit score; ties broken by cited status. When both pages
   are close AND both cited, no winner is declared (differentiate instead). */
interface PairVerdict {
  kind: "consolidate" | "differentiate" | "none";
  keep: PageAuditResult | null;
  retire: PageAuditResult | null;
  why: string;
}

function pageScore(p: PageAuditResult | undefined): number | null {
  if (!p) return null;
  return p.fullScore ?? p.bulkScore;
}

function judgePair(pair: CannibalPair, pages: PageAuditResult[]): PairVerdict {
  const a = pages.find((p) => p.url === pair.urlA);
  const b = pages.find((p) => p.url === pair.urlB);
  const sa = pageScore(a);
  const sb = pageScore(b);
  if (!a || !b || sa === null || sb === null) {
    return { kind: "none", keep: null, retire: null, why: "" };
  }
  const close = Math.abs(sa - sb) < 5;
  if (close && a.isCited && b.isCited) {
    return {
      kind: "differentiate",
      keep: null,
      retire: null,
      why: "Both pages are strong and both earn citations — retarget one at a different question instead of redirecting.",
    };
  }
  // Winner: score first, cited status breaks near-ties.
  let keep = sa >= sb ? a : b;
  let retire = keep === a ? b : a;
  if (close && keep.isCited !== retire.isCited && retire.isCited) {
    [keep, retire] = [retire, keep];
  }
  const ks = pageScore(keep);
  const rs = pageScore(retire);
  return {
    kind: "consolidate",
    keep,
    retire,
    why: `The stronger page scores ${ks}/100${keep.isCited ? " and is already cited by AI" : ""}; the weaker one (${rs}/100${retire.isCited ? "" : ", not cited yet"}) splits AI's attention. Redirecting it concentrates authority on one clear winner.`,
  };
}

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
                const verdict = judgePair(pair, audit.pages);
                const stake =
                  pair.trigger === "citation"
                    ? `AI cites both pages${pair.prompt ? ` for "${pair.prompt}"` : " for the same question"} — the authority is split`
                    : `${Math.round((pair.similarity ?? 0) * 100)}% similar content — AI can't tell which page is the answer`;
                const cell = (p: PageAuditResult | null, url: string) => (
                  <div className="sh-duel-page">
                    <div className="sh-duel-title">{p?.title || url}</div>
                    <div className="sh-duel-url">{url}</div>
                    {p ? (
                      <div className="sh-duel-facts">
                        <span
                          className={`sh-fact${(pageScore(p) ?? 0) >= 70 ? " is-good" : " is-bad"}`}
                        >
                          score {pageScore(p) ?? "—"}
                        </span>
                        <span
                          className={`sh-fact${p.isCited ? " is-good" : ""}`}
                          title={
                            p.isCited
                              ? "This page has appeared as a source in AI answers to your tracked prompts"
                              : "Not cited in any AI answer to your tracked prompts so far"
                          }
                        >
                          {p.isCited ? "cited by AI" : "not cited yet"}
                        </span>
                      </div>
                    ) : null}
                  </div>
                );
                return (
                  <div key={key} className="dash-gap-group sh-pair">
                    <div className="sh-pair-stake">⚠ {stake}</div>
                    {verdict.kind === "consolidate" && verdict.keep && verdict.retire ? (
                      <>
                        <div className="sh-duel">
                          <div className="sh-duel-side is-keep">
                            <div className="sh-duel-lbl">✓ Keep — the stronger page</div>
                            {cell(verdict.keep, verdict.keep.url)}
                          </div>
                          <div className="sh-duel-arrow" aria-hidden="true">→</div>
                          <div className="sh-duel-side is-retire">
                            <div className="sh-duel-lbl">✗ Redirect this one to it</div>
                            {cell(verdict.retire, verdict.retire.url)}
                          </div>
                        </div>
                        <p className="dash-issue-why">{verdict.why}</p>
                      </>
                    ) : verdict.kind === "differentiate" ? (
                      <>
                        <div className="sh-duel">
                          <div className="sh-duel-side is-even">
                            {cell(
                              audit.pages.find((p) => p.url === pair.urlA) ?? null,
                              pair.urlA
                            )}
                          </div>
                          <div className="sh-duel-arrow" aria-hidden="true">⚖</div>
                          <div className="sh-duel-side is-even">
                            {cell(
                              audit.pages.find((p) => p.url === pair.urlB) ?? null,
                              pair.urlB
                            )}
                          </div>
                        </div>
                        <p className="dash-issue-why">{verdict.why}</p>
                      </>
                    ) : (
                      <>
                        <p className="dash-source-path">{pair.urlA}</p>
                        <p className="dash-source-path">{pair.urlB}</p>
                        <p className="dash-issue-why">
                          Re-run the audit to score both pages and get a
                          keep/redirect verdict.
                        </p>
                      </>
                    )}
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
