"use client";

import { KpiCard } from "@/app/components/ds/ui";

import type {
  PortfolioPromptRow,
  PromptPortfolio,
} from "@/lib/prompt-portfolio";
import { apiFetch } from "@/lib/auth-client";
import { PLAN_GATE_ENABLED } from "@/lib/dashboard-flags";
import { ENGINE_LABELS } from "@/lib/visibility/v3/constants";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/* Prompts view of the redesigned Prompts section (docs/Dashboard Redesign/CHANGES.md,
   section 2). Presentation only: the portfolio fetch, add, remove and swap calls are
   unchanged. Presence is derived from the engines that returned a result for the latest
   scan, so an engine that is pending or failed never lowers it. */

interface YourPromptsPanelProps {
  onPromptsChanged?: () => void;
  /** prompt text (trimmed, lower case) to topic name, from the dashboard payload. */
  topicByPrompt?: Record<string, string>;
  /** Workspace last scan, shown as "Last checked" for every prompt that has results. */
  lastCheckedAt?: string | null;
  /** Opens Actions, Recommendations. Used only by the opportunity drawer. */
  onOpenRecommendations?: () => void;
  /** Opens billing. Used by the locked bridge when the plan gate is on. */
  onUnlock?: () => void;
}

type Tone = "strong" | "partial" | "limited" | "measuring";
type Segment = "all" | "attention";
type GroupBy = "topic" | "presence" | "none";
type SortBy = "attention" | "strongest";

const PRESENCE_LABEL: Record<Tone, string> = {
  strong: "Strong presence",
  partial: "Partial presence",
  limited: "Limited presence",
  measuring: "Still measuring",
};
const DOT_CLASS: Record<Tone, string> = {
  strong: "g",
  partial: "w",
  limited: "b",
  measuring: "n",
};
const TONE_ORDER: Record<Tone, number> = { limited: 0, partial: 1, measuring: 2, strong: 3 };

const ENGINE_FALLBACK: Record<string, string> = {
  chatgpt: "ChatGPT",
  claude: "Claude",
  perplexity: "Perplexity",
  gemini: "Gemini",
  copilot: "Copilot",
};

function engineName(platform: string): string {
  return (
    (ENGINE_LABELS as Record<string, string>)[platform] ??
    ENGINE_FALLBACK[platform] ??
    platform
  );
}

function presenceOf(row: PortfolioPromptRow): Tone {
  const n = row.engines.length;
  if (n === 0) return "measuring";
  const m = row.engines.filter((e) => e.mentioned).length;
  if (m === n) return "strong";
  return m === 0 ? "limited" : "partial";
}

const needsAttention = (t: Tone) => t === "partial" || t === "limited";

function formatDay(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function confidenceLabel(row: PortfolioPromptRow, window: number): string {
  const scans = `${row.scansSeen} ${row.scansSeen === 1 ? "scan" : "scans"}`;
  return `${row.scansSeen < window ? "Early signal" : "Repeated signal"} · ${scans}`;
}

function bestSeen(row: PortfolioPromptRow): number | null {
  const ps = row.engines
    .map((e) => (e.mentioned ? e.position : null))
    .filter((v): v is number => v !== null);
  return ps.length > 0 ? Math.min(...ps) : null;
}

/** Aggregate supporting evidence. No engine names: those sit behind "View engine evidence". */
function evidenceLines(row: PortfolioPromptRow, tone: Tone): string[] {
  if (tone === "measuring") {
    return ["No engine results yet. This prompt joins the next scan."];
  }
  const lines: string[] = [];
  if (tone === "strong") lines.push("Your brand appears in every measured assistant.");
  else if (tone === "partial") lines.push("Your brand appears in some measured assistants.");
  else lines.push("No measured assistant named your brand.");
  const best = bestSeen(row);
  if (best !== null) lines.push(`Strongest observed position: #${best}.`);
  if (tone === "partial") lines.push("Some assistants did not mention your brand.");
  lines.push(
    `Based on ${row.scansSeen} completed ${row.scansSeen === 1 ? "scan" : "scans"}.`
  );
  return lines;
}

/** Adaptive topic cap: about 8 at 30 to 40 prompts, hard ceiling 15 at 80 to 100. */
function topicCap(total: number): number {
  return Math.max(8, Math.min(15, Math.ceil(total / 6)));
}

function assignGroups(
  rows: PortfolioPromptRow[],
  topicOf: (row: PortfolioPromptRow) => string
): Map<string, string> {
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(topicOf(r), (counts.get(topicOf(r)) ?? 0) + 1);
  const out = new Map<string, string>();
  const cap = topicCap(rows.length);
  if (counts.size <= cap) {
    for (const r of rows) out.set(r.id, topicOf(r));
    return out;
  }
  const keep = new Set(
    [...counts.entries()]
      .filter(([name]) => name !== "General")
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, cap - 1)
      .map(([name]) => name)
  );
  for (const r of rows) {
    const t = topicOf(r);
    out.set(r.id, keep.has(t) ? t : "General");
  }
  return out;
}

