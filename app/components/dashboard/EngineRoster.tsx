"use client";

import { EngineLogo } from "@/app/components/dashboard/EngineLogo";
import type { V3EngineTile } from "@/lib/types";
import {
  engineLogoId,
  formatScorePercent,
  tileReasonCopy,
  tileStatusCopy,
} from "@/lib/visibility/v3/ui-labels";

/* v3 engine roster: one tile per engine the workspace could see. A tile with
   data shows only its visibility percentage. Add-on and coming-soon tiles
   carry no numbers at all; they must not look like data. */

interface EngineRosterProps {
  roster: V3EngineTile[];
  cadenceCopy: string;
  previewNotice?: string | null;
  onOpenBilling: () => void;
}

export function EngineRoster({ roster, cadenceCopy, previewNotice, onOpenBilling }: EngineRosterProps) {
  return (
    <div className="ov8-card er-card">
      <div className="ov8-card-head">
        <div className="ov8-eyebrow">
          <span className="ov8-eyebrow-dot" style={{ background: "var(--accent)" }} />
          Engines
        </div>
        <span className="ov8-card-hint">{cadenceCopy}</span>
      </div>
      {previewNotice ? <p className="er-notice">{previewNotice}</p> : null}
      {roster.length === 0 ? (
        <p className="ov8-collecting">No engines on the roster yet.</p>
      ) : (
        <div className="er-grid">
          {roster.map((tile) => {
            const copy = tileStatusCopy(tile.status, tile.engine);
            // Founder call 2026-09-14: a tile with data shows the engine and its visibility
            // percentage, nothing else. Tiles without data keep their explanation.
            if (copy.showsData) {
              return (
                <div key={tile.engine} className={`er-tile is-${copy.tone}`}>
                  <div className="er-tile-head">
                    <span className="er-tile-logo">
                      <EngineLogo id={engineLogoId(tile.engine)} size={16} tone="mono" />
                    </span>
                    <b className="er-tile-label">{tile.label}</b>
                  </div>
                  <div className="er-tile-score">
                    <span className={`er-score${tile.score === null ? " is-empty" : ""}`}>
                      {tile.score === null ? "–" : formatScorePercent(tile.score)}
                    </span>
                  </div>
                </div>
              );
            }
            const reason = tileReasonCopy(tile.reason);
            return (
              <div key={tile.engine} className={`er-tile is-${copy.tone}${copy.showsData ? "" : " is-nodata"}`}>
                <div className="er-tile-head">
                  <span className="er-tile-logo">
                    <EngineLogo id={engineLogoId(tile.engine)} size={16} tone="mono" />
                  </span>
                  <b className="er-tile-label">{tile.label}</b>
                  <span className={`er-pill is-${copy.tone}`}>{copy.label}</span>
                </div>
                <div className="er-tile-meta">
                  {tile.methodLabel}
                  {tile.locationLabel && !tile.methodLabel.includes(tile.locationLabel) ? ` · ${tile.locationLabel}` : ""}
                </div>
                {copy.detail ? <div className="er-tile-detail">{copy.detail}</div> : null}
                {tile.previewLabel ? <span className="er-preview">{tile.previewLabel}</span> : null}
                {tile.status === "addon" ? (
                  <div className="er-tile-addon">
                    <span>Sold separately, no data is collected until it is added.</span>
                    <button type="button" className="dash-btn" aria-label={`Add ${tile.label}`} onClick={onOpenBilling}>
                      Add
                    </button>
                  </div>
                ) : (
                  <div className="er-tile-addon">
                    <span>Not collected yet, so there is nothing to show.</span>
                  </div>
                )}
                {reason ? <div className="er-tile-note">{reason}</div> : null}
                {tile.note ? <div className="er-tile-note">{tile.note}</div> : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
