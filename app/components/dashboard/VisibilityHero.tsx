"use client";

import { headlineSampleCaption } from "@/lib/visibility/v3/dashboard-publication";
import { apiFetch } from "@/lib/auth-client";
import type { DashboardPayload } from "@/lib/types";
import { QuickTaskButton } from "@/app/components/dashboard/QuickTaskButton";
import { ENGINE_LABELS } from "@/lib/visibility/v3/constants";
import { formatPointsDelta } from "@/lib/visibility/v3/metrics";
import {
  COVERAGE_DENOMINATOR_NOTE,
  formatCoverage,
  formatScorePercent,
  missingEnginesCopy,
  presenceTierCopy,
  periodLine,
} from "@/lib/visibility/v3/ui-labels";
import { useEffect, useState } from "react";

interface VisibilityHeroProps {
  viewData: DashboardPayload;
  dateRangeLabel: string;
  onOpen: (hub: string, tab: string) => void;
}

/* One source for engine names (U17). */
const PLATFORM_LABELS: Record<string, string> = ENGINE_LABELS;

/** Orbit scene geometry, in viewBox units. Rings, gauge and chips live in ONE
    SVG so the whole scene scales as a unit — CSS-positioned orbiters used to
    hold a fixed pixel radius while the SVG behind them shrank. */
const SCENE_W = 380;
const SCENE_H = 250;
const SCENE_CX = 190;
const SCENE_CY = 124;
const ORBIT_R = 98;
const ORBIT_INNER_R = 66;
const GAUGE_R = 38;
const GAUGE_STROKE = 10;
const GAUGE_CIRC = 2 * Math.PI * GAUGE_R;
/** The gauge draws a 270° arc, so three quarters of the circumference. */
const GAUGE_ARC_FULL = GAUGE_CIRC * 0.75;
const ORBIT_PERIOD_S = 60;
/** Chips the ring holds before it reads as crowded. */
const MAX_ORBIT_CHIPS = 4;

/** Even phase spacing for the chips actually on screen (fraction of one
    revolution). A fixed phase table bunched two chips on one arc. */
function chipPhase(index: number, count: number): number {
  return count > 0 ? index / count : 0;
}

/** SVG exposes no text metrics before paint, so the pill is sized from a
    per-character estimate, generous enough that the label never touches the
    edge and the orbit still clears the gauge. */
function chipWidth(label: string, score: number): number {
  return Math.round(26 + (label.length + String(score).length) * 6.4);
}

interface LoopCard {
  eyebrow: string;
  tone: "neg" | "accent" | "pos" | "muted";
  text: string;
}

interface NotificationItem {
  type: string;
  title: string;
  at: string;
  href: string;
}

interface OpportunityRow {
  id: string;
  title: string;
  impact?: string | null;
}

