"use client";

import { EngineLogo } from "@/app/components/dashboard/EngineLogo";
import type { V3BrandBattle } from "@/lib/types";
import { ENGINE_LABELS } from "@/lib/visibility/v3/constants";
import { engineLogoId, formatSampleCount } from "@/lib/visibility/v3/ui-labels";
import { useState } from "react";

/* Brand Battle: branded and comparison prompts ("is X better than Y"). These
   prompts name the brand, so a mention is expected and would inflate the
   headline. They are measured in their own series and never mixed into the
   visibility score above. */

interface BrandBattleCardProps {
  battle: V3BrandBattle | null;
  brandName: string;
  /** Rows shown before the "show all" toggle. */
  initialRows?: number;
}

const MAX_ROWS_DEFAULT = 8;

function placement(rows: V3BrandBattle["rows"]): Array<{ label: string; count: number }> {
  const bins = [
    { label: "#1", count: 0 }, { label: "#2", count: 0 },
    { label: "#3", count: 0 }, { label: "#4+", count: 0 },
  ];
  for (const row of rows) {
    if (!row.mentioned || !row.position || row.position < 1) continue;
    bins[Math.min(row.position, 4) - 1].count++;
  }
  return bins;
}

function engineLabel(engine: string): string {
  return (ENGINE_LABELS as Record<string, string>)[engine] ?? engine;
}

export function BrandBattleCard({ battle, brandName, initialRows = MAX_ROWS_DEFAULT }: BrandBattleCardProps) {
  const rows = battle?.rows ?? [];
  const misses = rows.filter((row) => !row.mentioned).length;
  const recognised = rows.length - misses;
  const placements = placement(rows);
  const positionedMentions = placements.reduce((sum, bin) => sum + bin.count, 0);
  return (
    <div className="ov8-card bb-card">
      <div className="ov8-card-head">
        <div>
          <div className="ov8-eyebrow">
            <span className="ov8-eyebrow-dot" style={{ background: "var(--dv-rank)" }} />
            Branded comparisons
          </div>
          <div className="ov8-card-hint bb-hint">
            Branded and comparison prompts, where the question already names {brandName}. Measured separately and never
            counted in visibility.
          </div>
        </div>
        {battle && battle.promptCount > 0 ? (
          <span className="ov8-card-hint">
            {battle.promptCount} prompt{battle.promptCount === 1 ? "" : "s"} · {formatSampleCount(battle.sampleCount, 0)}
          </span>
        ) : null}
      </div>

      {!battle || battle.promptCount === 0 ? (
        <p className="ov8-collecting">No branded prompts tracked.</p>
      ) : (
        <>
          <div className="bb-stats">
            <div className="bb-stat">
              <span className="bb-stat-label">Misses to review</span>
              <span className="bb-stat-value">{misses}</span>
              <span className="bb-stat-sub">of {rows.length} analysed branded answers did not recognise you</span>
            </div>
            <div className="bb-stat">
              <span className="bb-stat-label">Recognised</span>
              <span className="bb-stat-value">{recognised}</span>
              <span className="bb-stat-sub">of {rows.length} analysed branded answers named you</span>
            </div>
            <div className="bb-stat bb-placement">
              <span className="bb-stat-label">Answer placement</span>
              {positionedMentions > 0 ? (
                <div className="bb-placement-bars" role="img" aria-label={`Mention placement: ${placements.map((bin) => `${bin.label} ${bin.count}`).join(", ")}`}>
                  {placements.map((bin) => (
                    <span key={bin.label} className="bb-placement-bin" style={{ flexGrow: bin.count || 0.12 }} title={`${bin.label}: ${bin.count} mentions`}>
                      <b>{bin.count}</b><small>{bin.label}</small>
                    </span>
                  ))}
                </div>
              ) : <span className="bb-stat-value is-empty">not measured</span>}
              <span className="bb-stat-sub">Where you appear when an answer names you</span>
            </div>
          </div>
          {rows.length === 0 ? (
            <p className="ov8-collecting">No analysed branded answers in this window yet.</p>
          ) : (
            <BattleRows rows={rows} initialRows={initialRows} />
          )}
        </>
      )}
    </div>
  );
}

function BattleRows({ rows, initialRows }: { rows: V3BrandBattle["rows"]; initialRows: number }) {
  // Every counted answer can be opened here (founder call 2026-09-14): the sample count in the
  // header must never point at answers the page cannot show.
  const [showAll, setShowAll] = useState(false);
  const ordered = [...rows].sort((a, b) => Number(a.mentioned) - Number(b.mentioned));
  const visible = showAll ? ordered : ordered.slice(0, initialRows);
  const hidden = rows.length - Math.min(rows.length, initialRows);
  return (
    <div className="bb-rows">
      {visible.map((row, i) => (
        <div key={`${row.prompt}-${row.engine}-${row.sampledAt}-${i}`} className={`bb-row${row.mentioned ? " is-hit" : " is-miss"}`}>
          <span className="bb-row-engine" title={engineLabel(row.engine)}>
            <EngineLogo id={engineLogoId(row.engine)} size={14} tone="mono" />
            <span>{engineLabel(row.engine)}</span>
          </span>
          <span className="bb-row-prompt" title={row.prompt}>{row.prompt}</span>
          <span className="bb-row-verdict">
            {row.mentioned ? (row.position ? `mentioned, position ${row.position}` : "mentioned") : "not mentioned"}
          </span>
          <span className="bb-row-date">{new Date(row.sampledAt).toLocaleDateString("en-GB", { timeZone: "UTC" })}</span>
        </div>
      ))}
      {hidden > 0 ? (
        <button type="button" className="mtc-detail-toggle bb-more" onClick={() => setShowAll((v) => !v)}>
          {showAll ? "Show fewer" : `Show all ${rows.length} answers`}
        </button>
      ) : null}
    </div>
  );
}
