"use client";

import type React from "react";
import { apiFetch } from "@/lib/auth-client";
import type {
  AuditIssue,
  AuditResult,
  BotType,
  CannibalPair,
  PageAuditResult,
} from "@/lib/geo-audit/types";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadSessionAudit, saveSessionAudit, storedToResult } from "./audit-shared";

/*
 * Site Health, redesigned per docs/Dashboard Redesign/CHANGES.md ("Section -
 * Site Health"). One page: headline band, score by area, one segmented control
 * (Fixes, Pages, AI access, Duplicates) and right-side drawers. Presentation
 * only: every audit action and API call is the same as the previous Audit and
 * Issues panels (/api/workspace/audit, /audit/run, /audit/llms-txt,
 * /audit/dismiss-pair, /api/workspace/tasks quick_create).
 */

const DIMENSION_LABELS: Record<string, string> = {
  crawlability: "Crawlability",
  schema: "Schema",
  structure: "Structure",
  authority: "Authority",
  freshness: "Freshness",
  entity: "Entity",
};

// Known API error codes to founder-readable copy, keyed on json.error (the
// code), not json.message (the prose). Site Health has no Verify control of
// its own, domain ownership is proven on the Brand page only.
const AUDIT_ERROR_COPY: Record<string, string> = {
  robots_unreachable:
    "Your robots.txt didn't respond (server error or timeout), so we paused reading your site to be safe. Try again shortly.",
  robots_blocked:
    "Your robots.txt blocks ClerAEOBot, so we can't read your site. Allow ClerAEOBot, or remove the block for all bots, then run the audit again.",
  domain_not_verified:
    "Your website domain isn't verified yet. Verification lives on one page only: open Workspace, Brand, add the DNS TXT record or meta tag shown under Domain ownership, press Verify domain there, then come back and run the audit.",
};

const BOT_TYPE_LABEL: Record<BotType, string> = {
  training: "Training",
  search: "Search",
  userQuery: "User question",
};

const STATUS_LABEL: Record<string, string> = {
  allowed: "Allowed",
  partial: "Partial",
  blocked: "Blocked",
};

const PRIORITY_ORDER = ["critical", "high", "medium", "low"] as const;
type PriorityKey = (typeof PRIORITY_ORDER)[number];
const PRIORITY_LABEL: Record<PriorityKey, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
};

const PAGES_PREVIEW = 12;
const FIX_PAGES_PREVIEW = 5;

/* Cannibalization verdict, we check both pages so the user doesn't have to.
   Winner = higher audit score; ties broken by cited status. When both pages
   are close AND both cited, no winner is declared (differentiate instead).
   Unchanged in behaviour from the previous Issues panel. */
interface PairVerdict {
  kind: "consolidate" | "differentiate" | "none";
  keep: PageAuditResult | null;
  retire: PageAuditResult | null;
  why: string;
}

function pageScore(p: PageAuditResult | undefined | null): number | null {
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
      why: "Both pages are strong and both earn citations, retarget one at a different question instead of redirecting.",
    };
  }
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

function pairKey(pair: CannibalPair): string {
  return `${pair.urlA}|${pair.urlB}`;
}

