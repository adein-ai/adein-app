"use client";

import type {
  CitationShare,
  CompetitorBattles,
  EngineEdgeRow,
  LeaderboardRow,
} from "@/lib/competitor-analysis";
import { canonicalBrandKey } from "@/lib/competitor-analysis";
import { QuickTaskButton } from "@/app/components/dashboard/QuickTaskButton";
import { PLAN_GATE_ENABLED } from "@/lib/dashboard-flags";
import { useMemo, useState } from "react";

/*
 * Competitors redesign (docs/Dashboard Redesign/CHANGES.md section 5):
 * "Prompts you lose" accordion and the head-to-head. Presentation only; every
 * figure still comes from the same battles / engineEdge / leaderboard payload.
 * Citation share is no longer rendered on this page (citations live under Sources).
 */

const ENGINE_LABEL: Record<string, string> = {
  chatgpt: "ChatGPT",
  claude: "Claude",
  perplexity: "Perplexity",
  gemini: "Gemini",
  copilot: "Copilot",
};

function engineName(id: string): string {
  return ENGINE_LABEL[id] ?? id;
}

function sentimentWord(score: number | null): string {
  if (score === null) return "No data";
  if (score >= 70) return "Positive";
  if (score >= 30) return "Neutral";
  return "Negative";
}

interface LostEntry {
  platform: string;
  competitor: string;
  theirPosition: number | null;
  yourPosition: number | null;
}

interface LostPrompt {
  prompt: string;
  entries: LostEntry[];
  absent: boolean;
  bestTheirs: number;
}

export function PromptsSkeleton() {
  return (
    <div className="rd-cd cp-acc" aria-busy="true" aria-label="Loading prompts">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="cp-acc-row">
          <span className="rd-sk" style={{ width: `${70 - i * 8}%` }} />
        </div>
      ))}
    </div>
  );
}

