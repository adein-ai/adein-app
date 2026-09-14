"use client";

import { apiFetch } from "@/lib/auth-client";
import type {
  BrandKitFields,
  BrandKitValidation,
} from "@/lib/briefs/boilerplate";
import { BRAND_KIT_FIELDS } from "@/lib/briefs/boilerplate";
import { NarratedLine } from "@/app/components/dashboard/NarratedLoading";
import type { OpportunityRow, QuotaState } from "@/lib/opportunities/store";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

interface OpportunitiesPayload {
  storageAvailable: boolean;
  active: OpportunityRow[];
  resolved: OpportunityRow[];
  quota: QuotaState;
  lockedCount: number;
}

type Filter =
  | "all"
  | "critical"
  | "quickwins"
  | "Content"
  | "Technical"
  | "Authority"
  | "Monitoring"
  | "fixed"
  | "dismissed";
type Sort = "impact" | "newest" | "quickwins" | "confidence";

const CONF_ORDER: Record<string, number> = { high: 3, medium: 2, low: 1 };

/* KSE presentation layer (2026-07-27): asset identity per rec type,
   transparent est-pts model, week's plan, impact×effort quadrant, proof. */
const ASSET_FOR_REC: Record<string, { icon: string; label: string; tint: string }> = {
  content_gap: { icon: "❓", label: "FAQ / CONTENT", tint: "amber" },
  onpage_rewrite: { icon: "✍️", label: "REWRITE", tint: "purple" },
  schema_fix: { icon: "🔧", label: "SCHEMA FIX", tint: "blue" },
  freshness_decay: { icon: "🕰️", label: "REFRESH", tint: "purple" },
  per_llm: { icon: "🤖", label: "ENGINE FIX", tint: "blue" },
  prompt_recommendation: { icon: "🔍", label: "TRACK PROMPT", tint: "teal" },
  cannibalization_fix: { icon: "🪓", label: "MERGE PAGES", tint: "purple" },
  competitor_prompt_mining: { icon: "⛏️", label: "MINE PROMPTS", tint: "teal" },
  citation_win: { icon: "📡", label: "CITATION WIN", tint: "teal" },
  prompt_winback: { icon: "⚔️", label: "WIN-BACK", tint: "amber" },
  offsite_action: { icon: "📣", label: "OFF-SITE", tint: "blue" },
};

function assetFor(recType: string, title: string) {
  if (/\bvs\b/i.test(title)) return { icon: "⚖️", label: "COMPARISON", tint: "teal" };
  return ASSET_FOR_REC[recType] ?? { icon: "💡", label: recType.replace(/_/g, " ").toUpperCase(), tint: "teal" };
}

const EFFORT_X: Record<string, number> = {
  "5 min": 8, "15 min": 18, "30 min": 30, "2 hours": 48, "Half Day": 68, Developer: 88,
};

/** Transparent estimate: visibility is a mention rate, so winning a prompt moves it by about
    that prompt's share of all tracked prompts. Capped so one card never promises the moon. */
function estPts(affected: number, totalPrompts: number): number {
  return Math.min(8, Math.round(((affected / Math.max(1, totalPrompts)) * 100) * 10) / 10);
}

