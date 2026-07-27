"use client";

import { apiFetch } from "@/lib/auth-client";
import { useCallback, useEffect, useState } from "react";

// "Visibility Trend Since You Shipped" — observed movement + confidence,
// never proof of causation. All workflow rules come from the API's derived
// fields; this component never recreates them.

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
  createdAt: string;
  shippedAt: string | null;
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

const METHODOLOGY_COPY =
  "This compares the 7-day visibility window before shipping with the 7-day window ending 60 days after shipping. It shows movement over time, not proven causation.";

const STATUS_LABEL: Record<string, string> = {
  pending: "Pending",
  in_progress: "In progress",
  shipped: "Shipped",
  archived: "Archived",
};

const MEASUREMENT_LABEL: Record<string, string> = {
  not_started: "Measurement not started",
  baseline_ready: "Baseline captured",
  waiting_day_28: "Waiting for day-28 early signal",
  early_signal_ready: "Early signal ready — final at day 60",
  waiting_day_60: "Waiting for day-60 measurement",
  measured: "Measured",
  low_confidence: "Measured — low confidence",
  unmeasurable: "Unmeasurable",
};

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function hoursLeft(iso: string | null): number {
  if (!iso) return 0;
  return Math.max(0, Math.round((new Date(iso).getTime() - Date.now()) / 3_600_000));
}

function TrendCard({ result, supplemental }: { result: TrendResultPayload; supplemental: TrendResultPayload | null }) {
  const [expanded, setExpanded] = useState(false);
  const isInterim = result.kind === "interim";
  const arrow = result.display === "up" ? "▲" : result.display === "down" ? "▼" : "◼";
  const tone =
    result.display === "up" ? "pos" : result.display === "down" ? "neg" : "flat";

  return (
    <div className={`dash-trend-card ${tone}`}>
      <div className="dash-trend-head">
        <span className="dash-trend-title">Visibility Trend Since You Shipped</span>
        {isInterim ? (
          <span className="dash-trend-badge interim">Day-28 early signal — not final</span>
        ) : (
          <span className="dash-trend-badge final">Day-60 final</span>
        )}
        {result.confidence === "low" ? (
          <span className="dash-trend-badge low">Low confidence</span>
        ) : null}
      </div>

      <div className="dash-trend-stats">
        <svg viewBox="0 0 150 38" className="kse-proof-spark tk-trend-spark" aria-hidden="true">
          <path d="M0,24 C25,24 40,23 55,23" className="kse-spark-pre" fill="none" />
          <path
            d={`M55,23 C85,${23 - (result.aggregatePp > 0 ? 8 : result.aggregatePp < 0 ? -4 : 0)} 115,${23 - (result.aggregatePp > 0 ? 13 : result.aggregatePp < 0 ? -6 : 0)} 148,${23 - (result.aggregatePp > 0 ? 16 : result.aggregatePp < 0 ? -8 : 0)}`}
            className="kse-spark-post"
            fill="none"
          />
          <line x1="55" y1="4" x2="55" y2="34" className="kse-spark-ship" />
          <circle
            cx="148"
            cy={23 - (result.aggregatePp > 0 ? 16 : result.aggregatePp < 0 ? -8 : 0)}
            r="2.5"
            className="kse-spark-dot"
          />
        </svg>
        <div className="dash-trend-stat">
          <span className="dash-trend-stat-label">Before</span>
          <span className="dash-trend-stat-num">{result.beforePct}%</span>
        </div>
        <i className="ti ti-arrow-narrow-right dash-trend-stat-arrow" aria-hidden="true" />
        <div className="dash-trend-stat">
          <span className="dash-trend-stat-label">After</span>
          <span className="dash-trend-stat-num">{result.afterPct}%</span>
        </div>
        <span className={`dash-trend-delta ${tone}`}>
          {arrow} {result.display === "no_change"
            ? "No measurable change"
            : `${result.aggregatePp > 0 ? "+" : ""}${result.aggregatePp} pp`}
        </span>
        {result.relativePct !== null && result.display !== "no_change" ? (
          <span className="dash-trend-relative">
            Relative: {result.relativePct > 0 ? "+" : ""}{result.relativePct}%
          </span>
        ) : null}
      </div>

      {result.contextComparison ? (
        <p className="dash-trend-context">{result.contextComparison}</p>
      ) : null}
      {result.notes.map((note) => (
        <p key={note} className="dash-trend-note">{note}</p>
      ))}
      <p className="dash-trend-method">{METHODOLOGY_COPY}</p>

      <button
        type="button"
        className="dash-trend-expand"
        onClick={() => setExpanded((v) => !v)}
      >
        {expanded ? "Hide" : "Show"} per-prompt breakdown ({result.perPrompt.length})
      </button>
      {expanded ? (
        <div className="dash-trend-prompts">
          {result.perPrompt.map((p) => (
            <div key={p.prompt} className="dash-trend-prompt-row">
              <span className="dash-trend-prompt-text">{p.prompt}</span>
              <span>{p.before}% → {p.after}%</span>
              <span className={p.deltaPp > 0 ? "pos" : p.deltaPp < 0 ? "neg" : ""}>
                {p.deltaPp > 0 ? "+" : ""}{p.deltaPp} pp
                {p.deltaPp < 0 ? " — may need follow-up" : ""}
              </span>
            </div>
          ))}
        </div>
      ) : null}

      {supplemental ? (
        <p className="dash-trend-note">
          Recheck ({fmtDate(supplemental.measuredAt)}):{" "}
          {supplemental.display === "no_change"
            ? "no measurable change"
            : `${supplemental.aggregatePp > 0 ? "+" : ""}${supplemental.aggregatePp} pp`}{" "}
          — supplemental only; day-28/60 results unchanged.
        </p>
      ) : null}
    </div>
  );
}

