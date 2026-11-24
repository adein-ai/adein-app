"use client";

import type { BotMatrixRow } from "@/lib/geo-audit/types";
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
    "Your robots.txt blocks AdeinBot, so we can't read your site. Allow AdeinBot, or remove the block for all bots, then run the audit again.",
  domain_not_verified:
    "Your website domain isn't verified yet. Verification lives on one page only: open Workspace, Brand, add the DNS TXT record or meta tag shown under Domain ownership, press Verify domain there, then come back and run the audit.",
};

const BOT_TYPE_LABEL: Record<BotType, string> = {
  training: "Training",
  search: "Search",
  userQuery: "User question",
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


/* Readiness ring: teal arc on a neutral track; null renders a dash, never zero. */
function ScoreRing({ score }: { score: number | null }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const v = score === null ? 0 : Math.max(0, Math.min(100, score));
  return (
    <svg className="sx-ring" viewBox="0 0 128 128" width="128" height="128" role="img" aria-label={score === null ? "Score not available" : `AI readiness ${score} of 100`}>
      <circle cx="64" cy="64" r={r} fill="none" stroke="var(--line)" strokeWidth="8" />
      {score !== null ? (
        <circle cx="64" cy="64" r={r} fill="none" stroke="var(--teal)" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${(v / 100) * c} ${c}`} transform="rotate(-90 64 64)" />
      ) : null}
      <text x="64" y="66" textAnchor="middle" className="sx-ring-v">{score === null ? "–" : score}</text>
      <text x="64" y="86" textAnchor="middle" className="sx-ring-s">of 100</text>
    </svg>
  );
}

/* Crawler gate: each AI crawler is a line into the site; blocked ones stop at a tangerine mark. Any number of rows. */
function CrawlerGate({ rows, host }: { rows: BotMatrixRow[]; host: string }) {
  const ROW = 52;
  const W = 860;
  const H = Math.max(rows.length * ROW + 16, 120);
  const x0 = 230;
  const siteX = 620;
  const siteY = H / 2;
  const allowed = rows.filter((r) => r.status !== "blocked").length;
  return (
    <svg className="sx-gate" viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`${allowed} of ${rows.length} AI crawlers can read ${host}`}>
      {rows.map((r, i) => {
        const y = 8 + i * ROW + ROW / 2;
        const blocked = r.status === "blocked";
        const partial = r.status === "partial";
        return (
          <g key={r.bot}>
            <text x={x0 - 14} y={y - 2} textAnchor="end" className="sx-gate-n">{r.bot}</text>
            <text x={x0 - 14} y={y + 14} textAnchor="end" className="sx-gate-s">{BOT_TYPE_LABEL[r.type] ?? r.type}{partial ? " · partly blocked" : ""}</text>
            {blocked ? (
              <>
                <line x1={x0} y1={y} x2={x0 + 210} y2={y} className="sx-gate-blk" />
                <circle cx={x0 + 226} cy={y} r="11" className="sx-gate-x" />
                <path d={`M${x0 + 221} ${y - 5} l10 10 M${x0 + 231} ${y - 5} l-10 10`} className="sx-gate-xl" />
                <text x={x0 + 246} y={y + 4} className="sx-gate-bt">Blocked in robots.txt</text>
              </>
            ) : (
              <path d={`M${x0} ${y} C ${x0 + 220} ${y}, ${siteX - 160} ${siteY}, ${siteX} ${siteY}`} className={partial ? "sx-gate-part" : "sx-gate-ok"} />
            )}
            <circle cx={x0} cy={y} r="4" className={blocked ? "sx-gate-dot-b" : "sx-gate-dot"} />
          </g>
        );
      })}
      <rect x={siteX} y={siteY - 30} width="220" height="60" rx="10" className="sx-gate-site" />
      <text x={siteX + 18} y={siteY - 4} className="sx-gate-h">{host}</text>
      <text x={siteX + 18} y={siteY + 16} className="sx-gate-s2">{allowed} of {rows.length} AI crawlers get in</text>
    </svg>
  );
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
  const siteHost = (() => {
    try {
      return audit.pages[0]?.url ? new URL(audit.pages[0].url).hostname.replace(/^www\./, "") : null;
    } catch {
      return null;
    }
  })();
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

      {/* Performance: design-system KPI cards; details live in the tooltips */}
      {/* Score: readiness ring + facts, score by area, what's working well */}
      <div className="rd-sh rc-summary-h"><div><h2>Score</h2></div></div>
      <div className="sx-top">
        <div className="rd-cd sx-ready">
          <ScoreRing score={score} />
          <div className="sx-facts">
            <h3>AI readiness</h3>
            {siteHost ? <p className="sx-lead">How easy it is for AI engines to read, trust and quote {siteHost}</p> : null}
            <dl>
              <div><dt>Pages audited</dt><dd>{audit.crawlStats.pagesScanned}</dd></div>
              <div>
                <dt>Fixes</dt>
                <dd>
                  {issuesKnown ? fixes.length : "–"}
                  {issuesKnown && criticalFixes > 0 ? <b className="is-alert"> · {criticalFixes} critical</b> : null}
                </dd>
              </div>
              <div>
                <dt>AI crawlers</dt>
                <dd className={blockedCount > 0 ? "is-alert" : undefined}>
                  {matrix.length === 0 ? "–" : blockedCount > 0 ? `${blockedCount} of ${matrix.length} blocked` : `All ${matrix.length} allowed`}
                </dd>
              </div>
              <div><dt>llms.txt</dt><dd>{audit.llmsTxt.detected ? "Found" : "Missing"}</dd></div>
              <div><dt>Confidence</dt><dd>{audit.auditConfidence}%</dd></div>
            </dl>
          </div>
        </div>
        {areas.length > 0 ? (
          <div className="rd-cd sx-areas">
            <h3>Score by area</h3>
            <ul>
              {areas.map(([dim, v]) => (
                <li key={dim} className={v < 65 ? "is-low" : undefined}>
                  <span>{DIMENSION_LABELS[dim] ?? dim}</span>
                  <span className="sx-track"><i style={{ width: `${v}%` }} /></span>
                  <b>{v}</b>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
      {audit.positives.length > 0 ? (
        <div className="rd-cd sx-well">
          <h3>What&apos;s working well</h3>
          <ul>
            {audit.positives.slice(0, 4).map((p) => (
              <li key={p.finding}><i className="ti ti-check" aria-hidden="true" />{p.finding}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* One control */}
      <div className="rd-s">
        <div className="rd-sh"><div><h2>Audit</h2></div></div>
        <div className="rd-cd sh-card">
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
                <div className="rd-cd sh-fixes">
                  {PRIORITY_ORDER.flatMap((prio) => fixes.filter((f) => f.priority === prio)).map((f) => (
                    <button
                      key={f.ruleId}
                      type="button"
                      className="sx-fix"
                      onClick={() => {
                        setShowAllFixPages(false);
                        setDrawer({ kind: "fix", id: f.ruleId });
                      }}
                    >
                      <i className="ti ti-chevron-right" aria-hidden="true" />
                      <span className="sx-fix-main">
                        <span className="sx-fix-t">{f.first.issue}</span>
                        {f.first.whyThisMatters ? <span className="sx-fix-w">{f.first.whyThisMatters}</span> : null}
                      </span>
                      <span className="sx-fix-area">{DIMENSION_LABELS[f.first.dimension] ?? f.first.dimension}</span>
                      <span className={`sx-pill is-${f.priority}`}>{PRIORITY_LABEL[f.priority]}</span>
                    </button>
                  ))}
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
          <div className="sh-tab sx-access">
            {matrix.length === 0 ? (
              <div className="rd-cd rd-empty">No robots.txt data from this audit.</div>
            ) : (
              <CrawlerGate rows={matrix} host={siteHost ?? "Your site"} />
            )}
            {matrix
              .filter((r) => r.status === "blocked" && r.type !== "training")
              .map((r) => (
                <div key={r.bot} className="sx-fixstrip">
                  <span>
                    <b>Fix:</b> remove the rule {r.matchedRule ? `“${r.matchedRule}”` : ""} under User-agent: {r.matchedGroup || r.bot} in robots.txt so {r.bot} can read your pages.
                  </span>
                  <CreateTask
                    small
                    spec={{
                      title: `Unblock ${r.bot} in robots.txt so it can read and cite the site`,
                      originLabel: `Site Health · ${r.bot} blocked`,
                      originSignature: `site-health:robots:${r.bot}`,
                    }}
                  />
                </div>
              ))}
            <div className="sx-llms-head">
              <div>
                <h3>llms.txt</h3>
                <p>{audit.llmsTxt.detected ? "Found on your site" : siteHost ? `Not found at ${siteHost}/llms.txt · draft ready` : "Not found · draft ready"}</p>
              </div>
              <a className="rd-btn" href="/api/workspace/audit/llms-txt"><i className="ti ti-download" aria-hidden="true" /> Download</a>
            </div>
            {audit.llmsTxt.generated ? <pre className="sh-llms">{audit.llmsTxt.generated.slice(0, 600)}</pre> : null}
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
      </div>


      {drawerNode}
    </div>
  );
}
