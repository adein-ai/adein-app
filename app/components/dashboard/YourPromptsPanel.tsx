"use client";

import { KpiCard } from "@/app/components/ds/ui";

import type {
  PortfolioPromptRow,
  PromptPortfolio,
} from "@/lib/prompt-portfolio";
import { apiFetch } from "@/lib/auth-client";
import { fetchWorkspaceMe } from "@/lib/workspace-me-client";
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
type Segment = "all" | "mentioned" | "not" | "attention";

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
const TONE_ORDER: Record<Tone, number> = {
  limited: 0,
  partial: 1,
  measuring: 2,
  strong: 3,
};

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
  if (tone === "strong")
    lines.push("Your brand appears in every measured assistant.");
  else if (tone === "partial")
    lines.push("Your brand appears in some measured assistants.");
  else lines.push("No measured assistant named your brand.");
  const best = bestSeen(row);
  if (best !== null) lines.push(`Strongest observed position: #${best}.`);
  if (tone === "partial")
    lines.push("Some assistants did not mention your brand.");
  lines.push(
    `Based on ${row.scansSeen} completed ${row.scansSeen === 1 ? "scan" : "scans"}.`,
  );
  return lines;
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

const DASH = String.fromCharCode(0x2014);

function mentionCount(row: PortfolioPromptRow): number {
  return row.engines.filter((e) => e.mentioned).length;
}

/** Checked on at least one engine and named on none: a gap worth flagging. */
function isGap(row: PortfolioPromptRow): boolean {
  return row.scansSeen > 0 && row.engines.length > 0 && mentionCount(row) === 0;
}

/** Coverage bar: share of checked engines that named you. Same width for any engine count; hover lists them. */
function MentionDots({ row }: { row: PortfolioPromptRow }) {
  if (row.engines.length === 0)
    return <span className="pt-muted">Not checked yet</span>;
  const n = mentionCount(row);
  return (
    <span
      className="pt-dots"
      title={row.engines
        .map(
          (e) =>
            `${ENGINE_LABELS[e.platform as keyof typeof ENGINE_LABELS] ?? e.platform}: ${e.mentioned ? "named" : "not named"}`,
        )
        .join(", ")}
    >
      <span className="pt-cov" aria-hidden="true">
        <i style={{ width: `${(n / row.engines.length) * 100}%` }} />
      </span>
      <span className="pt-muted">
        {n} of {row.engines.length}
      </span>
    </span>
  );
}

/** Score change between the last two scans this prompt was in; a dash when there is no pair. */
function changeOf(row: PortfolioPromptRow): number | null {
  const seen = row.spark.filter((v): v is number => v !== null);
  return seen.length < 2
    ? null
    : Math.round(seen[seen.length - 1] - seen[seen.length - 2]);
}