export function VisibilityHero({ viewData, dateRangeLabel, onOpen }: VisibilityHeroProps) {
  const [view, setView] = useState<"orbit" | "bars">("orbit");
  const [opps, setOpps] = useState<OpportunityRow[]>([]);
  const [notifs, setNotifs] = useState<NotificationItem[]>([]);

  useEffect(() => {
    let alive = true;
    apiFetch("/api/workspace/opportunities")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!alive || !json) return;
        const rows = (json.opportunities ?? json.rows ?? []) as Array<{
          id?: string;
          title?: string;
          impact?: string;
        }>;
        setOpps(
          rows
            .slice(0, 3)
            .map((r, i) => ({ id: String(r.id ?? i), title: String(r.title ?? ""), impact: r.impact ?? null }))
        );
      })
      .catch(() => {});
    apiFetch("/api/workspace/notifications")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!alive || !json) return;
        setNotifs(((json.notifications ?? []) as NotificationItem[]).slice(0, 4));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // A null scoreDisplay is "not measured yet" (U3): the gauge stays empty, the
  // headline says so in words and no tier or delta is claimed. The legacy
  // numeric `score` (0 on an empty window) is never printed on v3.
  const measured = viewData.scoreDisplay !== null;
  const score = measured ? (viewData.scoreDisplay as number) : viewData.v3 ? 0 : viewData.score;
  const scoreRounded = Math.round(score);
  const unmeasured = !measured && Boolean(viewData.v3);
  const tier = presenceTierCopy(unmeasured ? null : score);
  const delta = unmeasured ? null : viewData.deltaDisplay?.value;

  const youRow = viewData.ranking.find((r) => r.isYou);
  const rank = youRow?.rank ?? null;

  // Engines we actually query for this workspace, by label — a score row for
  // an engine that is not on the roster must never imply it ran.
  const activeEngines = new Set(
    (viewData.activePlatforms ?? []).map((label) => label.toLowerCase())
  );
  const platformsAll = Object.entries(viewData.platformScores ?? {})
    .filter(
      ([key, v]) =>
        v &&
        v.hasData === true &&
        typeof v.score === "number" &&
        activeEngines.has((PLATFORM_LABELS[key] ?? key).toLowerCase())
    )
    .map(([key, v]) => ({
      key,
      label: PLATFORM_LABELS[key] ?? key,
      score: v.score as number,
    }))
    .sort((a, b) => b.score - a.score);
  // Orbit chips show the top engines; weakest-engine logic must use ALL of them.
  const platforms = platformsAll.slice(0, MAX_ORBIT_CHIPS);

  // promptAnalysis carries one row per engine × prompt, so the caption counts
  // distinct prompts, never the answer rows that share them.
  const promptCount = new Set(
    (viewData.promptAnalysis ?? []).map((row) => row.prompt)
  ).size;

  const arc = (Math.max(0, Math.min(100, score)) / 100) * GAUGE_ARC_FULL;

  // v3 read model: the headline carries its denominator, and coverage names
  // the engines that did not report rather than folding them into a zero.
  const v3 = viewData.v3 ?? null;
  // The newest published period, when there is one. Everything the hero says about counts and
  // the period comes from this row, so the headline and its explanation cannot disagree.
  const published = v3?.publishedSeries?.length ? v3.publishedSeries[v3.publishedSeries.length - 1] : null;
  // The explanation may only describe the number above it. Under an engine filter the headline is
  // that engine's own figure while the published row is all-engine, so the block stands down.
  const explainsHeadline = Boolean(published && v3?.headlineIsPublished && !v3?.engineFilter);
  const missingEngines = v3 ? missingEnginesCopy(v3.roster) : null;

  // The loop, from real signals only, cards without data are hidden.
  const loop: LoopCard[] = [];
  const weakest = [...platformsAll].sort((a, b) => a.score - b.score)[0];
  if (weakest && platformsAll.length > 1) {
    loop.push({
      eyebrow: "Weakest engine",
      tone: weakest.score < 40 ? "neg" : "muted",
      text: `${weakest.label} at ${weakest.score}, lowest of ${platformsAll.length} tracked engines`,
    });
  }
  if (opps[0]) {
    loop.push({
      eyebrow: "Recommendation",
      tone: "accent",
      text: `${opps[0].title}${opps[0].impact ? ` · ${opps[0].impact}` : ""}`,
    });
  }
  const taskNotif = notifs.find((n) => n.type === "task");
  if (taskNotif) {
    loop.push({ eyebrow: "Task", tone: "pos", text: taskNotif.title });
  }
  if (typeof delta === "number" && delta !== 0) {
    loop.push({
      eyebrow: "Progress",
      tone: delta > 0 ? "pos" : "neg",
      text: `${delta > 0 ? "▲" : "▼"} ${formatPointsDelta(Math.abs(delta))} visibility ${explainsHeadline ? "since previous publication" : dateRangeLabel.toLowerCase()}`,
    });
  }

  return (
    <section className="vhero-card" aria-label="Visibility score">
      <div className="vhero-top">
        <div>
          <div className="vhero-eyebrow">
            <span className="vhero-eyebrow-dot" />
            Visibility
          </div>
          <div className="vhero-headline">
            <span className={`vhero-pct${unmeasured ? " is-unmeasured" : ""}`}>
              {unmeasured ? formatScorePercent(null) : formatScorePercent(score)}
            </span>
            {typeof delta === "number" && delta !== 0 ? (
              <span className={`vhero-delta ${delta > 0 ? "is-pos" : "is-neg"}`}>
                {delta > 0 ? "▲" : "▼"} {formatPointsDelta(Math.abs(delta))}
              </span>
            ) : null}
          </div>
        </div>
        <div className="vhero-toggle" role="tablist" aria-label="Visibility view">
          <button
            type="button"
            role="tab"
            aria-selected={view === "orbit"}
            className={view === "orbit" ? "active" : ""}
            onClick={() => setView("orbit")}
          >
            Orbit
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "bars"}
            className={view === "bars" ? "active" : ""}
            onClick={() => setView("bars")}
          >
            Bars
          </button>
        </div>
      </div>

      {view === "orbit" ? (
        <div className="vhero-stage">
          <svg
            viewBox={`0 0 ${SCENE_W} ${SCENE_H}`}
            className="vhero-scene"
            preserveAspectRatio="xMidYMid meet"
            role="img"
            aria-label={unmeasured ? "Visibility score not measured yet" : `Visibility score ${scoreRounded} out of 100`}
          >
            <defs>
              <linearGradient id="vheroGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="var(--accent-bright, #2cc0af)" />
                <stop offset="100%" stopColor="var(--accent-deep, #0c6459)" />
              </linearGradient>
            </defs>
            <circle
              cx={SCENE_CX} cy={SCENE_CY} r={ORBIT_R} fill="none"
              className="vhero-orbit-line" strokeDasharray="2 6"
            />
            <circle
              cx={SCENE_CX} cy={SCENE_CY} r={ORBIT_INNER_R} fill="none"
              className="vhero-orbit-line faint" strokeDasharray="2 6"
            />
            <g className="vhero-gauge">
              <circle
                cx={SCENE_CX} cy={SCENE_CY} r={GAUGE_R} fill="none" stroke="var(--ink-100)"
                strokeWidth={GAUGE_STROKE}
                strokeDasharray={`${GAUGE_ARC_FULL.toFixed(1)} ${GAUGE_CIRC.toFixed(1)}`}
                strokeLinecap="round" transform={`rotate(135 ${SCENE_CX} ${SCENE_CY})`}
              />
              <circle
                cx={SCENE_CX} cy={SCENE_CY} r={GAUGE_R} fill="none" stroke="url(#vheroGrad)"
                strokeWidth={GAUGE_STROKE}
                strokeDasharray={`${arc.toFixed(1)} ${GAUGE_CIRC.toFixed(1)}`}
                strokeLinecap="round" transform={`rotate(135 ${SCENE_CX} ${SCENE_CY})`}
                opacity="0.45" filter="blur(5px)"
              />
              <circle
                cx={SCENE_CX} cy={SCENE_CY} r={GAUGE_R} fill="none" stroke="url(#vheroGrad)"
                strokeWidth={GAUGE_STROKE}
                strokeDasharray={`${arc.toFixed(1)} ${GAUGE_CIRC.toFixed(1)}`}
                strokeLinecap="round" transform={`rotate(135 ${SCENE_CX} ${SCENE_CY})`}
              />
              <text x={SCENE_CX} y={SCENE_CY + 3} textAnchor="middle" className="vhero-ring-num">
                {unmeasured ? "\u2013" : scoreRounded}
              </text>
              <text x={SCENE_CX} y={SCENE_CY + 17} textAnchor="middle" className="vhero-ring-label">
                VISIBILITY
              </text>
            </g>
            {platforms.map((p, i) => {
              const delay = `-${(chipPhase(i, platforms.length) * ORBIT_PERIOD_S).toFixed(1)}s`;
              const width = chipWidth(p.label, p.score);
              return (
                <g
                  key={p.key}
                  className="vhero-orbiter"
                  style={{
                    transformBox: "view-box",
                    transformOrigin: `${SCENE_CX}px ${SCENE_CY}px`,
                    animationDelay: delay,
                  }}
                >
                  <g transform={`translate(${SCENE_CX + ORBIT_R} ${SCENE_CY})`}>
                    <g className="vhero-chip" style={{ animationDelay: delay }}>
                      <rect
                        x={-width / 2} y={-11} width={width} height={22} rx={11}
                        className="vhero-chip-pill"
                      />
                      <text x={0} y={4} textAnchor="middle" className="vhero-chip-text">
                        {p.label}{" "}
                        <tspan className={`vhero-chip-num${p.score < 40 ? " is-warn" : ""}`}>
                          {p.score}
                        </tspan>
                      </text>
                    </g>
                  </g>
                </g>
              );
            })}
          </svg>
        </div>
      ) : (
        <div className="vhero-bars">
          {platforms.map((p) => (
            <div key={p.key}>
              <div className="vhero-bar-head">
                <span>{p.label}</span>
                <span className="vhero-bar-num">{p.score}</span>
              </div>
              <div className="vhero-bar-track">
                <div className="vhero-bar-fill" style={{ width: `${p.score}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}

      {platforms.length === 0 ? (
        <p className="vhero-empty-note">
          {viewData.v3
            ? "No engine has a per-engine score yet; one appears once an engine has analysed answers in this window."
            : "No engine has reported a per-engine score for this scan yet."}
        </p>
      ) : null}

      <div className="vhero-status">
        <span className={`vhero-tier ${tier.cls}`}>{tier.label}</span>
        {typeof delta === "number" && delta !== 0 ? (
          <span className={`vhero-status-delta ${delta > 0 ? "is-pos" : "is-neg"}`}>
            {delta > 0 ? "▲" : "▼"} {formatPointsDelta(Math.abs(delta))} {explainsHeadline ? "since previous publication" : dateRangeLabel.toLowerCase()}
          </span>
        ) : null}
        <span className="vhero-status-meta">
          {unmeasured ? "appearance not measured yet" : `${formatScorePercent(score)} appearance`}
          {rank && !unmeasured ? ` · #${rank} among tracked` : ""}
          {promptCount > 0 ? ` · ${promptCount} prompt${promptCount === 1 ? "" : "s"}` : ""}
        </span>
      </div>

      {v3 ? (
        <div className="vhero-v3" aria-label="Sample and coverage">
          <span className="vhero-v3-sample">
            {v3.engineFilter ? `${v3.engineFilter.label}: ` : ""}
            {headlineSampleCaption(v3)}
          </span>
          {v3.engineFilter ? (
            // Coverage is a workspace-wide ratio (every collectable engine); under a single-engine
            // filter it would sit beneath a number it does not describe.
            <span className="vhero-v3-coverage is-filtered">coverage is shown for all engines</span>
          ) : (
            <span className="vhero-v3-coverage" title={COVERAGE_DENOMINATOR_NOTE}>
              Live window: {formatCoverage(v3.coverage)}
              <i className="ti ti-info-circle" aria-hidden="true" />
            </span>
          )}
          {!v3.engineFilter && v3.coverage.ratio !== null && v3.coverage.ratio < 1 && missingEngines ? (
            <span className="vhero-v3-missing">{missingEngines}</span>
          ) : null}
          <span className="vhero-v3-cadence">{v3.cadenceCopy}</span>
        </div>
      ) : null}

      {/* v3 states the arithmetic plainly instead of publishing composite weights: the number
          is a share of answers, and the counts behind it are on screen next to it. */}
      {v3 && !v3.headlineIsPublished && !v3.engineFilter ? (
        <div className="vhero-breakdown" aria-label="How this figure is calculated">
          <span className="vhero-breakdown-label">Not published yet</span>
          <span className="vhero-breakdown-part">
            This is the period so far. Your first published figure appears once a scheduled batch
            completes.
          </span>
        </div>
      ) : null}
      {v3 && published && explainsHeadline ? (
        <div className="vhero-breakdown" aria-label="How this figure is calculated">
          <span className="vhero-breakdown-label">Why this figure</span>
          <span className="vhero-breakdown-part">
            {published.mentionedAnswers} of {published.analysedAnswers} analysed answers mentioned {viewData.brandName}
          </span>
          <span className="vhero-breakdown-part">
            {periodLine(published.periodStart, published.periodEnd, published.analysedAnswers)}
          </span>
          {v3.publishedChange ? (
            <span className="vhero-breakdown-part">{v3.publishedChange.label}</span>
          ) : null}
        </div>
      ) : null}

      {viewData.scoreBreakdown ? (
        <div className="vhero-breakdown" aria-label="How the score is calculated">
          <span className="vhero-breakdown-label">Why this score</span>
          {[
            {
              key: "mention",
              label: "Mentioned",
              value: viewData.scoreBreakdown.mentionRate,
              weight: viewData.scoreBreakdown.weights.mention,
              why: "How often AI answers to your tracked prompts mention you at all.",
            },
            {
              key: "position",
              label: "Position",
              value: viewData.scoreBreakdown.positionQuality,
              weight: viewData.scoreBreakdown.weights.position,
              why: "How high you rank when mentioned, #1 is worth far more than #5.",
            },
            {
              key: "coverage",
              label: "Engine coverage",
              value: viewData.scoreBreakdown.llmCoverage,
              weight: viewData.scoreBreakdown.weights.coverage,
              why: "How many of your connected AI engines mention you at least once.",
            },
          ].map((part) => (
            <span
              key={part.key}
              className="vhero-breakdown-part"
              title={`${part.why} Counts for ${Math.round(part.weight * 100)}% of the score: ${part.value} × ${part.weight} = ${Math.round(part.value * part.weight * 10) / 10} points.`}
            >
              <b>{part.value}</b> {part.label}
              <em>×{part.weight}</em>
            </span>
          ))}
          <span className="vhero-breakdown-eq" aria-hidden>
            = {viewData.scoreDisplay ?? viewData.score}
          </span>
        </div>
      ) : null}

      {loop.length >= 2 ? (
        <div className="vhero-loop">
          <div className="vhero-loop-title">
            <span className="vhero-eyebrow-dot" />
            THE LOOP THIS WEEK
          </div>
          <div className="vhero-loop-row">
            {weakest && platformsAll.length > 1 && weakest.score < 70 ? (
              <div className="vhero-loop-task">
                <QuickTaskButton
                  context={{
                    title: `Improve visibility on ${weakest.label}, currently ${weakest.score}`,
                    originSection: "visibility",
                    originLabel: `Visibility · ${weakest.label}`,
                    originSignature: `visibility:weak_engine:${weakest.key}`,
                  }}
                />
              </div>
            ) : null}
            {loop.map((card, i) => (
              <div key={card.eyebrow} className="vhero-loop-item">
                <button
                  type="button"
                  className="vhero-loop-card"
                  onClick={() =>
                    card.eyebrow === "Recommendation"
                      ? onOpen("actions", "recommendations")
                      : card.eyebrow === "Task"
                        ? onOpen("actions", "tasks")
                        : onOpen("insights", "competitors")
                  }
                >
                  <span className={`vhero-loop-eyebrow tone-${card.tone}`}>{card.eyebrow}</span>
                  <span className="vhero-loop-text">{card.text}</span>
                </button>
                {i < loop.length - 1 ? (
                  <i className="ti ti-arrow-narrow-right vhero-loop-arrow" aria-hidden="true" />
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