function pairStake(pair: CannibalPair): string {
  return pair.trigger === "citation"
    ? `AI cites both pages${pair.prompt ? ` for "${pair.prompt}"` : " for the same question"}, the authority is split`
    : `${Math.round((pair.similarity ?? 0) * 100)}% similar content, AI can't tell which page is the answer`;
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

/** The audit result carries no domain field; the audited pages do. */
function auditDomain(audit: AuditResult | null): string | null {
  if (!audit) return null;
  const counts = new Map<string, number>();
  for (const p of audit.pages) {
    const h = hostOf(p.url);
    if (h) counts.set(h, (counts.get(h) ?? 0) + 1);
  }
  let best: string | null = null;
  let bestN = 0;
  for (const [h, n] of counts) {
    if (n > bestN) {
      best = h;
      bestN = n;
    }
  }
  return best;
}

function formatAuditDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

interface FixGroup {
  ruleId: string;
  issues: AuditIssue[];
  priority: PriorityKey;
  first: AuditIssue;
  pages: AuditIssue[];
  cited: number;
  siteWide: boolean;
}

/* One row per rule. A rule whose findings span priorities (cited pages
   escalate) is shown ONCE at its highest priority so group counts sum to the
   headline fix count. Sorted by findings count within a priority. */
function buildFixes(issues: AuditIssue[]): FixGroup[] {
  const byRule = new Map<string, AuditIssue[]>();
  for (const issue of issues) {
    const list = byRule.get(issue.ruleId) ?? [];
    list.push(issue);
    byRule.set(issue.ruleId, list);
  }
  const out: FixGroup[] = [];
  for (const [ruleId, list] of byRule) {
    const priority = PRIORITY_ORDER.find((p) => list.some((i) => i.priority === p)) ?? "low";
    const pages = list.filter((i) => i.url);
    out.push({
      ruleId,
      issues: list,
      priority,
      first: list[0],
      pages,
      cited: list.filter((i) => i.isCited).length,
      siteWide: pages.length === 0,
    });
  }
  return out.sort((a, b) => b.issues.length - a.issues.length);
}

/* ── Create task (same quick_create contract and origin signatures as
   QuickTaskButton). The drawer footer is the confirmation surface, so the
   pre-written title is submitted directly. ─────────────────────────────── */
interface TaskSpec {
  title: string;
  originLabel: string;
  originSignature: string;
}

function CreateTask({ spec, small }: { spec: TaskSpec; small?: boolean }) {
  const [state, setState] = useState<"idle" | "saving" | "done" | "exists">("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function create() {
    setState("saving");
    setMessage(null);
    try {
      const res = await apiFetch("/api/workspace/tasks", {
        method: "POST",
        body: JSON.stringify({
          action: "quick_create",
          title: spec.title,
          originSection: "site-health",
          originLabel: spec.originLabel,
          originSignature: spec.originSignature,
          affectedPrompts: [],
          notes: null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Could not create task");
      setState(json.existed ? "exists" : "done");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not create task");
      setState("idle");
    }
  }

  if (state === "done" || state === "exists") {
    return <span className="sh-note">{state === "exists" ? "Already a task" : "Task created"}</span>;
  }
  return (
    <span className="sh-taskwrap">
      {message ? <span className="sh-note sh-note-err">{message}</span> : null}
      <button
        type="button"
        className={small ? "rd-btn" : "sh-fill"}
        disabled={state === "saving"}
        onClick={(e) => {
          e.stopPropagation();
          void create();
        }}
      >
        {state === "saving" ? "Creating..." : "Create task"}
      </button>
    </span>
  );
}

/* ── Drawer shell: right side, 540px, card style, page-ground scrim ────── */
function Drawer({
  title,
  sub,
  onClose,
  footer,
  children,
}: {
  title: string;
  sub?: string;
  onClose: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="sh-dr-wrap">
      <div className="sh-scrim" onClick={onClose} aria-hidden="true" />
      <aside className="sh-dr" role="dialog" aria-modal="true" aria-label={title}>
        <header className="sh-dr-h">
          <div>
            <h2>{title}</h2>
            {sub ? <p>{sub}</p> : null}
          </div>
          <button
            type="button"
            ref={closeRef}
            className="sh-x"
            onClick={onClose}
            aria-label="Close"
          >
            <i className="ti ti-x" aria-hidden="true" />
          </button>
        </header>
        <div className="sh-dr-b">{children}</div>
        {footer ? <footer className="sh-dr-f">{footer}</footer> : null}
      </aside>
    </div>
  );
}

function DrSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="sh-dr-s">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

type DrawerState =
  | { kind: "fix"; id: string }
  | { kind: "page"; id: string }
  | { kind: "pair"; id: string }
  | null;

type TabId = "fixes" | "pages" | "access" | "dupes";

export function SiteHealthPanel({ onOpenBrand }: { onOpenBrand?: () => void }) {
  const [audit, setAudit] = useState<AuditResult | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [tab, setTab] = useState<TabId>("fixes");
  const [drawer, setDrawer] = useState<DrawerState>(null);
  const [workingOpen, setWorkingOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [citedOnly, setCitedOnly] = useState(false);
  const [sortDir, setSortDir] = useState<"weak" | "strong">("weak");
  const [showAllPages, setShowAllPages] = useState(false);
  const [showAllFixPages, setShowAllFixPages] = useState(false);
  const [dismissing, setDismissing] = useState<string | null>(null);
  const [dismissError, setDismissError] = useState<string | null>(null);
  const [lastDomain, setLastDomain] = useState<string | null>(null);

  const load = useCallback(async () => {
    await Promise.resolve();
    setLoadError(false);
    const cached = loadSessionAudit();
    if (cached) {
      setAudit(cached);
      setLoaded(true);
      return;
    }
    try {
      const res = await apiFetch("/api/workspace/audit");
      const json = await res.json();
      if (!res.ok) throw new Error("load failed");
      if (json.audit) {
        // Stored rows: full-fidelity restore (issues + pages persisted).
        setAudit(storedToResult(json.audit, json.pages ?? []));
      }
    } catch {
      setLoadError(true);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const domain = useMemo(() => auditDomain(audit), [audit]);

  async function runAudit() {
    if (domain) setLastDomain(domain);
    setRunning(true);
    setError(null);
    setDrawer(null);
    try {
      const res = await apiFetch("/api/workspace/audit/run", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        // Match on the code; codes without their own copy (billing) still have
        // a written message from the API, so fall back to that.
        const code = typeof json.error === "string" ? json.error : "";
        const err = new Error(AUDIT_ERROR_COPY[code] || json.message || code || "Audit failed");
        (err as Error & { code?: string }).code = code;
        throw err;
      }
      setAudit(json.audit as AuditResult);
      saveSessionAudit(json.audit as AuditResult);
    } catch (err) {
      setError({
        code: (err as Error & { code?: string }).code ?? "",
        message: err instanceof Error ? err.message : "Audit failed",
      });
    } finally {
      setRunning(false);
    }
  }

  async function dismissPair(pair: CannibalPair) {
    const key = pairKey(pair);
    setDismissing(key);
    setDismissError(null);
    try {
      const res = await apiFetch("/api/workspace/audit/dismiss-pair", {
        method: "POST",
        body: JSON.stringify({ urlA: pair.urlA, urlB: pair.urlB }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Could not dismiss");
      setAudit((prev) =>
        prev
          ? { ...prev, cannibalization: prev.cannibalization.filter((p) => pairKey(p) !== key) }
          : prev
      );
      setDrawer(null);
    } catch (err) {
      setDismissError(err instanceof Error ? err.message : "Could not dismiss");
    } finally {
      setDismissing(null);
    }
  }

  const closeDrawer = useCallback(() => {
    setDrawer(null);
    setShowAllFixPages(false);
    setDismissError(null);
  }, []);

  const fixes = useMemo(() => (audit ? buildFixes(audit.issues) : []), [audit]);

  const sortedPages = useMemo(() => {
    if (!audit) return [];
    const q = query.trim().toLowerCase();
    const list = audit.pages.filter((p) => {
      if (citedOnly && !p.isCited) return false;
      if (!q) return true;
      return p.url.toLowerCase().includes(q) || p.title.toLowerCase().includes(q);
    });
    return list.sort((a, b) => {
      const sa = pageScore(a);
      const sb = pageScore(b);
      if (sa === null && sb === null) return 0;
      if (sa === null) return 1;
      if (sb === null) return -1;
      return sortDir === "weak" ? sa - sb : sb - sa;
    });
  }, [audit, query, citedOnly, sortDir]);

  /* ── Header (shared by every state) ─────────────────────────────────── */
  const scopeLine = audit
    ? [domain, audit.auditDate ? `audited ${formatAuditDate(audit.auditDate)}` : null, "static HTML analysis"]
        .filter(Boolean)
        .join(" · ")
    : "Static HTML analysis, content that only appears after JavaScript runs is not seen.";

  const header = (
    <div className="rd-ttl">
      <div>
        <h1>Site Health</h1>
        <p>How readable your site is to AI assistants, and what to fix first.</p>
        <p className="rd-note sh-scope">{scopeLine}</p>
      </div>
      {audit || running ? (
        <button
          type="button"
          className="rd-btn"
          onClick={() => void runAudit()}
          disabled={running}
        >
          {running ? "Auditing..." : "Re-run audit"}
        </button>
      ) : null}
    </div>
  );

  /* ── Loading ────────────────────────────────────────────────────────── */
  if (!loaded) {
    return (
      <div className="rd" aria-busy="true" aria-label="Loading site health">
        <div className="rd-ttl">
          <div>
            <span className="rd-sk" style={{ width: 200, height: 22, marginBottom: 8 }} />
            <span className="rd-sk" style={{ width: 340 }} />
          </div>
        </div>
        <div className="rd-cd sh-band" style={{ marginTop: 32 }}>
          <span className="rd-sk" style={{ width: 160, height: 34 }} />
          <span className="rd-sk" style={{ width: 420, height: 8, marginTop: 16 }} />
          <span className="rd-sk" style={{ width: 520, marginTop: 16 }} />
        </div>
        <section className="rd-s">
          <div className="rd-sh"><h2>Score by area</h2></div>
          <div className="rd-cd sh-rows">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="sh-r">
                <span className="rd-sk" style={{ width: 100 }} />
                <span className="rd-sk" style={{ height: 8 }} />
                <span className="rd-sk" style={{ width: 60, justifySelf: "end" }} />
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  /* ── Section error (the audit could not be loaded) ──────────────────── */
  if (loadError && !audit) {
    return (
      <div className="rd">
        {header}
        <div className="rd-cd rd-err" style={{ marginTop: 32 }}>
          <span>Couldn&apos;t load Site Health</span>
          <button type="button" className="rd-btn" onClick={() => {
              setLoaded(false);
              void load();
            }}>
            Try again
          </button>
        </div>
      </div>
    );
  }

  const unverified = error?.code === "domain_not_verified";

  /* Run errors: domain not verified gets its own card, everything else is one
     plain line under the header. */
  const errorBlock = error ? (
    unverified ? (
      <div className="rd-cd sh-state" style={{ marginTop: 32 }}>
        <h2>Verify your domain first</h2>
        <p>{error.message}</p>
        <div className="sh-state-actions">
          {onOpenBrand ? (
            <button type="button" className="sh-fill" onClick={onOpenBrand}>
              Open Workspace · Brand
            </button>
          ) : null}
          <button type="button" className="rd-btn" onClick={() => void runAudit()} disabled={running}>
            Run audit
          </button>
        </div>
      </div>
    ) : (
      <p className="sh-line" role="alert">{error.message}</p>
    )
  ) : null;

  /* ── Audit running ──────────────────────────────────────────────────── */
  if (running) {
    const name = domain ?? lastDomain;
    return (
      <div className="rd" aria-busy="true">
        {header}
        <div className="rd-cd sh-state" style={{ marginTop: 32 }}>
          <h2>{name ? `Auditing ${name}, about 2 minutes` : "Auditing your site, about 2 minutes"}</h2>
          <div className="sh-run" aria-hidden="true"><i /></div>
          <p>You can leave this page.</p>
        </div>
      </div>
    );
  }

  /* ── No audit yet ───────────────────────────────────────────────────── */
  if (!audit) {
    return (
      <div className="rd">
        {header}
        {unverified ? (
          errorBlock
        ) : (
          <>
            {errorBlock}
            <div className="rd-cd sh-state" style={{ marginTop: 32 }}>
              <h2>No audit yet</h2>
              <p>
                The audit reads your site the way an AI assistant does and checks crawler access,
                structured data, structure, authority, freshness and how clearly your brand is
                identified. It reads static HTML only, so content that appears after JavaScript
                runs is not seen.
              </p>
              <div className="sh-state-actions">
                <button type="button" className="sh-fill" onClick={() => void runAudit()}>
                  Run audit
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    );
  }

  /* ── Audit present ──────────────────────────────────────────────────── */
  const issuesKnown = !audit.issuesOmitted;
  const score = audit.healthScore;
  const criticalFixes = fixes.filter((f) => f.priority === "critical").length;
  const matrix = audit.robotsMatrix;
  const blockedCount = matrix.filter((r) => r.status === "blocked").length;
  const areas = Object.entries(audit.dimensionScores)
    .filter((e): e is [string, number] => typeof e[1] === "number")
    .sort(([, a], [, b]) => a - b);
  const dupes = audit.cannibalization;
  const activeTab: TabId = tab === "dupes" && dupes.length === 0 ? "fixes" : tab;

  const tabs: Array<{ id: TabId; label: string; count: string | number }> = [
    { id: "fixes", label: "Fixes", count: issuesKnown ? fixes.length : "" },
    { id: "pages", label: "Pages", count: audit.pages.length },
    { id: "access", label: "AI access", count: matrix.length },
  ];
  if (dupes.length > 0) tabs.push({ id: "dupes", label: "Duplicates", count: dupes.length });

  const pageByUrl = (url: string) => audit.pages.find((p) => p.url === url) ?? null;

  /* Drawer content */
  let drawerNode: React.ReactNode = null;
  if (drawer?.kind === "fix") {
    const fix = fixes.find((f) => f.ruleId === drawer.id);
    if (fix) {
      const f = fix.first;
      const shownPages = showAllFixPages ? fix.pages : fix.pages.slice(0, FIX_PAGES_PREVIEW);
      drawerNode = (
        <Drawer
          title={f.issue}
          sub={[
            PRIORITY_LABEL[fix.priority],
            DIMENSION_LABELS[f.dimension] ?? f.dimension,
            fix.siteWide ? "site-wide" : plural(fix.pages.length, "page", "pages"),
            fix.cited > 0 ? `${fix.cited} cited by AI` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
          onClose={closeDrawer}
          footer={
            <CreateTask
              spec={{
                title: `Fix: ${f.issue}${fix.siteWide ? "" : ` (${plural(fix.pages.length, "page", "pages")})`}`,
                originLabel: "Site Health · audit fix",
                originSignature: `site-health:rule:${fix.ruleId}`,
              }}
            />
          }
        >
          <DrSection title="What to do"><p>{f.recommendation}</p></DrSection>
          <DrSection title="Why it matters"><p>{f.whyThisMatters}</p></DrSection>
          <DrSection title="What we found"><p>{f.evidence}</p></DrSection>
          {!fix.siteWide ? (
            <DrSection title="Affected pages">
              <ul className="sh-list">
                {shownPages.map((i, idx) => (
                  <li key={`${i.url}-${idx}`}>
                    <span className="sh-list-main">
                      <span className="sh-url">{i.url}</span>
                      {i.recommendation !== f.recommendation ? (
                        <span className="sh-sub">{i.recommendation}</span>
                      ) : null}
                    </span>
                    {i.isCited ? <span className="sh-sub">Cited by AI</span> : null}
                  </li>
                ))}
              </ul>
              {fix.pages.length > FIX_PAGES_PREVIEW ? (
                <button
                  type="button"
                  className="rd-link"
                  aria-expanded={showAllFixPages}
                  onClick={() => setShowAllFixPages((v) => !v)}
                >
                  {showAllFixPages ? "Show fewer pages" : `Show all ${fix.pages.length} pages`}
                </button>
              ) : null}
            </DrSection>
          ) : null}
          <DrSection title="Details">
            <dl className="sh-dl">
              <dt>Area</dt><dd>{DIMENSION_LABELS[f.dimension] ?? f.dimension}</dd>
              <dt>Effort</dt><dd>{f.effort}</dd>
              <dt>Estimated impact</dt><dd>{f.estimatedImpact}</dd>
            </dl>
          </DrSection>
        </Drawer>
      );
    }
  } else if (drawer?.kind === "page") {
    const page = pageByUrl(drawer.id);
    if (page) {
      const s = pageScore(page);
      const dims = Object.entries(page.dimensions).filter(
        (e): e is [string, NonNullable<(typeof e)[1]>] => Boolean(e[1])
      );
      const pageIssues = audit.issues.filter((i) => i.url === page.url);
      drawerNode = (
        <Drawer
          title={page.title || page.url}
          sub={[page.title ? page.url : null, page.isCited ? "Cited by AI" : null]
            .filter(Boolean)
            .join(" · ")}
          onClose={closeDrawer}
          footer={
            <CreateTask
              spec={{
                title:
                  s === null
                    ? `Improve AI readiness of ${page.url}`
                    : `Improve AI readiness of ${page.url} (score ${s}/100)`,
                originLabel: "Site Health · weak page",
                originSignature: `site-health:page:${page.url}`,
              }}
            />
          }
        >
          <DrSection title="Page score">
            {s === null ? (
              <p>
                Not scored{page.fetchError ? `. Could not audit: ${page.fetchError}` : ""}
              </p>
            ) : (
              <>
                <div className="sh-big">{s}<span> / 100</span></div>
                <div className="sh-bar"><i style={{ width: `${s}%` }} /></div>
                <p className="sh-sub" style={{ marginTop: 8 }}>
                  {page.fullScore !== null ? "Full audit" : "Bulk check"}
                </p>
              </>
            )}
            {page.isCited ? (
              <p style={{ marginTop: 8 }}>
                AI assistants already cite this page, so issues here cost you directly
              </p>
            ) : null}
          </DrSection>
          {dims.length > 0 ? (
            <DrSection title="Score by area">
              <ul className="sh-list">
                {dims
                  .sort(([, a], [, b]) => a.score - b.score)
                  .map(([dim, r]) => (
                    <li key={dim}>
                      <span className="sh-list-main">{DIMENSION_LABELS[dim] ?? dim}</span>
                      <span className="sh-num">{r.score}</span>
                    </li>
                  ))}
              </ul>
            </DrSection>
          ) : null}
          {pageIssues.length > 0 ? (
            <DrSection title="Issues on this page">
              <ul className="sh-list">
                {pageIssues.map((i, idx) => (
                  <li key={`${i.ruleId}-${idx}`}>
                    <span className="sh-list-main">
                      <span>{i.issue}</span>
                      <span className="sh-sub">{i.recommendation}</span>
                    </span>
                    <span className="sh-sub">{PRIORITY_LABEL[i.priority]}</span>
                  </li>
                ))}
              </ul>
            </DrSection>
          ) : null}
          {page.entity ? (
            <DrSection title="Entity check">
              <p>{page.entity.finding}</p>
              {page.entity.fix ? <p className="sh-sub" style={{ marginTop: 4 }}>{page.entity.fix}</p> : null}
            </DrSection>
          ) : null}
          {page.fetchError ? (
            <DrSection title="Fetch error"><p>{page.fetchError}</p></DrSection>
          ) : null}
        </Drawer>
      );
    }
  } else if (drawer?.kind === "pair") {
    const pair = dupes.find((p) => pairKey(p) === drawer.id);
    if (pair) {
      const verdict = judgePair(pair, audit.pages);
      const key = pairKey(pair);
      const col = (url: string, role?: string) => {
        const p = pageByUrl(url);
        const s = pageScore(p);
        return (
          <div className="sh-pcol">
            {role ? <span className="sh-sub">{role}</span> : null}
            <span className="sh-ptitle">{p?.title || url}</span>
            <span className="sh-url">{url}</span>
            <span className="sh-sub">
              {s === null ? "Not scored" : `Score ${s}`}
              {p ? ` · ${p.isCited ? "Cited by AI" : "Not cited"}` : ""}
            </span>
          </div>
        );
      };
      drawerNode = (
        <Drawer
          title="Two pages compete for the same question"
          sub={pairStake(pair)}
          onClose={closeDrawer}
          footer={
            <>
              <CreateTask
                spec={{
                  title: `Resolve duplicate pages: ${pair.urlA} and ${pair.urlB}`,
                  originLabel: "Site Health · duplicate pages",
                  originSignature: `site-health:pair:${key}`,
                }}
              />
              <button
                type="button"
                className="rd-btn"
                onClick={() => void dismissPair(pair)}
                disabled={dismissing === key}
              >
                {dismissing === key ? "Dismissing..." : "Dismiss"}
              </button>
              {dismissError ? <span className="sh-note sh-note-err">{dismissError}</span> : null}
            </>
          }
        >
          <DrSection title="The two pages">
            <div className="sh-pair">
              {verdict.kind === "consolidate" && verdict.keep && verdict.retire ? (
                <>
                  {col(verdict.keep.url, "Stronger page")}
                  {col(verdict.retire.url, "Weaker page")}
                </>
              ) : (
                <>
                  {col(pair.urlA)}
                  {col(pair.urlB)}
                </>
              )}
            </div>
          </DrSection>
          <DrSection
            title={
              verdict.kind === "consolidate"
                ? "Keep the stronger page"
                : verdict.kind === "differentiate"
                  ? "Give each its own question"
                  : "Verdict"
            }
          >
            <p>
              {verdict.kind === "none"
                ? "Re-run the audit to score both pages and get a keep or redirect verdict."
                : verdict.why}
            </p>
          </DrSection>
          <DrSection title="Dismiss">
            <p className="sh-sub">Dismiss if the pages serve different purposes.</p>
          </DrSection>
        </Drawer>
      );
    }
  }

  return (
    <div className="rd">
      {header}

      {audit.warning ? <p className="sh-line">{audit.warning}</p> : null}
      {errorBlock}

      {/* Headline band */}
      <div className="rd-cd sh-band" style={{ marginTop: 32 }}>
        {score === null ? (
          <div className="sh-headline">
            <span className="sh-big is-none">No score</span>
            <span className="sh-of">Audit incomplete, re-run</span>
          </div>
        ) : (
          <>
            <div className="sh-headline">
              <span className="sh-big">{score}</span>
              <span className="sh-of">/ 100 health score</span>
            </div>
            <div className="sh-bar sh-bar-lg"><i style={{ width: `${score}%` }} /></div>
          </>
        )}
        <div className="sh-facts">
          <span>{plural(audit.crawlStats.pagesScanned, "page", "pages")} checked</span>
          {issuesKnown ? (
            <span>
              {plural(fixes.length, "fix", "fixes")}
              {criticalFixes > 0 ? ` · ${criticalFixes} critical` : ""}
            </span>
          ) : (
            <span>Re-run the audit to see the fix list</span>
          )}
          {matrix.length > 0 ? (
            <span className="sh-fact-dot">
              {blockedCount > 0 ? <i className="rd-dot b" aria-hidden="true" /> : null}
              {blockedCount} of {matrix.length} AI crawlers blocked
            </span>
          ) : null}
          <span>llms.txt {audit.llmsTxt.detected ? "detected" : "not detected"}</span>
          <span>Confidence {audit.auditConfidence}%</span>
        </div>
      </div>

      {/* Score by area */}
      {areas.length > 0 ? (
        <section className="rd-s">
          <div className="rd-sh">
            <div>
              <h2>Score by area</h2>
              <p>
                Weakest first.
                {audit.scoreDrivers.length > 0 ? " Points show what each area costs your score." : ""}
              </p>
            </div>
          </div>
          <div className="rd-cd sh-rows">
            {areas.map(([dim, s]) => {
              const driver = audit.scoreDrivers.find((d) => d.dimension === dim);
              return (
                <div key={dim} className="sh-r">
                  <span className="sh-lab">{DIMENSION_LABELS[dim] ?? dim}</span>
                  <div className="sh-track"><i style={{ width: `${s}%` }} /></div>
                  <span className="sh-val">
                    {s}
                    {driver ? <em>−{Math.abs(driver.deduction)} pts</em> : null}
                  </span>
                </div>
              );
            })}
          </div>
          {audit.positives.length > 0 ? (
            <>
              <button
                type="button"
                className="rd-link sh-working"
                aria-expanded={workingOpen}
                onClick={() => setWorkingOpen((v) => !v)}
              >
                What&apos;s working well ({audit.positives.length})
                <i className={`ti ${workingOpen ? "ti-chevron-up" : "ti-chevron-down"}`} aria-hidden="true" />
              </button>
              {workingOpen ? (
                <div className="rd-cd sh-working-list">
                  {audit.positives.map((p) => (
                    <div key={p.finding} className="sh-pos">
                      <span>{p.finding}</span>
                      {p.detail ? <span className="sh-sub">{p.detail}</span> : null}
                    </div>
                  ))}
                </div>
              ) : null}
            </>
          ) : null}
        </section>
      ) : null}

      {/* One control */}
      <div className="rd-s">
        <div className="sh-seg" role="tablist" aria-label="Site health views">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTab === t.id}
              className={activeTab === t.id ? "on" : ""}
              onClick={() => setTab(t.id)}
            >
              {t.label}
              {t.count !== "" ? <span>{t.count}</span> : null}
            </button>
          ))}
        </div>

        {/* Fixes */}
        {activeTab === "fixes" ? (
          <div className="sh-tab">
            {!issuesKnown ? (
              <div className="rd-cd rd-empty">Re-run the audit to see the fix list</div>
            ) : fixes.length === 0 ? (
              <div className="rd-cd rd-empty">No issues found in this audit.</div>
            ) : (
              <>
                <p className="rd-note">Grouped by priority. A page AI already cites moves a fix up.</p>
                <div className="rd-cd sh-fixes">
                  {PRIORITY_ORDER.map((prio) => {
                    const group = fixes.filter((f) => f.priority === prio);
                    if (group.length === 0) return null;
                    const findings = group.reduce((n, f) => n + f.issues.length, 0);
                    return (
                      <div key={prio} className="sh-group">
                        <div className="sh-gh">
                          <i className={`sh-pdot sh-pdot-${prio}`} aria-hidden="true" />
                          <b>{PRIORITY_LABEL[prio]}</b>
                          <span>
                            {plural(group.length, "fix", "fixes")} · {plural(findings, "finding", "findings")}
                          </span>
                        </div>
                        {group.map((f) => (
                          <button
                            key={f.ruleId}
                            type="button"
                            className="sh-fix"
                            onClick={() => {
                              setShowAllFixPages(false);
                              setDrawer({ kind: "fix", id: f.ruleId });
                            }}
                          >
                            <span className="sh-fix-main">
                              <span className="sh-fix-t">{f.first.issue}</span>
                              <span className="sh-sub">
                                {[
                                  DIMENSION_LABELS[f.first.dimension] ?? f.first.dimension,
                                  f.siteWide ? "site-wide" : plural(f.pages.length, "page", "pages"),
                                  f.cited > 0 ? `${f.cited} cited by AI` : null,
                                  f.first.effort,
                                  `${f.first.estimatedImpact} impact`,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </span>
                            </span>
                            <i className="ti ti-chevron-right" aria-hidden="true" />
                          </button>
                        ))}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        ) : null}

        {/* Pages */}
        {activeTab === "pages" ? (
          <div className="sh-tab">
            {audit.pages.length === 0 ? (
              <div className="rd-cd rd-empty">
                {audit.issuesOmitted
                  ? "Per-page results aren't stored between sessions, re-run the audit to see them."
                  : "No pages were audited."}
              </div>
            ) : (
              <>
                <div className="sh-controls">
                  <input
                    type="search"
                    className="sh-input"
                    placeholder="Search pages"
                    aria-label="Search pages"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setShowAllPages(false);
                    }}
                  />
                  <label className="sh-sel">
                    <span>Show</span>
                    <select
                      value={citedOnly ? "cited" : "all"}
                      onChange={(e) => {
                        setCitedOnly(e.target.value === "cited");
                        setShowAllPages(false);
                      }}
                    >
                      <option value="all">All pages</option>
                      <option value="cited">Cited by AI</option>
                    </select>
                  </label>
                  <label className="sh-sel">
                    <span>Sort</span>
                    <select value={sortDir} onChange={(e) => setSortDir(e.target.value as "weak" | "strong")}>
                      <option value="weak">Weakest first</option>
                      <option value="strong">Strongest first</option>
                    </select>
                  </label>
                </div>
                {sortedPages.length === 0 ? (
                  <div className="rd-cd rd-empty">No pages match.</div>
                ) : (
                  <div className="rd-cd rd-tbl">
                    <table>
                      <thead>
                        <tr>
                          <th>Page</th>
                          <th>Score</th>
                          <th>Cited by AI</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(showAllPages ? sortedPages : sortedPages.slice(0, PAGES_PREVIEW)).map((p) => {
                          const s = pageScore(p);
                          return (
                            <tr key={p.url} className="sh-click" onClick={() => setDrawer({ kind: "page", id: p.url })}>
                              <td className="sh-pgcell">
                                <button
                                  type="button"
                                  className="sh-pgbtn"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setDrawer({ kind: "page", id: p.url });
                                  }}
                                >
                                  <span className="sh-ptitle">{p.title || p.url}</span>
                                  {p.title ? <span className="sh-url">{p.url}</span> : null}
                                </button>
                              </td>
                              <td
                                title={
                                  s === null
                                    ? p.fetchError
                                      ? `Could not audit: ${p.fetchError}`
                                      : "Not scored"
                                    : `Page readiness ${s}/100 (${p.fullScore !== null ? "full audit" : "bulk check"})`
                                }
                              >
                                {s === null ? (
                                  <span className="sh-sub">Not scored</span>
                                ) : (
                                  <span className="sh-scell">
                                    <span className="rd-bar"><i style={{ width: `${s}%` }} /></span>
                                    <span className="sh-num">{s}</span>
                                  </span>
                                )}
                              </td>
                              <td>{p.isCited ? "Cited" : "Not cited"}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    {sortedPages.length > PAGES_PREVIEW ? (
                      <button
                        type="button"
                        className="rd-link sh-more"
                        aria-expanded={showAllPages}
                        onClick={() => setShowAllPages((v) => !v)}
                      >
                        {showAllPages ? "Show fewer pages" : `Show all ${sortedPages.length} pages`}
                      </button>
                    ) : null}
                  </div>
                )}
              </>
            )}
          </div>
        ) : null}

        {/* AI access */}
        {activeTab === "access" ? (
          <div className="sh-tab">
            <div className="rd-sh">
              <div>
                <h2>AI crawlers</h2>
                <p>
                  {matrix.length === 0
                    ? "No robots.txt data from this audit."
                    : blockedCount === 0
                      ? `All ${matrix.length} AI crawlers can read your site.`
                      : `${blockedCount} of ${matrix.length} AI crawlers are blocked in robots.txt. Blocked search and user-question crawlers cannot fetch your pages to cite them; blocked training crawlers only affect model training.`}
                </p>
              </div>
            </div>
            {matrix.length > 0 ? (
              <div className="rd-cd rd-tbl">
                <table>
                  <thead>
                    <tr>
                      <th>Crawler</th>
                      <th>Used for</th>
                      <th>Status</th>
                      <th>Rule matched</th>
                      <th aria-label="Actions" />
                    </tr>
                  </thead>
                  <tbody>
                    {matrix.map((row) => (
                      <tr key={row.bot}>
                        <td className="b">{row.bot}</td>
                        <td>{BOT_TYPE_LABEL[row.type] ?? row.type}</td>
                        <td title={row.reason}>
                          <span className="sh-status">
                            {row.status === "allowed" ? <i className="rd-dot g" aria-hidden="true" /> : null}
                            {row.status === "partial" ? <i className="rd-dot w" aria-hidden="true" /> : null}
                            {row.status === "blocked" ? <i className="rd-dot b" aria-hidden="true" /> : null}
                            {STATUS_LABEL[row.status] ?? row.status}
                          </span>
                        </td>
                        <td className="sh-mono" title={row.matchedGroup}>{row.matchedRule}</td>
                        <td className="sh-act">
                          {row.status === "blocked" && row.type !== "training" ? (
                            <CreateTask
                              small
                              spec={{
                                title: `Unblock ${row.bot} in robots.txt so it can read and cite the site`,
                                originLabel: `Site Health · ${row.bot} blocked`,
                                originSignature: `site-health:robots:${row.bot}`,
                              }}
                            />
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            <div className="rd-sh" style={{ marginTop: 32 }}>
              <div>
                <h2>llms.txt</h2>
                <p>
                  {audit.llmsTxt.detected
                    ? "Detected on your site."
                    : "Not detected on your site, generate and upload it to your site root."}
                </p>
              </div>
              <a className="rd-btn" href="/api/workspace/audit/llms-txt">Download llms.txt</a>
            </div>
            {audit.llmsTxt.generated ? (
              <pre className="sh-llms">{audit.llmsTxt.generated.slice(0, 600)}</pre>
            ) : null}
          </div>
        ) : null}

        {/* Duplicates */}
        {activeTab === "dupes" ? (
          <div className="sh-tab">
            <p className="rd-note">Your own pages competing against each other in AI answers.</p>
            <div className="rd-cd sh-fixes">
              {dupes.map((pair) => {
                const a = pageByUrl(pair.urlA);
                const b = pageByUrl(pair.urlB);
                return (
                  <button
                    key={pairKey(pair)}
                    type="button"
                    className="sh-fix"
                    onClick={() => setDrawer({ kind: "pair", id: pairKey(pair) })}
                  >
                    <span className="sh-fix-main">
                      <span className="sh-fix-t">
                        {a?.title || pair.urlA} and {b?.title || pair.urlB}
                      </span>
                      <span className="sh-sub">{pairStake(pair)}</span>
                    </span>
                    <i className="ti ti-chevron-right" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

      <p className="rd-note sh-foot">
        Scores describe how readable a page is to AI assistants. They do not measure whether an
        assistant will mention you.
      </p>

      {drawerNode}
    </div>
  );
}