/* Lifecycle journey for a task: created → shipped → day-28 → day-60. */
function TaskStepper({ task }: { task: TaskPayload }) {
  const steps: Array<{ label: string; state: "done" | "now" | "todo" }> = [];
  // Derive from evidence (timestamps/measurement), not just status — an
  // archived task keeps the journey it actually completed.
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
  const terminal60 = ["measured", "low_confidence", "unmeasurable"].includes(
    task.measurementStatus
  );
  steps.push({ label: "Created", state: "done" });
  steps.push({
    label: "In progress",
    state: started ? "done" : task.taskStatus === "pending" && !archived ? "now" : "todo",
  });
  steps.push({
    label: "Shipped",
    state: shipped ? "done" : started && !archived ? "now" : "todo",
  });
  const day28Done = shipped && terminal28;
  steps.push({
    label: "Day 28",
    state: day28Done ? "done" : shipped && !archived ? "now" : "todo",
  });
  steps.push({
    label: "Day 60",
    state: terminal60 && shipped ? "done" : day28Done && !archived ? "now" : "todo",
  });
  return (
    <div className="tk-stepper" aria-label="Task lifecycle">
      {steps.map((step, i) => (
        <div key={step.label} className={`tk-step is-${step.state}`}>
          {i > 0 ? <span className="tk-step-line" aria-hidden /> : null}
          <span className="tk-step-dot" aria-hidden />
          <span className="tk-step-label">{step.label}</span>
        </div>
      ))}
    </div>
  );
}

