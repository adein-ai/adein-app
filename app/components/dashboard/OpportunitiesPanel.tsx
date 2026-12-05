"use client";

import { seriesColor } from "@/app/components/ds/charts";

import { apiFetch } from "@/lib/auth-client";
import { fetchWorkspaceMe } from "@/lib/workspace-me-client";
import { pasteReadyPassages } from "@/lib/briefs/presentation";
import { NarratedLine } from "@/app/components/dashboard/NarratedLoading";
import { PLAN_GATE_ENABLED } from "@/lib/dashboard-flags";
import type { OpportunityRow, PublicAnalysis, QuotaState } from "@/lib/opportunities/store";
import type { TopicOpportunity } from "@/lib/opportunities/scoring";
import type { DashboardPayload } from "@/lib/types";
import { ENGINE_LABELS } from "@/lib/visibility/v3/constants";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/*
 * Recommendations, redesigned per docs/Dashboard Redesign/CHANGES.md (Section - Recommendations).
 * Presentation only: same endpoints, same actions, same data. Null is never shown as zero.
 */

interface OpportunitiesPayload {
  storageAvailable: boolean;
  active: OpportunityRow[];
  resolved: OpportunityRow[];
  quota: QuotaState;
  lockedCount: number;
  topics?: TopicOpportunity[];
  /** Incomplete-data notice and observations (Recommendation Quality V2). */
  analysis?: PublicAnalysis;
}

type StatusTab = "todo" | "progress" | "done" | "dismissed";
type Lens = "all" | "critical" | "strategic";
type Grouping = "type" | "flat";
type Sort = "impact" | "newest" | "confidence";

interface TaskInfo {
  measured: boolean;
  kind: string | null;
  before: number | null;
  after: number | null;
}

const CONF_ORDER: Record<string, number> = { high: 3, medium: 2, low: 1 };

/** Customer priority: a label, never a number (Recommendation Quality V1). */
function priorityDot(priority: string): string {
  return priority === "Critical" ? "b" : priority === "Strategic" ? "w" : "";
}


/** What you would build, in plain words, per recommendation type. */
const PAGE_TYPE_TEXT: Record<string, string> = {
  listicle: "Roundup",
  comparison: "Comparison",
  alternative: "Alternatives page",
  profile: "Directory profile",
  discussion: "Discussion",
};

function assetFor(row: OpportunityRow): string {
  if (row.gapType === "work" && row.grounding?.mode === "create") {
    if (/\bcollection page\b/i.test(row.title)) return "Collection page";
    return /^work:create:(brand_list|comparison):/.test(row.dedupKey) ? "Comparison page" : "New page";
  }
  if (row.grounding?.mode === "improve") return "Improve existing page";
  if (row.grounding?.mode === "consolidate") return "Merge existing pages";
  if (row.grounding?.pageType && PAGE_TYPE_TEXT[row.grounding.pageType]) {
    return `${PAGE_TYPE_TEXT[row.grounding.pageType]}${row.grounding.hostedBy ? `, by ${row.grounding.hostedBy}` : ""}`;
  }
  if (row.recType === "content_gap" && row.gapType === "citation") {
    return row.grounding?.competitorSite ? "Your own page" : "Listing or placement";
  }
  if (/\bvs\b/i.test(row.title)) return "Comparison page";
  switch (row.recType) {
    case "content_gap":
      return "FAQ / content page";
    case "onpage_rewrite":
      return "Page rewrite";
    case "schema_fix":
      return "Schema markup";
    case "freshness_decay":
      return "Page refresh";
    case "per_llm":
      return "Engine-specific content";
    case "prompt_recommendation":
      return "Tracked competitors";
    case "competitor_prompt_mining":
    case "prompt_winback":
      return "Prompt content";
    case "citation_win":
      return "Listing or placement";
    case "offsite_action":
      return "Community post";
    case "cannibalization_fix":
      return "Merged page";
    default:
      return "Content";
  }
}

interface GroupDef {
  key: string;
  label: string;
  note?: string;
}

/** Groups are named by what you would build. */
function typeGroupOf(row: OpportunityRow): GroupDef {
  if (row.gapType === "work") {
    return row.grounding?.mode === "improve"
      ? { key: "improve", label: "Improve a page you have" }
      : { key: "create", label: "Publish a new page" };
  }
  switch (row.recType) {
    case "content_gap":
      return row.affectedUrl
        ? { key: "cited", label: "Get cited on other sites" }
        : { key: "topic", label: "Cover a weak topic" };
    case "citation_win":
    case "offsite_action":
      return { key: "cited", label: "Get cited on other sites" };
    case "competitor_prompt_mining":
    case "prompt_winback":
      return { key: "rival", label: "Win prompts a rival holds" };
    case "prompt_recommendation":
      return { key: "track", label: "Track brands AI names", note: "setup, no content needed" };
    case "per_llm":
      return { key: "engine", label: "Fix one engine" };
    case "freshness_decay":
      return { key: "refresh", label: "Refresh a page" };
    default:
      return { key: "page", label: "Fix a page" };
  }
}
const TYPE_ORDER = ["improve", "create", "rival", "cited", "track", "engine", "topic", "page", "refresh"];

function engineName(platform: string): string {
  return (ENGINE_LABELS as Record<string, string>)[platform] ?? platform;
}

/** "claude, gemini" -> "Claude, Gemini". */
function enginesText(platforms: string | undefined): string {
  return String(platforms ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)
    .map(engineName)
    .join(", ");
}

function formatDay(iso: string | null | undefined, withYear = true): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-GB", withYear ? { day: "numeric", month: "short", year: "numeric" } : { day: "numeric", month: "short" });
}

function promptCount(row: OpportunityRow): number {
  return row.affectedPrompts?.length ?? 0;
}

function plural(n: number, one: string, many?: string): string {
  return `${n} ${n === 1 ? one : (many ?? `${one}s`)}`;
}

function confDot(conf: string): string {
  return conf === "high" ? "g" : conf === "medium" ? "w" : "b";
}

function cap(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}


