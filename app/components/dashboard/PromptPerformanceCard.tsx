"use client";

import type { DashboardPromptAnalysisRow } from "@/lib/types";
import { ENGINE_IDS, ENGINE_LABELS } from "@/lib/visibility/v3/constants";
import { useMemo, useState } from "react";

/* Prompt performance, one row per prompt, engines merged (design Option A),
   optional topic grouping (Option B), weakest-first so problems surface,
   full answers in a slide-in drawer. */

interface PromptPerformanceCardProps {
  rows: DashboardPromptAnalysisRow[];
  brandName: string;
  /** Null is the topic index. A concrete topic is a URL-addressable detail view. */
  detailTopic?: string | null;
  onOpenTopic?: (topic: string) => void;
  onBackFromTopic?: () => void;
}

/* Every engine the pipeline can return, in one canonical order. A row whose
   engine is missing from this list would still count in avgScore but never
   get a column, so the list is the constants, not a hand copy. */
const ENGINE_ORDER: readonly string[] = ENGINE_IDS;

const ENGINE_CHIP: Record<string, string> = {
  chatgpt: "GPT",
  claude: "CLD",
  perplexity: "PPX",
  gemini: "GEM",
  copilot: "COP",
  ai_overview: "AIO",
  ai_mode: "AIM",
};

function chipFor(engine: string): string {
  return ENGINE_CHIP[engine] ?? engine.replace(/[^a-z0-9]/gi, "").slice(0, 3).toUpperCase();
}

function labelFor(engine: string): string {
  return (ENGINE_LABELS as Record<string, string>)[engine] ?? engine;
}

interface MergedPrompt {
  prompt: string;
  topic: string;
  perEngine: Map<string, DashboardPromptAnalysisRow>;
  avgScore: number;
  bestPosition: number | null;
  sentiment: string;
  competitors: string[];
}

function cleanTopic(topic: string, prompt: string): string {
  const t = topic.trim();
  if (!t || t.toLowerCase() === prompt.trim().toLowerCase()) return "General";
  return t;
}

function mergeRows(rows: DashboardPromptAnalysisRow[]): MergedPrompt[] {
  const byPrompt = new Map<string, MergedPrompt>();
  for (const row of rows) {
    let entry = byPrompt.get(row.prompt);
    if (!entry) {
      entry = {
        prompt: row.prompt,
        topic: cleanTopic(row.topic, row.prompt),
        perEngine: new Map(),
        avgScore: 0,
        bestPosition: null,
        sentiment: "neutral",
        competitors: [],
      };
      byPrompt.set(row.prompt, entry);
    }
    entry.perEngine.set(row.platform, row);
  }
  for (const entry of byPrompt.values()) {
    const engineRows = [...entry.perEngine.values()];
    entry.avgScore = Math.round(
      engineRows.reduce((sum, r) => sum + r.score, 0) / Math.max(1, engineRows.length)
    );
    const positions = engineRows
      .map((r) => r.position)
      .filter((p): p is number => p !== null && p > 0);
    entry.bestPosition = positions.length > 0 ? Math.min(...positions) : null;
    if (engineRows.some((r) => r.sentiment === "negative")) entry.sentiment = "negative";
    else if (engineRows.some((r) => r.sentiment === "positive")) entry.sentiment = "positive";
    const seen = new Set<string>();
    for (const r of engineRows) {
      for (const c of r.competitors) {
        if (!seen.has(c)) {
          seen.add(c);
          entry.competitors.push(c);
        }
      }
    }
  }
  return [...byPrompt.values()];
}

function scoreClass(score: number): string {
  if (score >= 70) return "is-strong";
  if (score >= 40) return "is-mid";
  return "is-weak";
}

