"use client";

import { apiFetch } from "@/lib/auth-client";
import { DropdownSelect, KpiCard } from "@/app/components/ds/ui";
import { isValidTab } from "@/lib/dashboard-ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/*
 * Tasks, redesigned per docs/Dashboard Redesign/CHANGES.md ("Section - Tasks").
 * Presentation only: every figure is an existing field from /api/workspace/tasks.
 * Movement is observed, never proven; workflow rules come from the API's
 * derived fields and this component never recreates them.
 */

interface TrendResultPayload {
  kind: "interim" | "final" | "recheck";
  beforePct: number;
  afterPct: number;
  aggregatePp: number;
  relativePct: number | null;
  display: "up" | "down" | "no_change";
  confidence: "high" | "low";
  perPrompt: Array<{ prompt: string; before: number; after: number; deltaPp: number }>;
  contextComparison: string | null;
  notes: string[];
  measuredAt: string;
  interim?: TrendResultPayload | null;
}

interface TaskPayload {
  origin?: { section: string; label: string; signature: string } | null;
  id: string;
  recType: string;
  title: string;
  taskStatus: "pending" | "in_progress" | "shipped" | "archived";
  measurementStatus: string;
  suggestedOwner: string | null;
  deadlineAt: string | null;
  notes: string;
  overlapStatus: string;
  measurementReason: string | null;
  attributionNote: string | null;
  result: TrendResultPayload | null;
  supplementalResult: TrendResultPayload | null;
  affectedPromptsAtShip?: string[];
  opportunitySnapshot?: Record<string, unknown>;
  createdAt: string;
  startedAt?: string | null;
  shippedAt: string | null;
  measuredAt?: string | null;
  day28DueAt: string | null;
  day60DueAt: string | null;
  canUnship: boolean;
  unshipExpiresAt: string | null;
  expiryState: "ok" | "expiring_soon" | "stale" | "archived";
}

interface TasksResponse {
  degraded: boolean;
  summary: {
    pending: number;
    inProgress: number;
    waitingMeasurement: number;
    measured: number;
    expiringSoon: number;
  };
  measurementSummary: {
    trendingUp: number;
    noMeasurableChange: number;
    trendingDown: number;
    lowConfidence: number;
  };
  tasks: TaskPayload[];
  error?: string;
}

interface TasksPanelProps {
  /** Opens another dashboard page (hub, tab). Used for "Open Recommendations" and "Came from". */
  onOpen?: (hub: string, tab: string) => void;
}

type Stage = "todo" | "measuring" | "results" | "archived";
type View = "all" | Stage;
type SortKey = "default" | "newest" | "oldest" | "title";

// Locked client copy. Verbatim from docs/brain/02-features/Tasks and Attribution.md.
const METHODOLOGY_COPY =
  "This compares the 7-day visibility window before shipping with the 7-day window ending 60 days after shipping. It shows movement over time, not proven causation.";
const NO_CHANGE_COPY =
  "No measurable movement yet. Visibility changed by less than 5 percentage points during the measurement window.";
const DECLINE_COPY =
  "Visibility declined during this period. Model updates, competitor activity, changing source coverage and the shipped work may all influence the result.";

const STATUS_LABEL: Record<string, string> = {
  pending: "Pending",
  in_progress: "In progress",
  shipped: "Shipped",
  archived: "Archived",
};

const SECTION_LABEL: Record<string, string> = {
  competitors: "Competitors",
  mentions: "Mentions",
  visibility: "Visibility",
  sources: "Sources",
  "site-health": "Site Health",
  recommendations: "Recommendations",
};

const TERMINAL_MEASUREMENT = ["measured", "low_confidence", "unmeasurable"];
const DAY_MS = 86_400_000;

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "No date";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "No date";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function hoursLeft(iso: string | null, now: number): number {
  if (!iso) return 0;
  return Math.max(0, Math.round((new Date(iso).getTime() - now) / 3_600_000));
}

function stageOf(task: TaskPayload): Stage {
  if (task.taskStatus === "archived") return "archived";
  if (task.taskStatus === "shipped") {
    return TERMINAL_MEASUREMENT.includes(task.measurementStatus) ? "results" : "measuring";
  }
  return "todo";
}

