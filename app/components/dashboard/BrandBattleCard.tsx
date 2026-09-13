"use client";

import { EngineLogo } from "@/app/components/dashboard/EngineLogo";
import type { V3BrandBattle } from "@/lib/types";
import { ENGINE_LABELS } from "@/lib/visibility/v3/constants";
import { engineLogoId, formatMentionRate, formatSampleCount } from "@/lib/visibility/v3/ui-labels";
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

/** Mean position among the answers that named the brand, one decimal; null when none did. */
function averagePosition(rows: V3BrandBattle["rows"]): number | null {
  const positions = rows.filter((r) => r.mentioned && r.position !== null && r.position > 0).map((r) => r.position as number);
  if (positions.length === 0) return null;
  return Math.round((positions.reduce((a, b) => a + b, 0) / positions.length) * 10) / 10;
}

function engineLabel(engine: string): string {
  return (ENGINE_LABELS as Record<string, string>)[engine] ?? engine;
}

export function BrandBattleCard({ battle, brandName, initialRows = MAX_ROWS_DEFAULT }: BrandBattleCardProps) {
  const rows = battle?.rows ?? [];
  return (
    <div className="ov8-card bb-card">
      <div className="ov8-card-head">
        <div>
          <div className="ov8-eyebrow">
            <span className="ov8-eyebrow-dot" style={{ background: "var(--dv-rank)" }} />
            Brand Battle
          </div>
          <div className="ov8-card-hint bb-hint">
            Branded and comparison prompts, where the question already names {brandName}. Measured separately and never
            counted in the visibility score.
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
            {/* Founder call 2026-09-14: no blended score here. A second kind of number beside the
                visibility percentage confused the page; the position a buyer sees is plainer. */}
            <div className="bb-stat">
              <span className="bb-stat-label">Named at</span>
              <span className={`bb-stat-value${averagePosition(rows) === null ? " is-empty" : ""}`}>
                {averagePosition(rows) === null ? "–" : `#${averagePosition(rows)}`}
              </span>
              <span className="bb-stat-sub">average position when named · {formatSampleCount(battle.sampleCount, 0)}</span>
            </div>
            <div className="bb-stat">
              <span className="bb-stat-label">Mentioned</span>
              <span className={`bb-stat-value${battle.mentionRate === null ? " is-empty" : ""}`}>
                {formatMentionRate(battle.mentionRate)}
              </span>
              <span className="bb-stat-sub">when the prompt names you, absence is the signal</span>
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
  const visible = showAll ? rows : rows.slice(0, initialRows);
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