export function PromptPerformanceCard({
  rows,
  brandName,
  detailTopic = null,
  onOpenTopic,
  onBackFromTopic,
}: PromptPerformanceCardProps) {
  const [openPrompt, setOpenPrompt] = useState<MergedPrompt | null>(null);

  const merged = useMemo(() => {
    const list = mergeRows(rows);
    // Weakest first, problems should surface themselves.
    return list.sort((a, b) => a.avgScore - b.avgScore || a.prompt.localeCompare(b.prompt));
  }, [rows]);

  const engines = useMemo(() => {
    const present = new Set(rows.map((r) => r.platform));
    const known = ENGINE_ORDER.filter((e) => present.has(e));
    // An engine id the constants do not know still gets a column rather than vanishing.
    const unknown = [...present].filter((e) => !ENGINE_ORDER.includes(e)).sort();
    return [...known, ...unknown];
  }, [rows]);

  const topicGroups = useMemo(() => {
    const groups = new Map<string, MergedPrompt[]>();
    for (const m of merged) {
      const key = m.topic || "General";
      const list = groups.get(key) ?? [];
      list.push(m);
      groups.set(key, list);
    }
    return [...groups.entries()]
      .map(([topic, prompts]) => {
        const engineScores = new Map<string, number[]>();
        for (const prompt of prompts) {
          for (const [engine, row] of prompt.perEngine) {
            const scores = engineScores.get(engine) ?? [];
            scores.push(row.score);
            engineScores.set(engine, scores);
          }
        }
        const strongest = [...engineScores.entries()]
          .map(([engine, scores]) => ({ engine, average: scores.reduce((sum, score) => sum + score, 0) / scores.length }))
          .sort((a, b) => b.average - a.average)[0] ?? null;
        return {
        topic,
        prompts,
        avg: Math.round(prompts.reduce((s, p) => s + p.avgScore, 0) / prompts.length),
        weak: prompts.filter((p) => p.avgScore < 70).length,
        strongest,
      };
      })
      .sort((a, b) => a.avg - b.avg);
  }, [merged]);

  const renderRow = (m: MergedPrompt) => (
    <button
      key={m.prompt}
      type="button"
      className="pp-row"
      onClick={() => setOpenPrompt(m)}
    >
      <span className="pp-prompt">{m.prompt}</span>
      {!detailTopic ? <span className="pp-topic">{m.topic || "General"}</span> : null}
      <span className="pp-engines">
        {engines.map((e) => {
          const r = m.perEngine.get(e);
          return (
            <span key={e} className="pp-engine-cell">
              <span className={`pp-echip pp-echip-${e}`} title={labelFor(e)}>{chipFor(e)}</span>
              {r ? (
                <>
                  <span className="pp-bar">
                    <i
                      className={scoreClass(r.score)}
                      style={{ width: `${Math.max(4, r.score)}%` }}
                    />
                  </span>
                  <em className={`pp-score ${scoreClass(r.score)}`}>{r.score}%</em>
                </>
              ) : (
                <em className="pp-score is-none">—</em>
              )}
            </span>
          );
        })}
      </span>
      <span className="pp-pos">{m.bestPosition ? `#${m.bestPosition}` : "–"}</span>
      <span
        className={`pp-sent ${
          m.sentiment === "positive"
            ? "is-pos"
            : m.sentiment === "negative"
              ? "is-neg"
              : ""
        }`}
      >
        {m.sentiment === "positive" ? "Positive" : m.sentiment === "negative" ? "Negative" : "Neutral"}
      </span>
      <span className="pp-comps">
        {m.competitors.slice(0, 2).map((c) => (
          <span key={c} className="pp-comp-chip">
            {c}
          </span>
        ))}
        {m.competitors.length > 2 ? (
          <span className="pp-comp-chip pp-comp-more">+{m.competitors.length - 2}</span>
        ) : null}
      </span>
    </button>
  );

  if (!detailTopic) {
    return (
      <div className="dash-card pp-topic-index">
        <div className="dash-card-header pp-header">
          <div>
            <div className="dash-card-title">Prompt performance</div>
            <div className="dash-card-sub">Choose a topic to see its prompts, engines and answer evidence.</div>
          </div>
          <span className="pp-topic-count">{merged.length} tracked prompts</span>
        </div>
        <div className="pp-topic-grid">
          {topicGroups.map((group) => (
            <button
              key={group.topic}
              type="button"
              className="pp-topic-card"
              onClick={() => onOpenTopic?.(group.topic)}
            >
              <span className="pp-topic-card-top">
                <b>{group.topic}</b>
                <i className="ti ti-arrow-up-right" aria-hidden="true" />
              </span>
              <span className="pp-topic-card-value">{group.avg}%</span>
              <span className="pp-topic-card-label">AI Visibility</span>
              <span className="pp-topic-card-meta">
                {group.prompts.length} prompt{group.prompts.length === 1 ? "" : "s"}
                {group.strongest ? ` · strongest: ${labelFor(group.strongest.engine)}` : ""}
              </span>
              <span className="pp-topic-card-foot">
                {group.weak > 0 ? `${group.weak} prompt${group.weak === 1 ? "" : "s"} need attention` : "All prompts performing well"}
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  const detailRows = merged.filter((prompt) => prompt.topic === detailTopic);
  const detailWeakCount = detailRows.filter((prompt) => prompt.avgScore < 70).length;

  return (
    <div className="dash-card">
      <div className="dash-card-header pp-header">
        <div>
          <button type="button" className="pp-back" onClick={onBackFromTopic}>
            <i className="ti ti-arrow-left" aria-hidden="true" /> All topics
          </button>
          <div className="dash-card-title">{detailTopic}</div>
          <div className="dash-card-sub">
            How {brandName} shows up across this topic · weakest first
            {detailWeakCount > 0 ? ` · ${detailWeakCount} below 70` : " · all strong"}
          </div>
        </div>
        <span className="pp-topic-count">{detailRows.length} prompt{detailRows.length === 1 ? "" : "s"}</span>
      </div>

      <div className="pp-table grouped" role="table" aria-label={`${detailTopic} prompt performance`}>
        <div className="pp-head" role="row">
          <span>Prompt</span>
          <span>Engines</span>
          <span>Best pos</span>
          <span>Sentiment</span>
          <span>Competitors in answer</span>
        </div>

        {detailRows.length > 0 ? detailRows.map(renderRow) : (
          <div className="dash-empty-state">
            <p className="dash-empty-copy">No analysed prompts are available for this topic in the current view.</p>
          </div>
        )}
      </div>

      {openPrompt ? (
        <div
          className="pp-drawer-scrim"
          role="presentation"
          onClick={() => setOpenPrompt(null)}
        >
          <aside
            className="pp-drawer"
            role="dialog"
            aria-label={`Answers for: ${openPrompt.prompt}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pp-drawer-head">
              <h3>{openPrompt.prompt}</h3>
              <button
                type="button"
                className="pp-drawer-close"
                onClick={() => setOpenPrompt(null)}
                aria-label="Close"
              >
                <i className="ti ti-x" aria-hidden="true" />
              </button>
            </div>
            <div className="pp-drawer-meta">
              <span className="pp-topic">{openPrompt.topic || "General"}</span>
              {openPrompt.bestPosition ? (
                <span className="pp-drawer-chip">Best position #{openPrompt.bestPosition}</span>
              ) : null}
              <span className="pp-drawer-chip">
                Avg visibility {openPrompt.avgScore}%
              </span>
            </div>

            <div className="pp-drawer-cols">
              {engines.map((e) => {
                const r = openPrompt.perEngine.get(e);
                if (!r) return null;
                return (
                  <section key={e} className="pp-answer">
                    <header>
                      <span className={`pp-echip pp-echip-${e}`}>{chipFor(e)}</span>
                      <b>{labelFor(e)}</b>
                      <em className={`pp-score ${scoreClass(r.score)}`}>{r.score}%</em>
                      <span className="pp-answer-tags">
                        {r.noSurface ? "No answer surface shown" : r.mentioned ? "Mentioned" : "Not mentioned"}
                        {r.position ? ` · #${r.position}` : ""}
                        {r.noSurface ? "" : ` · ${r.sentiment}`}
                      </span>
                    </header>
                    {r.answerSummary ? <p className="pp-answer-body">{r.answerSummary}</p> : null}
                    {r.evidence ? (
                      <div className="pp-evidence">
                        <span>Visibility evidence</span>
                        <p>{r.evidence}</p>
                      </div>
                    ) : r.noSurface ? (
                      <div className="pp-evidence">
                        <span>Visibility evidence</span>
                        <p className="pp-evidence-unloaded">no answer surface shown, so there is no answer text</p>
                      </div>
                    ) : r.textLoaded === false ? (
                      <div className="pp-evidence">
                        <span>Visibility evidence</span>
                        <p className="pp-evidence-unloaded">answer text not loaded for this view</p>
                      </div>
                    ) : null}
                  </section>
                );
              })}
            </div>

            {openPrompt.competitors.length > 0 ? (
              <div className="pp-drawer-comps">
                <span>Competitors mentioned</span>
                <div>
                  {openPrompt.competitors.map((c) => (
                    <span key={c} className="pp-comp-chip">
                      {c}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </aside>
        </div>
      ) : null}
    </div>
  );
}
