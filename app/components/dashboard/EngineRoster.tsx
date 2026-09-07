"use client";

import { EngineLogo } from "@/app/components/dashboard/EngineLogo";
import type { V3EngineTile } from "@/lib/types";
import {
  engineLogoId,
  formatMentionRate,
  formatSampleCount,
  formatScore,
  tileReasonCopy,
  tileStatusCopy,
} from "@/lib/visibility/v3/ui-labels";

/* v3 engine roster: one tile per engine the workspace could see. Every tile
   says HOW it was collected (method + location) and on how many samples, so a
   number is never read without its denominator. Add-on and coming-soon tiles
   carry no numbers at all; they must not look like data. */

interface EngineRosterProps {
  roster: V3EngineTile[];
  cadenceCopy: string;
  previewNotice?: string | null;
  onOpenBilling: () => void;
}

function lastSeen(iso: string | null): string | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  const mins = Math.max(1, Math.round((Date.now() - t) / 60_000));
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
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
            const seen = lastSeen(tile.lastObservedAt);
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
                {copy.showsData ? (
                  <>
                    <div className="er-tile-score">
                      <span className={`er-score${tile.score === null ? " is-empty" : ""}`}>{formatScore(tile.score)}</span>
                      <span className="er-samples">{formatSampleCount(tile.sampleCount, tile.expectedCount)}</span>
                    </div>
                    <div className="er-tile-foot">
                      <span>
                        {tile.mentionRate === null ? "mention rate: not measured yet" : `mentioned in ${formatMentionRate(tile.mentionRate)}`}
                      </span>
                      {seen ? <span className="er-seen">last answer {seen}</span> : null}
                    </div>
                    {tile.modelLabel ? <div className="er-tile-model">{tile.modelLabel}</div> : null}
                  </>
                ) : tile.status === "addon" ? (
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
