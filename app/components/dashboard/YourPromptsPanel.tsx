"use client";

import type {
  PortfolioPromptRow,
  PromptPortfolio,
} from "@/lib/prompt-portfolio";
import { apiFetch } from "@/lib/auth-client";
import { useEffect, useState } from "react";

/* Prompt Portfolio, prompts are investments, not settings. Verdict split,
   graded capsules (rules in lib/prompt-portfolio.ts, shown in tooltips),
   Swap Advisor pairing dead weight with the top Discover candidate. */

interface YourPromptsPanelProps {
  onPromptsChanged?: () => void;
  /** Routes to Actions → Recommendations. Powers the invisible-prompt
   *  callout's fix button, the click ClayHog's equivalent copy lacks. */
  onOpenRecommendations?: () => void;
}

const ENGINE_CHIP: Record<string, string> = {
  chatgpt: "GPT",
  claude: "CLD",
  perplexity: "PPX",
  gemini: "GEM",
  copilot: "COP",
};

const ENGINE_LABEL: Record<string, string> = {
  chatgpt: "ChatGPT",
  claude: "Claude",
  perplexity: "Perplexity",
  gemini: "Gemini",
  copilot: "Copilot",
};

function Spark({
  points,
  grade,
}: {
  points: (number | null)[];
  grade: string | null;
}) {
  const real = points.filter((v): v is number => v !== null);
  if (real.length < 2) return <span className="pf-spark-none">—</span>;
  const w = 80;
  const h = 26;
  const max = 100;
  const step = points.length > 1 ? w / (points.length - 1) : w;
  const y = (v: number) => h - 4 - (Math.max(0, Math.min(max, v)) / max) * (h - 8);
  // Null scans break the path, a gap renders as a gap, never a fake slope.
  let d = "";
  let pen = false;
  points.forEach((v, i) => {
    if (v === null) {
      pen = false;
      return;
    }
    d += `${pen ? "L" : "M"}${(i * step).toFixed(1)} ${y(v).toFixed(1)} `;
    pen = true;
  });
  const color =
    grade === "A"
      ? "var(--pos)"
      : grade === "D"
        ? "var(--neg)"
        : grade === "C"
          ? "var(--warn)"
          : "var(--accent)";
  let lastIdx = points.length - 1;
  while (lastIdx >= 0 && points[lastIdx] === null) lastIdx -= 1;
  const lastX = lastIdx * step;
  const lastY = y(points[lastIdx] as number);
  return (
    <svg
      className="pf-spark"
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      aria-hidden="true"
    >
      <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />
      <circle cx={lastX} cy={lastY} r="3" fill={color} />
    </svg>
  );
}

