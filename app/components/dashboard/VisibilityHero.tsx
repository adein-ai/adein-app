"use client";

import { apiFetch } from "@/lib/auth-client";
import type { DashboardPayload } from "@/lib/types";
import { QuickTaskButton } from "@/app/components/dashboard/QuickTaskButton";
import { useEffect, useState } from "react";

interface VisibilityHeroProps {
  viewData: DashboardPayload;
  dateRangeLabel: string;
  onOpen: (hub: string, tab: string) => void;
}

const PLATFORM_LABELS: Record<string, string> = {
  chatgpt: "ChatGPT",
  claude: "Claude",
  perplexity: "Perplexity",
  gemini: "Gemini",
  copilot: "Copilot",
};

/** Orbit phase offsets (fraction of one 60s revolution) — chips revolve on the
    r=150 orbit circle, evenly phase-spaced, text kept upright. */
const ORBIT_PERIOD_S = 60;
const CHIP_PHASES = [0, 0.5, 0.75, 0.25];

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

function presenceTier(score: number): { label: string; cls: string } {
  if (score >= 70) return { label: "Strong presence", cls: "is-strong" };
  if (score >= 40) return { label: "Building presence", cls: "is-mid" };
  return { label: "Low presence", cls: "is-low" };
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

  const score = viewData.scoreDisplay ?? viewData.score;
  const scoreRounded = Math.round(score);
  const tier = presenceTier(score);
  const delta = viewData.deltaDisplay?.value;

  const youRow = viewData.ranking.find((r) => r.isYou);
  const rank = youRow?.rank ?? null;

  const platformsAll = Object.entries(viewData.platformScores ?? {})
    .filter(([, v]) => v && (v.hasData ?? true))
    .map(([key, v]) => ({
      key,
      label: PLATFORM_LABELS[key] ?? key,
      score: v.score ?? Math.round((v.mentionRate ?? 0) * 100),
    }))
    .sort((a, b) => b.score - a.score);
  // Orbit chips show the top engines; weakest-engine logic must use ALL of them.
  const platforms = platformsAll.slice(0, CHIP_PHASES.length);

  const totalAnswers = viewData.promptAnalysis?.length ?? 0;

  // 270° arc: full track = 254.5 of circumference 339.3 (r=54)
  const ARC_FULL = 254.5;
  const CIRC = 339.3;
  const arc = (Math.max(0, Math.min(100, score)) / 100) * ARC_FULL;

  // The loop, from real signals only — cards without data are hidden.
  const loop: LoopCard[] = [];
  const weakest = [...platformsAll].sort((a, b) => a.score - b.score)[0];
  if (weakest && platformsAll.length > 1) {
    loop.push({
      eyebrow: "Weakest engine",
      tone: weakest.score < 40 ? "neg" : "muted",
      text: `${weakest.label} at ${weakest.score} — lowest of ${platformsAll.length} tracked engines`,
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
      text: `${delta > 0 ? "▲" : "▼"} ${Math.abs(delta).toFixed(1)} visibility ${dateRangeLabel.toLowerCase()}`,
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
            <span className="vhero-pct">{score.toFixed(1)}%</span>
            {typeof delta === "number" && delta !== 0 ? (
              <span className={`vhero-delta ${delta > 0 ? "is-pos" : "is-neg"}`}>
                {delta > 0 ? "▲" : "▼"} {Math.abs(delta).toFixed(1)}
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
          <div className="vhero-stage-inner">
          <svg viewBox="0 0 700 330" className="vhero-orbits" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
            <circle cx="350" cy="160" r="150" fill="none" className="vhero-orbit-line" strokeDasharray="2 6" />
            <circle cx="350" cy="160" r="108" fill="none" className="vhero-orbit-line faint" strokeDasharray="2 6" />
          </svg>
          <div className="vhero-ring-wrap">
            <svg viewBox="0 0 140 140" className="vhero-ring" aria-hidden="true">
              <defs>
                <linearGradient id="vheroGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="var(--accent-bright, #2cc0af)" />
                  <stop offset="100%" stopColor="var(--accent-deep, #0c6459)" />
                </linearGradient>
              </defs>
              <circle
                cx="70" cy="70" r="54" fill="none" stroke="var(--ink-100)"
                strokeWidth="13" strokeDasharray={`${ARC_FULL} ${CIRC}`}
                strokeLinecap="round" transform="rotate(135 70 70)"
              />
              <circle
                cx="70" cy="70" r="54" fill="none" stroke="url(#vheroGrad)"
                strokeWidth="13" strokeDasharray={`${arc.toFixed(1)} ${CIRC}`}
                strokeLinecap="round" transform="rotate(135 70 70)"
                opacity="0.45" filter="blur(7px)"
              />
              <circle
                cx="70" cy="70" r="54" fill="none" stroke="url(#vheroGrad)"
                strokeWidth="13" strokeDasharray={`${arc.toFixed(1)} ${CIRC}`}
                strokeLinecap="round" transform="rotate(135 70 70)"
              />
              <text x="70" y="68" textAnchor="middle" className="vhero-ring-num">
                {scoreRounded}
              </text>
              <text x="70" y="86" textAnchor="middle" className="vhero-ring-label">
                VISIBILITY SCORE
              </text>
            </svg>
          </div>
          {platforms.map((p, i) => {
            const delay = `-${(CHIP_PHASES[i] * ORBIT_PERIOD_S).toFixed(1)}s`;
            return (
              <div key={p.key} className="vhero-orbiter" style={{ animationDelay: delay }}>
                <span className="vhero-orbit-arm">
                  <span className="vhero-chip" style={{ animationDelay: delay }}>
                    {p.label}{" "}
                    <span className={`vhero-chip-num${p.score < 40 ? " is-warn" : ""}`}>
                      {p.score}
                    </span>
                  </span>
                </span>
              </div>
            );
          })}
          </div>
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

      <div className="vhero-status">
        <span className={`vhero-tier ${tier.cls}`}>{tier.label}</span>
        {typeof delta === "number" && delta !== 0 ? (
          <span className={`vhero-status-delta ${delta > 0 ? "is-pos" : "is-neg"}`}>
            {delta > 0 ? "▲" : "▼"} {Math.abs(delta).toFixed(1)} this week
          </span>
        ) : null}
        <span className="vhero-status-meta">
          {score.toFixed(1)}% appearance
          {rank ? ` · #${rank} among tracked` : ""}
          {totalAnswers > 0 ? ` · ${totalAnswers} prompts` : ""}
        </span>
      </div>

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
              why: "How high you rank when mentioned — #1 is worth far more than #5.",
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
                    title: `Improve visibility on ${weakest.label} — currently ${weakest.score}`,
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