function sectionKey(task: TaskPayload): string {
  return task.origin?.section ? task.origin.section : "recommendations";
}

function sectionLabel(key: string): string {
  return SECTION_LABEL[key] ?? key.replace(/[-_]/g, " ").replace(/^./, (c) => c.toUpperCase());
}

/** Section a "Came from" link opens, or null when no route exists. */
function sectionRoute(key: string): { hub: string; tab: string } | null {
  if (key === "recommendations") return { hub: "actions", tab: "recommendations" };
  if (key === "site-health") return { hub: "actions", tab: "site-health" };
  if (isValidTab("insights", key)) return { hub: "insights", tab: key };
  return null;
}

function affectedPrompts(task: TaskPayload): string[] {
  const frozen = task.affectedPromptsAtShip;
  if (Array.isArray(frozen) && frozen.length > 0) return frozen.map(String);
  const snap = task.opportunitySnapshot?.affectedPrompts;
  return Array.isArray(snap) ? snap.map(String) : [];
}

function signedPp(pp: number): string {
  if (pp > 0) return `+${pp} pp`;
  if (pp < 0) return `−${Math.abs(pp)} pp`;
  return `${pp} pp`;
}

function dayOf(task: TaskPayload, now: number): number | null {
  if (!task.shippedAt) return null;
  const t = new Date(task.shippedAt).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.min(60, Math.max(1, Math.floor((now - t) / DAY_MS) + 1));
}

function time(iso: string | null | undefined): number {
  if (!iso) return 0;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? t : 0;
}

function resultTime(task: TaskPayload): number {
  return time(task.measuredAt ?? task.result?.measuredAt);
}

function Arrow({ display }: { display: TrendResultPayload["display"] }) {
  if (display === "up") return <i className="rd-tone-up" aria-hidden="true">{"▲"}</i>;
  if (display === "down") return <i className="rd-tone-dn" aria-hidden="true">{"▼"}</i>;
  return null;
}

function resultLine(r: TrendResultPayload): string {
  return r.display === "no_change" ? "No measurable change" : signedPp(r.aggregatePp);
}