export function TasksPanel() {
  const [data, setData] = useState<TasksResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("all");
  const [expandedTask, setExpandedTask] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [notesOpen, setNotesOpen] = useState<Set<string>>(new Set());

  const load = useCallback(async (status: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/workspace/tasks?status=${status}`);
      const json = (await res.json()) as TasksResponse;
      if (!res.ok) throw new Error(json.error ?? "Failed to load tasks");
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load tasks");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(filter);
  }, [filter, load]);

  async function act(taskId: string, action: string, extra: Record<string, unknown> = {}) {
    setBusy(taskId + action);
    setError(null);
    try {
      const res = await apiFetch("/api/workspace/tasks", {
        method: "POST",
        body: JSON.stringify({ action, taskId, ...extra }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Action failed");
      await load(filter);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(null);
    }
  }

  const summary = data?.summary;
  const ms = data?.measurementSummary;

  return (
    <div className="dash-prompts-page">
      <header className="dash-page-header">
        <h1 className="dash-page-title">Tasks</h1>
        <p className="dash-page-sub">
          Work you committed from scorecards, and how AI visibility moved after
          you shipped it.
        </p>
      </header>

      {data?.degraded ? (
        <div className="dash-banner warn">
          Task storage is not available yet — apply the latest Supabase
          migration to activate the Tasks workflow.
        </div>
      ) : null}
      {error ? <p className="dash-prompts-error">{error}</p> : null}

      {summary ? (
        <>
          {(() => {
            const measuredTasks =
              filter === "all"
                ? (data?.tasks ?? []).filter(
                    (t) => t.result && t.result.display !== "no_change"
                  )
                : [];
            const avgLift =
              measuredTasks.length > 0
                ? measuredTasks.reduce((s2, t) => s2 + (t.result?.aggregatePp ?? 0), 0) /
                  measuredTasks.length
                : null;
            const open = summary.pending + summary.inProgress;
            return (
              <div className="cb-verdict">
                <div className="cb-verdict-main">
                  <span className="cb-verdict-rank">{open}</span>
                  <span className="cb-verdict-copy">
                    open task{open === 1 ? "" : "s"} · {summary.waitingMeasurement} shipped
                    &amp; measuring · {summary.measured} measured
                  </span>
                </div>
                {avgLift !== null ? (
                  <span className={avgLift >= 0 ? "cb-verdict-clear" : "src-verdict-note"}>
                    <i
                      className={`ti ${avgLift >= 0 ? "ti-trending-up" : "ti-trending-down"}`}
                      aria-hidden="true"
                    />
                    Shipped work has moved visibility {avgLift >= 0 ? "+" : ""}
                    {avgLift.toFixed(1)} pp on average so far
                  </span>
                ) : (
                  <span className="cb-verdict-pending">
                    Ship a task to start measuring real impact
                  </span>
                )}
              </div>
            );
          })()}
          <div className="dash-task-summary">
          <span>Pending <strong>{summary.pending}</strong></span>
          <span>In Progress <strong>{summary.inProgress}</strong></span>
          <span>Waiting for Measurement <strong>{summary.waitingMeasurement}</strong></span>
          <span>Measured <strong>{summary.measured}</strong></span>
          {summary.expiringSoon > 0 ? (
            <span className="warn">Expiring Soon <strong>{summary.expiringSoon}</strong></span>
          ) : null}
          </div>
        </>
      ) : null}
      {ms && (ms.trendingUp + ms.noMeasurableChange + ms.trendingDown + ms.lowConfidence > 0) ? (
        <div className="dash-task-msummary">
          Final measurements: <span className="pos">{ms.trendingUp} trending up</span> ·{" "}
          <span>{ms.noMeasurableChange} no measurable change</span> ·{" "}
          <span className="neg">{ms.trendingDown} trending down</span> ·{" "}
          <span>{ms.lowConfidence} low confidence</span>
        </div>
      ) : null}

      <div className="dash-card">
        <div className="dash-card-header">
          <div className="dash-opp-filters">
            {[
              ["all", "All"],
              ["pending", "Pending"],
              ["in_progress", "In progress"],
              ["shipped", "Shipped"],
              ["archived", "Archived"],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={`dash-btn ${filter === value ? "dash-btn-primary" : ""}`}
                onClick={() => setFilter(value)}
                disabled={loading}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {loading ? <p className="dash-page-sub">Loading tasks…</p> : null}
        {!loading && data && data.tasks.length === 0 ? (
          <p className="dash-page-sub">
            No tasks yet. Click “Fixed” on a scorecard in Opportunities — it
            becomes a shipped task and we start measuring the visibility trend.
          </p>
        ) : null}

        {!loading && data
          ? data.tasks.map((task) => {
              const isOpen = expandedTask === task.id;
              const dotClass =
                task.measurementStatus === "measured" ||
                task.measurementStatus === "low_confidence"
                  ? "is-measured"
                  : task.taskStatus === "shipped"
                    ? "is-shipped"
                    : task.taskStatus === "archived"
                      ? "is-archived"
                      : "is-pending";
              return (
              <div key={task.id} className={`dash-task-card tk-row${isOpen ? " is-open" : ""}`}>
                <div
                  className="tk-row-head"
                  role="button"
                  tabIndex={0}
                  aria-expanded={isOpen}
                  aria-controls={`task-detail-${task.id}`}
                  onClick={() => setExpandedTask(isOpen ? null : task.id)}
                  onKeyDown={(e) => {
                    // Only toggle when the head itself is focused — a nested
                    // control (Start) must keep its own Enter/Space.
                    if (e.target !== e.currentTarget) return;
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setExpandedTask(isOpen ? null : task.id);
                    }
                  }}
                >
                  <span className={`tk-dot ${dotClass}`} aria-hidden />
                  <span className="tk-row-main">
                    <span className="dash-task-title">{task.title}</span>
                    <span className="tk-row-context">
                      {task.origin ? (
                        <span className="dash-task-origin">
                          <i className="ti ti-arrow-back-up" aria-hidden="true" />
                          {task.origin.label}
                        </span>
                      ) : (
                        <span className="dash-task-rec">
                          {task.recType.replace(/_/g, " ")}
                        </span>
                      )}
                      {task.result ? (
                        <span
                          className={
                            task.result.display === "no_change"
                              ? "tk-ctx-arch"
                              : task.result.aggregatePp >= 0
                                ? "tk-ctx-pos"
                                : "tk-ctx-neg"
                          }
                        >
                          {task.result.display === "no_change"
                            ? "◼ no measurable change"
                            : `${task.result.aggregatePp >= 0 ? "▲ +" : "▼ "}${Math.abs(task.result.aggregatePp)} pp ${
                                task.measurementStatus === "measured"
                                  ? "measured"
                                  : "early signal"
                              }`}
                          {task.taskStatus === "archived" ? " · archived" : ""}
                        </span>
                      ) : task.taskStatus === "shipped" ? (
                        <span className="tk-ctx-ship">
                          {task.shippedAt ? `Shipped ${fmtDate(task.shippedAt)} · ` : ""}measuring
                        </span>
                      ) : task.taskStatus === "archived" ? (
                        <span className="tk-ctx-arch">Archived</span>
                      ) : (
                        (() => {
                          const msLeft = task.deadlineAt
                            ? new Date(task.deadlineAt).getTime() - Date.now()
                            : null;
                          const overdue = msLeft !== null && msLeft < 0;
                          const soon =
                            msLeft !== null && msLeft >= 0 && msLeft < 5 * 86_400_000;
                          return (
                            <span
                              className={`dash-task-deadline${overdue ? " is-overdue" : soon ? " is-soon" : ""}`}
                            >
                              {overdue ? "Overdue — was " : "Deadline "}
                              {fmtDate(task.deadlineAt)}
                            </span>
                          );
                        })()
                      )}
                    </span>
                  </span>
                  {!isOpen && task.taskStatus === "pending" ? (
                    <button
                      type="button"
                      className="dash-btn dash-btn-primary tk-row-cta"
                      disabled={busy !== null}
                      onClick={(e) => {
                        e.stopPropagation();
                        void act(task.id, "start");
                      }}
                    >
                      Start
                    </button>
                  ) : null}
                  <i
                    className={`ti ${isOpen ? "ti-chevron-up" : "ti-chevron-down"} tk-chevron`}
                    aria-hidden="true"
                  />
                </div>

                {isOpen ? (
                <div className="tk-row-detail" id={`task-detail-${task.id}`}>
                <div className="dash-task-top">
                  <span className={`dash-task-status ${task.taskStatus}`}>
                    {STATUS_LABEL[task.taskStatus] ?? task.taskStatus}
                  </span>
                  <span className="dash-task-rec">{task.recType.replace(/_/g, " ")}</span>
                  {task.suggestedOwner ? (
                    <span className="dash-task-owner">Owner: {task.suggestedOwner}</span>
                  ) : null}
                  {(() => {
                    const activeTask =
                      task.taskStatus !== "shipped" && task.taskStatus !== "archived";
                    const msLeft = task.deadlineAt
                      ? new Date(task.deadlineAt).getTime() - Date.now()
                      : null;
                    const overdue = activeTask && msLeft !== null && msLeft < 0;
                    const soon =
                      activeTask && msLeft !== null && msLeft >= 0 && msLeft < 5 * 86_400_000;
                    return (
                      <span
                        className={`dash-task-deadline${overdue ? " is-overdue" : soon ? " is-soon" : ""}`}
                      >
                        {overdue ? "Overdue — was " : "Deadline "}
                        {fmtDate(task.deadlineAt)}
                      </span>
                    );
                  })()}
                </div>
                <TaskStepper task={task} />
                <div className="dash-task-meta">
                  {MEASUREMENT_LABEL[task.measurementStatus] ?? task.measurementStatus}
                  {task.taskStatus === "shipped" && task.day28DueAt && !task.result ? (
                    <> · early signal {fmtDate(task.day28DueAt)} · final {fmtDate(task.day60DueAt)}</>
                  ) : null}
                </div>

                {task.expiryState === "expiring_soon" ? (
                  <div className="dash-banner warn">
                    This task expires soon — mark it shipped or add a note to
                    extend it by 30 days.
                  </div>
                ) : null}

                {task.measurementStatus === "unmeasurable" ? (
                  <p className="dash-trend-note">
                    Unmeasurable{task.attributionNote ? ` — ${task.attributionNote}` : "."}
                  </p>
                ) : task.attributionNote ? (
                  <p className="dash-trend-note">{task.attributionNote}</p>
                ) : null}

                {task.result ? (
                  <TrendCard
                    result={task.result}
                    supplemental={task.supplementalResult}
                  />
                ) : null}
                {!task.result && task.taskStatus === "shipped" ? (
                  <p className="dash-trend-note">
                    Baseline captured. AI answers update on their own schedule —
                    most movement appears 4–10 weeks out.
                  </p>
                ) : null}

                <div className="dash-task-actions">
                  {task.taskStatus === "pending" ? (
                    <>
                      <button type="button" className="dash-btn" disabled={busy !== null}
                        onClick={() => act(task.id, "start")}>Start</button>
                      <button type="button" className="dash-btn dash-btn-primary" disabled={busy !== null}
                        onClick={() => act(task.id, "ship")}>Mark shipped</button>
                    </>
                  ) : null}
                  {task.taskStatus === "in_progress" ? (
                    <button type="button" className="dash-btn dash-btn-primary" disabled={busy !== null}
                      onClick={() => act(task.id, "ship")}>Mark shipped</button>
                  ) : null}
                  {task.taskStatus === "shipped" ? (
                    <button
                      type="button"
                      className="dash-btn"
                      disabled={!task.canUnship || busy !== null}
                      title={
                        task.canUnship
                          ? `Un-ship available for ${hoursLeft(task.unshipExpiresAt)} more hours`
                          : "24h passed — the baseline is locked"
                      }
                      onClick={() => act(task.id, "unship")}
                    >
                      Un-ship
                    </button>
                  ) : null}
                  {task.measurementStatus === "low_confidence" ? (
                    <button type="button" className="dash-btn" disabled={busy !== null}
                      title="Available when new samples arrived, max once per 7 days"
                      onClick={() => act(task.id, "recheck")}>Recheck trend</button>
                  ) : null}
                  {task.taskStatus !== "archived" ? (
                    <>
                      <button
                        type="button"
                        className="dash-btn"
                        disabled={busy !== null}
                        onClick={() =>
                          setNotesOpen((prev) => {
                            const next = new Set(prev);
                            if (next.has(task.id)) next.delete(task.id);
                            else {
                              next.add(task.id);
                              setNotesDraft((d) => ({ ...d, [task.id]: d[task.id] ?? task.notes }));
                            }
                            return next;
                          })
                        }
                      >
                        Notes
                      </button>
                      <button type="button" className="dash-btn" disabled={busy !== null}
                        onClick={() => act(task.id, "archive")}>Archive</button>
                    </>
                  ) : null}
                </div>

                {notesOpen.has(task.id) ? (
                  <div className="dash-task-notes">
                    <textarea
                      className="dash-task-notes-input"
                      rows={3}
                      placeholder="Implementation notes…"
                      value={notesDraft[task.id] ?? ""}
                      onChange={(e) =>
                        setNotesDraft((d) => ({ ...d, [task.id]: e.target.value }))
                      }
                    />
                    <button
                      type="button"
                      className="dash-btn dash-btn-primary"
                      disabled={busy !== null}
                      onClick={() => act(task.id, "update", { notes: notesDraft[task.id] ?? "" })}
                    >
                      Save notes
                    </button>
                  </div>
                ) : null}
                </div>
                ) : null}
              </div>
              );
            })
          : null}
      </div>
    </div>
  );
}
