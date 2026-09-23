"use client";

import { PromptResearchPanel } from "@/app/components/dashboard/PromptResearchPanel";
import { YourPromptsPanel } from "@/app/components/dashboard/YourPromptsPanel";
import type { DashboardPromptAnalysisRow, V3BrandBattle } from "@/lib/types";
import { ENGINE_LABELS } from "@/lib/visibility/v3/constants";
import { formatSampleCount } from "@/lib/visibility/v3/ui-labels";
import { useMemo, useState } from "react";

/* Prompts section root (docs/Dashboard Redesign/CHANGES.md, section 2).
   Two objects: Prompts (what you track) and Discover (candidates you could add).
   Presentation only: every fetch lives in the two panels, unchanged. */

interface PromptsSectionProps {
  promptAnalysis: DashboardPromptAnalysisRow[] | null;
  lastScanAt: string | null;
  /** null hides the branded comparisons card, as before. */
  battle: V3BrandBattle | null;
  brandName: string;
  onOpenRecommendations: () => void;
  onUnlock: () => void;
}

type View = "prompts" | "discover";

const engineLabel = (engine: string) =>
  (ENGINE_LABELS as Record<string, string>)[engine] ?? engine;

function BrandedComparisons({ battle, brandName }: { battle: V3BrandBattle; brandName: string }) {
  const [showAll, setShowAll] = useState(false);
  const rows = battle.rows;
  const misses = rows.filter((r) => !r.mentioned).length;
  const recognised = rows.length - misses;
  const bins = [
    { label: "#1", count: 0 },
    { label: "#2", count: 0 },
    { label: "#3", count: 0 },
    { label: "#4+", count: 0 },
  ];
  for (const r of rows) {
    if (!r.mentioned || !r.position || r.position < 1) continue;
    bins[Math.min(r.position, 4) - 1].count += 1;
  }
  const placed = bins.reduce((s, b) => s + b.count, 0);
  const maxBin = Math.max(1, ...bins.map((b) => b.count));
  const ordered = [...rows].sort((a, b) => Number(a.mentioned) - Number(b.mentioned));
  const visible = showAll ? ordered : ordered.slice(0, 8);

  return (
    <section className="rd-s" aria-label="Branded comparisons">
      <div className="rd-sh">
        <div>
          <h2>Branded comparisons</h2>
          <p>
            Branded and comparison prompts, where the question already names {brandName}. Measured
            separately and never counted in visibility.
          </p>
        </div>
        {battle.promptCount > 0 ? (
          <span className="rd-note">
            {battle.promptCount} {battle.promptCount === 1 ? "prompt" : "prompts"} ·{" "}
            {formatSampleCount(battle.sampleCount, 0)}
          </span>
        ) : null}
      </div>
      <div className="rd-cd">
        {battle.promptCount === 0 ? (
          <div className="rd-empty">No branded prompts tracked.</div>
        ) : (
          <>
            <div className="pr-bstats">
              <div>
                <span className="pr-lbl">Misses to review</span>
                <span className="pr-bv">{misses}</span>
                <span className="rd-note">
                  of {rows.length} analysed branded answers did not recognise you
                </span>
              </div>
              <div>
                <span className="pr-lbl">Recognised</span>
                <span className="pr-bv">{recognised}</span>
                <span className="rd-note">of {rows.length} analysed branded answers named you</span>
              </div>
              <div>
                <span className="pr-lbl">Answer placement</span>
                {placed > 0 ? (
                  <div
                    className="pr-bins"
                    role="img"
                    aria-label={`Mention placement: ${bins.map((b) => `${b.label} ${b.count}`).join(", ")}`}
                  >
                    {bins.map((b) => (
                      <span key={b.label}>
                        <b>{b.count}</b>
                        <i style={{ height: `${Math.max(4, (b.count / maxBin) * 28)}px` }} />
                        <small>{b.label}</small>
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="pr-bv pr-bv-none">No data</span>
                )}
                <span className="rd-note">Where you appear when an answer names you</span>
              </div>
            </div>
            {rows.length === 0 ? (
              <div className="rd-empty">No analysed branded answers in this window yet.</div>
            ) : (
              <div className="pr-brows">
                {visible.map((r, i) => (
                  <div key={`${r.prompt}-${r.engine}-${r.sampledAt}-${i}`} className="pr-brow">
                    <span>{engineLabel(r.engine)}</span>
                    <span className="pr-txt" title={r.prompt}>
                      {r.prompt}
                    </span>
                    <span className="pr-pres">
                      <i
                        className={`rd-dot ${r.mentioned ? "pr-dot-g" : "pr-dot-b"}`}
                        aria-hidden="true"
                      />
                      {r.mentioned
                        ? r.position
                          ? `Mentioned, position ${r.position}`
                          : "Mentioned"
                        : "Not mentioned"}
                    </span>
                    <span className="pr-when">
                      {new Date(r.sampledAt).toLocaleDateString("en-GB", { timeZone: "UTC" })}
                    </span>
                  </div>
                ))}
                {rows.length > 8 ? (
                  <button type="button" className="rd-link pr-more" onClick={() => setShowAll((v) => !v)}>
                    {showAll ? "Show fewer" : `Show all ${rows.length} answers`}
                  </button>
                ) : null}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}

export function PromptsSection({
  promptAnalysis,
  lastScanAt,
  battle,
  brandName,
  onOpenRecommendations,
  onUnlock,
}: PromptsSectionProps) {
  const [view, setView] = useState<View>("prompts");

  const topicByPrompt = useMemo(() => {
    const map: Record<string, string> = {};
    for (const row of promptAnalysis ?? []) {
      const key = row.prompt.trim().toLowerCase();
      if (key && row.topic && !map[key]) map[key] = row.topic;
    }
    return map;
  }, [promptAnalysis]);

  return (
    <div className="rd">
      <div className="rd-ttl">
        <div>
          <h1>Prompts</h1>
          <p>
            {view === "prompts"
              ? "Monitor where your brand appears across AI assistants."
              : "Prompts worth tracking, scored from live demand signals and the prompts competitors already win. Approving adds them to tracking."}
          </p>
        </div>
        <div className="pr-seg" role="group" aria-label="Prompts view">
          <button type="button" aria-pressed={view === "prompts"} onClick={() => setView("prompts")}>
            Prompts
          </button>
          <button type="button" aria-pressed={view === "discover"} onClick={() => setView("discover")}>
            Discover
          </button>
        </div>
      </div>

      {view === "prompts" ? (
        <>
          <YourPromptsPanel
            topicByPrompt={topicByPrompt}
            lastCheckedAt={lastScanAt}
            onOpenRecommendations={onOpenRecommendations}
            onUnlock={onUnlock}
          />
          {battle ? <BrandedComparisons battle={battle} brandName={brandName} /> : null}
        </>
      ) : (
        <PromptResearchPanel />
      )}
    </div>
  );
}