export function OpportunitiesPanel({ onOpenTasks }: { onOpenTasks?: () => void } = {}) {
  const [data, setData] = useState<OpportunitiesPayload | null>(null);
  const [memoryCandidates, setMemoryCandidates] = useState<OpportunityRow[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("impact");
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [acting, setActing] = useState<string | null>(null);
  const [briefs, setBriefs] = useState<Record<string, string>>({});
  const [briefMeta, setBriefMeta] = useState<Record<string, { usedBrandKit: boolean; generatedAt: string; updatedAt?: string }>>({});
  const [briefLoading, setBriefLoading] = useState<string | null>(null);
  const [briefErrors, setBriefErrors] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState<string | null>(null);
  const [totalPrompts, setTotalPrompts] = useState(20);
  const [proof, setProof] = useState<Array<{
    id: string; title: string; beforePct: number; afterPct: number;
    aggregatePp: number; final: boolean;
  }>>([]);
  const [kit, setKit] = useState<BrandKitFields>({});
  const [kitValidation, setKitValidation] = useState<BrandKitValidation | null>(null);
  const [kitOpen, setKitOpen] = useState(false);
  const [kitSaving, setKitSaving] = useState(false);
  const [kitSaved, setKitSaved] = useState(false);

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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load");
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

  const rows = useMemo(() => {
    const source =
      data && data.storageAvailable
        ? filter === "fixed" || filter === "dismissed"
          ? data.resolved.filter((r) => r.status === filter)
          : data.active
        : (memoryCandidates ?? []);
    let filtered = source;
    if (filter === "critical") filtered = source.filter((r) => r.critical);
    else if (filter === "quickwins")
      filtered = source.filter((r) => r.displayPriority === "Quick Win");
    else if (["Content", "Technical", "Authority", "Monitoring"].includes(filter))
      filtered = source.filter((r) => r.category === filter);

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      filtered = filtered.filter((r) =>
        [r.title, r.recommendation, r.affectedCompetitor, r.affectedUrl, r.affectedTopic]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q))
      );
    }

    return [...filtered].sort((a, b) => {
      if (sort === "newest")
        return b.firstDetectedAt.localeCompare(a.firstDetectedAt);
      if (sort === "quickwins")
        return (
          Number(b.displayPriority === "Quick Win") -
            Number(a.displayPriority === "Quick Win") || b.rankScore - a.rankScore
        );
      if (sort === "confidence")
        return CONF_ORDER[b.confidence] - CONF_ORDER[a.confidence] || b.rankScore - a.rankScore;
      return b.rankScore - a.rankScore;
    });
  }, [data, memoryCandidates, filter, sort, search]);

  const expandedRow = useMemo(() => {
    if (!expanded) return null;
    return (
      data?.active.find((r) => r.id === expanded) ??
      data?.resolved.find((r) => r.id === expanded) ??
      memoryCandidates?.find((r) => r.id === expanded) ??
      null
    );
  }, [expanded, data, memoryCandidates]);

  const summary = useMemo(() => {
    const active = data?.storageAvailable ? data.active : (memoryCandidates ?? []);
    const open = active.filter((r) => !r.locked);
    const quickWins = open.filter((r) => r.displayPriority === "Quick Win");
    const critical = open.filter((r) => r.critical);
    const highImpact = open.filter(
      (r) => r.estimatedGain === "Very High" || r.estimatedGain === "High"
    );
    const top = open[0] ?? null;
    // Opportunity Score = avg of top-10 (impact × confidence multiplier).
    const top10 = [...open].sort((a, b) => b.rankScore - a.rankScore).slice(0, 10);
    const score =
      open.length >= 5
        ? Math.min(100, Math.round(top10.reduce((a, r) => a + r.rankScore, 0) / top10.length))
        : null;
    return { open, quickWins, critical, highImpact, top, score };
  }, [data, memoryCandidates]);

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
    void (async () => {
      try {
        const res = await apiFetch("/api/workspace/me");
        if (res.ok) {
          const json = await res.json();
          const q = Number(json.promptQuota);
          if (Number.isFinite(q) && q > 0) setTotalPrompts(q);
        }
      } catch {
        // default stands
      }
      try {
        const res = await apiFetch("/api/workspace/tasks");
        if (res.ok) {
          const json = await res.json();
          const rows = Array.isArray(json.tasks) ? json.tasks : [];
          setProof(
            rows
              .filter(
                (t: {
                  result?: { display?: string; beforePct?: number; afterPct?: number } | null;
                  taskStatus?: string;
                }) =>
                  t.taskStatus !== "archived" &&
                  t.result &&
                  t.result.display !== "no_change" &&
                  Number.isFinite(t.result.beforePct) &&
                  Number.isFinite(t.result.afterPct)
              )
              .sort(
                (a: { measurementStatus?: string }, b: { measurementStatus?: string }) =>
                  Number(b.measurementStatus === "measured") -
                  Number(a.measurementStatus === "measured")
              )
              .map((t: {
                id: string; title: string;
                result: { beforePct: number; afterPct: number; aggregatePp: number; kind?: string };
                measurementStatus?: string;
              }) => ({
                id: t.id,
                title: t.title,
                beforePct: t.result.beforePct,
                afterPct: t.result.afterPct,
                aggregatePp: t.result.aggregatePp,
                final: t.measurementStatus === "measured",
              }))
              .slice(0, 4)
          );
        }
      } catch {
        // proof section simply hides
      }
    })();
  }, []);

  const quota = data?.quota;
  const storageMissing = data ? !data.storageAvailable : false;

  return (
    <div className="dash-prompts-page">
      <header className="dash-page-header">
        <h1 className="dash-page-title">Opportunities</h1>
        <p className="dash-page-sub">
          Your deterministic AI optimization advisor, what matters, why it
          matters, and the next action.
        </p>
      </header>

      {error ? <p className="dash-prompts-error">{error}</p> : null}
      {storageMissing ? (
        <p className="dash-prompts-error">
          Results are not being saved, apply the latest database migration to
          enable statuses and weekly quotas.
        </p>
      ) : null}
      {notes.map((note) => (
        <p key={note} className="dash-page-sub">
          {note}
        </p>
      ))}

      {data && data.active.length > 0 ? (
        <div className="cb-verdict">
          {(() => {
            const openRows = data.active.filter((r) => !r.locked);
            const uniquePrompts = new Set(
              openRows.flatMap((r) => (r.affectedPrompts ?? []).map((x) => x.trim().toLowerCase()))
            );
            const totalEst = estPts(uniquePrompts.size, totalPrompts);
            return (
              <div className="cb-verdict-main">
                <span
                  className="cb-verdict-rank"
                  title={
                    totalEst > 0
                      ? `Transparent estimate: ${uniquePrompts.size} unique prompts these recommendations touch ÷ your ${totalPrompts} tracked prompts × the 50% mention-rate weight (capped).`
                      : undefined
                  }
                >
                  {totalEst > 0 ? `+${totalEst.toFixed(1)} pts` : openRows.length}
                </span>
                <span className="cb-verdict-copy">
                  {totalEst > 0 ? "available across " : "open recommendation"}
                  {totalEst > 0
                    ? `${openRows.length} open recommendation${openRows.length === 1 ? "" : "s"}`
                    : openRows.length === 1
                      ? ""
                      : "s"}
                  {quota ? ` · ${quota.opensUsed}/${quota.opensLimit} opened this week` : ""}
                  {data.lockedCount > 0 ? ` · ${data.lockedCount} locked` : ""}
                </span>
              </div>
            );
          })()}
          {proof.length > 0 ? (
            <span className="cb-verdict-clear">
              <i className="ti ti-trending-up" aria-hidden="true" />
              Track record: {proof.length} measured ·{" "}
              {(
                proof.reduce(
                  (s2, t) => s2 + (Number.isFinite(t.aggregatePp) ? t.aggregatePp : 0),
                  0
                ) / proof.length
              ).toFixed(1)}{" "}
              pp avg
            </span>
          ) : (
            (() => {
              const top = [...data.active].sort((a, b) => b.impact - a.impact)[0];
              return top ? (
                <span className="src-verdict-note">
                  <i className="ti ti-bulb" aria-hidden="true" />
                  Highest impact: {top.title}
                </span>
              ) : null;
            })()
          )}
        </div>
      ) : null}

      {data && data.active.length > 0 ? (
        <div className="kse-row">
          <div className="dash-card kse-plan">
            <div className="dash-card-title">This week&apos;s plan</div>
            <div className="dash-card-sub">Top 3 by impact ÷ effort, finish these before opening more</div>
            {[...data.active]
              .filter((r) => !r.locked)
              .sort(
                (a, b) =>
                  b.impact / (EFFORT_X[b.effort] ?? 50) - a.impact / (EFFORT_X[a.effort] ?? 50)
              )
              .slice(0, 3)
              .map((row) => {
                const asset = assetFor(row.recType, row.title);
                return (
                  <div key={row.id} className={`kse-hero tint-${asset.tint}`}>
                    <div className="kse-hero-tile">
                      <i aria-hidden>{asset.icon}</i>
                      <span>{asset.label}</span>
                    </div>
                    <div className="kse-hero-main">
                      <div className="kse-hero-title">{row.title}</div>
                      <div className="kse-hero-why">{row.whyThisExists}</div>
                      <div className="kse-hero-chips">
                        <span className="chip-conf">{row.confidence} confidence</span>
                        <span className="chip-eff">{row.effort}</span>
                        <span className="chip-ev">
                          {row.affectedPrompts?.length ?? 0} prompt
                          {(row.affectedPrompts?.length ?? 0) === 1 ? "" : "s"}
                        </span>
                      </div>
                    </div>
                    <div className="kse-hero-side">
                      {estPts(row.affectedPrompts?.length ?? 0, totalPrompts) > 0 ? (
                        <div className="kse-hero-gain">
                          +{estPts(row.affectedPrompts?.length ?? 0, totalPrompts).toFixed(1)} pts
                          <small>EST. GAIN</small>
                        </div>
                      ) : (
                        <div className="kse-hero-gain is-muted">
                          {row.estimatedGain}
                          <small>EST. GAIN</small>
                        </div>
                      )}
                      <button
                        type="button"
                        className="dash-btn dash-btn-primary"
                        onClick={() => void openCard(row)}
                        title="Opening a new card uses one of your weekly opens"
                      >
                        Open →
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
          <div className="dash-card kse-quad-card">
            <div className="dash-card-title">Where to spend effort</div>
            <div className="dash-card-sub">Impact vs effort · every open recommendation</div>
            <div className="kse-quad">
              <div className="kse-quad-v" />
              <div className="kse-quad-h" />
              <span className="kse-quad-lbl tl">QUICK WINS</span>
              <span className="kse-quad-lbl tr">BIG BETS</span>
              <span className="kse-quad-lbl bl">FILL-INS</span>
              <span className="kse-quad-lbl br">SKIP FOR NOW</span>
              {data.active.filter((r) => !r.locked).slice(0, 12).map((row, i) => {
                const asset = assetFor(row.recType, row.title);
                // small deterministic jitter so identical impact+effort dots
                // don't stack unclickably
                const x = (EFFORT_X[row.effort] ?? 50) + ((i % 3) - 1) * 3;
                const y = 100 - Math.min(96, Math.max(6, row.impact));
                return (
                  <button
                    key={row.id}
                    type="button"
                    className={`kse-dot${row.impact >= 50 && x <= 50 ? " hot" : ""}`}
                    style={{ left: `${x}%`, top: `${y}%` }}
                    title={`${row.title} · impact ${row.impact} · ${row.effort}`}
                    onClick={() => void openCard(row)}
                  >
                    {asset.icon}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      <div className="dash-card">
        <div className="dash-card-header">
          <button
            type="button"
            className="dash-kit-toggle"
            onClick={() => setKitOpen((prev) => !prev)}
          >
            <div>
              <div className="dash-card-title">
                Brand Kit{" "}
                {kitValidation ? (
                  <span className="dash-source-tag">
                    {kitValidation.completeness}% complete
                  </span>
                ) : null}
              </div>
              <div className="dash-card-sub">
                Briefs are written in this voice.{" "}
                {kitValidation && !kitValidation.passed
                  ? "Using generic brand voice for missing fields."
                  : ""}
              </div>
            </div>
            <span aria-hidden>{kitOpen ? "▴" : "▾"}</span>
          </button>
        </div>
        {kitOpen ? (
          <div className="dash-kit-grid">
            {BRAND_KIT_FIELDS.map((field) => (
              <label key={field.key} className="dash-kit-field">
                <span>{field.label}</span>
                <textarea
                  rows={2}
                  value={kit[field.key] ?? ""}
                  onChange={(e) =>
                    setKit((prev) => ({ ...prev, [field.key]: e.target.value }))
                  }
                />
              </label>
            ))}
            <div className="dash-kit-actions">
              {kitValidation?.warnings.map((warning) => (
                <span key={warning} className="dash-page-sub">
                  {warning}
                </span>
              ))}
              <button
                type="button"
                className="dash-btn dash-btn-primary"
                onClick={() => void saveKit()}
                disabled={kitSaving}
              >
                {kitSaving ? "Saving…" : kitSaved ? "Saved ✓" : "Save Brand Kit"}
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <div className="dash-card-title">Opportunity summary</div>
            <div className="dash-card-sub">
              {quota
                ? `${quota.opensUsed}/${quota.opensLimit} scorecard opens used this week (${quota.plan} plan, resets Monday)`
                : "Scorecard opens are limited per week by plan"}
            </div>
          </div>
          <button
            type="button"
            className="dash-btn dash-btn-primary"
            onClick={() => void refresh()}
            disabled={refreshing}
          >
            {refreshing ? "Detecting…" : "Refresh opportunities"}
          </button>
        </div>

        <div className="dash-summary-stats">
          <div>
            <strong>{summary.score ?? "—"}</strong>
            <span>opportunity score{summary.score === null ? " (collecting data…)" : ""}</span>
          </div>
          <div>
            <strong>{summary.open.length}</strong>
            <span>open opportunities</span>
          </div>
          <div>
            <strong>{summary.critical.length}</strong>
            <span>critical</span>
          </div>
          <div>
            <strong>{summary.quickWins.length}</strong>
            <span>quick wins</span>
          </div>
          <div>
            <strong>{summary.highImpact.length}</strong>
            <span>high impact</span>
          </div>
        </div>
        {summary.top ? (
          <p className="dash-insight">
            Highest impact next action: {summary.top.title}
          </p>
        ) : null}
        {quota ? (
          <div className="dash-quota-meter" aria-hidden>
            <div
              style={{
                width: `${Math.min(100, (quota.opensUsed / Math.max(1, quota.opensLimit)) * 100)}%`,
              }}
            />
          </div>
        ) : null}
      </div>

      {summary.quickWins.length > 0 ? (
        <div className="dash-card">
          <div className="dash-card-title">Quick wins</div>
          <div className="dash-card-sub">High impact, low effort, start here.</div>
          <div className="dash-quickwins">
            {summary.quickWins.slice(0, 5).map((row) => (
              <button
                key={row.id}
                type="button"
                className="dash-quickwin-chip"
                onClick={() => void openCard(row)}
              >
                ⚡ {row.title} <em>{row.effort}</em>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="dash-card">
        <div className="dash-card-header">
          <div className="dash-opp-filters">
            {(
              [
                ["all", "All"],
                ["critical", "Critical"],
                ["quickwins", "Quick Wins"],
                ["Content", "Content"],
                ["Technical", "Technical"],
                ["Authority", "Authority"],
                ["Monitoring", "Monitoring"],
                ["fixed", "Fixed"],
                ["dismissed", "Dismissed"],
              ] as Array<[Filter, string]>
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={`dash-btn ${filter === value ? "dash-btn-primary" : ""}`}
                onClick={() => setFilter(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="dash-opp-tools">
            <input
              className="dash-opp-search"
              placeholder="Search keyword, competitor, URL…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              className="dash-opp-sort"
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
            >
              <option value="impact">Highest impact</option>
              <option value="newest">Newest</option>
              <option value="quickwins">Quick wins</option>
              <option value="confidence">Highest confidence</option>
            </select>
          </div>
        </div>

        {loading ? <p className="dash-page-sub">Loading opportunities…</p> : null}
        {!loading && rows.length === 0 ? (
          <p className="dash-page-sub">
            {summary.open.length === 0
              ? "No opportunities yet, run a scan, then press Refresh opportunities."
              : "Nothing matches this filter."}
          </p>
        ) : null}

        <div className="dash-scorecards">
          {rows.map((row) => (
            <div
              key={row.id}
              className={`dash-scorecard${row.locked ? " locked" : ""}${row.critical ? " critical" : ""}`}
            >
              <button
                type="button"
                className="dash-scorecard-head"
                onClick={() => void openCard(row)}
                disabled={row.locked}
              >
                <div className="dash-scorecard-top">
                  <span className="dash-source-tag">{row.recType.replace(/_/g, " ")}</span>
                  {row.critical ? <span className="dash-check-no">critical</span> : null}
                  <span className="dash-opp-impact">{row.impact}</span>
                </div>
                <strong>{row.title}</strong>
                {!row.locked ? (
                  <div className="dash-scorecard-meta">
                    <span>{row.displayPriority}</span>
                    <span>{row.effort}</span>
                    <span>{row.estimatedGain} gain</span>
                    <span>{"★".repeat(row.roiStars)}</span>
                    <span>{row.confidence} confidence</span>
                  </div>
                ) : (
                  <div className="dash-scorecard-meta">
                    <span>Upgrade to unlock</span>
                  </div>
                )}
                {row.blockedBy ? (
                  <div className="dash-blocked-tag">
                    Blocked by: Cannibalization recommendation
                  </div>
                ) : null}
              </button>
            </div>
          ))}
        </div>

        {data && data.lockedCount > 0 ? (
          <p className="dash-page-sub">
            {data.lockedCount} more detected, upgrade to unlock, or wait for
            Monday&apos;s reset.
          </p>
        ) : null}
      </div>

      {proof.length > 0 ? (
        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <div className="dash-card-title">Proof, what following the engine did</div>
              <div className="dash-card-sub">
                Measured against frozen baselines at day 28 / day 60
                {onOpenTasks ? " · full detail in Tasks" : ""}
              </div>
            </div>
          </div>
          <div className="kse-proof-grid">
            {proof.map((t) => (
              <div key={t.id} className="kse-proof-card">
                <div className="kse-proof-head">
                  <span className={`kse-proof-badge${t.final ? " final" : ""}`}>
                    {t.final ? "✓ DAY-60 FINAL" : "⏱ EARLY SIGNAL"}
                  </span>
                  <span className="kse-proof-title">{t.title}</span>
                </div>
                <div className="kse-proof-nums">
                  <b>{t.beforePct}%</b>
                  <i className="ti ti-arrow-narrow-right" aria-hidden="true" />
                  <b className="is-after">{t.afterPct}%</b>
                  <span className={`kse-proof-delta${t.aggregatePp < 0 ? " neg" : ""}`}>
                    {t.aggregatePp >= 0 ? "▲ +" : "▼ "}
                    {Math.abs(t.aggregatePp)} pp
                  </span>
                  <svg viewBox="0 0 150 34" className="kse-proof-spark" aria-hidden="true">
                    <path d="M0,24 C25,24 40,23 55,23" className="kse-spark-pre" fill="none" />
                    <path
                      d={`M55,23 C85,${23 - (t.aggregatePp > 0 ? 8 : -4)} 115,${23 - (t.aggregatePp > 0 ? 13 : -6)} 148,${23 - (t.aggregatePp > 0 ? 16 : -8)}`}
                      className="kse-spark-post"
                      fill="none"
                    />
                    <line x1="55" y1="4" x2="55" y2="30" className="kse-spark-ship" />
                    <circle cx="148" cy={23 - (t.aggregatePp > 0 ? 16 : -8)} r="2.5" className="kse-spark-dot" />
                  </svg>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {expandedRow && typeof document !== "undefined"
        ? createPortal(
        <div
          className="kse-modal-scrim"
          role="presentation"
          onClick={() => setExpanded(null)}
        >
          <div
            className="kse-modal"
            role="dialog"
            aria-label={expandedRow.title}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="kse-modal-head">
              <div>
                <span className="dash-source-tag">{expandedRow.recType.replace(/_/g, " ")}</span>
                <h3>{expandedRow.title}</h3>
                <div className="dash-scorecard-meta">
                  <span>{expandedRow.displayPriority}</span>
                  <span>{expandedRow.effort}</span>
                  <span>{expandedRow.estimatedGain} gain</span>
                  <span>{expandedRow.confidence} confidence</span>
                </div>
              </div>
              <button
                type="button"
                className="kse-modal-close"
                onClick={() => setExpanded(null)}
                aria-label="Close"
              >
                <i className="ti ti-x" aria-hidden="true" />
              </button>
            </div>

            <div className="dash-scorecard-detail">
              <p className="dash-issue-why">{expandedRow.whyThisExists}</p>
              <p className="dash-issue-rec">→ {expandedRow.recommendation}</p>
              {expandedRow.expectedOutcome ? (
                <p className="dash-page-sub">Expected outcome: {expandedRow.expectedOutcome}</p>
              ) : null}
              {expandedRow.fixSteps.length > 0 ? (
                <ol className="dash-fix-steps">
                  {expandedRow.fixSteps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              ) : null}
              {expandedRow.evidence.length > 0 ? (
                <details>
                  <summary className="dash-source-path">Evidence ({expandedRow.evidence.length})</summary>
                  <ul className="dash-gap-list">
                    {expandedRow.evidence.slice(0, 6).map((item, index) => {
                      const e = item as Record<string, string>;
                      return (
                        <li key={index}>
                          <span>{e.prompt ?? e.url ?? e.competitor ?? e.topic}</span>
                          <em>{[e.platform, e.citation].filter(Boolean).join(" · ")}</em>
                        </li>
                      );
                    })}
                  </ul>
                </details>
              ) : null}
              <div className="dash-brief-slot">
                {(() => {
                  const row = expandedRow;
                  const brief = briefs[row.id] ?? row.brief;
                  const meta = briefMeta[row.id];
                  const briefError = briefErrors[row.id];
                  if (briefLoading === row.id) {
                    return (
                      <p className="dash-page-sub">
                        <NarratedLine
                          steps={[
                            "Reading the recommendation…",
                            "Studying the evidence…",
                            kitValidation?.usable
                              ? "Applying your brand voice…"
                              : "Drafting in a generic voice…",
                            "Writing your brief…",
                            "Polishing…",
                          ]}
                          intervalMs={2800}
                        />
                      </p>
                    );
                  }
                  if (briefError) {
                    return (
                      <div>
                        <p className="dash-prompts-error">{briefError}</p>
                        <button
                          type="button"
                          className="dash-btn"
                          onClick={() => void generateBriefFor(row)}
                        >
                          Retry generation
                        </button>
                      </div>
                    );
                  }
                  if (!brief) {
                    return (
                      <div>
                        <p className="dash-page-sub">
                          No brief has been generated yet. Generate a
                          personalized implementation brief.
                        </p>
                        <button
                          type="button"
                          className="dash-btn dash-btn-primary"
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
                  return (
                    <div className="dash-brief">
                      <div className="dash-brief-context">
                        <span>Generated from: {row.recType.replace(/_/g, " ")}</span>
                        {row.affectedTopic ? <span>Topic: {row.affectedTopic}</span> : null}
                        {row.affectedCompetitor ? (
                          <span>Competitor: {row.affectedCompetitor}</span>
                        ) : null}
                        <span>Evidence: {row.evidence.length} items</span>
                        <span className={usedKit ? "dash-check-yes" : "dash-check-na"}>
                          {usedKit ? "Generated using Brand Kit ✓" : "Generic Voice"}
                        </span>
                      </div>
                      {(() => {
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
                          <div className="dash-brief-text">
                            <p className="kse-brief-lead">{lead}</p>
                            {rest ? (
                              <details className="kse-brief-more">
                                <summary>Full brief</summary>
                                <div>{rest}</div>
                              </details>
                            ) : null}
                          </div>
                        );
                      })()}
                      <div className="dash-brief-footer">
                        <span className="dash-page-sub">
                          {words} words · ~{Math.max(1, Math.round(words / 220))} min read
                          {generatedAt
                            ? ` · Generated ${new Date(generatedAt).toLocaleDateString()}`
                            : ""}
                        </span>
                        <button
                          type="button"
                          className="dash-btn dash-btn-primary"
                          onClick={() => void copyBrief(row.id, brief)}
                        >
                          {copied === row.id ? "Copied ✓" : "Copy Brief"}
                        </button>
                        <button
                          type="button"
                          className="dash-btn"
                          onClick={() => void generateBriefFor(row, true)}
                          disabled={regenUsedThisWeek || briefLoading === row.id}
                          title="Regenerate using the latest Brand Kit"
                        >
                          {regenUsedThisWeek
                            ? "Regenerated this week"
                            : "Regenerate (1/week)"}
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
              <div className="dash-scorecard-actions">
                <span className="dash-page-sub">Owner: {expandedRow.recommendedOwner}</span>
                {["detected", "viewed", "in_progress"].includes(expandedRow.status) ? (
                  <>
                    {expandedRow.status !== "in_progress" ? (
                      <button
                        type="button"
                        className="dash-btn"
                        onClick={() => void act(expandedRow, "in_progress")}
                        disabled={acting === expandedRow.id}
                      >
                        Start working
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="dash-btn dash-btn-primary"
                      onClick={() => void act(expandedRow, "fixed")}
                      disabled={acting === expandedRow.id}
                    >
                      {expandedRow.fixedButtonLabel}
                    </button>
                    <button
                      type="button"
                      className="dash-btn"
                      onClick={() => void act(expandedRow, "dismissed")}
                      disabled={acting === expandedRow.id}
                    >
                      Not relevant
                    </button>
                  </>
                ) : (
                  <>
                    <span className="dash-source-tag">{expandedRow.status}</span>
                    {expandedRow.status === "fixed" && onOpenTasks ? (
                      <button
                        type="button"
                        className="dash-btn"
                        onClick={onOpenTasks}
                        title="Shipped work becomes a task, we measure the visibility trend at day 28 (early signal) and day 60 (final)."
                      >
                        View task & trend →
                      </button>
                    ) : null}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>,
        document.body
      )
        : null}
    </div>
  );
}