function Skeleton() {
  return (
    <div className="rd" aria-busy="true" aria-label="Loading tasks">
      <div className="rd-ttl">
        <div>
          <span className="rd-sk" style={{ width: 120, height: 22, marginBottom: 8 }} />
          <span className="rd-sk" style={{ width: 420 }} />
        </div>
      </div>
      <div style={{ marginTop: 32 }}>
        <span className="rd-sk" style={{ width: 320, height: 36, borderRadius: 8 }} />
      </div>
      <div className="tk-tools">
        <span className="rd-sk" style={{ width: 240, height: 32, borderRadius: 6 }} />
        <span className="rd-sk" style={{ width: 130, height: 32, borderRadius: 6 }} />
      </div>
      <div className="rd-cd tk-list">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="tk-item is-skel">
            <div className="tk-main">
              <span className="rd-sk" style={{ width: `${45 + ((i * 13) % 30)}%`, height: 13 }} />
              <span className="rd-sk" style={{ width: 180, marginTop: 8 }} />
            </div>
            <div className="tk-side">
              <span className="rd-sk" style={{ width: 90 }} />
              <span className="rd-sk" style={{ width: 60, marginTop: 8 }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function TasksPanel({ onOpen }: TasksPanelProps = {}) {
  const [data, setData] = useState<TasksResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [view, setView] = useState<View>("all");
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("all");
  const [sort, setSort] = useState<SortKey>("default");
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [notesOpen, setNotesOpen] = useState<Set<string>>(new Set());
  const [now, setNow] = useState(() => Date.now());
  const closeRef = useRef<HTMLButtonElement | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch("/api/workspace/tasks?status=all");
      const json = (await res.json()) as TasksResponse;
      if (!res.ok) throw new Error(json.error ?? "Failed to load tasks");
      setData(json);
      setNow(Date.now());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load tasks");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(taskId: string, action: string, extra: Record<string, unknown> = {}): Promise<boolean> {
    setBusy(taskId + action);
    setActionError(null);
    try {
      const res = await apiFetch("/api/workspace/tasks", {
        method: "POST",
        body: JSON.stringify({ action, taskId, ...extra }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Action failed");
      await load();
      return true;
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Action failed");
      return false;
    } finally {
      setBusy(null);
    }
  }

  const tasks = useMemo(() => data?.tasks ?? [], [data]);

  const counts = useMemo(() => {
    const c: Record<Stage, number> = { todo: 0, measuring: 0, results: 0, archived: 0 };
    for (const t of tasks) c[stageOf(t)]++;
    return c;
  }, [tasks]);

  const sources = useMemo(() => {
    const keys = new Set<string>();
    for (const t of tasks) keys.add(sectionKey(t));
    return Array.from(keys).sort((a, b) => sectionLabel(a).localeCompare(sectionLabel(b)));
  }, [tasks]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tasks.filter((t) => {
      if (source !== "all" && sectionKey(t) !== source) return false;
      if (q && !t.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [tasks, query, source]);

  const groups = useMemo(() => {
    const by: Record<Stage, TaskPayload[]> = { todo: [], measuring: [], results: [], archived: [] };
    for (const t of filtered) by[stageOf(t)].push(t);
    const noDl = Number.MAX_SAFE_INTEGER;
    const sorters: Record<Stage, (a: TaskPayload, b: TaskPayload) => number> = {
      todo: (a, b) => (a.deadlineAt ? time(a.deadlineAt) : noDl) - (b.deadlineAt ? time(b.deadlineAt) : noDl),
      measuring: (a, b) => (a.day60DueAt ? time(a.day60DueAt) : noDl) - (b.day60DueAt ? time(b.day60DueAt) : noDl),
      results: (a, b) => resultTime(b) - resultTime(a),
      archived: (a, b) => time(b.createdAt) - time(a.createdAt),
    };
    (Object.keys(by) as Stage[]).forEach((s) => {
      if (sort === "newest") by[s].sort((a, b) => time(b.createdAt) - time(a.createdAt));
      else if (sort === "oldest") by[s].sort((a, b) => time(a.createdAt) - time(b.createdAt));
      else if (sort === "title") by[s].sort((a, b) => a.title.localeCompare(b.title));
      else by[s].sort(sorters[s]);
    });
    return by;
  }, [filtered, sort]);

  const openTask = openId ? tasks.find((t) => t.id === openId) ?? null : null;

  useEffect(() => {
    if (!openId) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openId]);

  if (loading && !data) return <Skeleton />;

  const header = (
    <div className="rd-ttl">
      <div>
        <h1>Tasks</h1>
        <p>Fixes you commit to, and what happened to AI visibility after you shipped them.</p>
      </div>
    </div>
  );

  if (!data) {
    return (
      <div className="rd">
        {header}
        <div className="rd-cd rd-err" style={{ marginTop: 32 }} role="alert">
          <span>Tasks couldn&apos;t load.</span>
          <button
            type="button"
            className="rd-btn"
            onClick={() => {
              setLoading(true);
              void load();
            }}
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  const ms = data.measurementSummary;
  const noTasksAtAll = tasks.length === 0;
  const openCount = counts.todo + counts.measuring + counts.results;

  const tabs: Array<{ id: View; label: string; count: number }> = [
    { id: "all", label: "All", count: openCount },
    { id: "todo", label: "To do", count: counts.todo },
    { id: "measuring", label: "Measuring", count: counts.measuring },
    { id: "results", label: "Results", count: counts.results },
  ];

  const viewLabel: Record<View, string> = {
    all: "All",
    todo: "To do",
    measuring: "Measuring",
    results: "Results",
    archived: "Archived",
  };

  function renderRight(task: TaskPayload) {
    const stage = stageOf(task);
    if (stage === "todo") {
      const msLeft = task.deadlineAt ? new Date(task.deadlineAt).getTime() - now : null;
      const overdue = msLeft !== null && msLeft < 0;
      const soon = msLeft !== null && msLeft >= 0 && msLeft < 5 * DAY_MS;
      return (
        <>
          <span className="tk-s1">
            {overdue || soon ? <span className="rd-dot w" aria-hidden="true" /> : null}
            {task.deadlineAt
              ? overdue
                ? `Overdue, was ${fmtDate(task.deadlineAt)}`
                : `Due ${fmtDate(task.deadlineAt)}`
              : "No deadline"}
          </span>
          <span className="tk-s2">{STATUS_LABEL[task.taskStatus]}</span>
        </>
      );
    }
    if (stage === "measuring") {
      const day = dayOf(task, now);
      const r = task.result;
      return (
        <>
          <span className="tk-prog">
            <span className="rd-bar" aria-hidden="true">
              <i style={{ width: `${day !== null ? Math.round((day / 60) * 100) : 0}%` }} />
            </span>
          </span>
          <span className="tk-s2">
            {day !== null ? `Day ${day} of 60` : "Measuring"}
            {r ? (
              <>
                {" · early signal "}
                <Arrow display={r.display} /> {resultLine(r)}
              </>
            ) : null}
          </span>
        </>
      );
    }
    if (stage === "results") {
      const r = task.result;
      if (!r) {
        return (
          <span className="tk-s1">
            {task.measurementStatus === "unmeasurable" ? "Unmeasurable" : "Measured"}
          </span>
        );
      }
      return (
        <>
          <span className="tk-s1">{`${r.beforePct}% → ${r.afterPct}%`}</span>
          <span className="tk-s2">
            <Arrow display={r.display} /> {resultLine(r)}
            {task.measurementStatus === "low_confidence" ? " · low confidence" : ""}
          </span>
        </>
      );
    }
    return <span className="tk-s1">Archived</span>;
  }

  function renderSub(task: TaskPayload) {
    const stage = stageOf(task);
    const n = affectedPrompts(task).length;
    const parts: string[] = [];
    if (n > 0) parts.push(`${n} prompt${n === 1 ? "" : "s"}`);
    if (stage === "measuring" && !task.result && task.day28DueAt) {
      parts.push(`early signal ${fmtDate(task.day28DueAt)}`);
    }
    if (stage === "results" && (task.measuredAt || task.result?.measuredAt)) {
      parts.push(`measured ${fmtDate(task.measuredAt ?? task.result?.measuredAt)}`);
    }
    return parts.join(" · ");
  }

  function renderRow(task: TaskPayload) {
    return (
      <button
        key={task.id}
        type="button"
        className="tk-item"
        aria-haspopup="dialog"
        onClick={() => setOpenId(task.id)}
      >
        <span className="tk-main">
          <span className="tk-title">{task.title}</span>
          {renderSub(task) ? <span className="tk-sub">{renderSub(task)}</span> : null}
        </span>
        <span className="tk-side">{renderRight(task)}</span>
        <i className="ti ti-chevron-right tk-go" aria-hidden="true" />
      </button>
    );
  }

  const groupHeads: Record<Exclude<Stage, "archived">, string> = {
    todo: "To do",
    measuring: "Measuring",
    results: "Results",
  };

  function emptyFilterLine(): string {
    if (query.trim() || source !== "all") {
      const bits: string[] = [];
      if (query.trim()) bits.push(`matching “${query.trim()}”`);
      if (source !== "all") bits.push(`from ${sectionLabel(source)}`);
      return `No ${view === "all" ? "" : `${viewLabel[view]} `}tasks ${bits.join(" ")}.`;
    }
    if (view === "todo") return "Nothing to do. Tasks you create start here.";
    if (view === "measuring") return "Nothing is being measured yet. Mark a task shipped to start measuring.";
    if (view === "results") return "No results yet. A result appears once a shipped task reaches its day-60 measurement.";
    if (view === "archived") return "No archived tasks.";
    return "No tasks to show.";
  }

  function renderList() {
    if (view === "all") {
      const order: Array<Exclude<Stage, "archived">> = ["todo", "measuring", "results"];
      const any = order.some((s) => groups[s].length > 0);
      if (!any) return <div className="rd-cd rd-empty">{emptyFilterLine()}</div>;
      return (
        <div className="rd-cd tk-list">
          {order.map((s) =>
            groups[s].length > 0 ? (
              <section key={s} aria-label={viewLabel[s]}>
                <h2 className="tk-gh">{groupHeads[s]}</h2>
                {groups[s].map(renderRow)}
              </section>
            ) : null
          )}
        </div>
      );
    }
    const rows = groups[view];
    if (rows.length === 0) return <div className="rd-cd rd-empty">{emptyFilterLine()}</div>;
    return <div className="rd-cd tk-list">{rows.map(renderRow)}</div>;
  }

  function renderDrawer(task: TaskPayload) {
    const stage = stageOf(task);
    const r = task.result;
    const prompts = affectedPrompts(task);
    const day = dayOf(task, now);
    const key = sectionKey(task);
    const route = sectionRoute(key);
    const stageLine =
      stage === "measuring"
        ? day !== null
          ? `Measuring · day ${day} of 60`
          : "Measuring"
        : stage === "results"
          ? task.measurementStatus === "unmeasurable"
            ? "Unmeasurable"
            : `Measured ${fmtDate(task.measuredAt ?? r?.measuredAt)}`
          : stage === "archived"
            ? "Archived"
            : STATUS_LABEL[task.taskStatus];

    const archived = task.taskStatus === "archived";
    const shipped = task.taskStatus === "shipped" || task.shippedAt !== null;
    const started = task.taskStatus === "in_progress" || shipped;
    const terminal28 = [
      "early_signal_ready",
      "waiting_day_60",
      "measured",
      "low_confidence",
      "unmeasurable",
    ].includes(task.measurementStatus);
    const terminal60 = TERMINAL_MEASUREMENT.includes(task.measurementStatus);
    const timeline: Array<{ label: string; done: boolean; date: string }> = [
      { label: "Created", done: true, date: fmtDate(task.createdAt) },
      { label: "In progress", done: started, date: task.startedAt ? fmtDate(task.startedAt) : started ? "" : "Not yet" },
      { label: "Shipped", done: shipped, date: task.shippedAt ? fmtDate(task.shippedAt) : "Not yet" },
      { label: "Day 28", done: shipped && terminal28, date: shipped && task.day28DueAt ? fmtDate(task.day28DueAt) : "Not yet" },
      { label: "Day 60", done: shipped && terminal60, date: shipped && task.day60DueAt ? fmtDate(task.day60DueAt) : "Not yet" },
    ];

    const activeTask = !archived && task.taskStatus !== "shipped";
    const dl = task.deadlineAt ? new Date(task.deadlineAt).getTime() - now : null;
    const deadlineText = task.deadlineAt
      ? activeTask && dl !== null && dl < 0
        ? `Overdue, was ${fmtDate(task.deadlineAt)}`
        : fmtDate(task.deadlineAt)
      : "No deadline";

    const isBusy = busy !== null;
    const notesEditing = notesOpen.has(task.id);

    return (
      <div className="tk-scrim" role="presentation" onClick={() => setOpenId(null)}>
        <aside
          className="tk-drawer"
          role="dialog"
          aria-modal="true"
          aria-label={`Task: ${task.title}`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="tk-dh">
            <div className="tk-dh-text">
              <h2>{task.title}</h2>
              <p>{stageLine}</p>
            </div>
            <button
              ref={closeRef}
              type="button"
              className="tk-x"
              onClick={() => setOpenId(null)}
              aria-label="Close"
            >
              <i className="ti ti-x" aria-hidden="true" />
            </button>
          </div>

          <section className="tk-sec">
            <h3>Outcome</h3>
            {r ? (
              <>
                <p className="tk-tag">
                  {r.kind === "interim" ? "Day-28 early signal, not final" : "Day-60 final"}
                  {r.confidence === "low" || task.measurementStatus === "low_confidence" ? " · low confidence" : ""}
                </p>
                <p className="tk-big">
                  <span>{r.beforePct}%</span>
                  <i className="ti ti-arrow-narrow-right" aria-hidden="true" />
                  <span>{r.afterPct}%</span>
                  <em>
                    <Arrow display={r.display} /> {resultLine(r)}
                  </em>
                </p>
                <p className="tk-note">
                  {`Visibility on the ${prompts.length > 0 ? `${prompts.length} ` : ""}prompt${prompts.length === 1 ? "" : "s"} this task affects`}
                </p>
                {r.display === "no_change" ? <p className="tk-copy">{NO_CHANGE_COPY}</p> : null}
                {r.display === "down" ? <p className="tk-copy">{DECLINE_COPY}</p> : null}
                {r.contextComparison ? <p className="tk-copy">{r.contextComparison}</p> : null}
                {r.notes.map((note) => (
                  <p key={note} className="tk-copy">{note}</p>
                ))}
                <p className="tk-copy">{METHODOLOGY_COPY}</p>
              </>
            ) : task.taskStatus === "shipped" && task.measurementStatus === "unmeasurable" ? (
              <p className="tk-copy">
                Unmeasurable{task.attributionNote ? `, ${task.attributionNote}` : "."}
              </p>
            ) : task.taskStatus === "shipped" ? (
              <>
                <p className="tk-tag">Waiting for the first signal</p>
                <p className="tk-note">
                  {`Early signal ${fmtDate(task.day28DueAt)}, final ${fmtDate(task.day60DueAt)}`}
                </p>
                <p className="tk-copy">
                  Baseline captured. AI answers update on their own schedule, and most movement appears 4&ndash;10 weeks out.
                </p>
              </>
            ) : (
              <>
                <p className="tk-tag">{archived ? "No measurement recorded" : "Not shipped yet"}</p>
                {!archived ? (
                  <p className="tk-copy">
                    The 7-day baseline is captured when you mark this task shipped.
                  </p>
                ) : null}
              </>
            )}
            {r && task.attributionNote && task.measurementStatus !== "unmeasurable" ? (
              <p className="tk-copy">{task.attributionNote}</p>
            ) : null}
            {task.supplementalResult ? (
              <p className="tk-copy">
                Recheck ({fmtDate(task.supplementalResult.measuredAt)}):{" "}
                {task.supplementalResult.display === "no_change"
                  ? "no measurable change"
                  : signedPp(task.supplementalResult.aggregatePp)}
                , supplemental only; day-28/60 results unchanged.
              </p>
            ) : null}
            {task.measurementStatus === "low_confidence" ? (
              <div className="tk-inline">
                <button
                  type="button"
                  className="rd-btn"
                  disabled={isBusy}
                  title="Available when new samples arrived, max once per 7 days"
                  onClick={() => void act(task.id, "recheck")}
                >
                  Recheck trend
                </button>
              </div>
            ) : null}
            {task.expiryState === "expiring_soon" ? (
              <p className="tk-copy">
                This task expires soon. Mark it shipped or add a note to extend it by 30 days.
              </p>
            ) : null}
          </section>

          {r && r.perPrompt.length > 0 ? (
            <section className="tk-sec">
              <h3>{`Prompts affected (${r.perPrompt.length})`}</h3>
              <div className="tk-key" aria-hidden="true">
                <span><i className="tk-pd is-before" /> Before</span>
                <span><i className="tk-pd is-after" /> After</span>
              </div>
              <ul className="tk-pl">
                {r.perPrompt.map((p) => (
                  <li key={p.prompt}>
                    <span className="tk-pt-text">{p.prompt}</span>
                    <span className="tk-pt-line" aria-hidden="true">
                      <i className="tk-pd is-before" style={{ left: `${Math.min(100, Math.max(0, p.before))}%` }} />
                      <i className="tk-pd is-after" style={{ left: `${Math.min(100, Math.max(0, p.after))}%` }} />
                    </span>
                    <span className="tk-pt-num">{`${p.before}% → ${p.after}%`}</span>
                    <span
                      className={`tk-pt-d${p.deltaPp > 0 ? " up" : p.deltaPp < 0 ? " dn" : ""}`}
                    >
                      {signedPp(p.deltaPp)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : prompts.length > 0 ? (
            <section className="tk-sec">
              <h3>{`Prompts affected (${prompts.length})`}</h3>
              <ul className="tk-pl is-plain">
                {prompts.map((p) => (
                  <li key={p}>
                    <span className="tk-pt-text">{p}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="tk-sec">
            <h3>Timeline</h3>
            <ol className="tk-tl">
              {timeline.map((s) => (
                <li key={s.label} className={s.done ? "is-done" : ""}>
                  <i className="tk-td" aria-hidden="true" />
                  <span className="tk-tl-l">{s.label}</span>
                  <span className="tk-tl-d">{s.date}</span>
                </li>
              ))}
            </ol>
          </section>

          <section className="tk-sec">
            <h3>Details</h3>
            <dl className="tk-kv">
              <dt>Came from</dt>
              <dd>
                {task.origin?.label ? `${sectionLabel(key)}: ${task.origin.label}` : sectionLabel(key)}
                {route && onOpen ? (
                  <>
                    {" "}
                    <button
                      type="button"
                      className="rd-link"
                      onClick={() => {
                        setOpenId(null);
                        onOpen(route.hub, route.tab);
                      }}
                    >
                      {`Open ${sectionLabel(key)}`}
                    </button>
                  </>
                ) : null}
              </dd>
              <dt>Owner</dt>
              <dd>{task.suggestedOwner ?? "Not assigned"}</dd>
              <dt>Deadline</dt>
              <dd>{deadlineText}</dd>
              <dt>Notes</dt>
              <dd>
                {notesEditing ? (
                  <span className="tk-notes">
                    <textarea
                      className="tk-ta"
                      rows={3}
                      placeholder="Implementation notes"
                      aria-label="Implementation notes"
                      value={notesDraft[task.id] ?? ""}
                      onChange={(e) => setNotesDraft((d) => ({ ...d, [task.id]: e.target.value }))}
                    />
                    <span className="tk-inline">
                      <button
                        type="button"
                        className="rd-btn"
                        disabled={isBusy}
                        onClick={async () => {
                          const ok = await act(task.id, "update", { notes: notesDraft[task.id] ?? "" });
                          if (ok) {
                            setNotesOpen((prev) => {
                              const next = new Set(prev);
                              next.delete(task.id);
                              return next;
                            });
                          }
                        }}
                      >
                        Save notes
                      </button>
                    </span>
                  </span>
                ) : (
                  <>
                    {task.notes ? <span className="tk-notes-text">{task.notes}</span> : "No notes"}
                    {!archived ? (
                      <>
                        {" "}
                        <button
                          type="button"
                          className="rd-link"
                          disabled={isBusy}
                          onClick={() => {
                            setNotesOpen((prev) => new Set(prev).add(task.id));
                            setNotesDraft((d) => ({ ...d, [task.id]: d[task.id] ?? task.notes }));
                          }}
                        >
                          {task.notes ? "Edit notes" : "Add notes"}
                        </button>
                      </>
                    ) : null}
                  </>
                )}
              </dd>
            </dl>
          </section>

          {actionError ? <p className="tk-copy tk-fail" role="alert">{actionError}</p> : null}

          {!archived ? (
            <div className="tk-acts">
              {stage === "todo" ? (
                <>
                  <button type="button" className="tk-fill" disabled={isBusy} onClick={() => void act(task.id, "ship")}>
                    Mark shipped
                  </button>
                  {task.taskStatus === "pending" ? (
                    <button type="button" className="rd-btn" disabled={isBusy} onClick={() => void act(task.id, "start")}>
                      Start
                    </button>
                  ) : null}
                </>
              ) : null}
              {stage === "measuring" ? (
                <button
                  type="button"
                  className="rd-btn"
                  disabled={!task.canUnship || isBusy}
                  title={
                    task.canUnship
                      ? `Un-ship available for ${hoursLeft(task.unshipExpiresAt, now)} more hours`
                      : "24h passed, the baseline is locked"
                  }
                  onClick={() => void act(task.id, "unship")}
                >
                  {task.canUnship ? `Un-ship (${hoursLeft(task.unshipExpiresAt, now)}h left)` : "Un-ship"}
                </button>
              ) : null}
              <button
                type="button"
                className="rd-btn"
                disabled={isBusy}
                onClick={async () => {
                  const ok = await act(task.id, "archive");
                  if (ok) setOpenId(null);
                }}
              >
                Archive
              </button>
            </div>
          ) : null}
        </aside>
      </div>
    );
  }

  return (
    <div className="rd">
      {header}

      {data.degraded ? (
        <div className="rd-cd rd-empty" style={{ marginTop: 24 }}>
          Task storage is not available yet. Apply the latest Supabase migration to activate the Tasks workflow.
        </div>
      ) : null}
      {error ? (
        <div className="rd-cd rd-err" style={{ marginTop: 24 }} role="alert">
          <span>Tasks couldn&apos;t refresh.</span>
          <button type="button" className="rd-btn" onClick={() => void load()}>Try again</button>
        </div>
      ) : null}
      {actionError && !openTask ? (
        <p className="tk-copy tk-fail" role="alert" style={{ marginTop: 16 }}>{actionError}</p>
      ) : null}

      {noTasksAtAll && !data.degraded ? (
        <div className="rd-cd tk-first" style={{ marginTop: 32 }}>
          <h2>No tasks yet</h2>
          <p>A task is a fix you commit to. We measure how AI visibility moved on the prompts it touches after you ship it.</p>
          <ol className="tk-steps">
            <li><b>1</b><span>Create</span><em>Turn a recommendation into a task.</em></li>
            <li><b>2</b><span>Ship</span><em>Mark it shipped when the work is live.</em></li>
            <li><b>3</b><span>See what moved</span><em>We compare visibility before and after.</em></li>
          </ol>
          {onOpen ? (
            <button type="button" className="tk-fill" onClick={() => onOpen("actions", "recommendations")}>
              Open Recommendations
            </button>
          ) : null}
        </div>
      ) : noTasksAtAll ? null : (
        <>
          <div className="rd-sh rc-summary-h"><div><h2>Summary</h2></div></div>
          <section className="ds-kpi-grid" aria-label="Key metrics">
            <KpiCard label="To do" icon="tasks" value={String(counts.todo)} title="Tasks not shipped yet." onClick={() => setView("todo")} pressed={view === "todo"} />
            <KpiCard label="Measuring" icon="pulse" value={String(counts.measuring)} title="Shipped tasks inside their 60-day measuring window." onClick={() => setView("measuring")} pressed={view === "measuring"} />
            <KpiCard label="Results" icon="trend" value={String(counts.results)} title="Tasks with a measured before and after." onClick={() => setView("results")} pressed={view === "results"} />
            <KpiCard label="Archived" icon="check" value={String(counts.archived)} title="Tasks you archived." />
          </section>
          <div className="rd-sh tk-sh"><div><h2>All tasks</h2></div></div>
          <div className="rd-cd tk-card">
          <div className="tk-head">
          <div className="tk-bar">
              <div className="tk-seg" role="group" aria-label="Task stage">
                {tabs.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={view === t.id}
                    className={view === t.id ? "on" : ""}
                    onClick={() => setView(t.id)}
                  >
                    {t.label} <span className="tk-n">{t.count}</span>
                  </button>
                ))}
                <button
                  type="button"
                  aria-pressed={view === "archived"}
                  className={view === "archived" ? "on" : ""}
                  onClick={() => setView("archived")}
                >
                  Archived <span className="tk-n">{counts.archived}</span>
                </button>
              </div>
          </div>
          <div className="tk-tools">
            <input
              type="search"
              className="tk-field tk-search"
              placeholder="Search tasks"
              aria-label="Search tasks"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <DropdownSelect<string>
              label="Source"
              value={source}
              onChange={setSource}
              options={[{ value: "all", label: "All sources" }, ...sources.map((x) => ({ value: x, label: sectionLabel(x) }))]}
            />
            <DropdownSelect<SortKey>
              label=""
              value={sort}
              onChange={setSort}
              options={[
                { value: "default", label: "Stage, then date" },
                { value: "newest", label: "Newest first" },
                { value: "oldest", label: "Oldest first" },
                { value: "title", label: "Title" },
              ]}
            />
          </div>
          </div>

          {view === "results" ? (
            ms.trendingUp + ms.noMeasurableChange + ms.trendingDown + ms.lowConfidence > 0 ? (
              <p className="tk-line">
                <span><i className="rd-dot g" aria-hidden="true" /> {ms.trendingUp} up</span>
                <span><i className="rd-dot w" aria-hidden="true" /> {ms.noMeasurableChange} no measurable change</span>
                <span><i className="rd-dot b" aria-hidden="true" /> {ms.trendingDown} down</span>
                {ms.lowConfidence > 0 ? <span>{ms.lowConfidence} low confidence</span> : null}
              </p>
            ) : null
          ) : null}

          {renderList()}
          </div>

          {view === "results" || view === "all" ? (
            <p className="tk-foot">{METHODOLOGY_COPY}</p>
          ) : null}
        </>
      )}

      {openTask ? renderDrawer(openTask) : null}
    </div>
  );
}
