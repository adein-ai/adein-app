"use client";

import { apiFetch } from "@/lib/auth-client";
import { useCallback, useEffect, useMemo, useState } from "react";

// Prompt Intelligence, Discovery Signal Score (renormalized over available
// sources) + Tracking Priority. All rules live server-side; this component
// only renders the derived fields the API returns.

interface CandidatePayload {
  id: string;
  promptText: string;
  category: string;
  intent: string | null;
  funnelStage: string | null;
  discoverySignalScore: number | null;
  trackingPriority: number | null;
  confidence: string;
  brandRelevance: number | null;
  brandRelevanceReason: string | null;
  lowRelevanceWarning: boolean;
  competitiveGap: number | null;
  competitorContext: { competitor?: string; contextLine?: string } | null;
  volumeStatus: string;
  sourceBreakdown: Record<string, number>;
  scoreExplanation: string | null;
  redditSubreddit: string | null;
  redditTopThreads: Array<{ title: string; permalink: string; score: number; comments: number }> | null;
  variants: string[];
  status: string;
  rejectionReason: string | null;
  canApprove: boolean;
  quotaImpact: string | null;
}

interface DiscoveryPayload {
  degraded: boolean;
  run: {
    trigger: string;
    status: string;
    completedAt: string | null;
    sourcesAvailable: string[];
    sourcesUnavailable: string[];
    surfacedCount: number;
    failureReason: string | null;
  } | null;
  volumeConnected: boolean;
  quotas: { quota: number; used: number; remaining: number };
  competitors?: Array<{ name: string; hasWebsite: boolean }>;
  summary: {
    surfaced: number;
    highPriority: number;
    competitorGaps: number;
    commercialIntent: number;
    lowConfidence: number;
  } | null;
  candidates: CandidatePayload[];
  error?: string;
}

const FILTERS = [
  ["all", "All"],
  ["high", "High priority"],
  ["gap", "Competitor gap"],
  ["commercial", "Commercial intent"],
  ["volume", "Volume pending"],
  ["reddit", "Reddit signal"],
  ["ai", "AI suggested"],
  ["approved", "Approved"],
  ["rejected", "Rejected"],
] as const;

const SORTS = [
  ["priority", "Tracking priority"],
  ["signal", "Discovery signal"],
  ["gap", "Competitive gap"],
  ["confidence", "Highest confidence"],
] as const;

const CONF_ORDER: Record<string, number> = { high: 3, medium: 2, low: 1 };