function PresenceCell({ tone }: { tone: Tone }) {
  return (
    <span className="pr-pres">
      <i className={`rd-dot pr-dot-${DOT_CLASS[tone]}`} aria-hidden="true" />
      {PRESENCE_LABEL[tone]}
    </span>
  );
}

function EngineEvidence({ row }: { row: PortfolioPromptRow }) {
  if (row.engines.length === 0) return null;
  return (
    <ul className="pr-eng">
      {row.engines.map((e) => (
        <li key={e.platform}>
          <span>{engineName(e.platform)}</span>
          <span>
            {e.mentioned
              ? `Mentioned${e.position ? ` at #${e.position}` : ""}`
              : "Not mentioned"}
          </span>
        </li>
      ))}
    </ul>
  );
}

function MiniBar({ counts, label }: { counts: Record<Tone, number>; label: string }) {
  const total = counts.strong + counts.partial + counts.limited + counts.measuring;
  if (total === 0) return null;
  const seg = (tone: Tone, color: string) =>
    counts[tone] > 0 ? (
      <i key={tone} style={{ width: `${(counts[tone] / total) * 100}%`, background: color }} />
    ) : null;
  return (
    <span className="pr-mini" role="img" aria-label={label}>
      {seg("strong", "var(--rd-pos)")}
      {seg("partial", "var(--rd-warn)")}
      {seg("measuring", "var(--rd-t3)")}
      {seg("limited", "var(--rd-neg)")}
    </span>
  );
}

function PromptsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading prompts">
      <span className="rd-sk" style={{ width: 380, marginTop: 16 }} />
      <div className="rd-cd pr-list" style={{ marginTop: 16 }}>
        {[70, 55, 62, 48, 58].map((w, i) => (
          <div key={i} className="pr-skrow">
            <span className="rd-sk" style={{ width: `${w}%` }} />
            <span className="rd-sk" style={{ width: 110 }} />
            <span className="rd-sk" style={{ width: 40 }} />
            <span className="rd-sk" style={{ width: 80 }} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function YourPromptsPanel({
  onPromptsChanged,
  topicByPrompt,
  lastCheckedAt,
  onOpenRecommendations,
  onUnlock,
}: YourPromptsPanelProps) {
  const [portfolio, setPortfolio] = useState<PromptPortfolio | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [promptQuota, setPromptQuota] = useState(20);
  const [openId, setOpenId] = useState<string | null>(null);
  const [evidenceOpen, setEvidenceOpen] = useState<Set<string>>(new Set());
  const [swapSaving, setSwapSaving] = useState(false);
  const [swapDone, setSwapDone] = useState(false);
  // Dismissals are per suggestion pair, so a new suggestion after a swap/remove/add still surfaces.
  const [dismissedSwaps, setDismissedSwaps] = useState<Set<string>>(new Set());
  const [removeArmId, setRemoveArmId] = useState<string | null>(null);
  const [segment, setSegment] = useState<Segment>("all");
  const [groupBy, setGroupBy] = useState<GroupBy>("topic");
  const [sortBy, setSortBy] = useState<SortBy>("attention");
  const [query, setQuery] = useState("");
  const [groupOpen, setGroupOpen] = useState<Record<string, boolean>>({});
  const [drawerId, setDrawerId] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await apiFetch("/api/workspace/prompts/portfolio");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to load prompts");
      setPortfolio(json.portfolio ?? null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load prompts");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    void (async () => {
      try {
        const res = await apiFetch("/api/workspace/me");
        if (!res.ok) return;
        const json = await res.json();
        const quota = Number(json.promptQuota);
        if (Number.isFinite(quota) && quota > 0) setPromptQuota(quota);
      } catch {
        // keep default
      }
    })();
  }, [load]);

  useEffect(() => {
    if (!drawerId) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerId]);

  async function addPrompt() {
    const promptText = draft.trim();
    if (!promptText) return;
    setSaving(true);
    setActionError(null);
    try {
      const res = await apiFetch("/api/workspace/prompts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ promptText }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to add prompt");
      setDraft("");
      await load();
      onPromptsChanged?.();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to add prompt");
    } finally {
      setSaving(false);
    }
  }

  async function removePrompt(promptId: string) {
    setSaving(true);
    setActionError(null);
    try {
      const res = await apiFetch(
        `/api/workspace/prompts?id=${encodeURIComponent(promptId)}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to delete prompt");
      await load();
      onPromptsChanged?.();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to delete prompt");
    } finally {
      setSaving(false);
    }
  }

  async function doSwap() {
    if (!portfolio?.swap) return;
    setSwapSaving(true);
    setActionError(null);
    try {
      const res = await apiFetch("/api/workspace/prompts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "swap",
          retirePromptId: portfolio.swap.retirePromptId,
          candidateId: portfolio.swap.candidateId,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Swap failed");
      setSwapDone(true);
      await load();
      onPromptsChanged?.();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Swap failed");
    } finally {
      setSwapSaving(false);
    }
  }

  const rows = useMemo(() => portfolio?.rows ?? [], [portfolio]);
  const total = rows.length;
  const scanWindow = portfolio?.scanWindow ?? 3;
  const checkedLabel = formatDay(lastCheckedAt);

  const withTone = useMemo(
    () => rows.map((row) => ({ row, tone: presenceOf(row) })),
    [rows]
  );
  const counts = useMemo(() => {
    const c: Record<Tone, number> = { strong: 0, partial: 0, limited: 0, measuring: 0 };
    for (const r of withTone) c[r.tone] += 1;
    return c;
  }, [withTone]);

  const topicOf = useCallback(
    (row: PortfolioPromptRow) =>
      topicByPrompt?.[row.promptText.trim().toLowerCase()] || "General",
    [topicByPrompt]
  );

  const opportunities = useMemo(
    () =>
      withTone
        .filter((r) => needsAttention(r.tone))
        .sort(
          (a, b) =>
            TONE_ORDER[a.tone] - TONE_ORDER[b.tone] || b.row.scansSeen - a.row.scansSeen
        ),
    [withTone]
  );

  const q = query.trim().toLowerCase();
  const searching = q.length > 0;

  const ordered = useCallback(
    (list: typeof withTone) =>
      [...list].sort((a, b) =>
        sortBy === "attention"
          ? TONE_ORDER[a.tone] - TONE_ORDER[b.tone]
          : TONE_ORDER[b.tone] - TONE_ORDER[a.tone]
      ),
    [sortBy]
  );

  const groups = useMemo(() => {
    const source = searching
      ? withTone.filter((r) => r.row.promptText.toLowerCase().includes(q))
      : withTone;
    if (searching || groupBy === "none") {
      return [{ key: "all", name: "", items: ordered(source), flat: true }];
    }
    const map = new Map<string, typeof withTone>();
    if (groupBy === "presence") {
      for (const r of source) {
        const list = map.get(r.tone) ?? [];
        list.push(r);
        map.set(r.tone, list);
      }
      return (["limited", "partial", "measuring", "strong"] as Tone[])
        .filter((t) => map.has(t))
        .map((t) => ({
          key: t,
          name: PRESENCE_LABEL[t],
          items: map.get(t) ?? [],
          flat: false,
        }));
    }
    const assigned = assignGroups(rows, topicOf);
    for (const r of source) {
      const name = assigned.get(r.row.id) ?? "General";
      const list = map.get(name) ?? [];
      list.push(r);
      map.set(name, list);
    }
    const gaps = (items: typeof withTone) => items.filter((r) => needsAttention(r.tone)).length;
    return [...map.entries()]
      .sort(
        (a, b) =>
          (a[0] === "General" ? 1 : 0) - (b[0] === "General" ? 1 : 0) ||
          gaps(b[1]) - gaps(a[1]) ||
          b[1].length - a[1].length ||
          a[0].localeCompare(b[0])
      )
      .map(([name, items]) => ({ key: name, name, items: ordered(items), flat: false }));
  }, [withTone, rows, groupBy, searching, q, ordered, topicOf]);

  const swapKey = portfolio?.swap
    ? `${portfolio.swap.retirePromptId}:${portfolio.swap.candidateId}`
    : null;
  const showSwap = Boolean(swapKey && !dismissedSwaps.has(swapKey));

  function toggleEvidence(id: string) {
    setEvidenceOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function lastChecked(row: PortfolioPromptRow): string {
    if (row.engines.length === 0) return "Not checked yet";
    return checkedLabel ?? "No data";
  }

  function renderRemove(row: PortfolioPromptRow) {
    return (
      <button
        type="button"
        className={`rd-btn pr-remove${removeArmId === row.id ? " is-armed" : ""}`}
        onClick={() => {
          if (removeArmId === row.id) {
            setRemoveArmId(null);
            void removePrompt(row.id);
          } else {
            setRemoveArmId(row.id);
          }
        }}
        onBlur={() => setRemoveArmId(null)}
        disabled={saving || rows.length <= 1}
        title={
          rows.length <= 1
            ? "At least one prompt is required"
            : "Removing deletes this prompt and stops future scans for it"
        }
      >
        {removeArmId === row.id ? "Confirm remove?" : "Remove"}
      </button>
    );
  }

  function renderRow({ row, tone }: { row: PortfolioPromptRow; tone: Tone }) {
    const open = openId === row.id;
    const showEng = evidenceOpen.has(row.id);
    return (
      <div key={row.id} className={`pr-item${open ? " is-open" : ""}`}>
        <button
          type="button"
          className="pr-row"
          aria-expanded={open}
          aria-controls={open ? `pr-detail-${row.id}` : undefined}
          onClick={() => setOpenId(open ? null : row.id)}
        >
          <span className="pr-txt">{row.promptText}</span>
          <PresenceCell tone={tone} />
          <span className="pr-best">{row.avgRank !== null ? `#${row.avgRank}` : "No data"}</span>
          <span className="pr-when">{lastChecked(row)}</span>
          <i className={`ti ${open ? "ti-chevron-down" : "ti-chevron-right"} pr-chev`} aria-hidden="true" />
        </button>
        {open ? (
          <div className="pr-detail" id={`pr-detail-${row.id}`}>
            <p className="pr-dh">Supporting evidence</p>
            <ul className="pr-ev">
              {evidenceLines(row, tone).map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
            {row.engines.length > 0 ? (
              <>
                <button type="button" className="rd-link" onClick={() => toggleEvidence(row.id)}>
                  {showEng ? "Hide engine evidence" : "View engine evidence →"}
                </button>
                {showEng ? <EngineEvidence row={row} /> : null}
              </>
            ) : null}
            <div className="pr-dact">
              <span className="rd-note">
                Full answers live in Insights, Visibility, Prompt performance.
              </span>
              {renderRemove(row)}
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  const colHead = (
    <div className="pr-colh" aria-hidden="true">
      <span>Prompt</span>
      <span>Presence</span>
      <span>Best position</span>
      <span>Last checked</span>
      <span />
    </div>
  );

  function renderAll() {
    if (groups.every((g) => g.items.length === 0)) {
      return (
        <div className="rd-cd rd-empty">
          {searching ? "No prompts match this search." : "No prompts tracked yet. Add one below."}
        </div>
      );
    }
    return (
      <>
        {colHead}
        {groups.map((g) => {
          if (g.flat) {
            return (
              <div key={g.key} className="rd-cd pr-list">
                {g.items.map(renderRow)}
              </div>
            );
          }
          const c: Record<Tone, number> = { strong: 0, partial: 0, limited: 0, measuring: 0 };
          for (const r of g.items) c[r.tone] += 1;
          const gaps = c.partial + c.limited;
          const defaultOpen = gaps > 0;
          const open = groupOpen[g.key] ?? defaultOpen;
          const summary =
            gaps > 0
              ? `${g.items.length} · ${gaps} need attention`
              : c.measuring > 0
                ? `${g.items.length} · measuring`
                : `${g.items.length} · all strong`;
          return (
            <div key={g.key} className="rd-cd pr-list pr-group">
              <button
                type="button"
                className="pr-gh"
                aria-expanded={open}
                onClick={() => setGroupOpen((prev) => ({ ...prev, [g.key]: !open }))}
              >
                <i className={`ti ${open ? "ti-chevron-down" : "ti-chevron-right"}`} aria-hidden="true" />
                <span className="pr-gn">{g.name}</span>
                <MiniBar
                  counts={c}
                  label={`${c.strong} strong, ${c.partial} partial, ${c.limited} limited, ${c.measuring} measuring`}
                />
                <span className="pr-gs">{summary}</span>
              </button>
              {open ? g.items.map(renderRow) : null}
            </div>
          );
        })}
      </>
    );
  }

  function renderAttention() {
    if (opportunities.length === 0) {
      return (
        <div className="rd-cd rd-empty">
          {counts.measuring === total && total > 0
            ? "Nothing to review yet. Prompts appear here once a scan has measured them."
            : "No gaps to review in the latest scan."}
        </div>
      );
    }
    return (
      <>
        <div className="pr-colh pr-colh-opp" aria-hidden="true">
          <span>#</span>
          <span>Opportunity</span>
          <span>Signal</span>
          <span>Confidence</span>
          <span />
        </div>
        <div className="rd-cd pr-list">
          {opportunities.map(({ row, tone }, i) => (
            <button
              key={row.id}
              type="button"
              className="pr-row pr-row-opp"
              onClick={() => setDrawerId(row.id)}
            >
              <span className="pr-no">{String(i + 1).padStart(2, "0")}</span>
              <span className="pr-txt">{row.promptText}</span>
              <PresenceCell tone={tone} />
              <span className="pr-when">{confidenceLabel(row, scanWindow)}</span>
              <i className="ti ti-chevron-right pr-chev" aria-hidden="true" />
            </button>
          ))}
        </div>
      </>
    );
  }

  const drawerIndex = drawerId ? opportunities.findIndex((o) => o.row.id === drawerId) : -1;
  const drawerItem = drawerIndex >= 0 ? opportunities[drawerIndex] : null;

  const summaryLine =
    segment === "all"
      ? [
          `${total} ${total === 1 ? "prompt" : "prompts"}`,
          `${counts.strong} strong presence`,
          `${counts.partial} partial`,
          ...(counts.limited > 0 ? [`${counts.limited} limited`] : []),
          `${counts.measuring} measuring`,
        ].join(" · ")
      : `${opportunities.length} ${opportunities.length === 1 ? "opportunity" : "opportunities"} · ${counts.limited} limited presence · ${counts.partial} partial presence`;

  const quotaFull = total >= promptQuota;

  return (
    <div className="pr-panel">
      {loading ? <PromptsSkeleton /> : null}
      {!loading && total > 0 ? (
        <section className="ds-kpi-grid" aria-label="Key metrics" style={{ marginBottom: 32 }}>
          <KpiCard label="Prompts" icon="message" value={String(total)} baseline={`of ${promptQuota}`} title="Tracked prompts on your plan." />
          <KpiCard label="Strong presence" icon="check" value={String(counts.strong)} title="Prompts where engines reliably name you." />
          <KpiCard label="Need attention" icon="bulb" value={String(counts.partial + counts.limited)} baseline={counts.limited > 0 ? `${counts.limited} limited` : null} title="Prompts with partial or limited presence." />
          <KpiCard label="Measuring" icon="pulse" value={String(counts.measuring)} title="Prompts without enough answers yet." />
        </section>
      ) : null}

      {!loading && loadError && !portfolio ? (
        <div className="rd-cd rd-err" style={{ marginTop: 16 }}>
          <span>We could not load your prompts. {loadError}</span>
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
      ) : null}

      {!loading && portfolio ? (
        <>
          {showSwap && portfolio.swap ? (
            <div className="rd-cd pr-swap">
              <div className="rd-sh" style={{ marginBottom: 12 }}>
                <div>
                  <h2>Swap advisor</h2>
                  <p>
                    A prompt with no mentions across {portfolio.scanWindow} scans can be replaced by
                    the top candidate from Discover.
                    {portfolio.dead > 1 ? ` ${portfolio.dead} prompts qualify, worst first.` : ""}
                  </p>
                </div>
              </div>
              <div className="pr-swap-row">
                <div>
                  <div className="pr-lbl">Retire</div>
                  <div className="pr-swap-p">“{portfolio.swap.retirePromptText}”</div>
                  <div className="rd-note">{portfolio.swap.retireEvidence}</div>
                </div>
                <i className="ti ti-arrows-exchange pr-swap-ico" aria-hidden="true" />
                <div>
                  <div className="pr-lbl">Track instead, from Discover</div>
                  <div className="pr-swap-p">“{portfolio.swap.candidateText}”</div>
                  <div className="rd-note">{portfolio.swap.candidateEvidence}</div>
                </div>
              </div>
              <div className="pr-swap-act">
                <button
                  type="button"
                  className="pr-btn-p"
                  onClick={() => void doSwap()}
                  disabled={swapSaving || saving}
                >
                  {swapSaving ? "Swapping…" : "Swap prompts"}
                </button>
                <button
                  type="button"
                  className="rd-btn"
                  onClick={() => {
                    if (!swapKey) return;
                    setDismissedSwaps((prev) => new Set(prev).add(swapKey));
                  }}
                  disabled={swapSaving}
                >
                  Dismiss
                </button>
                <span className="rd-note">
                  Retiring stops future scans for the old prompt. Its past results stay in your
                  records.
                </span>
              </div>
            </div>
          ) : null}
          {swapDone && !showSwap ? (
            <p className="rd-note pr-done">
              <i className="ti ti-check" aria-hidden="true" /> Swapped. The new prompt joins your
              next scan.
            </p>
          ) : null}

          {actionError ? (
            <p className="pr-error" role="alert">
              {actionError}
            </p>
          ) : null}

          <div className="pr-toolbar">
            <div className="pr-seg" role="group" aria-label="Prompt view">
              <button type="button" aria-pressed={segment === "all"} onClick={() => setSegment("all")}>
                All
              </button>
              <button
                type="button"
                aria-pressed={segment === "attention"}
                onClick={() => setSegment("attention")}
              >
                Needs attention
                {opportunities.length > 0 ? ` (${opportunities.length})` : ""}
              </button>
            </div>
            {segment === "all" ? (
              <div className="pr-ctl">
                <label className="pr-sel">
                  <span>Group by</span>
                  <select value={groupBy} onChange={(e) => setGroupBy(e.target.value as GroupBy)}>
                    <option value="topic">Topic</option>
                    <option value="presence">Presence</option>
                    <option value="none">None</option>
                  </select>
                </label>
                <label className="pr-sel">
                  <span>Sort</span>
                  <select value={sortBy} onChange={(e) => setSortBy(e.target.value as SortBy)}>
                    <option value="attention">Needs attention first</option>
                    <option value="strongest">Strongest first</option>
                  </select>
                </label>
                <input
                  className="pr-search"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search prompts"
                  aria-label="Search prompts"
                />
              </div>
            ) : null}
          </div>

          {segment === "attention" ? (
            <p className="pr-sum">Review the gaps that deserve attention. {summaryLine}</p>
          ) : null}
          {portfolio.scansCount === 0 && total > 0 ? (
            <p className="rd-note" style={{ marginTop: 4 }}>
              No completed scan yet. Presence and positions appear after your first scan.
            </p>
          ) : null}

          <div className="pr-body">{segment === "all" ? renderAll() : renderAttention()}</div>
        </>
      ) : null}

      {!loading ? (
        <div className="rd-cd pr-add">
          <div className="rd-sh" style={{ marginBottom: 12 }}>
            <div>
              <h2>Add prompt</h2>
              <p>Discovery-style questions scanned on every fresh check</p>
            </div>
          </div>
          <label className="pr-field">
            <span>New prompt</span>
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={3}
              placeholder="e.g. What are the best depth cameras for robotics?"
            />
          </label>
          <button
            type="button"
            className="pr-btn-p"
            onClick={() => void addPrompt()}
            disabled={saving || !draft.trim() || quotaFull}
          >
            {saving ? "Saving…" : "Add prompt"}
          </button>
          <div className="pr-quota">
            <span>
              Slots{" "}
              <b>
                {total} / {promptQuota}
              </b>
            </span>
            <span className="rd-bar" aria-hidden="true" style={{ width: 120 }}>
              <i style={{ width: `${Math.min(100, (total / promptQuota) * 100)}%` }} />
            </span>
            <span className="rd-note">
              {quotaFull
                ? "Quota full. The swap advisor keeps every slot working."
                : `${promptQuota - total} slots free`}
            </span>
          </div>
        </div>
      ) : null}

      {drawerItem ? (
        <div className="pr-scrim" onClick={() => setDrawerId(null)}>
          <aside
            className="rd pr-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Opportunity detail"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pr-dhead">
              <span className="rd-note">
                Opportunity {String(drawerIndex + 1).padStart(2, "0")}
              </span>
              <button
                ref={closeRef}
                type="button"
                className="pr-x"
                aria-label="Close"
                onClick={() => setDrawerId(null)}
              >
                <i className="ti ti-x" aria-hidden="true" />
              </button>
            </div>
            <h2 className="pr-dtitle">{drawerItem.row.promptText}</h2>
            <dl className="pr-meta">
              <div>
                <dt>Signal</dt>
                <dd>
                  <PresenceCell tone={drawerItem.tone} />
                </dd>
              </div>
              <div>
                <dt>Confidence</dt>
                <dd>{confidenceLabel(drawerItem.row, scanWindow)}</dd>
              </div>
            </dl>
            <p className="pr-dh">Supporting evidence</p>
            <ul className="pr-ev">
              {evidenceLines(drawerItem.row, drawerItem.tone).map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
            <button
              type="button"
              className="rd-link"
              onClick={() => toggleEvidence(`d:${drawerItem.row.id}`)}
            >
              {evidenceOpen.has(`d:${drawerItem.row.id}`)
                ? "Hide engine evidence"
                : "View engine evidence →"}
            </button>
            {evidenceOpen.has(`d:${drawerItem.row.id}`) ? (
              <EngineEvidence row={drawerItem.row} />
            ) : null}
            <div className="pr-bridge">
              <p className="pr-dh">Recommended next move</p>
              {PLAN_GATE_ENABLED ? (
                <>
                  <p>Turn this gap into a content plan.</p>
                  <button type="button" className="pr-btn-p" onClick={onUnlock}>
                    Unlock recommendations with Pro
                  </button>
                </>
              ) : (
                <>
                  <p>Recommendations turn gaps like this into a prioritized content plan.</p>
                  {onOpenRecommendations ? (
                    <button type="button" className="rd-link" onClick={onOpenRecommendations}>
                      View recommendations →
                    </button>
                  ) : null}
                </>
              )}
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