/** Prompts where a rival outranks you or you are absent: one collapsed row per prompt. */
export function PromptsYouLose({
  brandName,
  battles,
  hasBattleData,
  onRetry,
}: {
  brandName: string;
  /** undefined = the payload did not carry battles at all (section error). */
  battles: CompetitorBattles[] | undefined;
  /** False when the server says no answers exist to compare yet. */
  hasBattleData: boolean;
  onRetry: () => void;
}) {
  const [open, setOpen] = useState<Set<string>>(new Set());

  const lost = useMemo<LostPrompt[]>(() => {
    const byPrompt = new Map<string, LostEntry[]>();
    for (const b of battles ?? []) {
      for (const e of b.entries) {
        if (e.outcome !== "they_win") continue;
        const list = byPrompt.get(e.prompt) ?? [];
        list.push({
          platform: e.platform,
          competitor: b.competitor,
          theirPosition: e.theirPosition,
          yourPosition: e.yourPosition,
        });
        byPrompt.set(e.prompt, list);
      }
    }
    const rows: LostPrompt[] = [...byPrompt.entries()].map(([prompt, entries]) => {
      const sorted = [...entries].sort((a, b) => {
        const absent = Number(a.yourPosition !== null) - Number(b.yourPosition !== null);
        if (absent !== 0) return absent;
        return (a.theirPosition ?? 99) - (b.theirPosition ?? 99);
      });
      return {
        prompt,
        entries: sorted,
        absent: sorted.some((e) => e.yourPosition === null),
        bestTheirs: Math.min(...sorted.map((e) => e.theirPosition ?? 99)),
      };
    });
    // Worst first: you absent before out-ranked, then the rival's best rank.
    return rows.sort((a, b) => Number(b.absent) - Number(a.absent) || a.bestTheirs - b.bestTheirs);
  }, [battles]);

  function toggle(prompt: string) {
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(prompt)) next.delete(prompt);
      else next.add(prompt);
      return next;
    });
  }

  return (
    <section className="rd-s" aria-labelledby="cp-lose">
      <div className="rd-sh">
        <div>
          <h2 id="cp-lose">Prompts you lose</h2>
          <p>Answers where a rival ranks ahead of {brandName} or {brandName} is absent · latest scan</p>
        </div>
      </div>
      {battles === undefined ? (
        <div className="rd-cd rd-err">
          <span>This section couldn&apos;t load.</span>
          <button type="button" className="rd-btn" onClick={onRetry}>Try again</button>
        </div>
      ) : !hasBattleData ? (
        <div className="rd-cd rd-empty">No answers to compare yet. Prompt results appear after a scan stores answers.</div>
      ) : lost.length === 0 ? (
        <div className="rd-cd rd-empty">
          No prompt where a tracked competitor ranks ahead of you in the latest scan.
        </div>
      ) : (
        <div className="rd-cd cp-acc">
          {lost.map((p, idx) => {
            const isOpen = open.has(p.prompt);
            const panelId = `cp-lose-panel-${idx}`;
            return (
              <div key={p.prompt} className="cp-acc-item">
                <button
                  type="button"
                  className="cp-acc-row"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => toggle(p.prompt)}
                >
                  <span className="cp-acc-prompt">{p.prompt}</span>
                  <svg
                    className={`cp-chev${isOpen ? " is-open" : ""}`}
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M4 6l4 4 4-4" />
                  </svg>
                </button>
                {isOpen ? (
                  <div id={panelId} className="cp-acc-body">
                    <ul className="cp-eng-list">
                      {p.entries.map((e, i) => (
                        <li key={`${e.platform}-${e.competitor}-${i}`}>
                          <span className="cp-eng-name">{engineName(e.platform)}</span>
                          <span className="cp-eng-rival">
                            {e.competitor}
                            {e.theirPosition === null ? " appears" : ` ranks #${e.theirPosition}`}
                          </span>
                          <span className="cp-neg">
                            {e.yourPosition === null ? "You are absent" : `You ranked #${e.yourPosition}`}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {PLAN_GATE_ENABLED ? null : (
                      <div className="cp-acc-foot">
                        <QuickTaskButton
                          triggerLabel="Create task"
                          triggerClassName="cp-cta"
                          context={{
                            title: `Win back "${p.prompt.slice(0, 80)}", ${
                              p.absent ? "you're absent" : "a competitor ranks ahead of you"
                            }`,
                            originSection: "competitors",
                            originLabel: `Competitors · ${p.entries[0]?.competitor ?? "rival"}`,
                            originSignature: `competitors:they_win:${p.prompt}`,
                            affectedPrompts: [p.prompt],
                          }}
                        />
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function HeadToHead({
  brandName,
  leaderboard,
  battles,
  engineEdge,
  citationShare,
  selected,
  onSelect,
  sectionRef,
}: {
  brandName: string;
  leaderboard: LeaderboardRow[];
  battles: CompetitorBattles[];
  engineEdge: Record<string, EngineEdgeRow[]>;
  citationShare: CitationShare | null;
  selected: string | null;
  onSelect: (competitor: string) => void;
  sectionRef: React.RefObject<HTMLElement | null>;
}) {
  const threat = battles.find((b) => b.theyWin > 0) ?? battles[0] ?? null;
  const active = useMemo(
    () => battles.find((b) => b.competitor === (selected ?? threat?.competitor)) ?? null,
    [battles, selected, threat]
  );
  if (battles.length === 0) return null;

  const activeRow = leaderboard.find(
    (r) => !r.isYou && active && canonicalBrandKey(r.name) === canonicalBrandKey(active.competitor)
  );
  const activeEdge = active ? (engineEdge[active.competitor] ?? []) : [];

  // Reasons composed only from real signals.
  const reasons: string[] = [];
  if (active) {
    if (active.theyWin > 0) {
      reasons.push(
        `Ranks above ${brandName} (or appears where you're absent) in ${active.theyWin} answer${active.theyWin === 1 ? "" : "s"}`
      );
    }
    if (active.avgTheirPosition !== null && active.avgTheirPosition <= 2.5) {
      reasons.push(`Averages position ${active.avgTheirPosition} when mentioned, near the top of answers`);
    }
    const strongEngine = activeEdge.find((e) => e.them > e.you);
    if (strongEngine) {
      reasons.push(
        `Mentioned more often than you on ${engineName(strongEngine.platform)} (${strongEngine.them}% vs your ${strongEngine.you}%)`
      );
    }
    const theirDomains = citationShare?.topCompetitorDomains.filter((d) => d.competitor === active.competitor);
    if (theirDomains && theirDomains.length > 0) {
      reasons.push(
        `Their site is cited ${theirDomains.reduce((s, d) => s + d.count, 0)}× as a source (${theirDomains[0].domain})`
      );
    }
    if (reasons.length === 0) {
      reasons.push(
        active.entries.length === 0
          ? `${active.competitor} didn't appear in any tracked answer this scan`
          : active.youWin > 0
            ? `No structural advantage found, ${active.competitor} takes no prompt from you`
            : "Evenly matched, no clear wins either way this scan"
      );
    }
  }

  return (
    <section className="rd-s" ref={sectionRef} aria-labelledby="cp-h2h">
      <div className="rd-sh">
        <div>
          <h2 id="cp-h2h">Head-to-head</h2>
          <p>{brandName} against one rival at a time</p>
        </div>
      </div>
      <div className="rd-cd cp-h2h">
        <div className="cp-seg" role="group" aria-label="Pick competitor">
          {battles.map((b) => (
            <button
              key={b.competitor}
              type="button"
              aria-pressed={active?.competitor === b.competitor}
              onClick={() => onSelect(b.competitor)}
              title={b.competitor}
            >
              {b.competitor}
            </button>
          ))}
        </div>

        {active ? (
          <>
            <div className="cp-score">
              <div className="cp-score-side">
                <span className="cp-score-name">{brandName}</span>
                <span className="cp-score-num is-you">{active.youWin}</span>
                <span className="cp-score-lab">prompts ranked ahead</span>
              </div>
              <div className="cp-score-mid">
                <span>vs</span>
                {active.contested > 0 ? <span className="cp-score-lab">{active.contested} contested</span> : null}
              </div>
              <div className="cp-score-side">
                <span className="cp-score-name">{active.competitor}</span>
                <span className="cp-score-num">{active.theyWin}</span>
                <span className="cp-score-lab">
                  prompts ranked ahead
                  {/* The reasons live in a floating box behind "Why?" instead of a block under the bars. */}
                  <details className="cp-whypop">
                    <summary>{active.theyWin > 0 ? "Why?" : "How you compare"}</summary>
                    <div className="cp-whypop-box" role="note">
                      <p className="cp-whypop-t">{active.theyWin > 0 ? `Why ${active.competitor} ranks ahead` : "How you compare"}</p>
                      <ul>
                        {reasons.map((reason) => (
                          <li key={reason}>{reason}</li>
                        ))}
                      </ul>
                    </div>
                  </details>
                </span>
              </div>
            </div>

            <dl className="cp-stats">
              <div>
                <dt>Avg. position</dt>
                <dd>{active.avgTheirPosition !== null ? `#${active.avgTheirPosition}` : "No data"}</dd>
              </div>
              <div>
                <dt>Sentiment</dt>
                <dd>{sentimentWord(active.sentimentScore)}</dd>
              </div>
              {activeRow ? (
                <div>
                  <dt>Share of voice</dt>
                  <dd>{activeRow.sov !== null ? `${activeRow.sov}%` : "No data"}</dd>
                </div>
              ) : null}
            </dl>

            {activeEdge.length > 0 ? (
              <div className="cp-tug">
                <div className="cp-tug-cap">
                  <span>Mention rate by engine</span>
                </div>
                {activeEdge.map((row) => (
                  <div
                    key={row.platform}
                    className="cp-tug-row"
                    role="img"
                    aria-label={`${engineName(row.platform)}: ${brandName} ${row.you}%, ${active.competitor} ${row.them}%`}
                  >
                    <span className="cp-tug-eng">{engineName(row.platform)}</span>
                    <span className="cp-tug-val">{row.you}%</span>
                    <span className="cp-tug-bar">
                      <span className="cp-tug-half is-l">
                        <i style={{ width: `${Math.min(100, Math.max(0, row.you))}%` }} />
                      </span>
                      <span className="cp-tug-half is-r">
                        <i style={{ width: `${Math.min(100, Math.max(0, row.them))}%` }} />
                      </span>
                    </span>
                    <span className="cp-tug-val is-r">{row.them}%</span>
                  </div>
                ))}
              </div>
            ) : null}

          </>
        ) : null}
      </div>
    </section>
  );
}