export function PromptResearchPanel() {
  const [data, setData] = useState<DiscoveryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("all");
  const [sort, setSort] = useState<string>("priority");
  const [busy, setBusy] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  // silent = background poll, it must not flash the loading state.
  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) {
      setLoading(true);
      // A background poll must not wipe an error the reader hasn't seen yet.
      setError(null);
    }
    try {
      const res = await apiFetch("/api/workspace/discovery");
      const json = (await res.json()) as DiscoveryPayload;
      if (!res.ok) throw new Error(json.error ?? "Failed to load discovery");
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load discovery");
    } finally {
      if (!opts?.silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(action: string, extra: Record<string, unknown> = {}, busyKey = action) {
    setBusy(busyKey);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch("/api/workspace/discovery", {
        method: "POST",
        body: JSON.stringify({ action, ...extra }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Action failed");
      if (action === "run") setNotice(`Discovery ${json.status}, ${json.surfaced} candidates surfaced.`);
      if (action === "scrape") {
        const outcome = json.outcome as { status: string; prompts: unknown[] };
        setNotice(
          outcome.status === "completed"
            ? `Competitor scan found ${outcome.prompts.length} likely target prompts, they join the next discovery run.`
            : outcome.status === "no_useful_prompts"
              ? "Competitor site scanned, no useful prompts found."
              : "This site could not be scanned."
        );
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
      // The run can outlive its request (serverless timeout), so re-read the
      // run row, the button state comes from there.
      if (action === "run") await load({ silent: true });
    } finally {
      setBusy(null);
    }
  }

  const visible = useMemo(() => {
    if (!data) return [];
    let list = data.candidates;
    if (filter === "approved") list = list.filter((c) => c.status === "approved");
    else if (filter === "rejected") list = list.filter((c) => c.status === "rejected");
    else {
      list = list.filter((c) => c.status === "pending");
      if (filter === "high") list = list.filter((c) => (c.trackingPriority ?? 0) >= 3);
      if (filter === "gap") list = list.filter((c) => c.category === "Competitor Gaps");
      if (filter === "commercial")
        list = list.filter((c) => ["commercial", "comparison", "transactional"].includes(c.intent ?? ""));
      if (filter === "volume") list = list.filter((c) => c.volumeStatus === "pending");
      if (filter === "reddit") list = list.filter((c) => c.redditSubreddit !== null);
      if (filter === "ai") list = list.filter((c) => (c.sourceBreakdown.llm_brainstorm ?? 0) > 0);
    }
    return [...list].sort((a, b) => {
      if (sort === "signal") return (b.discoverySignalScore ?? 0) - (a.discoverySignalScore ?? 0);
      if (sort === "gap") return (b.competitiveGap ?? 0) - (a.competitiveGap ?? 0);
      if (sort === "confidence")
        return (CONF_ORDER[b.confidence] ?? 0) - (CONF_ORDER[a.confidence] ?? 0);
      return (b.trackingPriority ?? 0) - (a.trackingPriority ?? 0);
    });
  }, [data, filter, sort]);

  const summary = data?.summary;
  const run = data?.run;
  // A run outlives the request that started it, so "is it running" comes from
  // the run row, not from the local busy flag.
  const runActive = run?.status === "queued" || run?.status === "running";
  // Source availability is only recorded when a run finishes. Before that
  // there is no count, and 0 would read as "all four sources failed".
  const sourceCount =
    run && (run.status === "completed" || run.status === "partial")
      ? run.sourcesAvailable.filter((s) => s !== "competitor_gap" && s !== "volume").length
      : null;

  useEffect(() => {
    if (!runActive) return;
    const timer = setInterval(() => void load({ silent: true }), 5000);
    return () => clearInterval(timer);
  }, [runActive, load]);

  const initialLoad = loading && !data;
  const cap = (v: string) => v.charAt(0).toUpperCase() + v.slice(1);

  return (
    <div className="pr-panel">
      {initialLoad ? (
        <div aria-busy="true" aria-label="Loading discovery">
          <span className="rd-sk" style={{ width: 360, marginTop: 16 }} />
          <div className="rd-cd pr-list" style={{ marginTop: 16 }}>
            {[68, 54, 60, 46].map((w, i) => (
              <div key={i} className="pr-skrow pr-skrow-c">
                <span className="rd-sk" style={{ width: `${w}%` }} />
                <span className="rd-sk" style={{ width: 120 }} />
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {!initialLoad && !data && error ? (
        <div className="rd-cd rd-err" style={{ marginTop: 16 }}>
          <span>We could not load discovery. {error}</span>
          <button type="button" className="rd-btn" onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : null}

      {data ? (
        <>
          {data.degraded ? (
            <p className="pr-banner">
              Discovery storage is not available yet, apply the latest Supabase migration to
              activate prompt research.
            </p>
          ) : null}
          {error ? (
            <p className="pr-error" role="alert">
              {error}
            </p>
          ) : null}
          {notice ? <p className="pr-banner">{notice}</p> : null}
          {run?.status === "failed" ? (
            <p className="pr-banner">
              The last discovery run failed{run.failureReason ? `, ${run.failureReason}` : ""}.
              Press Run discovery to try again.
            </p>
          ) : null}

          <div className="pr-dtool">
            <div>
              {summary ? (
                <p className="pr-sum" style={{ marginTop: 0 }}>
                  <strong>{summary.surfaced}</strong> candidates surfaced ·{" "}
                  <strong>{summary.highPriority}</strong> high priority ·{" "}
                  <strong>{summary.competitorGaps}</strong> competitor gaps ·{" "}
                  <strong>{summary.commercialIntent}</strong> commercial intent
                  {summary.lowConfidence > 0 ? (
                    <> · {summary.lowConfidence} awaiting stronger evidence</>
                  ) : null}
                </p>
              ) : null}
              <p className="rd-note" style={{ marginTop: 4 }}>
                {sourceCount !== null
                  ? `Sources available: ${sourceCount} of 4`
                  : runActive
                    ? "Sources available: discovery is running"
                    : run?.status === "failed"
                      ? "Sources available: last run failed"
                      : "Sources available: no completed run yet"}{" "}
                · Search volume: {data.volumeConnected ? "Connected" : "Not connected"}
                {run?.completedAt
                  ? ` · Last run (${run.trigger}) ${new Date(run.completedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
                  : ""}
              </p>
              {!data.volumeConnected ? (
                <p className="rd-note" style={{ marginTop: 4 }}>
                  Search-volume data is not connected yet. The current score uses Autocomplete,
                  Trends, Reddit, AI brainstorming and competitor-gap signals.
                </p>
              ) : null}
            </div>
            <button
              type="button"
              className="pr-btn-p"
              disabled={busy !== null || loading || runActive}
              onClick={() => void act("run")}
            >
              {busy === "run" || runActive ? "Running…" : "Run discovery"}
            </button>
          </div>

          <div className="pr-fbar">
            <div className="pr-chips" role="group" aria-label="Filter candidates">
              {FILTERS.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className="pr-chip"
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            <label className="pr-sel">
              <span>Sort</span>
              <select value={sort} onChange={(e) => setSort(e.target.value)}>
                {SORTS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="rd-cd pr-list">
            {visible.length === 0 ? (
              <div className="rd-empty">
                {data.candidates.length > 0 && filter !== "all"
                  ? "No candidates match this filter."
                  : runActive
                    ? "Discovery is running, candidates appear here as soon as it finishes."
                    : run?.status === "failed"
                      ? `The last discovery run failed${run.failureReason ? `, ${run.failureReason}` : ""}, press Run discovery to try again.`
                      : sourceCount !== null && run && run.sourcesUnavailable.length >= 3
                        ? `Discovery completed with limited data. Only ${sourceCount} of 4 active sources ${sourceCount === 1 ? "was" : "were"} available, so no candidates were surfaced. Try again later.`
                        : filter === "all"
                          ? "No candidates yet, press Run discovery, or wait for the weekly Monday run."
                          : "No candidates match this filter."}
              </div>
            ) : null}

            {visible.map((c) => (
              <div key={c.id} className="pr-cand">
                <div className="pr-cmeta">
                  <span title="Tracking priority: discovery signal × brand relevance × intent × competitive gap">
                    {c.trackingPriority !== null ? `Priority ${c.trackingPriority} of 5` : "Priority: no data"}
                  </span>
                  <span>{c.category}</span>
                  {c.intent ? (
                    <span>
                      {cap(c.intent)}
                      {c.funnelStage ? ` · ${c.funnelStage} stage` : ""}
                    </span>
                  ) : null}
                  <span>{cap(c.confidence)} confidence</span>
                  {c.volumeStatus === "pending" ? <span>Volume pending</span> : null}
                  {c.status !== "pending" ? <span>{cap(c.status)}</span> : null}
                </div>
                <div className="pr-ctext">{c.promptText}</div>
                {c.lowRelevanceWarning ? (
                  <p className="rd-note">
                    Lower brand relevance
                    {c.brandRelevanceReason ? `, ${c.brandRelevanceReason}` : ""}
                  </p>
                ) : null}
                {c.competitorContext?.contextLine ? (
                  <p className="rd-note">{c.competitorContext.contextLine}</p>
                ) : null}
                {c.redditSubreddit ? (
                  <p className="rd-note">
                    Engage in r/{c.redditSubreddit}
                    {c.redditTopThreads && c.redditTopThreads.length > 0 ? (
                      <>
                        , top thread: “{c.redditTopThreads[0].title}” (
                        {c.redditTopThreads[0].comments} comments)
                      </>
                    ) : null}
                  </p>
                ) : null}

                <button
                  type="button"
                  className="rd-link"
                  aria-expanded={expanded.has(c.id)}
                  onClick={() =>
                    setExpanded((prev) => {
                      const next = new Set(prev);
                      if (next.has(c.id)) next.delete(c.id);
                      else next.add(c.id);
                      return next;
                    })
                  }
                >
                  {expanded.has(c.id) ? "Hide" : "How this score was calculated"}
                </button>
                {expanded.has(c.id) && c.scoreExplanation ? (
                  <p className="rd-note">
                    Discovery signal {c.discoverySignalScore}/5, {c.scoreExplanation}
                    {c.variants.length > 0 ? ` · merged variants: ${c.variants.join(" · ")}` : ""}
                  </p>
                ) : null}

                {c.status === "pending" ? (
                  <div className="pr-cact">
                    <button
                      type="button"
                      className="pr-btn-p"
                      disabled={!c.canApprove || busy !== null}
                      title={
                        c.canApprove
                          ? (c.quotaImpact ?? undefined)
                          : "Prompt quota full, archive a prompt or upgrade."
                      }
                      onClick={() => void act("approve", { candidateId: c.id }, c.id)}
                    >
                      {busy === c.id ? "Adding…" : "Approve and track"}
                    </button>
                    <button
                      type="button"
                      className="rd-btn"
                      disabled={busy !== null}
                      onClick={() =>
                        void act("reject", { candidateId: c.id, reason: "not_relevant" }, c.id)
                      }
                    >
                      Reject
                    </button>
                    {c.quotaImpact && c.canApprove ? (
                      <span className="rd-note">{c.quotaImpact}</span>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ))}
          </div>

          {(data.competitors?.length ?? 0) > 0 ? (
            <div className="rd-cd pr-scrape">
              <div className="rd-sh" style={{ marginBottom: 12 }}>
                <div>
                  <h2>Competitor content</h2>
                  <p>Scan competitor content for target prompts (1 per competitor per day).</p>
                </div>
              </div>
              <div className="pr-chips">
                {data.competitors!.map((comp) => (
                  <button
                    key={comp.name}
                    type="button"
                    className="rd-btn"
                    disabled={!comp.hasWebsite || busy !== null}
                    title={comp.hasWebsite ? undefined : "No website on file for this competitor"}
                    onClick={() =>
                      void act("scrape", { competitorName: comp.name }, `scrape:${comp.name}`)
                    }
                  >
                    {busy === `scrape:${comp.name}` ? "Scanning…" : `Scan ${comp.name}`}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {summary && data.quotas ? (
            <p className="rd-note" style={{ marginTop: 16 }}>
              Tracking {data.quotas.used}/{data.quotas.quota} prompts. ClerAEO surfaces the
              highest-priority candidates up to your plan limit. Lower-ranked and duplicate
              candidates are filtered automatically.
            </p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
