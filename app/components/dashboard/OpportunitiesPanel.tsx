"use client";

import { apiFetch } from "@/lib/auth-client";
import type {
  BrandKitFields,
  BrandKitValidation,
} from "@/lib/briefs/boilerplate";
import { BRAND_KIT_FIELDS } from "@/lib/briefs/boilerplate";
import { NarratedLine } from "@/app/components/dashboard/NarratedLoading";
import { PLAN_GATE_ENABLED } from "@/lib/dashboard-flags";
import type { OpportunityRow, QuotaState } from "@/lib/opportunities/store";
import { CONTROL_LABEL_TEXT } from "@/lib/opportunities/rec-types";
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
}

type StatusTab = "todo" | "progress" | "done" | "dismissed";
type Lens = "all" | "critical" | "quickwins" | "impact";
type Grouping = "type" | "effort" | "flat";
type Sort = "impact" | "newest" | "quickwins" | "confidence";

interface TaskInfo {
  measured: boolean;
  kind: string | null;
  before: number | null;
  after: number | null;
}

const CONF_ORDER: Record<string, number> = { high: 3, medium: 2, low: 1 };
const EFFORT_ORDER = ["5 min", "15 min", "30 min", "2 hours", "Half Day", "Developer"];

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
function assetFor(row: OpportunityRow): string {
  if (row.grounding?.mode === "improve") return "Improve existing page";
  if (row.grounding?.mode === "consolidate") return "Merge existing pages";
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
const TYPE_ORDER = ["cited", "rival", "track", "engine", "topic", "page", "refresh"];

function engineName(platform: string): string {
  return (ENGINE_LABELS as Record<string, string>)[platform] ?? platform;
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
  const [acting, setActing] = useState<string | null>(null);
  const [briefs, setBriefs] = useState<Record<string, string>>({});
  const [briefMeta, setBriefMeta] = useState<Record<string, { usedBrandKit: boolean; generatedAt: string; updatedAt?: string }>>({});
  const [briefLoading, setBriefLoading] = useState<string | null>(null);
  const [briefErrors, setBriefErrors] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState<string | null>(null);
  const [totalPrompts, setTotalPrompts] = useState<number | null>(null);
  const [portfolioTotal, setPortfolioTotal] = useState<number | null>(null);
  const [taskInfo, setTaskInfo] = useState<Record<string, TaskInfo>>({});
  const [kit, setKit] = useState<BrandKitFields>({});
  const [kitValidation, setKitValidation] = useState<BrandKitValidation | null>(null);
  const [kitOpen, setKitOpen] = useState(false);
  const [kitSaving, setKitSaving] = useState(false);
  const [kitSaved, setKitSaved] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);

  const loadKit = useCallback(async () => {
    try {
      const res = await apiFetch("/api/workspace/brand-kit");
      const json = await res.json();
      if (res.ok) {
        setKit(json.kit ?? {});
        setKitValidation(json.validation ?? null);
      }
    } catch {
      // non-blocking
    }
  }, []);

  useEffect(() => {
    void loadKit();
  }, [loadKit]);

  async function saveKit() {
    setKitSaving(true);
    setKitSaved(false);
    try {
      const res = await apiFetch("/api/workspace/brand-kit", {
        method: "PUT",
        body: JSON.stringify({ kit }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message ?? json.error ?? "Failed to save");
      setKitValidation(json.validation ?? null);
      setKitSaved(true);
      window.setTimeout(() => setKitSaved(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save Brand Kit");
    } finally {
      setKitSaving(false);
    }
  }

  const generateBriefFor = useCallback(
    async (row: OpportunityRow, regenerate = false) => {
      setBriefLoading(row.id);
      setBriefErrors((prev) => ({ ...prev, [row.id]: "" }));
      try {
        const res = await apiFetch("/api/workspace/opportunities/brief", {
          method: "POST",
          body: JSON.stringify({ id: row.id, regenerate }),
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
          },
        }));
      } catch (err) {
        setBriefErrors((prev) => ({
          ...prev,
          [row.id]: err instanceof Error ? err.message : "Generation failed",
        }));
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
              critical: Number(c.impact ?? 0) >= 80,
              category: "Content",
              effort: "1 hour",
              difficulty: "Medium",
              estimatedGain: "Medium",
              displayPriority: "Strategic",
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
    if (lens === "critical") filtered = filtered.filter((r) => r.critical);
    else if (lens === "quickwins") filtered = filtered.filter((r) => r.displayPriority === "Quick Win");
    else if (lens === "impact")
      filtered = filtered.filter((r) => r.estimatedGain === "Very High" || r.estimatedGain === "High");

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
      if (sort === "quickwins")
        return (
          Number(b.displayPriority === "Quick Win") - Number(a.displayPriority === "Quick Win") ||
          b.rankScore - a.rankScore
        );
      if (sort === "confidence")
        return (CONF_ORDER[b.confidence] ?? 0) - (CONF_ORDER[a.confidence] ?? 0) || b.rankScore - a.rankScore;
      return b.rankScore - a.rankScore;
    });
  }, [tabRows, lens, search, sort, tab]);

  const lensCounts = useMemo(
    () => ({
      critical: tabRows.filter((r) => r.critical).length,
      quickwins: tabRows.filter((r) => r.displayPriority === "Quick Win").length,
    }),
    [tabRows]
  );

  const summary = useMemo(() => {
    const quickWins = openRows.filter((r) => r.displayPriority === "Quick Win");
    const critical = openRows.filter((r) => r.critical);
    const types = new Set(openRows.map((r) => typeGroupOf(r).key));
    const uniquePrompts = new Set(
      openRows.flatMap((r) => (r.affectedPrompts ?? []).map((x) => x.trim().toLowerCase()))
    );
    const byImpactThenPrompts = (a: OpportunityRow, b: OpportunityRow) =>
      b.impact - a.impact || promptCount(b) - promptCount(a);
    return {
      quickWins,
      critical,
      types: types.size,
      touched: uniquePrompts.size,
      topQuick: [...quickWins].sort(byImpactThenPrompts).slice(0, 3),
      topImpact: [...openRows].sort(byImpactThenPrompts).slice(0, 3),
    };
  }, [openRows]);

  const groups = useMemo(() => {
    if (grouping === "flat" || tab === "done") return [] as Array<GroupDef & { rows: OpportunityRow[] }>;
    const map = new Map<string, GroupDef & { rows: OpportunityRow[] }>();
    for (const row of rows) {
      const def: GroupDef = grouping === "type" ? typeGroupOf(row) : { key: `e:${row.effort}`, label: row.effort };
      const existing = map.get(def.key);
      if (existing) existing.rows.push(row);
      else map.set(def.key, { ...def, rows: [row] });
    }
    const order = (g: GroupDef) => {
      if (grouping === "type") return TYPE_ORDER.indexOf(g.key);
      const i = EFFORT_ORDER.indexOf(g.key.slice(2));
      return i === -1 ? 99 : i;
    };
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
    const existing = row.brief ?? briefs[row.id];
    if (existing) {
      setBriefs((prev) => ({ ...prev, [row.id]: existing }));
    } else if (!row.id.startsWith("mem-") && briefLoading !== row.id) {
      void generateBriefFor(row);
    }
  }

  useEffect(() => {
    if (!expanded) return;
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
    const quick = row.displayPriority === "Quick Win";
    const prev = row.previousImpact;
    const moved = prev !== null && prev !== undefined && prev !== row.impact;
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
          {moved ? (
            <span className={`rc-move ${row.impact > (prev as number) ? "up" : "dn"}`}>
              <i aria-hidden="true">{row.impact > (prev as number) ? "▲" : "▼"}</i> impact {prev} to {row.impact}
            </span>
          ) : null}
        </td>
        <td><span className="rc-asset">{assetFor(row)}</span></td>
        <td>
          <span className="rc-pri">
            <span className="rc-pri-l">
              <i className={`rd-dot ${row.critical ? "b" : ""}`} style={row.critical ? undefined : { background: "var(--rd-t3)" }} />
              {row.critical ? "Critical" : "Not critical"}
            </span>
            {quick ? <span className="rc-pri-s">Quick win</span> : null}
          </span>
        </td>
        <td>{row.effort}</td>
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
            <col style={{ width: 170 }} />
            <col style={{ width: 120 }} />
            <col style={{ width: 84 }} />
            <col style={{ width: 108 }} />
            <col style={{ width: 68 }} />
            <col style={{ width: 28 }} />
          </colgroup>
          <thead>
            <tr>
              <th>Recommendation</th>
              <th>Asset</th>
              <th>Priority</th>
              <th>Effort</th>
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

  function renderMiniCard(list: OpportunityRow[], showEffort: boolean) {
    return (
      <div className="rd-cd rc-mini">
        {list.map((row) => (
          <button key={row.id} type="button" className="rc-mini-row" onClick={() => void openCard(row)}>
            <span className="rc-mini-main">
              <span className="rc-mini-t">{row.title}</span>
              <span className="rc-asset">{assetFor(row)}</span>
            </span>
            {showEffort ? <span className="rc-mini-e">{row.effort}</span> : null}
          </button>
        ))}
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
              kitValidation?.usable ? "Applying your brand voice..." : "Drafting in a generic voice...",
              "Writing your brief...",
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
          <p className="rc-inline-err">{briefError}</p>
          <button type="button" className="rd-btn" onClick={() => void generateBriefFor(row)}>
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
    const usedKit = meta?.usedBrandKit ?? row.briefUsedBrandKit;
    const regenUsedThisWeek = Boolean(
      row.briefRegeneratedAt &&
        new Date(row.briefRegeneratedAt) >=
          (() => {
            const d = new Date();
            const day = d.getUTCDay();
            d.setUTCDate(d.getUTCDate() - (day === 0 ? 6 : day - 1));
            d.setUTCHours(0, 0, 0, 0);
            return d;
          })()
    );
    let firstBreak = -1;
    for (let i = 40; i < brief.length - 1; i++) {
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
        <p className="rd-note">
          {usedKit ? "Written with your Brand Kit." : "Written in a generic voice."} {plural(row.evidence.length, "evidence item")}
          {row.affectedTopic ? ` · Topic: ${row.affectedTopic}` : ""}
          {row.affectedCompetitor ? ` · Competitor: ${row.affectedCompetitor}` : ""}
        </p>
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
            <button
              type="button"
              className="rd-btn"
              onClick={() => void generateBriefFor(row, true)}
              disabled={regenUsedThisWeek || briefLoading === row.id}
              title="Regenerate using the latest Brand Kit"
            >
              {regenUsedThisWeek ? "Regenerated this week" : "Regenerate (1 per week)"}
            </button>
          </span>
        </div>
      </div>
    );
  }

  function renderDrawer(row: OpportunityRow) {
    const evidence = (row.evidence ?? []) as Array<Record<string, string>>;
    const evidencePrompts = evidence.filter((e) => e.prompt);
    const engines = new Set(evidence.map((e) => e.platform).filter(Boolean));
    const n = promptCount(row);
    const bd = row.impactBreakdown ?? {};
    const hasBd =
      Number.isFinite(bd.affectedQueries) && Number.isFinite(bd.competitorDominance) && Number.isFinite(bd.visibilityGap);
    const group = typeGroupOf(row);
    const first = formatDay(row.firstDetectedAt, false);
    const canAct = ["detected", "viewed", "in_progress"].includes(row.status);
    return (
      <div className="rc-scrim" role="presentation" onClick={() => setExpanded(null)}>
        <aside className="rc-drawer" role="dialog" aria-label={row.title} onClick={(e) => e.stopPropagation()}>
          <div className="rc-d-head">
            <div className="rc-d-top">
              <span className="rd-note">{group.label}{first ? ` · first seen ${first}` : ""}</span>
              <button type="button" className="rc-x" aria-label="Close" onClick={() => setExpanded(null)}>
                <i className="ti ti-x" aria-hidden="true" />
              </button>
            </div>
            <h2 className="rc-d-title">{row.title}</h2>
            {row.grounding?.mode === "improve" || row.grounding?.mode === "consolidate" ? (
              <div className="rc-d-asset">
                {row.grounding.mode === "improve" ? "Page to improve: " : "Pages to consolidate: "}
                <span className="rc-asset">{row.grounding.matchedUrls.map(pathOf).join(", ")}</span>
              </div>
            ) : (
              <div className="rc-d-asset">Asset to create: <span className="rc-asset">{assetFor(row)}</span></div>
            )}
            <div className="rc-d-meta">
              <span className="rc-pri-l">
                <i className={`rd-dot ${row.critical ? "b" : ""}`} style={row.critical ? undefined : { background: "var(--rd-t3)" }} />
                {row.critical ? "Critical" : "Not critical"}
              </span>
              <span>{row.effort}</span>
              <span className="rc-conf"><i className={`rd-dot ${confDot(row.confidence)}`} />{cap(row.confidence)}</span>
              <span>{row.recommendedOwner}</span>
            </div>
          </div>

          <div className="rc-d-body">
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

            {row.grounding ? (
              <section className="rc-sec">
                <h3>How we measure it</h3>
                <ul className="rc-ul">
                  <li>
                    {row.grounding.metric.name}: {formatMetric(row.grounding.metric)}
                  </li>
                  {CONTROL_LABEL_TEXT[row.grounding.control] ? <li>{CONTROL_LABEL_TEXT[row.grounding.control]}</li> : null}
                  <li>
                    Once done: check it is live within {plural(row.grounding.checkpointDays, "day")}; judge the
                    result after {plural(row.grounding.evaluateDays, "day")}
                  </li>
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
                          ? e.platform ? engineName(e.platform) : ""
                          : [e.platform ? engineName(e.platform) : "", e.citation].filter(Boolean).join(" · ")}
                      </em>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {hasBd ? (
              <section className="rc-sec">
                <h3>How this was scored</h3>
                <div className="rc-sc">
                  <div className="rc-r">
                    <span className="rc-r-lab">Prompts affected</span>
                    <span className="rc-r-track"><i style={{ width: `${promptTotal ? Math.min(100, (bd.affectedQueries / promptTotal) * 100) : 0}%` }} /></span>
                    <span className="rc-r-val">{bd.affectedQueries}</span>
                  </div>
                  <div className="rc-r">
                    <span className="rc-r-lab">Rival dominance</span>
                    <span className="rc-r-track"><i style={{ width: `${Math.max(0, Math.min(1, bd.competitorDominance)) * 100}%` }} /></span>
                    <span className="rc-r-val">{bd.competitorDominance.toFixed(1)}</span>
                  </div>
                  <div className="rc-r">
                    <span className="rc-r-lab">Visibility gap</span>
                    <span className="rc-r-track"><i style={{ width: `${Math.max(0, Math.min(1, bd.visibilityGap)) * 100}%` }} /></span>
                    <span className="rc-r-val">{bd.visibilityGap.toFixed(2)}</span>
                  </div>
                </div>
                <p className="rd-note">Impact {row.impact} = prompts affected × rival dominance × visibility gap × 100, capped at 100.</p>
              </section>
            ) : null}

            <section className="rc-sec">
              <h3>Brief</h3>
              {renderBrief(row)}
              <div className="rc-kit">
                <button type="button" className="rd-link" onClick={() => setKitOpen((prev) => !prev)} aria-expanded={kitOpen}>
                  Brand Kit{kitValidation ? `, ${kitValidation.completeness}% complete` : ""}
                  <i className={`ti ${kitOpen ? "ti-chevron-up" : "ti-chevron-down"}`} aria-hidden="true" />
                </button>
                <p className="rd-note">
                  Briefs are written in this voice.{kitValidation && !kitValidation.passed ? " A generic voice is used for missing fields." : ""}
                </p>
                {kitOpen ? (
                  <div className="rc-kit-grid">
                    {BRAND_KIT_FIELDS.map((field) => (
                      <label key={field.key} className="rc-kit-field">
                        <span>{field.label}</span>
                        <textarea
                          rows={2}
                          value={kit[field.key] ?? ""}
                          onChange={(e) => setKit((prev) => ({ ...prev, [field.key]: e.target.value }))}
                        />
                      </label>
                    ))}
                    {kitValidation?.warnings.map((warning) => (
                      <p key={warning} className="rd-note">{warning}</p>
                    ))}
                    <div>
                      <button type="button" className="rd-btn" onClick={() => void saveKit()} disabled={kitSaving}>
                        {kitSaving ? "Saving..." : kitSaved ? "Saved" : "Save Brand Kit"}
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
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
    ["quickwins", "Quick wins", lensCounts.quickwins],
    ["impact", "Highest impact", null],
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
                  <div className="rc-ks">Impact score 80 or higher</div>
                </div>
                <div className="rd-cd rc-kc" style={{ ["--rc-mk" as string]: "var(--rd-sov)" }}>
                  <div className="rc-kh">
                    <span><i className="rc-mk" />Quick wins</span>
                    {kpiReady && summary.quickWins.length > 0 ? <button type="button" className="rd-link" onClick={() => goToList("quickwins")}>View</button> : null}
                  </div>
                  <div className={`rc-kv${kpiReady ? "" : " is-none"}`}>{kpiReady ? summary.quickWins.length : "–"}</div>
                  <div className="rc-ks">15 minutes or less each</div>
                </div>
                <div className="rd-cd rc-kc" style={{ ["--rc-mk" as string]: "var(--rd-cit)" }}>
                  <div className="rc-kh"><span><i className="rc-mk" />Done</span></div>
                  <div className={`rc-kv${kpiReady ? "" : " is-none"}`}>{kpiReady ? tabCounts.done : "–"}</div>
                  <div className="rc-ks">Measured 28 days after you mark one done</div>
                </div>
              </>
            )}
          </div>

          {kpiReady && (summary.topQuick.length > 0 || summary.topImpact.length > 0) ? (
            <div className="rd-s rc-two">
              <div>
                <div className="rd-sh">
                  <div><h2>Quick wins</h2><p>15 minutes or less each.</p></div>
                  {summary.quickWins.length > 3 ? (
                    <button type="button" className="rd-link" onClick={() => goToList("quickwins")}>See all {summary.quickWins.length}</button>
                  ) : null}
                </div>
                {summary.topQuick.length > 0 ? (
                  renderMiniCard(summary.topQuick, true)
                ) : (
                  <div className="rd-cd rd-empty">No quick wins right now.</div>
                )}
              </div>
              <div>
                <div className="rd-sh">
                  <div><h2>Highest impact</h2><p>Highest impact score first.</p></div>
                  {openRows.length > 3 ? (
                    <button type="button" className="rd-link" onClick={() => goToList("all")}>See all {openRows.length}</button>
                  ) : null}
                </div>
                {renderMiniCard(summary.topImpact, false)}
              </div>
            </div>
          ) : null}

          {renderChart()}

          <div className="rd-s" ref={listRef}>
            <div className="rd-sh">
              <div>
                <h2>All recommendations</h2>
                {grouping === "type" && tab !== "done" ? <p>Grouped by the asset you would build. Ordered by priority within each group.</p> : null}
              </div>
            </div>

            {PLAN_GATE_ENABLED && quota ? (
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
                      ["effort", "By effort"],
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
                    <option value="quickwins">Sort: Quick wins</option>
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
