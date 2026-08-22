"use client";

import type {
  CitationShare,
  CompetitorBattles,
  EngineEdgeRow,
  LeaderboardRow,
} from "@/lib/competitor-analysis";
import { canonicalBrandKey } from "@/lib/competitor-analysis";
import { QuickTaskButton } from "@/app/components/dashboard/QuickTaskButton";
import { useMemo, useRef, useState } from "react";
import { EngineLogo } from "./EngineLogo";

/* Competitors redesign (2026-07-27, full design authority):
   verdict strip → prompts-they-win battles → head-to-head → citation share.
   All from real scan data (competitor_details, B1). */

const ENGINE_CHIP: Record<string, string> = {
  chatgpt: "GPT",
  claude: "CLD",
  perplexity: "PPX",
  gemini: "GEM",
  copilot: "COP",
};

/** Rows shown before the reader asks for the rest. */
const BATTLE_PREVIEW = 12;

const ENGINE_LABEL: Record<string, string> = {
  chatgpt: "ChatGPT",
  claude: "Claude",
  perplexity: "Perplexity",
  gemini: "Gemini",
  copilot: "Copilot",
};

interface CompetitorBattlegroundProps {
  brandName: string;
  leaderboard: LeaderboardRow[];
  battles: CompetitorBattles[];
  engineEdge: Record<string, EngineEdgeRow[]>;
  citationShare: CitationShare | null;
}

function posLabel(p: number | null): string {
  return p === null ? "not ranked" : `#${p}`;
}

function sentimentWord(score: number | null): string {
  if (score === null) return "—";
  if (score >= 70) return "Positive";
  if (score >= 30) return "Neutral";
  return "Negative";
}

