"use client";

import { apiFetch } from "@/lib/auth-client";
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
function pathOf(url: string): string {
  try {
    const u = new URL(url);
    return u.pathname === "/" ? u.hostname : u.pathname;
  } catch {
    return url;
  }
}

/** "0% across 39 recent answers" / "2 of 39 recent answers". */
function formatMetric(metric: { baseline: number | null; unit: "percent" | "count"; sampleCount: number }): string {
  if (typeof metric.baseline !== "number") return "no reading yet";
  if (metric.unit === "percent") {
    return metric.sampleCount > 0
      ? `${metric.baseline}% across ${plural(metric.sampleCount, "recent answer")}`
      : `${metric.baseline}%`;
  }
  return metric.sampleCount > 0 ? `${metric.baseline} of ${plural(metric.sampleCount, "recent answer")}` : String(metric.baseline);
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

interface SeriesPoint {
  date: string;
  value: number;
}

interface OpportunitiesPanelProps {
  onOpenTasks?: () => void;
  /** Unfiltered dashboard payload: scope line and the real visibility series. */
  dashboard?: DashboardPayload | null;
}

export function OpportunitiesPanel({ onOpenTasks, dashboard = null }: OpportunitiesPanelProps = {}) {
  const [data, setData] = useState<OpportunitiesPayload | null>(null);
  const [memoryCandidates, setMemoryCandidates] = useState<OpportunityRow[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [tab, setTab] = useState<StatusTab>("todo");
  const [lens, setLens] = useState<Lens>("all");
  const [grouping, setGrouping] = useState<Grouping>("type");
  const [sort, setSort] = useState<Sort>("impact");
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
  const activeAll = useMemo(
    () => (data && data.storageAvailable ? data.active : (memoryCandidates ?? [])),
    [data, memoryCandidates]
  );
  const resolvedAll = useMemo(() => (data && data.storageAvailable ? data.resolved : []), [data]);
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

  const lensCounts = useMemo(
    () => ({
      critical: tabRows.filter((r) => r.displayPriority === "Critical").length,
      strategic: tabRows.filter((r) => r.displayPriority === "Strategic").length,
    }),
    [tabRows]
  );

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
        const res = await apiFetch("/api/workspace/me");
        if (res.ok) {
          const json = await res.json();
          const q = Number(json.promptQuota);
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

  // Visibility series: the real published series in the payload, else the payload trend.
  const series: SeriesPoint[] = useMemo(() => {
    const pub = dashboard?.v3?.publishedSeries;
    if (pub && pub.length > 0) {
      return pub
        .filter((p) => Number.isFinite(p.visibility))
        .map((p) => ({ date: p.periodEnd, value: p.visibility }));
    }
    return (dashboard?.trend ?? [])
      .filter((p) => Number.isFinite(p.score))
      .map((p) => ({ date: p.date, value: p.score }));
  }, [dashboard]);

  const shipMarks = useMemo(
    () =>
      resolvedAll
        .filter((r) => r.status === "fixed" && r.fixedAt)
        .map((r) => ({ id: r.id, title: r.title, at: r.fixedAt as string })),
    [resolvedAll]
  );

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

  function goToList(next: Lens) {
    setTab("todo");
    setLens(next);
    setSearch("");
    listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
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

  function renderMiniCard(list: OpportunityRow[]) {
    return (
      <div className="rd-cd rc-mini">
        {list.map((row) => (
          <button key={row.id} type="button" className="rc-mini-row" onClick={() => void openCard(row)}>
            <span className="rc-mini-main">
              <span className="rc-mini-t">{row.title}</span>
              <span className="rc-asset">{row.actionLabel} · {assetFor(row)}</span>
            </span>
          </button>
        ))}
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
  function renderObservations() {
    const observations = data?.analysis?.observations ?? [];
    if (!kpiReady || observations.length === 0) return null;
    return (
      <div className="rd-s">
        <div className="rd-sh">
          <div>
            <h2>What we noticed</h2>
            <p>Patterns in your answers with no specific change to recommend yet.</p>
          </div>
        </div>
        <div className="rd-cd">
          <ul className="rc-ev rc-obs">
            {observations.map((o) => (
              <li key={o.text}>
                <span>{o.text}</span>
                {o.prompts.length > 0 ? <em>{plural(o.prompts.length, "prompt")}</em> : null}
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  function renderChart() {
    if (series.length === 0) return null;
    const latest = series[series.length - 1];
    const latestDay = formatDay(latest.date);
    if (series.length < 3) {
      return (
        <div className="rd-s">
          <div className="rd-sh">
            <div>
              <h2>Visibility over time</h2>
            </div>
          </div>
          <div className="rd-cd rc-bar-card">
            <div className="rc-r">
              <span className="rc-r-lab">{latestDay ? `Latest scan, ${latestDay}` : "Latest scan"}</span>
              <span className="rc-r-track"><i style={{ width: `${Math.max(0, Math.min(100, latest.value))}%` }} /></span>
              <span className="rc-r-val">{Math.round(latest.value)}%</span>
            </div>
          </div>
        </div>
      );
    }

    const W = 1080, H = 268, L = 48, R = 32, T = 28, B = 36;
    const pw = W - L - R, ph = H - T - B;
    const max = Math.max(...series.map((p) => p.value));
    const yMax = Math.max(60, Math.ceil(max / 20) * 20);
    const times = series.map((p) => new Date(p.date).getTime());
    const t0 = times[0], t1 = times[times.length - 1];
    const timeOk = times.every((t) => Number.isFinite(t)) && t1 > t0;
    const xOf = (i: number) => L + (timeOk ? ((times[i] - t0) / (t1 - t0)) * pw : (i / (series.length - 1)) * pw);
    const yOf = (v: number) => T + ph - (Math.max(0, Math.min(yMax, v)) / yMax) * ph;
    const pts = series.map((p, i) => ({ x: xOf(i), y: yOf(p.value), p }));
    const line = pts.map((q, i) => `${i === 0 ? "M" : "L"}${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(" ");
    const ticks: number[] = [];
    for (let v = 0; v <= yMax; v += 20) ticks.push(v);
    // Label from the right, skipping any date that would sit on top of the one after it.
    const showLabel = new Set<number>();
    let keptX = Infinity;
    for (let i = pts.length - 1; i >= 0; i--) {
      if (keptX - pts[i].x >= 72) {
        showLabel.add(i);
        keptX = pts[i].x;
      } else if (i === pts.length - 1) {
        showLabel.add(i);
        keptX = pts[i].x;
      }
    }
    const marks = timeOk
      ? shipMarks
          .map((m) => ({ ...m, t: new Date(m.at).getTime() }))
          .filter((m) => Number.isFinite(m.t) && m.t >= t0 && m.t <= t1)
          .sort((a, b) => a.t - b.t)
          .map((m) => ({ ...m, x: L + ((m.t - t0) / (t1 - t0)) * pw }))
      : [];
    const tintX = marks.length > 0 ? marks[0].x : null;
    return (
      <div className="rd-s">
        <div className="rd-sh">
          <div>
            <h2>Visibility over time</h2>
            {marks.length > 0 ? (
              <p>Dashed lines mark the day you marked a recommendation done. Movement is observed next to the action, not proof it caused the change.</p>
            ) : null}
          </div>
        </div>
        <div className="rd-cd rc-chart">
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Visibility across completed scans" className="rc-svg">
            {ticks.map((v) => (
              <g key={v}>
                <line x1={L} x2={W - R} y1={yOf(v)} y2={yOf(v)} className="rc-grid" />
                <text x={L - 10} y={yOf(v) + 4} textAnchor="end" className="rc-ax">{v}%</text>
              </g>
            ))}
            {tintX !== null ? <rect x={tintX} y={T} width={W - R - tintX} height={ph} className="rc-tint" /> : null}
            {marks.map((m, i) => (
              <g key={m.id}>
                <line x1={m.x} x2={m.x} y1={T} y2={T + ph} className="rc-ship" />
                <text x={m.x + 6} y={T + 12 + (i % 2) * 14} className="rc-shiplab">
                  {`Shipped: ${m.title.length > 34 ? `${m.title.slice(0, 33)}...` : m.title}`}
                </text>
              </g>
            ))}
            <path d={line} className="rc-line" fill="none" />
            {pts.map((q, i) => {
              const last = i === pts.length - 1;
              return (
                <g key={`${q.p.date}-${i}`}>
                  <circle cx={q.x} cy={q.y} r={last ? 4.5 : 3.5} className={last ? "rc-pt-last" : "rc-pt"} />
                  {last ? <text x={q.x} y={q.y - 12} textAnchor="end" className="rc-val">{Math.round(q.p.value)}%</text> : null}
                  {showLabel.has(i) ? (
                    <text x={q.x} y={H - 10} textAnchor={i === 0 ? "start" : last ? "end" : "middle"} className="rc-ax">
                      {formatDay(q.p.date, false) ?? ""}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    );
  }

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
    // Evidence rows may carry several engines in one string ("claude, gemini").
    const engines = new Set(
      evidence.flatMap((e) => String(e.platform ?? "").split(",").map((x) => x.trim())).filter(Boolean)
    );
    const n = promptCount(row);
    const sources = row.grounding?.competitorSources ?? [];
    const target =
      row.grounding?.matchedUrls && row.grounding.matchedUrls.length > 0
        ? row.grounding.matchedUrls.map(pathOf).join(", ")
        : row.affectedUrl
          ? pathOf(row.affectedUrl)
          : row.affectedPlatform
            ? engineName(row.affectedPlatform)
            : assetFor(row);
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
            {row.grounding?.mode === "improve" || row.grounding?.mode === "consolidate" ? (
              <div className="rc-d-asset">
                {row.grounding.mode === "improve" ? "Page to improve: " : "Pages to consolidate: "}
                <span className="rc-asset">{row.grounding.matchedUrls.map(pathOf).join(", ")}</span>
              </div>
            ) : row.grounding?.placementUrls && row.grounding.placementUrls.length > 0 ? (
              <div className="rc-d-asset">Get added to: <span className="rc-asset">{assetFor(row)}</span></div>
            ) : (
              <div className="rc-d-asset">Asset to create: <span className="rc-asset">{assetFor(row)}</span></div>
            )}
            {row.grounding?.earlySignal ? (
              <p className="rc-early"><b>Early signal.</b> {row.grounding.earlySignal}</p>
            ) : null}
            <div className="rc-d-meta">
              <span className="rc-pri-l">
                <i className={`rd-dot ${priorityDot(row.displayPriority)}`} style={priorityDot(row.displayPriority) ? undefined : { background: "var(--rd-t3)" }} />
                {row.displayPriority}
              </span>
              <span>{row.actionLabel}</span>
              <span className="rc-conf"><i className={`rd-dot ${confDot(row.confidence)}`} />{cap(row.confidence)}</span>
              <span>{row.recommendedOwner}</span>
            </div>
          </div>

          <div className="rc-d-body">
            <section className="rc-sec">
              <h3>At a glance</h3>
              <dl className="rc-glance">
                <dt>Action</dt>
                <dd>{row.actionLabel}{row.grounding?.mode === "improve" ? ", improve an existing page" : row.grounding?.mode === "consolidate" ? ", merge existing pages" : row.grounding?.mode === "create" ? ", create a page" : ""}</dd>
                <dt>Target</dt>
                <dd className="rc-asset">{target}</dd>
                <dt>Reason</dt>
                <dd>{row.whyThisExists || row.title}</dd>
                <dt>Evidence</dt>
                <dd>
                  {n > 0 ? plural(n, "prompt") : "Site check"}
                  {engines.size > 0 ? ` on ${plural(engines.size, "AI engine")}` : ""}
                </dd>
                {row.grounding ? (
                  <>
                    <dt>Today</dt>
                    <dd>{row.grounding.metric.name}: {formatMetric(row.grounding.metric)}</dd>
                    <dt>Review</dt>
                    <dd>
                      Check it is live within {plural(row.grounding.checkpointDays, "day")} of marking it done; judge the
                      result after {plural(row.grounding.evaluateDays, "day")}
                    </dd>
                  </>
                ) : null}
              </dl>
            </section>

            {(row.grounding?.benchmarks ?? []).length > 0 ? (
              <section className="rc-sec">
                <h3>Pages AI engines cite instead of you</h3>
                <p className="rd-note">Your page has to answer these prompts better than these do. Use them as the bar, never copy them.</p>
                <ul className="rc-ev">
                  {(row.grounding?.benchmarks ?? []).map((b) => (
                    <li key={b.url}>
                      <span className="rc-asset">{b.domain}{pathOf(b.url) === b.domain ? "" : pathOf(b.url)}</span>
                      <em>cited {plural(b.citations, "time")}</em>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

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

            {row.grounding?.hostedBy ? (
              <section className="rc-sec">
                <h3>Published by a competitor</h3>
                <p>
                  {row.grounding.hostedBy} publishes this page. Vendors often list rivals to rank for these searches, so asking to
                  be included is still worth it, but they decide. That is why it ranks below work on your own site.
                </p>
              </section>
            ) : null}

            {sources.length > 0 ? (
              <section className="rc-sec">
                <h3>{row.affectedCompetitor && row.gapType !== "work" ? `${row.affectedCompetitor}'s own pages AI engines cite` : "Competitor pages AI engines cite"}</h3>
                <p className="rd-note">These are the pages your page has to beat. A competitor will not list you, so this is evidence, not an outreach target.</p>
                <ul className="rc-ev">
                  {sources.map((s) => (
                    <li key={s.domain}>
                      <span>{s.domain}</span>
                      <em>
                        {[s.prompts.length > 0 ? plural(s.prompts.length, "prompt") : "", s.engines.map(engineName).join(", ")]
                          .filter(Boolean)
                          .join(" · ")}
                      </em>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {row.expectedOutcome || n > 0 ? (
              <section className="rc-sec">
                <h3>What you can get</h3>
                <ul className="rc-ul">
                  {row.expectedOutcome ? <li>{row.expectedOutcome}</li> : null}
                  {n > 0 ? (
                    <li>
                      Reaches {n}{promptTotal ? ` of your ${promptTotal}` : ""} {n === 1 && !promptTotal ? "prompt" : "prompts"}
                      {engines.size > 0 ? `, on ${plural(engines.size, "AI engine")}` : ""}
                    </li>
                  ) : null}
                </ul>
              </section>
            ) : null}

            {row.whyThisExists ? (
              <section className="rc-sec">
                <h3>Why this exists</h3>
                <p>{row.whyThisExists}</p>
              </section>
            ) : null}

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

            {evidence.length > 0 ? (
              <section className="rc-sec">
                <h3>
                  {evidencePrompts.length > 0 ? `The ${plural(evidencePrompts.length, "prompt")} behind it` : "The evidence behind it"}
                  {row.confidenceSources ? <span className="rc-h-sub"> · {row.confidenceSources}</span> : null}
                </h3>
                <ul className="rc-ev">
                  {evidence.slice(0, 8).map((e, index) => (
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

            <section className="rc-sec">
              <h3>Why this priority</h3>
              <p className="rd-note">
                Priority is this card&apos;s share of what you can win back across your tracked prompts: how close each prompt is
                to a buying decision, how many AI engines name a competitor instead of you, and how much of the result is in
                your own hands. Critical means at least half the impact of your top recommendation. Early signal means we could
                not fully verify it yet; the reason is shown at the top of the card.
              </p>
            </section>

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
  const lensTabs: Array<[Lens, string, number | null]> = [
    ["all", "All", null],
    ["critical", "Critical", lensCounts.critical],
    ["strategic", "Strategic", lensCounts.strategic],
  ];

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
          <div className="rc-kp">
            {loading ? (
              [0, 1, 2, 3].map((i) => (
                <div key={i} className="rd-cd rc-kc" aria-hidden="true">
                  <span className="rd-sk" style={{ width: 60 }} />
                  <span className="rd-sk" style={{ width: 48, height: 28 }} />
                  <span className="rd-sk" style={{ width: "70%" }} />
                </div>
              ))
            ) : (
              <>
                <div className="rd-cd rc-kc" style={{ ["--rc-mk" as string]: "var(--rd-vis)" }}>
                  <div className="rc-kh"><span><i className="rc-mk" />Open</span></div>
                  <div className={`rc-kv${kpiReady ? "" : " is-none"}`}>{kpiReady ? openRows.length : "–"}</div>
                  <div className="rc-ks">{kpiReady ? `Across ${plural(summary.types, "type")} of change` : "Could not load"}</div>
                </div>
                <div className="rd-cd rc-kc" style={{ ["--rc-mk" as string]: "var(--rd-rank)" }}>
                  <div className="rc-kh">
                    <span><i className="rc-mk" />Critical</span>
                    {kpiReady && summary.critical.length > 0 ? <button type="button" className="rd-link" onClick={() => goToList("critical")}>View</button> : null}
                  </div>
                  <div className={`rc-kv${kpiReady ? "" : " is-none"}`}>{kpiReady ? summary.critical.length : "–"}</div>
                  <div className="rc-ks">The biggest share of what you can win back</div>
                </div>
                <div className="rd-cd rc-kc" style={{ ["--rc-mk" as string]: "var(--rd-sov)" }}>
                  <div className="rc-kh">
                    <span><i className="rc-mk" />Strategic</span>
                    {kpiReady && summary.strategic.length > 0 ? <button type="button" className="rd-link" onClick={() => goToList("strategic")}>View</button> : null}
                  </div>
                  <div className={`rc-kv${kpiReady ? "" : " is-none"}`}>{kpiReady ? summary.strategic.length : "–"}</div>
                  <div className="rc-ks">Next after the critical ones</div>
                </div>
                <div className="rd-cd rc-kc" style={{ ["--rc-mk" as string]: "var(--rd-cit)" }}>
                  <div className="rc-kh"><span><i className="rc-mk" />Done</span></div>
                  <div className={`rc-kv${kpiReady ? "" : " is-none"}`}>{kpiReady ? tabCounts.done : "–"}</div>
                  <div className="rc-ks">Measured 28 days after you mark one done</div>
                </div>
              </>
            )}
          </div>

          {kpiReady && summary.start.length > 0 ? (
            <div className="rd-s">
              <div className="rd-sh">
                <div><h2>Start here</h2><p>The {summary.start.length === 1 ? "recommendation" : `${summary.start.length} recommendations`} with the most to win back.</p></div>
              </div>
              {renderMiniCard(summary.start)}
            </div>
          ) : null}

          {renderObservations()}

          {renderTopics()}

          {renderChart()}

          <div className="rd-s" ref={listRef}>
            <div className="rd-sh">
              <div>
                <h2>All recommendations</h2>
                {grouping === "type" && tab !== "done" ? <p>Grouped by the asset you would build. Ordered by priority within each group.</p> : null}
              </div>
            </div>

            {PLAN_GATE_ENABLED && quota && quota.opensLimit < 100 ? (
              <div className="rd-cd rc-meter">
                <span>{quota.opensUsed} of {quota.opensLimit} opens used this week · resets Monday</span>
                <span>{cap(quota.plan)} plan</span>
              </div>
            ) : null}

            <div className="rc-tools">
              <div className="rc-seg" role="group" aria-label="Status">
                {statusTabs.map(([v, label, count]) => (
                  <button key={v} type="button" aria-pressed={tab === v} className={tab === v ? "on" : ""} onClick={() => setTab(v)}>
                    {label}{kpiReady ? <em>{count}</em> : null}
                  </button>
                ))}
              </div>
              {tab !== "done" ? (
                <div className="rc-seg" role="group" aria-label="Lens">
                  {lensTabs.map(([v, label, count]) => (
                    <button key={v} type="button" aria-pressed={lens === v} className={lens === v ? "on" : ""} onClick={() => setLens(v)}>
                      {label}{count !== null && kpiReady ? <em>{count}</em> : null}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            {tab !== "done" ? (
              <div className="rc-tools">
                <div className="rc-seg" role="group" aria-label="Grouping">
                  {(
                    [
                      ["type", "By type"],
                      ["flat", "Flat"],
                    ] as Array<[Grouping, string]>
                  ).map(([v, label]) => (
                    <button key={v} type="button" aria-pressed={grouping === v} className={grouping === v ? "on" : ""} onClick={() => setGrouping(v)}>
                      {label}
                    </button>
                  ))}
                </div>
                <div className="rc-tools-r">
                  <label className="rc-search">
                    <i className="ti ti-search" aria-hidden="true" />
                    <input placeholder="Search" aria-label="Search recommendations" value={search} onChange={(e) => setSearch(e.target.value)} />
                  </label>
                  <select className="rc-sort" aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                    <option value="impact">Sort: Priority</option>
                    <option value="newest">Sort: Newest</option>
                    <option value="confidence">Sort: Confidence</option>
                  </select>
                </div>
              </div>
            ) : null}

            {renderListBody()}
            {listReady ? gateNote : null}
          </div>
        </>
      )}

      {expandedRow ? renderDrawer(expandedRow) : null}
    </div>
  );
}