export function YourPromptsPanel({
  onPromptsChanged,
  onOpenRecommendations,
}: YourPromptsPanelProps) {
  const [portfolio, setPortfolio] = useState<PromptPortfolio | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [promptQuota, setPromptQuota] = useState(20);
  const [openId, setOpenId] = useState<string | null>(null);
  const [swapSaving, setSwapSaving] = useState(false);
  const [swapDone, setSwapDone] = useState(false);
  // Dismissals are per suggestion pair, so a *new* suggestion after a
  // swap/remove/add still surfaces.
  const [dismissedSwaps, setDismissedSwaps] = useState<Set<string>>(new Set());
  const [removeArmId, setRemoveArmId] = useState<string | null>(null);

  async function load() {
    setError(null);
    try {
      const res = await apiFetch("/api/workspace/prompts/portfolio");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to load prompts");
      setPortfolio(json.portfolio ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load prompts");
    } finally {
      setLoading(false);
    }
  }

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
  }, []);

  async function addPrompt() {
    const promptText = draft.trim();
    if (!promptText) return;
    setSaving(true);
    setError(null);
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
      setError(err instanceof Error ? err.message : "Failed to add prompt");
    } finally {
      setSaving(false);
    }
  }

  async function removePrompt(promptId: string) {
    setSaving(true);
    setError(null);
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
      setError(err instanceof Error ? err.message : "Failed to delete prompt");
    } finally {
      setSaving(false);
    }
  }

  async function doSwap() {
    if (!portfolio?.swap) return;
    setSwapSaving(true);
    setError(null);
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
      setError(err instanceof Error ? err.message : "Swap failed");
    } finally {
      setSwapSaving(false);
    }
  }

  const rows = portfolio?.rows ?? [];
  const total = rows.length;
  const swapKey = portfolio?.swap
    ? `${portfolio.swap.retirePromptId}:${portfolio.swap.candidateId}`
    : null;
  const showSwap = Boolean(swapKey && !dismissedSwaps.has(swapKey));

  return (
    <div className="dash-prompts-page">
      <header className="dash-page-header">
        <h1 className="dash-page-title">Prompt Portfolio</h1>
        <p className="dash-page-sub">
          Every tracked question is a slot that either earns AI visibility or
          wastes a scan. Grades update on every fresh check.
        </p>
      </header>

      {!loading && portfolio ? (
        <div className="pf-verdict">
          <div className="pf-verdict-num">
            {portfolio.earning}
            <small>/{total}</small>
          </div>
          <div className="pf-verdict-copy">
            <h2>
              {portfolio.scansCount === 0
                ? `Your ${total} questions are ready, run a scan to see which ones earn.`
                : `Your ${total} questions are your storefront, ${portfolio.earning} are earning visibility.`}
            </h2>
            <p>
              {portfolio.scansCount === 0
                ? "No completed scans yet. Grades, engine results and the Swap Advisor appear after your first fresh check."
                : [
                    portfolio.weak > 0 ? `${portfolio.weak} underperform` : null,
                    portfolio.dead > 0
                      ? `${portfolio.dead} have earned nothing in ${portfolio.scanWindow} straight scans`
                      : null,
                    portfolio.unscanned > 0
                      ? `${portfolio.unscanned} await their first scan`
                      : null,
                    portfolio.coldStart
                      ? `dead-weight calls need ${portfolio.scanWindow} scans of history (${portfolio.scansCount}/${portfolio.scanWindow} so far)`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Every slot is working."}
            </p>
            {total > 0 && portfolio.scansCount > 0 ? (
              <div className="pf-segbar" aria-hidden="true">
                <i
                  style={{
                    width: `${(portfolio.earning / total) * 100}%`,
                    background: "linear-gradient(90deg, var(--accent), var(--pos))",
                  }}
                />
                <i
                  style={{
                    width: `${(portfolio.weak / total) * 100}%`,
                    background: "var(--warn)",
                  }}
                />
                <i
                  style={{
                    width: `${(portfolio.dead / total) * 100}%`,
                    background: "var(--neg)",
                  }}
                />
              </div>
            ) : null}
          </div>
          {portfolio.scansCount > 0 ? (
            <div className="pf-verdict-pills">
              <span className="pf-pill is-good">{portfolio.earning} earning</span>
              <span className="pf-pill is-weak">{portfolio.weak} weak</span>
              <span className="pf-pill is-dead">{portfolio.dead} dead weight</span>
            </div>
          ) : null}
        </div>
      ) : null}

      {showSwap && portfolio?.swap ? (
        <div className="pf-swap">
          <div className="pf-swap-tag">
            ⇄ Swap advisor · upgrade found
            {portfolio && portfolio.dead > 1
              ? ` (${portfolio.dead} dead-weight prompts, worst first)`
              : ""}
          </div>
          <div className="pf-swap-row">
            <div className="pf-swap-cell">
              <div className="pf-swap-lbl">Retire, dead weight</div>
              <div className="pf-swap-prompt">“{portfolio.swap.retirePromptText}”</div>
              <div className="pf-swap-ev is-bad">{portfolio.swap.retireEvidence}</div>
            </div>
            <div className="pf-swap-arrow" aria-hidden="true">
              ⇄
            </div>
            <div className="pf-swap-cell">
              <div className="pf-swap-lbl">Track instead, from Discover</div>
              <div className="pf-swap-prompt">“{portfolio.swap.candidateText}”</div>
              <div className="pf-swap-ev is-good">
                {portfolio.swap.candidateEvidence}
              </div>
            </div>
          </div>
          <div className="pf-swap-actions">
            <button
              type="button"
              className="dash-btn dash-btn-primary"
              onClick={() => void doSwap()}
              disabled={swapSaving || saving}
            >
              {swapSaving ? "Swapping…" : "Swap prompts"}
            </button>
            <button
              type="button"
              className="dash-btn"
              onClick={() => {
                if (!swapKey) return;
                setDismissedSwaps((prev) => new Set(prev).add(swapKey));
              }}
              disabled={swapSaving}
            >
              Dismiss
            </button>
            <span className="pf-swap-note">
              Retiring stops future scans for the old prompt, its past results
              stay in your records.
            </span>
          </div>
        </div>
      ) : null}
      {swapDone && !showSwap ? (
        <p className="pf-swap-done">
          <i className="ti ti-check" aria-hidden="true" /> Swapped, the new
          prompt joins your next scan.
        </p>
      ) : null}

      {error ? <p className="dash-prompts-error">{error}</p> : null}

      <div className="dash-card">
        <div className="dash-card-header">
          <div className="dash-card-title">Portfolio · {total} tracked</div>
          <div className="dash-card-sub">
            A/B/C grade your latest scan; dead weight needs{" "}
            {portfolio?.scanWindow ?? 3} scans of zero mentions, expand any row
            for its exact rule
          </div>
        </div>

        {loading ? (
          <p className="dash-empty-copy">Loading portfolio...</p>
        ) : rows.length === 0 ? (
          <p className="dash-empty-copy">No prompts configured yet.</p>
        ) : (
          <ul className="pf-list">
            {rows.map((row: PortfolioPromptRow) => {
              const open = openId === row.id;
              return (
                <li
                  key={row.id}
                  className={`pf-cap${row.grade === "D" ? " is-dead" : ""}${open ? " is-open" : ""}`}
                >
                  <div
                    className="pf-cap-head"
                    role="button"
                    tabIndex={0}
                    aria-expanded={open}
                    aria-controls={open ? `pf-detail-${row.id}` : undefined}
                    onClick={() => setOpenId(open ? null : row.id)}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return;
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setOpenId(open ? null : row.id);
                      }
                    }}
                  >
                    <span
                      className={`pf-grade ${row.grade ? `is-${row.grade.toLowerCase()}` : "is-none"}`}
                      title={row.gradeReason || undefined}
                    >
                      {row.grade ?? "·"}
                    </span>
                    <span className="pf-cap-main">
                      <span className="pf-cap-prompt">“{row.promptText}”</span>
                      <span className="pf-cap-sub">{row.subLine}</span>
                    </span>
                    <span className="pf-cap-engines">
                      {row.engines.map((e) => (
                        <span
                          key={e.platform}
                          className={`pp-echip pp-echip-${e.platform} ${e.mentioned ? "pf-on" : "pf-off"}`}
                          title={`${ENGINE_LABEL[e.platform] ?? e.platform}: ${
                            e.mentioned
                              ? `mentioned${e.position ? ` at #${e.position}` : ""}`
                              : "absent"
                          }`}
                        >
                          {ENGINE_CHIP[e.platform] ?? e.platform.slice(0, 3).toUpperCase()}
                        </span>
                      ))}
                    </span>
                    <span className="pf-cap-rank">
                      {row.avgRank !== null ? (
                        <>
                          avg rank <b>#{row.avgRank}</b>
                        </>
                      ) : (
                        <>avg rank <b>—</b></>
                      )}
                    </span>
                    <Spark points={row.spark} grade={row.grade} />
                    <span className="pf-chev" aria-hidden="true">
                      {open ? "⌄" : "›"}
                    </span>
                  </div>
                  {open ? (
                    <div className="pf-cap-detail" id={`pf-detail-${row.id}`}>
                      <p className="pf-detail-reason">{row.gradeReason}</p>
                      {row.engines.length > 0 ? (
                        <ul className="pf-detail-engines">
                          {row.engines.map((e) => (
                            <li key={e.platform}>
                              <span className={`pp-echip pp-echip-${e.platform}`}>
                                {ENGINE_CHIP[e.platform] ?? e.platform}
                              </span>
                              {e.mentioned
                                ? `Mentioned${e.position ? ` at rank #${e.position}` : ""}`
                                : "Absent from the answer"}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="pf-detail-reason">
                          No engine results yet, this prompt joins the next scan.
                        </p>
                      )}
                      {row.engines.length > 0 &&
                      row.engines.every((e) => !e.mentioned) ? (
                        // Thin-data verdict, said plainly (ClayHog does the
                        // honesty; we add the click). Only claims what the
                        // row proves: every engine ran, none mentioned us.
                        <div className="pf-invisible-callout" role="status">
                          <p className="pf-invisible-copy">
                            <strong>You’re invisible for this prompt.</strong>{" "}
                            Every tracked engine answered it without mentioning
                            you in the latest scan.
                          </p>
                          {onOpenRecommendations ? (
                            <button
                              type="button"
                              className="dash-btn dash-btn-primary pf-invisible-cta"
                              onClick={onOpenRecommendations}
                            >
                              See what to fix →
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                      <div className="pf-detail-actions">
                        <span className="pf-detail-hint">
                          Full answers live in Insights → Visibility → Prompt
                          performance
                        </span>
                        <button
                          type="button"
                          className={`dash-btn dash-btn-ghost${removeArmId === row.id ? " pf-remove-armed" : ""}`}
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
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="dash-card">
        <div className="dash-card-header">
          <div className="dash-card-title">Add prompt</div>
          <div className="dash-card-sub">
            Discovery-style questions scanned on every fresh check
          </div>
        </div>
        <label className="dash-prompts-field">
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
          className="dash-btn dash-btn-primary"
          onClick={() => void addPrompt()}
          disabled={saving || !draft.trim() || total >= promptQuota}
        >
          {saving ? "Saving..." : "Add prompt"}
        </button>
      </div>

      <div className="pf-quota">
        Slots{" "}
        <b>
          {total} / {promptQuota}
        </b>
        <span className="pf-quota-bar" aria-hidden="true">
          <i
            style={{ width: `${Math.min(100, (total / promptQuota) * 100)}%` }}
          />
        </span>
        <span className="pf-quota-note">
          {total >= promptQuota
            ? "Quota full, the Swap Advisor keeps every slot working"
            : `${promptQuota - total} slots free`}
        </span>
      </div>
    </div>
  );
}