export function CompetitorBattleground({
  brandName,
  leaderboard,
  battles,
  engineEdge,
  citationShare,
}: CompetitorBattlegroundProps) {
  const you = leaderboard.find((r) => r.isYou);
  const h2hRef = useRef<HTMLDivElement | null>(null);
  const threat = battles.find((b) => b.theyWin > 0) ?? battles[0] ?? null;
  const [selected, setSelected] = useState<string | null>(null);
  const [showAllBattles, setShowAllBattles] = useState(false);
  const active = useMemo(
    () => battles.find((b) => b.competitor === (selected ?? threat?.competitor)) ?? null,
    [battles, selected, threat]
  );

  const allTheyWin = useMemo(
    () =>
      battles
        .flatMap((b) =>
          b.entries
            .filter((e) => e.outcome === "they_win")
            .map((e) => ({ ...e, competitor: b.competitor }))
        )
        // Worst losses first: you absent, then by their rank.
        .sort((a, b) => {
          const absent = Number(a.yourPosition !== null) - Number(b.yourPosition !== null);
          if (absent !== 0) return absent;
          return (a.theirPosition ?? 99) - (b.theirPosition ?? 99);
        }),
    [battles]
  );
  const theyWinEntries = showAllBattles
    ? allTheyWin
    : allTheyWin.slice(0, BATTLE_PREVIEW);

  const activeRow = leaderboard.find(
    (r) =>
      !r.isYou &&
      active &&
      canonicalBrandKey(r.name) === canonicalBrandKey(active.competitor)
  );
  const activeEdge = active ? (engineEdge[active.competitor] ?? []) : [];

  // Why-they-win narrative, composed only from real signals.
  const whyTheyWin: string[] = [];
  if (active) {
    if (active.theyWin > 0) {
      whyTheyWin.push(
        `Ranks above ${brandName} (or appears where you're absent) in ${active.theyWin} answer${active.theyWin === 1 ? "" : "s"}`
      );
    }
    if (active.avgTheirPosition !== null && active.avgTheirPosition <= 2.5) {
      whyTheyWin.push(
        `Averages position ${active.avgTheirPosition} when mentioned, near the top of answers`
      );
    }
    const strongEngine = activeEdge.find((e) => e.them > e.you);
    if (strongEngine) {
      whyTheyWin.push(
        `Beats you on ${ENGINE_LABEL[strongEngine.platform] ?? strongEngine.platform} (${strongEngine.them}% vs your ${strongEngine.you}%)`
      );
    }
    const theirDomains = citationShare?.topCompetitorDomains.filter(
      (d) => d.competitor === active.competitor
    );
    if (theirDomains && theirDomains.length > 0) {
      whyTheyWin.push(
        `Their site is cited ${theirDomains.reduce((s, d) => s + d.count, 0)}× as a source (${theirDomains[0].domain})`
      );
    }
    if (whyTheyWin.length === 0) {
      whyTheyWin.push(
        active.entries.length === 0
          ? `${active.competitor} didn't appear in any tracked answer this scan`
          : active.youWin > 0
            ? `No structural advantage found, ${active.competitor} takes no prompt from you`
            : `Evenly matched, no clear wins either way this scan`
      );
    }
  }

  const citationTotal = citationShare
    ? citationShare.you + citationShare.competitors + citationShare.other
    : 0;

  return (
    <>
      {/* verdict strip */}
      {you ? (
        <div className="cb-verdict">
          <div className="cb-verdict-main">
            <span className="cb-verdict-rank">#{you.rank}</span>
            <span className="cb-verdict-copy">
              of {leaderboard.length} tracked brands
              {you.sov !== null ? ` · ${you.sov}% share of voice` : ""}
            </span>
          </div>
          {threat && threat.theyWin > 0 ? (
            <button
              type="button"
              className="cb-verdict-threat"
              onClick={() => {
                setSelected(threat.competitor);
                h2hRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            >
              <i className="ti ti-swords" aria-hidden="true" />
              Biggest threat: <b>{threat.competitor}</b>, wins {threat.theyWin} prompt
              {threat.theyWin === 1 ? "" : "s"} against you
            </button>
          ) : battles.some((b) => b.entries.length > 0) ? (
            <span className="cb-verdict-clear">
              <i className="ti ti-shield-check" aria-hidden="true" />
              No competitor outranks you on any tracked prompt
            </span>
          ) : (
            <span className="cb-verdict-pending">
              Competitor battle data arrives with your next scan
            </span>
          )}
        </div>
      ) : null}

      {/* prompts they win */}
      <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <div className="dash-card-title">Prompts they win</div>
            <div className="dash-card-sub">
              Answers where a competitor outranks you or you&apos;re absent · latest scan
            </div>
          </div>
        </div>
        {theyWinEntries.length === 0 ? (
          <p className="dash-page-sub">
            None, you rank at or above every tracked competitor in every answer. 🏆
          </p>
        ) : (
          <div className="cb-battle-table">
            <div className="cb-battle-head">
              <span>Prompt</span>
              <span>Engine</span>
              <span>Them</span>
              <span>You</span>
              <span>Competitor</span>
              <span />
            </div>
            {theyWinEntries.map((e, i) => (
              <div key={`${e.competitor}-${e.platform}-${e.prompt}-${i}`} className="cb-battle-row">
                <span className="cb-battle-prompt">{e.prompt}</span>
                <span className={`pp-echip pp-echip-${e.platform}`}>
                  {ENGINE_CHIP[e.platform] ?? e.platform}
                </span>
                <span className="cb-pos cb-pos-them">{posLabel(e.theirPosition)}</span>
                <span className="cb-pos cb-pos-you">
                  {e.yourPosition === null ? "absent" : `#${e.yourPosition}`}
                </span>
                <span className="cb-battle-comp">{e.competitor}</span>
                <QuickTaskButton
                  context={{
                    title: `Win back "${e.prompt.slice(0, 80)}", ${e.competitor} ${
                      e.theirPosition ? `ranks #${e.theirPosition}` : "appears"
                    }${e.yourPosition === null ? ", you're absent" : `, you're #${e.yourPosition}`}`,
                    originSection: "competitors",
                    originLabel: `Competitors · ${e.competitor}`,
                    originSignature: `competitors:they_win:${e.platform}:${e.prompt}:${e.competitor}`,
                    affectedPrompts: [e.prompt],
                  }}
                />
              </div>
            ))}
            {allTheyWin.length > BATTLE_PREVIEW ? (
              <p className="cb-battle-more">
                <button
                  type="button"
                  className="dash-btn"
                  aria-expanded={showAllBattles}
                  onClick={() => setShowAllBattles((v) => !v)}
                >
                  {showAllBattles
                    ? `− Show only the worst ${BATTLE_PREVIEW}`
                    : `+ Show ${allTheyWin.length - BATTLE_PREVIEW} more lost prompt${
                        allTheyWin.length - BATTLE_PREVIEW === 1 ? "" : "s"
                      }`}
                </button>
              </p>
            ) : null}
          </div>
        )}
      </div>

      {/* head-to-head */}
      {battles.length > 0 ? (
        <div className="dash-card" ref={h2hRef}>
          <div className="dash-card-header">
            <div>
              <div className="dash-card-title">Head-to-head</div>
              <div className="dash-card-sub">
                {brandName} vs one rival at a time, pick your opponent
              </div>
            </div>
            <div className="cb-picker" aria-label="Pick competitor">
              {battles.map((b) => (
                <button
                  key={b.competitor}
                  type="button"
                  aria-pressed={active?.competitor === b.competitor}
                  className={`cb-pick${active?.competitor === b.competitor ? " active" : ""}`}
                  onClick={() => setSelected(b.competitor)}
                  title={b.competitor}
                >
                  {b.competitor}
                </button>
              ))}
            </div>
          </div>

          {active ? (
            <div className="cb-h2h">
              <div className="cb-h2h-score">
                <div className="cb-h2h-side">
                  <span className="cb-h2h-name">{brandName}</span>
                  <span className="cb-h2h-big is-you">{active.youWin}</span>
                  <span className="cb-h2h-label">prompts won</span>
                </div>
                <div className="cb-h2h-mid">
                  <span className="cb-h2h-vs">VS</span>
                  {active.contested > 0 ? (
                    <span className="cb-h2h-contested">{active.contested} contested</span>
                  ) : null}
                </div>
                <div className="cb-h2h-side">
                  <span className="cb-h2h-name">{active.competitor}</span>
                  <span className="cb-h2h-big is-them">{active.theyWin}</span>
                  <span className="cb-h2h-label">prompts won</span>
                </div>
              </div>

              <div className="cb-h2h-stats">
                <div className="cb-stat">
                  <span className="cb-stat-label">Their avg position</span>
                  <span className="cb-stat-val">
                    {active.avgTheirPosition !== null ? `#${active.avgTheirPosition}` : "—"}
                  </span>
                </div>
                <div className="cb-stat">
                  <span className="cb-stat-label">AI tone toward them</span>
                  <span className="cb-stat-val">{sentimentWord(active.sentimentScore)}</span>
                </div>
                {activeRow ? (
                  <div className="cb-stat">
                    <span className="cb-stat-label">Their share of voice · window</span>
                    <span className="cb-stat-val">
                      {activeRow.sov !== null ? `${activeRow.sov}%` : "—"}
                    </span>
                  </div>
                ) : null}
              </div>

              {activeEdge.length > 0 ? (
                <div className="cb-edge">
                  {activeEdge.map((row) => (
                    <div key={row.platform} className="cb-edge-row">
                      <span className="cb-edge-engine">
                        <EngineLogo id={row.platform} size={14} tone="mono" />
                        {ENGINE_LABEL[row.platform] ?? row.platform}
                      </span>
                      <div
                        className="cb-edge-track"
                        role="img"
                        aria-label={`${brandName} ${row.you}% vs ${active.competitor} ${row.them}% on ${ENGINE_LABEL[row.platform] ?? row.platform}`}
                        title={`${brandName} ${row.you}% · ${active.competitor} ${row.them}%`}
                      >
                        <div className="cb-edge-you" style={{ width: `${row.you}%` }} />
                        <div className="cb-edge-them" style={{ width: `${row.them}%` }} />
                      </div>
                      <span
                        className={`cb-edge-verdict ${
                          row.you > row.them ? "is-pos" : row.you < row.them ? "is-neg" : ""
                        }`}
                      >
                        {row.you > row.them
                          ? `You lead +${row.you - row.them}`
                          : row.you < row.them
                            ? `They lead +${row.them - row.you}`
                            : "Tied"}
                      </span>
                    </div>
                  ))}
                  <div className="cb-edge-legend">
                    <i className="cb-lg-you" /> {brandName} mention rate
                    <i className="cb-lg-them" /> {active.competitor}
                  </div>
                </div>
              ) : null}

              <div className="cb-why">
                <span className="cb-why-title">
                  {active.theyWin > 0 ? "Why they win" : "Verdict"}
                </span>
                <ul>
                  {whyTheyWin.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* citation share */}
      {citationShare && citationTotal > 0 ? (
        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <div className="dash-card-title">Citation share</div>
              <div className="dash-card-sub">
                Whose websites AI answers cite as sources · latest scan
              </div>
            </div>
          </div>
          <div
            className="cb-cite-bar"
            role="img"
            aria-label={`Citations: you ${citationShare.you}, competitors ${citationShare.competitors}, other sources ${citationShare.other}`}
          >
            <div
              className="cb-cite-you"
              style={{ width: `${(citationShare.you / citationTotal) * 100}%` }}
              title={`${brandName}: ${citationShare.you}`}
            />
            <div
              className="cb-cite-them"
              style={{ width: `${(citationShare.competitors / citationTotal) * 100}%` }}
              title={`Competitors: ${citationShare.competitors}`}
            />
            <div
              className="cb-cite-other"
              style={{ width: `${(citationShare.other / citationTotal) * 100}%` }}
              title={`Other sources: ${citationShare.other}`}
            />
          </div>
          <div className="cb-cite-legend">
            <span>
              <i className="cb-lg-you" /> You {citationShare.you} (
              {Math.round((citationShare.you / citationTotal) * 100)}%)
            </span>
            <span>
              <i className="cb-lg-them" /> Competitors {citationShare.competitors} (
              {Math.round((citationShare.competitors / citationTotal) * 100)}%)
            </span>
            <span>
              <i className="cb-lg-other" /> Other {citationShare.other} (
              {Math.max(
                0,
                100 -
                  Math.round((citationShare.you / citationTotal) * 100) -
                  Math.round((citationShare.competitors / citationTotal) * 100)
              )}
              %)
            </span>
          </div>
          {citationShare.topCompetitorDomains.length > 0 ? (
            <p className="cb-cite-note">
              Competitor domains cited:{" "}
              {citationShare.topCompetitorDomains
                .map((d) => `${d.domain} (${d.count}× · ${d.competitor})`)
                .join(" · ")}
            </p>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