interface OpportunitiesPanelProps {
  onOpenTasks?: () => void;
  /** Unfiltered dashboard payload: scope line and the real visibility series. */
  dashboard?: DashboardPayload | null;
  /** Period dropdown: keep recommendations seen (or closed) within the last N days; null keeps all. */
  windowDays?: number | null;
}

export function OpportunitiesPanel({ onOpenTasks, dashboard = null, windowDays = null }: OpportunitiesPanelProps = {}) {
  const [data, setData] = useState<OpportunitiesPayload | null>(null);
  const [memoryCandidates, setMemoryCandidates] = useState<OpportunityRow[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [tab, setTab] = useState<StatusTab>("todo");
  const [lens, setLens] = useState<Lens>("all");
  const [grouping] = useState<Grouping>("type");
  const [sort] = useState<Sort>("impact");
  const [search, setSearch] = useState("");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [showAll, setShowAll] = useState<Record<string, boolean>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [openTopic, setOpenTopic] = useState<string | null>(null);
  const [acting, setActing] = useState<string | null>(null);
  const [briefs, setBriefs] = useState<Record<string, string>>({});
  const [briefMeta, setBriefMeta] = useState<Record<string, { usedBrandKit: boolean; generatedAt: string; updatedAt?: string; regeneratedAt?: string; cardVersion?: string }>>({});
  const [briefLoading, setBriefLoading] = useState<string | null>(null);
  const [briefErrors, setBriefErrors] = useState<Record<string, string>>({});
  const [briefErrorModes, setBriefErrorModes] = useState<Record<string, { regenerate: boolean; staleRefresh: boolean }>>({});
  const [copied, setCopied] = useState<string | null>(null);
  const [totalPrompts, setTotalPrompts] = useState<number | null>(null);
  const [portfolioTotal, setPortfolioTotal] = useState<number | null>(null);
  const [taskInfo, setTaskInfo] = useState<Record<string, TaskInfo>>({});
  const listRef = useRef<HTMLDivElement | null>(null);
  const drawerCloseRef = useRef<HTMLButtonElement | null>(null);

  const generateBriefFor = useCallback(
    async (row: OpportunityRow, regenerate = false, staleRefresh = false) => {
      setBriefLoading(row.id);
      setBriefErrors((prev) => ({ ...prev, [row.id]: "" }));
      try {
        const res = await apiFetch("/api/workspace/opportunities/brief", {
          method: "POST",
          body: JSON.stringify({
            id: row.id,
            operation: staleRefresh ? "refresh_stale" : regenerate ? "regenerate" : "generate",
            expectedLastSeenAt: row.lastSeenAt,
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.message ?? json.error ?? "Generation failed");
        setBriefs((prev) => ({ ...prev, [row.id]: json.brief }));
        setBriefMeta((prev) => ({
          ...prev,
          [row.id]: {
            usedBrandKit: json.meta?.usedBrandKit ?? row.briefUsedBrandKit ?? false,
            generatedAt: json.meta?.generatedAt ?? row.briefGeneratedAt ?? new Date().toISOString(),
            updatedAt: regenerate ? new Date().toISOString() : undefined,
            cardVersion: row.lastSeenAt,
            regeneratedAt: regenerate && !staleRefresh ? new Date().toISOString() : undefined,
          },
        }));
        setBriefErrorModes((prev) => {
          const next = { ...prev };
          delete next[row.id];
          return next;
        });
      } catch (err) {
        setBriefErrors((prev) => ({
          ...prev,
          [row.id]: err instanceof Error ? err.message : "Generation failed",
        }));
        setBriefErrorModes((prev) => ({ ...prev, [row.id]: { regenerate, staleRefresh } }));
      } finally {
        setBriefLoading(null);
      }
    },
    []
  );

  async function copyBrief(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      // clipboard unavailable
    }
  }

  const load = useCallback(async () => {
    try {
      const res = await apiFetch("/api/workspace/opportunities");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to load");
      setData(json as OpportunitiesPayload);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, []);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      const res = await apiFetch("/api/workspace/opportunities/refresh", {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message ?? json.error ?? "Refresh failed");
      setNotes(Array.isArray(json.notes) ? json.notes : []);
      if (!json.storageAvailable && Array.isArray(json.candidates)) {
        // Pre-migration fallback: render detection results in-memory.
        setMemoryCandidates(
          json.candidates.map(
            (c: Record<string, unknown>, index: number): OpportunityRow => ({
              ...(c as unknown as OpportunityRow),
              id: `mem-${index}`,
              status: "detected",
              locked: false,
              critical: c.priority === "Critical",
              category: "Content",
              effort: "",
              difficulty: "Medium",
              estimatedGain: "Medium",
              displayPriority: String(c.priority ?? "Lower impact"),
              actionLabel: "On-site improvement",
              briefStale: false,
              roiStars: 3,
              recommendedOwner: "Content",
              blockedBy: null,
              previousImpact: null,
              firstDetectedAt: new Date().toISOString(),
              lastSeenAt: new Date().toISOString(),
              viewedAt: null,
              fixedAt: null,
              fixedButtonLabel: "Fixed",
              fixSteps: [],
              rankScore: Number(c.impact ?? 0),
              dedupKey: String(c.dedupKey ?? index),
              gapType: String(c.gapType ?? ""),
              affectedUrl: (c.affectedUrl as string) ?? null,
              affectedPlatform: (c.affectedPlatform as string) ?? null,
              affectedCompetitor: (c.affectedCompetitor as string) ?? null,
              affectedTopic: (c.affectedTopic as string) ?? null,
            })
          )
        );
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Refresh failed");
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  useEffect(() => {
    void load();
  }, [load]);

  const storageOk = Boolean(data?.storageAvailable);
  const sinceMs = useMemo(() => (windowDays ? Date.now() - windowDays * 86_400_000 : null), [windowDays]);
  const inPeriod = useCallback(
    (iso: string | null | undefined) => sinceMs === null || (iso ? new Date(iso).getTime() >= sinceMs : true),
    [sinceMs]
  );
  const activeAll = useMemo(
    () =>
      (data && data.storageAvailable ? data.active : (memoryCandidates ?? [])).filter((r) => inPeriod(r.lastSeenAt)),
    [data, memoryCandidates, inPeriod]
  );
  const resolvedAll = useMemo(
    () => (data && data.storageAvailable ? data.resolved : []).filter((r) => inPeriod(r.fixedAt ?? r.lastSeenAt)),
    [data, inPeriod]
  );
  const lockedCount = data && data.storageAvailable ? data.lockedCount : 0;
  const openRows = useMemo(() => activeAll.filter((r) => !r.locked), [activeAll]);

  const tabRows = useMemo(() => {
    if (tab === "todo") return openRows.filter((r) => r.status === "detected" || r.status === "viewed");
    if (tab === "progress") return openRows.filter((r) => r.status === "in_progress");
    if (tab === "done") return resolvedAll.filter((r) => r.status === "fixed");
    return resolvedAll.filter((r) => r.status === "dismissed");
  }, [tab, openRows, resolvedAll]);

  const tabCounts = useMemo(
    () => ({
      todo: openRows.filter((r) => r.status === "detected" || r.status === "viewed").length,
      progress: openRows.filter((r) => r.status === "in_progress").length,
      done: resolvedAll.filter((r) => r.status === "fixed").length,
      dismissed: resolvedAll.filter((r) => r.status === "dismissed").length,
    }),
    [openRows, resolvedAll]
  );

  const rows = useMemo(() => {
    let filtered = tabRows;
    if (lens === "critical") filtered = filtered.filter((r) => r.displayPriority === "Critical");
    else if (lens === "strategic") filtered = filtered.filter((r) => r.displayPriority === "Strategic");

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      filtered = filtered.filter((r) =>
        [r.title, r.recommendation, r.affectedCompetitor, r.affectedUrl, r.affectedTopic]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q))
      );
    }

    return [...filtered].sort((a, b) => {
      if (tab === "done") return (b.fixedAt ?? "").localeCompare(a.fixedAt ?? "");
      if (sort === "newest") return b.firstDetectedAt.localeCompare(a.firstDetectedAt);
      if (sort === "confidence")
        return (CONF_ORDER[b.confidence] ?? 0) - (CONF_ORDER[a.confidence] ?? 0) || b.rankScore - a.rankScore;
      return b.rankScore - a.rankScore;
    });
  }, [tabRows, lens, search, sort, tab]);



  const summary = useMemo(() => {
    const strategic = openRows.filter((r) => r.displayPriority === "Strategic");
    const critical = openRows.filter((r) => r.displayPriority === "Critical");
    const types = new Set(openRows.map((r) => typeGroupOf(r).key));
    const uniquePrompts = new Set(
      openRows.flatMap((r) => (r.affectedPrompts ?? []).map((x) => x.trim().toLowerCase()))
    );
    const byImpactThenPrompts = (a: OpportunityRow, b: OpportunityRow) =>
      b.impact - a.impact || promptCount(b) - promptCount(a);
    return {
      strategic,
      critical,
      types: types.size,
      touched: uniquePrompts.size,
      // The three to do first, whatever their label: zero Critical cards is allowed.
      start: [...openRows].sort(byImpactThenPrompts).slice(0, 3),
    };
  }, [openRows]);

  const groups = useMemo(() => {
    if (grouping === "flat" || tab === "done") return [] as Array<GroupDef & { rows: OpportunityRow[] }>;
    const map = new Map<string, GroupDef & { rows: OpportunityRow[] }>();
    for (const row of rows) {
      const def: GroupDef = typeGroupOf(row);
      const existing = map.get(def.key);
      if (existing) existing.rows.push(row);
      else map.set(def.key, { ...def, rows: [row] });
    }
    const order = (g: GroupDef) => TYPE_ORDER.indexOf(g.key);
    return [...map.values()].sort((a, b) => order(a) - order(b));
  }, [rows, grouping, tab]);

  const expandedRow = useMemo(() => {
    if (!expanded) return null;
    return (
      data?.active.find((r) => r.id === expanded) ??
      data?.resolved.find((r) => r.id === expanded) ??
      memoryCandidates?.find((r) => r.id === expanded) ??
      null
    );
  }, [expanded, data, memoryCandidates]);

  async function act(row: OpportunityRow, action: string) {
    if (row.id.startsWith("mem-")) return;
    setActing(row.id);
    setError(null);
    try {
      const res = await apiFetch("/api/workspace/opportunities/status", {
        method: "POST",
        body: JSON.stringify({ id: row.id, action }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message ?? json.error ?? "Action failed");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setActing(null);
    }
  }

  async function openCard(row: OpportunityRow) {
    if (expanded === row.id) {
      setExpanded(null);
      return;
    }
    if (row.locked) return;
    setExpanded(row.id);
    if (row.status === "detected" && !row.id.startsWith("mem-")) {
      await act(row, "viewed");
    }
    // Lazy brief: generate on first open only.
    const existing = briefs[row.id] ?? row.brief;
    if (existing) {
      setBriefs((prev) => ({ ...prev, [row.id]: existing }));
    } else if (!row.id.startsWith("mem-") && briefLoading !== row.id) {
      void generateBriefFor(row);
    }
  }

  useEffect(() => {
    if (!expanded) return;
    drawerCloseRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpanded(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded]);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetchWorkspaceMe();
        if (res.ok) {
          const q = Number(res.data.promptQuota);
          if (Number.isFinite(q) && q > 0) setTotalPrompts(q);
        }
      } catch {
        // falls back to the prompts seen in the payload
      }
      try {
        // The tracked-prompt total comes from the same portfolio the Prompts page lists.
        const res = await apiFetch("/api/workspace/prompts/portfolio");
        if (res.ok) {
          const json = await res.json();
          const n = Array.isArray(json.portfolio?.rows) ? json.portfolio.rows.length : 0;
          if (n > 0) setPortfolioTotal(n);
        }
      } catch {
        // falls back to the prompts seen in the payload
      }
      try {
        const res = await apiFetch("/api/workspace/tasks");
        if (res.ok) {
          const json = await res.json();
          const list = Array.isArray(json.tasks) ? json.tasks : [];
          const info: Record<string, TaskInfo> = {};
          for (const t of list as Array<{
            opportunityId?: string | null;
            result?: { kind?: string; beforePct?: number; afterPct?: number } | null;
          }>) {
            if (!t.opportunityId) continue;
            const r = t.result;
            const hasNums = Boolean(r) && Number.isFinite(r?.beforePct) && Number.isFinite(r?.afterPct);
            info[t.opportunityId] = {
              measured: hasNums,
              kind: r?.kind ?? null,
              before: hasNums ? (r!.beforePct as number) : null,
              after: hasNums ? (r!.afterPct as number) : null,
            };
          }
          setTaskInfo(info);
        }
      } catch {
        // Done tab simply shows no measured result
      }
    })();
  }, []);

  const quota = data?.quota;




  const distinctPromptTotal = useMemo(() => {
    const set = new Set((dashboard?.promptAnalysis ?? []).map((p) => p.prompt.trim().toLowerCase()));
    return set.size > 0 ? set.size : null;
  }, [dashboard]);
  const promptTotal = portfolioTotal ?? distinctPromptTotal ?? totalPrompts;

  const scanDay = formatDay(dashboard?.lastScanAt);
  const noScanYet = Boolean(dashboard) && dashboard!.scanCount === 0 && dashboard!.lastScanAt === null;
  const scopeBits: string[] = [];
  if (dashboard?.brandName) scopeBits.push(dashboard.brandName);
  if (scanDay) scopeBits.push(`from the ${scanDay} scan`);
  if (data) {
    let openBit = `${openRows.length} open`;
    if (summary.touched > 0 && promptTotal) openBit += `, touching ${summary.touched} of your ${promptTotal} tracked prompts`;
    scopeBits.push(openBit);
  }


  const listReady = !loading && !loadError;
  const kpiReady = !loading && !loadError && data !== null;

  function renderRow(row: OpportunityRow) {
    return (
      <tr
        key={row.id}
        className="rc-row"
        tabIndex={0}
        role="button"
        aria-label={`Open ${row.title}`}
        onClick={() => void openCard(row)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            void openCard(row);
          }
        }}
      >
        <td className="rc-c-title">
          <span>{row.title}</span>
        </td>
        <td>
          <span className="rc-act">
            <span>{row.actionLabel}</span>
            <span className="rc-asset">{assetFor(row)}</span>
          </span>
        </td>
        <td>
          <span className="rc-pri">
            <span className="rc-pri-l">
              <i className={`rd-dot ${priorityDot(row.displayPriority)}`} style={priorityDot(row.displayPriority) ? undefined : { background: "var(--rd-t3)" }} />
              {row.displayPriority}
            </span>
          </span>
        </td>
        <td><span className="rc-conf"><i className={`rd-dot ${confDot(row.confidence)}`} />{cap(row.confidence)}</span></td>
        <td>{promptCount(row) > 0 ? promptCount(row) : "–"}</td>
        <td className="rc-chev"><i className="ti ti-chevron-right" aria-hidden="true" /></td>
      </tr>
    );
  }

  function renderRowTable(list: OpportunityRow[]) {
    return (
      <div className="rc-tw">
        <table className="rc-tbl">
          <colgroup>
            <col />
            <col style={{ width: 190 }} />
            <col style={{ width: 124 }} />
            <col style={{ width: 108 }} />
            <col style={{ width: 68 }} />
            <col style={{ width: 28 }} />
          </colgroup>
          <thead>
            <tr>
              <th>Recommendation</th>
              <th>Action</th>
              <th>Priority</th>
              <th>Confidence</th>
              <th>Prompts</th>
              <th />
            </tr>
          </thead>
          <tbody>{list.map((row) => renderRow(row))}</tbody>
        </table>
      </div>
    );
  }


  /** Topic opportunities: where competitors appear and you don't, by topic. Each prompt links to its card. */
  function renderTopics() {
    const topics = (data?.topics ?? []).filter((tp) => tp.prompts.length > 0);
    if (!kpiReady || topics.length === 0) return null;
    const cardFor = (prompt: string) => {
      const k = prompt.trim().toLowerCase();
      return openRows.find((r) => (r.affectedPrompts ?? []).some((p) => p.trim().toLowerCase() === k)) ?? null;
    };
    return (
      <div className="rd-s">
        <div className="rd-sh">
          <div>
            <h2>Topic opportunities</h2>
            <p>Prompts in each topic where competitors appear and you don&apos;t.</p>
          </div>
        </div>
        <div className="rd-cd rc-topics">
          {topics.map((tp) => {
            const open = openTopic === tp.topic;
            return (
              <div key={tp.topic} className="rc-topic">
                <button type="button" className="rc-topic-h" aria-expanded={open} onClick={() => setOpenTopic(open ? null : tp.topic)}>
                  <i className={`ti ${open ? "ti-chevron-down" : "ti-chevron-right"}`} aria-hidden="true" />
                  <b>{tp.label}</b>
                  <span className="rc-r-track"><i style={{ width: `${Math.max(0, Math.min(100, tp.mentionRate))}%` }} /></span>
                  <span className="rc-topic-v">{tp.mentionRate}% of answers name you</span>
                  <span className="rd-note">{plural(tp.prompts.length, "opportunity", "opportunities")}</span>
                </button>
                {open ? (
                  <ul className="rc-ev rc-topic-list">
                    {tp.prompts.map((pr) => {
                      const card = cardFor(pr.prompt);
                      return (
                        <li key={pr.prompt}>
                          <span>
                            {card ? (
                              <button type="button" className="rd-link" onClick={() => void openCard(card)}>{pr.prompt}</button>
                            ) : (
                              pr.prompt
                            )}
                          </span>
                          <em>
                            {[pr.competitors.join(", "), pr.engines.map(engineName).join(", ")].filter(Boolean).join(" · ")}
                          </em>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  /** Patterns the analysis found with no specific change to recommend (shown, never as cards). */


  function renderBrief(row: OpportunityRow) {
    const brief = briefs[row.id] ?? row.brief;
    const meta = briefMeta[row.id];
    const briefError = briefErrors[row.id];
    if (briefLoading === row.id) {
      return (
        <p className="rd-note">
          <NarratedLine
            steps={[
              "Reading the recommendation...",
              "Studying the evidence...",
              "Reading the current pages...",
              "Building the recommendation...",
              "Polishing...",
            ]}
            intervalMs={2800}
          />
        </p>
      );
    }
    if (briefError) {
      return (
        <div>
          <p className="rc-inline-err" role="alert">{briefError}</p>
          <button
            type="button"
            className="rd-btn"
            onClick={() => {
              const failed = briefErrorModes[row.id];
              void generateBriefFor(
                row,
                failed?.regenerate ?? Boolean(row.brief ?? briefs[row.id]),
                failed?.staleRefresh ?? false
              );
            }}
          >
            Retry generation
          </button>
        </div>
      );
    }
    if (!brief) {
      return (
        <div className="rc-brief-empty">
          <p>No brief has been generated yet.</p>
          <button
            type="button"
            className="rd-btn"
            onClick={() => void generateBriefFor(row)}
            disabled={row.id.startsWith("mem-")}
          >
            Generate brief
          </button>
        </div>
      );
    }
    const words = brief.split(/\s+/).length;
    const generatedAt = meta?.generatedAt ?? row.briefGeneratedAt;
    const regeneratedAt = meta?.regeneratedAt ?? row.briefRegeneratedAt;
    const pasteReady = pasteReadyPassages(brief);
    // Dry-run brands (opens limit 100) have no weekly regeneration limit.
    const regenUsedThisWeek = Boolean(
      (quota?.opensLimit ?? 0) < 100 &&
      regeneratedAt &&
        new Date(regeneratedAt) >=
          (() => {
            const d = new Date();
            const day = d.getUTCDay();
            d.setUTCDate(d.getUTCDate() - (day === 0 ? 6 : day - 1));
            d.setUTCHours(0, 0, 0, 0);
            return d;
          })()
    );
    // Sectioned briefs (2026-10-09): the first block (title and priority) is the lead.
    let firstBreak = brief.startsWith("Recommendation: ") && brief.includes("\n\n") ? brief.indexOf("\n\n") : -1;
    for (let i = 40; firstBreak < 0 && i < brief.length - 1; i++) {
      if (
        "!?.".includes(brief[i]) &&
        brief[i + 1] === " " &&
        brief.slice(i - 3, i + 1).toLowerCase() !== "e.g." &&
        brief.slice(i - 3, i + 1).toLowerCase() !== "i.e."
      ) {
        firstBreak = i + 1;
        break;
      }
    }
    const lead = firstBreak > 0 ? brief.slice(0, firstBreak) : brief;
    const rest = firstBreak > 0 ? brief.slice(firstBreak).trim() : "";
    return (
      <div className="rc-brief">
        {row.briefStale && !(meta?.updatedAt && meta.cardVersion === row.lastSeenAt) ? (
          <p className="rc-stale">
            This brief was written before the recommendation changed.{" "}
            <button type="button" className="rd-link" onClick={() => void generateBriefFor(row, true, true)} disabled={briefLoading === row.id}>
              Refresh it
            </button>{" "}
            (does not use your weekly regenerate)
          </p>
        ) : null}
        <p className="rd-note" role="status" aria-live="polite">
          Structured from this card and its verified evidence. {plural(row.evidence.length, "evidence item")}
          {row.affectedTopic ? ` · Topic: ${row.affectedTopic}` : ""}
          {row.affectedCompetitor ? ` · Competitor: ${row.affectedCompetitor}` : ""}
        </p>
        {pasteReady.length > 0 ? (
          <section className="rc-paste" aria-label="Paste-ready copy">
            <h4>Paste-ready copy</h4>
            {pasteReady.map((copy, index) => {
              const copyId = `${row.id}:paste:${index}`;
              return (
                <div className="rc-paste-item" key={copyId}>
                  <p>{copy}</p>
                  <button type="button" className="rd-btn" onClick={() => void copyBrief(copyId, copy)}>
                    {copied === copyId ? "Copied" : "Copy wording"}
                  </button>
                </div>
              );
            })}
          </section>
        ) : null}
        <p className="rc-brief-lead">{lead}</p>
        {rest ? (
          <details className="rc-brief-more">
            <summary>Full brief</summary>
            <div>{rest}</div>
          </details>
        ) : null}
        <div className="rc-brief-foot">
          <span className="rd-note">
            {words} words · about {Math.max(1, Math.round(words / 220))} min read
            {generatedAt ? ` · Generated ${new Date(generatedAt).toLocaleDateString()}` : ""}
          </span>
          <span className="rc-brief-acts">
            <button type="button" className="rd-btn" onClick={() => void copyBrief(row.id, brief)}>
              {copied === row.id ? "Copied" : "Copy brief"}
            </button>
            {row.briefStale && !(meta?.updatedAt && meta.cardVersion === row.lastSeenAt) ? null : (
              <button
                type="button"
                className="rd-btn"
                onClick={() => void generateBriefFor(row, true)}
                disabled={regenUsedThisWeek || briefLoading === row.id}
                title="Regenerate this structured brief"
              >
                {regenUsedThisWeek ? "Regenerated this week" : (quota?.opensLimit ?? 0) >= 100 ? "Regenerate" : "Regenerate (1 per week)"}
              </button>
            )}
          </span>
        </div>
      </div>
    );
  }

  function renderDrawer(row: OpportunityRow) {
    const evidence = (row.evidence ?? []) as Array<Record<string, string>>;
    const evidencePrompts = evidence.filter((e) => e.prompt);
    const n = promptCount(row);
    const group = typeGroupOf(row);
    const first = formatDay(row.firstDetectedAt, false);
    const canAct = ["detected", "viewed", "in_progress"].includes(row.status);
    return (
      <div className="rc-scrim" role="presentation" onClick={() => setExpanded(null)}>
        <aside className="rc-drawer" role="dialog" aria-modal="true" aria-labelledby="recommendation-drawer-title" onClick={(e) => e.stopPropagation()}>
          <div className="rc-d-head">
            <div className="rc-d-top">
              <span className="rd-note">{group.label}{first ? ` · first seen ${first}` : ""}</span>
              <button ref={drawerCloseRef} type="button" className="rc-x" aria-label="Close" onClick={() => setExpanded(null)}>
                <i className="ti ti-x" aria-hidden="true" />
              </button>
            </div>
            <h2 id="recommendation-drawer-title" className="rc-d-title">{row.title}</h2>
            <p className="rv-d-meta">
              <b className={row.displayPriority === "Critical" ? "is-crit" : undefined}>{critLabel(row)}</b>
              {n > 0 ? ` · reaches ${plural(n, "prompt")}` : ""}
              {` · ${({ detected: "To do", viewed: "To do", in_progress: "In progress", fixed: "Done", dismissed: "Dismissed" } as Record<string, string>)[row.status] ?? cap(row.status)}`}
            </p>
            {row.grounding?.earlySignal ? (
              <p className="rc-early"><b>Early signal.</b> {row.grounding.earlySignal}</p>
            ) : null}
          </div>

          <div className="rc-d-body">
            <section className="rc-sec">
              <h3>What to do</h3>
              <p className="rc-strong">{row.recommendation}</p>
              {row.fixSteps.length > 0 ? (
                <ol className="rc-ol">
                  {row.fixSteps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              ) : null}
              {row.blockedBy ? <p className="rd-note">Blocked by: {row.blockedBy}</p> : null}
            </section>

            {(row.grounding?.placementUrls ?? []).length > 0 ? (
              <section className="rc-sec">
                <h3>{(row.grounding?.placementUrls ?? []).length === 1 ? "The page to get added to" : "The pages to get added to"}</h3>
                <ul className="rc-ev">
                  {(row.grounding?.placementUrls ?? []).map((u) => (
                    <li key={u}>
                      <a className="rc-asset" href={u} target="_blank" rel="noopener noreferrer">{u.replace(/^https?:\/\//, "")}</a>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {evidence.length > 0 ? (
              <section className="rc-sec">
                <h3>{evidencePrompts.length > 0 ? "Prompts behind it" : "Evidence behind it"}</h3>
                <ul className="rc-ev">
                  {evidence.map((e, index) => (
                    <li key={index}>
                      <span>{e.prompt ?? e.url ?? e.competitor ?? e.topic ?? e.citation}</span>
                      <em>
                        {e.prompt
                          ? enginesText(e.platform)
                          : [enginesText(e.platform), e.citation].filter(Boolean).join(" · ")}
                      </em>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {row.whyThisExists ? (
              <section className="rc-sec">
                <h3>Why it matters</h3>
                <p>{row.whyThisExists}</p>
              </section>
            ) : null}

            <section className="rc-sec">
              <h3>Brief</h3>
              {renderBrief(row)}
            </section>
          </div>

          <div className="rc-d-foot">
            {canAct ? (
              <>
                <button type="button" className="rc-fill" onClick={() => void act(row, "fixed")} disabled={acting === row.id}>
                  {row.fixedButtonLabel}
                </button>
                {row.status !== "in_progress" ? (
                  <button type="button" className="rd-btn rc-big" onClick={() => void act(row, "in_progress")} disabled={acting === row.id}>
                    Start working
                  </button>
                ) : null}
                <button type="button" className="rc-quiet" onClick={() => void act(row, "dismissed")} disabled={acting === row.id}>
                  Not relevant
                </button>
              </>
            ) : (
              <>
                <span className="rd-note">{row.status === "fixed" ? "Marked done" : cap(row.status)}</span>
                {row.status === "fixed" && onOpenTasks ? (
                  <button type="button" className="rd-btn rc-big" onClick={onOpenTasks}>
                    View task and trend
                  </button>
                ) : null}
              </>
            )}
          </div>
        </aside>
      </div>
    );
  }

  function renderDoneList() {
    return (
      <div className="rd-cd rc-done">
        {rows.map((row) => {
          const info = taskInfo[row.id];
          const day = formatDay(row.fixedAt, false);
          const kindText = info?.kind === "final" ? "Day 60, final" : info?.kind === "interim" ? "Day 28, early signal" : null;
          return (
            <button key={row.id} type="button" className="rc-done-row" onClick={() => void openCard(row)}>
              <span className="rc-done-main">
                <span className="rc-mini-t">{row.title}</span>
                <span className="rd-note">
                  {[
                    day ? `Marked done ${day}` : null,
                    kindText,
                    info?.measured ? `mentions on the ${plural(promptCount(row), "prompt")} it touched` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <span className="rc-done-res">
                {info?.measured ? `${info.before}% → ${info.after}%` : info ? "Not measured yet" : "No data"}
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  function renderListBody() {
    if (loading) {
      return (
        <div className="rd-cd rc-skel-card" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="rc-skel-row">
              <span className="rd-sk" style={{ width: "46%" }} />
              <span className="rd-sk" style={{ width: 90 }} />
              <span className="rd-sk" style={{ width: 60 }} />
              <span className="rd-sk" style={{ width: 50 }} />
              <span className="rd-sk" style={{ width: 60 }} />
            </div>
          ))}
        </div>
      );
    }
    if (loadError) {
      return (
        <div className="rd-cd rd-err">
          <div>
            <div className="rc-strong">This list couldn&apos;t load</div>
            <div>Your other pages are unaffected.</div>
          </div>
          <button
            type="button"
            className="rd-link"
            onClick={() => {
              setLoading(true);
              void load();
            }}
          >
            Try again
          </button>
        </div>
      );
    }
    if (tab === "done" && rows.length === 0 && tabCounts.done === 0) {
      return (
        <div className="rd-cd rd-empty rc-center">
          <div className="rc-strong">Nothing marked done yet</div>
          <div>When you mark one done, we compare visibility on the prompts it touches at day 28 (early signal) and day 60 (final).</div>
        </div>
      );
    }
    if (rows.length === 0) {
      const filtered = lens !== "all" || search.trim() !== "";
      return (
        <div className="rd-cd rd-empty rc-center">
          <div className="rc-strong">
            {filtered ? "No recommendations match these filters" : tab === "todo" ? "Nothing open right now" : "Nothing here"}
          </div>
          <div>
            {filtered
              ? "Clear the search or switch to All."
              : tab === "todo"
                ? "Detection runs again after each scan. Anything you finished is under Done."
                : "Recommendations you move here will appear in this list."}
          </div>
        </div>
      );
    }
    if (tab === "done") return renderDoneList();
    if (grouping === "flat") {
      return <div className="rd-cd">{renderRowTable(rows)}</div>;
    }
    return (
      <div className="rc-groups">
        {groups.map((g, gi) => {
          const promptsInGroup = new Set(
            g.rows.flatMap((r) => (r.affectedPrompts ?? []).map((x) => x.trim().toLowerCase()))
          ).size;
          const defaultOpen = gi < 3 && g.rows.length > 1;
          const isOpen = collapsed[g.key] === undefined ? defaultOpen : !collapsed[g.key];
          const limit = gi === 0 ? 5 : 3;
          const expandedAll = showAll[g.key] === true;
          const visible = expandedAll ? g.rows : g.rows.slice(0, limit);
          const meta = [
            plural(g.rows.length, "recommendation"),
            promptsInGroup > 0 ? plural(promptsInGroup, "prompt") : null,
            grouping === "type" ? (g.note ?? null) : null,
          ]
            .filter(Boolean)
            .join(" · ");
          return (
            <div key={g.key} className="rd-cd rc-group">
              <button
                type="button"
                className="rc-gh"
                aria-expanded={isOpen}
                onClick={() => setCollapsed((prev) => ({ ...prev, [g.key]: isOpen }))}
              >
                <i className={`ti ${isOpen ? "ti-chevron-down" : "ti-chevron-right"}`} aria-hidden="true" />
                <b>{g.label}</b>
                <span>{meta}</span>
              </button>
              {isOpen ? (
                <>
                  {renderRowTable(visible)}
                  {g.rows.length > limit ? (
                    <div className="rc-more">
                      <button
                        type="button"
                        className="rd-link"
                        onClick={() => setShowAll((prev) => ({ ...prev, [g.key]: !expandedAll }))}
                      >
                        {expandedAll ? "Show fewer" : `Show ${g.rows.length - limit} more`}
                      </button>
                    </div>
                  ) : null}
                </>
              ) : null}
            </div>
          );
        })}
      </div>
    );
  }

  const gateNote =
    lockedCount > 0 ? (
      PLAN_GATE_ENABLED ? (
        <div className="rd-cd rc-locked">
          <span>{lockedCount} more detected</span>
          <span className="rd-link" aria-disabled="true">Unlock with Pro</span>
        </div>
      ) : (
        <p className="rd-note rc-locked-note">{lockedCount} more detected. Their detail opens as your weekly opens reset.</p>
      )
    ) : null;

  const statusTabs: Array<[StatusTab, string, number]> = [
    ["todo", "To do", tabCounts.todo],
    ["progress", "In progress", tabCounts.progress],
    ["done", "Done", tabCounts.done],
    ["dismissed", "Dismissed", tabCounts.dismissed],
  ];


  /* 2026-11 revamp to the Claude Design reference (recommendations.zip). */
  function critLabel(row: OpportunityRow): string {
    if (row.displayPriority === "Critical") return "Critical";
    if (row.displayPriority === "Strategic") return "High";
    if (row.displayPriority === "Early signal") return "Early signal";
    return "Normal";
  }
  function enginesOf(row: OpportunityRow): number {
    const evidence = (row.evidence ?? []) as Array<Record<string, string>>;
    return new Set(
      evidence.flatMap((e) => String(e.platform ?? "").split(",").map((x) => x.trim())).filter(Boolean)
    ).size;
  }
  function kindColor(row: OpportunityRow): string {
    return seriesColor(Math.max(0, TYPE_ORDER.indexOf(typeGroupOf(row).key)) % 5);
  }

  function renderRevamp() {
    const todo = openRows.filter((r) => r.status === "detected" || r.status === "viewed");
    const ranked = [...todo].sort(
      (a, b) =>
        Number(b.displayPriority === "Critical") - Number(a.displayPriority === "Critical") ||
        promptCount(b) - promptCount(a) ||
        b.rankScore - a.rankScore
    );
    const next = ranked[0] ?? null;
    const measured = Object.values(taskInfo).filter((t) => t.measured && t.before !== null && t.after !== null);
    const lift =
      measured.length > 0
        ? measured.reduce((s, t) => s + ((t.after as number) - (t.before as number)), 0) / measured.length
        : null;
    const q = search.trim().toLowerCase();
    const list = (tab === "todo" ? ranked : rows).filter(
      (r) =>
        !q ||
        [r.title, r.recommendation, r.affectedCompetitor, r.affectedUrl, r.affectedTopic]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q))
    );
    const maxPrompts = Math.max(1, ...list.map(promptCount));
    const kinds = new Map<string, { label: string; color: string }>();
    for (const r of list) kinds.set(typeGroupOf(r).key, { label: typeGroupOf(r).label, color: kindColor(r) });

    return (
      <>
        <div className="rd-sh rc-summary-h"><div><h2>Next step</h2></div></div>
        <div className="rv-top">
          <div className="rd-cd rv-next">
            {!kpiReady ? (
              <span className="rd-sk" style={{ width: "60%" }} />
            ) : next ? (
              <>
                <p className="rv-over">Do this next</p>
                <h3 className="rv-next-t">{next.title}</h3>
                <div className="rv-stats">
                  <div><b>{promptCount(next) > 0 ? promptCount(next) : "–"}</b><span>prompts it reaches</span></div>
                  <div><b>{enginesOf(next) > 0 ? enginesOf(next) : "–"}</b><span>engines</span></div>
                  <div><b className={next.displayPriority === "Critical" ? "is-crit" : undefined}>{critLabel(next)}</b><span>criticality</span></div>
                </div>
                <div className="rv-actions">
                  <button type="button" className="rc-fill" disabled={acting === next.id} onClick={() => void act(next, "in_progress")}>
                    <i className="ti ti-check" aria-hidden="true" /> Start working
                  </button>
                  <button type="button" className="rd-btn rc-big" onClick={() => void openCard(next)}>See why</button>
                </div>
              </>
            ) : (
              <>
                <p className="rv-over">Do this next</p>
                <h3 className="rv-next-t">Nothing open right now</h3>
              </>
            )}
          </div>
          <div className="rd-cd rv-prog">
            <h3>Progress</h3>
            <dl>
              <dt>Open</dt><dd>{kpiReady ? openRows.length : "–"}</dd>
              <dt>Critical</dt><dd className={summary.critical.length > 0 ? "is-crit" : undefined}>{kpiReady ? summary.critical.length : "–"}</dd>
              <dt>In progress</dt><dd>{kpiReady ? tabCounts.progress : "–"}</dd>
              <dt>Done</dt>
              <dd>
                {kpiReady ? tabCounts.done : "–"}
                {lift !== null ? (
                  <em className={lift >= 0 ? "is-up" : "is-down"}>
                    {lift >= 0 ? "▲" : "▼"} {Math.abs(lift).toFixed(1)} pts measured
                  </em>
                ) : null}
              </dd>
            </dl>
          </div>
        </div>

        <div className="rd-s" ref={listRef}>
          <div className="rd-sh"><div><h2>All recommendations</h2></div></div>
          <div className="rd-cd rv-list">
            <div className="rv-list-top">
              <div className="rc-seg" role="group" aria-label="Status">
                {statusTabs.map(([v, label, count]) => (
                  <button key={v} type="button" aria-pressed={tab === v} className={tab === v ? "on" : ""} onClick={() => { setTab(v); setLens("all"); }}>
                    {label}{kpiReady ? <em>{count}</em> : null}
                  </button>
                ))}
              </div>
              <label className="rc-search rv-search">
                <i className="ti ti-search" aria-hidden="true" />
                <input placeholder="Search" aria-label="Search recommendations" value={search} onChange={(e) => setSearch(e.target.value)} />
              </label>
              <span className="rv-legend">
                {[...kinds.values()].map((k) => (
                  <span key={k.label}><i style={{ background: k.color }} />{k.label}</span>
                ))}
              </span>
            </div>
            {!listReady || list.length === 0 ? (
              renderListBody()
            ) : (
              <>
                <div className="rv-row rv-head" aria-hidden="true">
                  <span /><span>Recommendation</span>
                  <span>{tab === "done" ? "Measured result" : "Prompts it reaches"}</span>
                  <span className="rv-crit">Criticality</span><span />
                </div>
                <ul className="rv-rows">
                  {list.map((row, i) => {
                    const n = promptCount(row);
                    const info = taskInfo[row.id];
                    const isNext = tab === "todo" && i === 0;
                    return (
                      <li key={row.id}>
                        <button type="button" className={`rv-row${isNext ? " is-next" : ""}`} onClick={() => void openCard(row)}>
                          <span className="rv-rank">{i + 1}</span>
                          <span className="rv-title">
                            <i style={{ background: kindColor(row) }} aria-hidden="true" />
                            <span>{row.title}</span>
                            {isNext ? <em>Next</em> : null}
                          </span>
                          {tab === "done" ? (
                            <span className="rv-res">
                              {info?.measured ? `${info.before}% → ${info.after}%` : info ? "Not measured yet" : "No data"}
                            </span>
                          ) : (
                            <span className="rv-reach">
                              <span className="rv-bar"><i style={{ width: `${(n / maxPrompts) * 100}%` }} /></span>
                              <span>{n > 0 ? plural(n, "prompt") : "Site check"}</span>
                            </span>
                          )}
                          <span className={`rv-crit${row.displayPriority === "Critical" ? " is-crit" : row.displayPriority === "Strategic" ? " is-high" : ""}`}>
                            {critLabel(row)}
                          </span>
                          <i className="ti ti-chevron-right rv-chev" aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
            {listReady ? gateNote : null}
          </div>
        </div>

        {renderTopics()}
      </>
    );
  }

  return (
    <div className="rd">
      <div className="rd-ttl">
        <div>
          <h1>Recommendations</h1>
          <p>What to change so AI assistants name you more often.</p>
          {scopeBits.length > 0 ? <p className="rd-note">{scopeBits.join(" · ")}</p> : null}
        </div>
        {!noScanYet ? (
          <button type="button" className="rd-btn" onClick={() => void refresh()} disabled={refreshing}>
            <i className="ti ti-refresh" aria-hidden="true" style={{ marginRight: 6 }} />
            {refreshing ? "Detecting..." : "Refresh recommendations"}
          </button>
        ) : null}
      </div>

      {error ? <div className="rd-cd rd-err rc-banner"><span>{error}</span></div> : null}
      {data && !storageOk ? (
        <div className="rd-cd rd-err rc-banner">
          <span>Results are not being saved. Apply the latest database migration to enable statuses and weekly quotas.</span>
        </div>
      ) : null}
      {notes.map((note) => (
        <p key={note} className="rd-note rc-banner">{note}</p>
      ))}
      {data?.analysis?.incomplete ? (
        <div className="rd-cd rc-banner rc-incomplete">
          <span>
            Early data: the latest scans have {plural(data.analysis.incomplete.answers, "AI answer")} from{" "}
            {plural(data.analysis.incomplete.engines, "AI engine")}. Recommendations below are early signals until scans reach at
            least 20 answers from 2 engines.
          </span>
        </div>
      ) : null}

      {noScanYet ? (
        <div className="rd-s">
          <div className="rd-cd rd-empty rc-center">
            <div className="rc-strong">No recommendations yet</div>
            <div>They are built from your first completed scan. Use Run a fresh check in the top bar.</div>
          </div>
        </div>
      ) : (
        <>
          {renderRevamp()}
        </>
      )}

      {expandedRow ? renderDrawer(expandedRow) : null}
    </div>
  );
}