function ChangeCell({ row }: { row: PortfolioPromptRow }) {
  const d = changeOf(row);
  if (d === null) return <span className="pt-num pt-muted">{DASH}</span>;
  if (d === 0) return <span className="pt-num pt-muted">0 pts</span>;
  return (
    <span className={`pt-num ${d > 0 ? "pt-up" : "pt-down"}`}>
      {d > 0 ? "▲" : "▼"} {Math.abs(d)} pts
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
  const [sortKey, setSortKey] = useState<
    "none" | "mentioned" | "position" | "change"
  >("none");
  const [sortDir, setSortDir] = useState<1 | -1>(1);
  const [search, setSearch] = useState("");
  const [showAll, setShowAll] = useState(false);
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
      setLoadError(
        err instanceof Error ? err.message : "Failed to load prompts",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    void (async () => {
      try {
        const res = await fetchWorkspaceMe();
        if (!res.ok) return;
        const quota = Number(res.data.promptQuota);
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
      setActionError(
        err instanceof Error ? err.message : "Failed to add prompt",
      );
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
        { method: "DELETE" },
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to delete prompt");
      await load();
      onPromptsChanged?.();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to delete prompt",
      );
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

  const withTone = useMemo(
    () => rows.map((row) => ({ row, tone: presenceOf(row) })),
    [rows],
  );
  const counts = useMemo(() => {
    const c: Record<Tone, number> = {
      strong: 0,
      partial: 0,
      limited: 0,
      measuring: 0,
    };
    for (const r of withTone) c[r.tone] += 1;
    return c;
  }, [withTone]);

  const topicOf = useCallback(
    (row: PortfolioPromptRow) =>
      topicByPrompt?.[row.promptText.trim().toLowerCase()] || "General",
    [topicByPrompt],
  );

  const opportunities = useMemo(
    () =>
      withTone
        .filter((r) => needsAttention(r.tone))
        .sort(
          (a, b) =>
            TONE_ORDER[a.tone] - TONE_ORDER[b.tone] ||
            b.row.scansSeen - a.row.scansSeen,
        ),
    [withTone],
  );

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
          <span>
            <span className="pt-tag">{topicOf(row)}</span>
          </span>
          <MentionDots row={row} />
          <span className="pt-num">
            {row.avgRank !== null ? row.avgRank.toFixed(1) : DASH}
          </span>
          <ChangeCell row={row} />
          <span className="pt-status">
            {isGap(row) ? <span className="pt-flag">Gap</span> : null}
          </span>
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
                <button
                  type="button"
                  className="rd-link"
                  onClick={() => toggleEvidence(row.id)}
                >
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

  const sortBtn = (
    key: "mentioned" | "position" | "change",
    label: string,
    right = false,
  ) => (
    <button
      type="button"
      className={`pt-sort${right ? " pt-r" : ""}${sortKey === key ? " is-on" : ""}`}
      onClick={() => {
        if (sortKey === key) setSortDir((d) => (d === 1 ? -1 : 1));
        else {
          setSortKey(key);
          setSortDir(1);
        }
      }}
    >
      {label}
      {sortKey === key ? (sortDir === 1 ? " ↓" : " ↑") : ""}
    </button>
  );

  const colHead = (
    <div className="pr-colh pt-colh">
      <span>Prompt</span>
      <span>Topic</span>
      {sortBtn("mentioned", "Mentioned in")}
      {sortBtn("position", "Avg. position", true)}
      {sortBtn("change", "Change", true)}
      <span />
    </div>
  );

  const mentionedRows = withTone.filter((r) => mentionCount(r.row) > 0);
  const notRows = withTone.filter(
    (r) => r.row.engines.length > 0 && mentionCount(r.row) === 0,
  );
  const inSegment =
    segment === "mentioned"
      ? mentionedRows
      : segment === "not"
        ? notRows
        : withTone;
  const term = search.trim().toLowerCase();
  const filtered = term
    ? inSegment.filter((r) => r.row.promptText.toLowerCase().includes(term))
    : inSegment;
  const sorted =
    sortKey !== "none"
      ? [...filtered].sort((a, b) => {
          // Missing values always sink to the bottom, whichever way the column is sorted.
          const val = (r: (typeof filtered)[number]): number | null =>
            sortKey === "mentioned"
              ? r.row.engines.length
                ? mentionCount(r.row) / r.row.engines.length
                : null
              : sortKey === "position"
                ? r.row.avgRank
                : changeOf(r.row);
          const va = val(a);
          const vb = val(b);
          if (va === null && vb === null) return 0;
          if (va === null) return 1;
          if (vb === null) return -1;
          // Best first: more coverage, a lower (better) position, a bigger gain.
          const best = sortKey === "position" ? va - vb : vb - va;
          return best * sortDir;
        })
      : filtered;
  const PAGE = 8;
  const shown = !showAll ? sorted.slice(0, PAGE) : sorted;

  function renderAll() {
    if (sorted.length === 0) {
      return (
        <div className="pt-empty">
          {total === 0
            ? "No prompts tracked yet. Add one below."
            : term
              ? "No prompts match this search."
              : "No prompts in this view."}
        </div>
      );
    }
    return (
      <>
        {colHead}
        <div className="pt-list">{shown.map(renderRow)}</div>
        {
          <div className="pt-foot">
            <span>
              Showing {shown.length} of {sorted.length}{" "}
              {sorted.length === 1 ? "prompt" : "prompts"}
            </span>
            {sorted.length > PAGE ? (
              <button
                type="button"
                className="ds-card__link"
                onClick={() => setShowAll((v) => !v)}
              >
                {showAll ? "Show fewer" : "View all prompts"}
              </button>
            ) : null}
          </div>
        }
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
              <span className="pr-when">
                {confidenceLabel(row, scanWindow)}
              </span>
              <i className="ti ti-chevron-right pr-chev" aria-hidden="true" />
            </button>
          ))}
        </div>
      </>
    );
  }

  const drawerIndex = drawerId
    ? opportunities.findIndex((o) => o.row.id === drawerId)
    : -1;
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
        <section
          className="ds-kpi-grid"
          aria-label="Key metrics"
          style={{ marginBottom: 32 }}
        >
          <KpiCard
            label="Prompts"
            icon="message"
            value={String(total)}
            baseline={`of ${promptQuota}`}
            title="Tracked prompts on your plan."
          />
          <KpiCard
            label="Strong presence"
            icon="check"
            value={String(counts.strong)}
            title="Prompts where engines reliably name you."
          />
          <KpiCard
            label="Need attention"
            icon="bulb"
            value={String(counts.partial + counts.limited)}
            baseline={counts.limited > 0 ? `${counts.limited} limited` : null}
            title="Prompts with partial or limited presence."
          />
          <KpiCard
            label="Measuring"
            icon="pulse"
            value={String(counts.measuring)}
            title="Prompts without enough answers yet."
          />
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
                    A prompt with no mentions across {portfolio.scanWindow}{" "}
                    scans can be replaced by the top candidate from Discover.
                    {portfolio.dead > 1
                      ? ` ${portfolio.dead} prompts qualify, worst first.`
                      : ""}
                  </p>
                </div>
              </div>
              <div className="pr-swap-row">
                <div>
                  <div className="pr-lbl">Retire</div>
                  <div className="pr-swap-p">
                    “{portfolio.swap.retirePromptText}”
                  </div>
                  <div className="rd-note">{portfolio.swap.retireEvidence}</div>
                </div>
                <i
                  className="ti ti-arrows-exchange pr-swap-ico"
                  aria-hidden="true"
                />
                <div>
                  <div className="pr-lbl">Track instead, from Discover</div>
                  <div className="pr-swap-p">
                    “{portfolio.swap.candidateText}”
                  </div>
                  <div className="rd-note">
                    {portfolio.swap.candidateEvidence}
                  </div>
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
                  Retiring stops future scans for the old prompt. Its past
                  results stay in your records.
                </span>
              </div>
            </div>
          ) : null}
          {swapDone && !showSwap ? (
            <p className="rd-note pr-done">
              <i className="ti ti-check" aria-hidden="true" /> Swapped. The new
              prompt joins your next scan.
            </p>
          ) : null}

          {actionError ? (
            <p className="pr-error" role="alert">
              {actionError}
            </p>
          ) : null}

          <div className="pt-card">
            <div className="pt-head">
              <h3 className="ds-card__title">Tracked prompts</h3>
              {
                <input
                  className="pt-search"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search prompts"
                  aria-label="Search prompts"
                />
              }
              <div className="ds-seg" role="group" aria-label="Prompt view">
                {(
                  [
                    ["all", "All", total],
                    ["mentioned", "Mentioned", mentionedRows.length],
                    ["not", "Not mentioned", notRows.length],
                  ] as const
                ).map(([key, label, n]) => (
                  <button
                    key={key}
                    type="button"
                    className="ds-seg__opt"
                    aria-pressed={segment === key}
                    onClick={() => setSegment(key)}
                  >
                    {label} <span className="pt-count">{n}</span>
                  </button>
                ))}
              </div>
            </div>
            {segment === "attention" ? (
              <p className="pr-sum">
                Review the gaps that deserve attention. {summaryLine}
              </p>
            ) : null}
            {portfolio.scansCount === 0 && total > 0 ? (
              <p className="rd-note" style={{ marginTop: 4 }}>
                No completed scan yet. Presence and positions appear after your
                first scan.
              </p>
            ) : null}

            <div className="pr-body">
              {segment === "attention" ? renderAttention() : renderAll()}
            </div>
          </div>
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
              <i
                style={{
                  width: `${Math.min(100, (total / promptQuota) * 100)}%`,
                }}
              />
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
                  <p>
                    Recommendations turn gaps like this into a prioritized
                    content plan.
                  </p>
                  {onOpenRecommendations ? (
                    <button
                      type="button"
                      className="rd-link"
                      onClick={onOpenRecommendations}
                    >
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
