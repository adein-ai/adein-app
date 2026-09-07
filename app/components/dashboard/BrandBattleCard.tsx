"use client";

import { EngineLogo } from "@/app/components/dashboard/EngineLogo";
import type { V3BrandBattle } from "@/lib/types";
import { ENGINE_LABELS } from "@/lib/visibility/v3/constants";
import { engineLogoId, formatMentionRate, formatSampleCount, formatScore } from "@/lib/visibility/v3/ui-labels";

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
            <div className="bb-stat">
              <span className="bb-stat-label">Branded score</span>
              <span className={`bb-stat-value${battle.score === null ? " is-empty" : ""}`}>{formatScore(battle.score)}</span>
              <span className="bb-stat-sub">{formatSampleCount(battle.sampleCount, 0)}</span>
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
  const visible = rows.slice(0, initialRows);
  const hidden = rows.length - visible.length;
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
          <span className="bb-row-date">{new Date(row.sampledAt).toLocaleDateString()}</span>
        </div>
      ))}
      {hidden > 0 ? (
        <p className="bb-more">
          {hidden} more analysed answer{hidden === 1 ? "" : "s"} in this window; the newest branded answers also appear on the
          Mentions page, marked as branded.
        </p>
      ) : null}
    </div>
  );
}
