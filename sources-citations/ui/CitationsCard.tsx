"use client";

import { classifySourceType, SOURCE_TYPE_LABELS } from "@/lib/source-types";

import { buildCitationUrl } from "@/lib/citations";
import type { DashboardCitationRow } from "@/lib/types";

interface CitationsCardProps {
  citations: DashboardCitationRow[];
  brandName: string;
  onViewAll?: () => void;
}

function citationHref(cit: DashboardCitationRow): string {
  return cit.url || buildCitationUrl(cit.domain, cit.path);
}

export function CitationsCard({
  citations,
  brandName,
  onViewAll,
}: CitationsCardProps) {
  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div>
          <div className="dash-card-title">Recent Citations</div>
          <div className="dash-card-sub">
            Domains ChatGPT cited when mentioning {brandName}
          </div>
        </div>
        {onViewAll ? (
          <button type="button" className="dash-btn" onClick={onViewAll}>
            View all →
          </button>
        ) : null}
      </div>

      {citations.length === 0 ? (
        <p className="dash-empty-copy">
          No URLs were cited in the latest ChatGPT scan. Citations appear when
          the model references sources in its answers.
        </p>
      ) : (
        <ul className="dash-citation-list">
          {citations.map((cit) => {
            const href = citationHref(cit);

            return (
              <li key={cit.id}>
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="dash-citation-row"
                  aria-label={`Open ${cit.domain}${cit.path} in a new tab`}
                >
                  <div className="dash-citation-main">
                    <div className="dash-citation-domain">
                      {cit.domain}
                      {cit.owned ? (
                        <span className="dash-owned-tag">OWNED</span>
                      ) : null}
                      <span
                        className="dash-source-tag"
                        title={classifySourceType(cit.domain, cit.owned).rule}
                      >
                        {
                          SOURCE_TYPE_LABELS[
                            classifySourceType(cit.domain, cit.owned).type
                          ]
                        }
                      </span>
                    </div>
                    <div className="dash-citation-path">{cit.path}</div>
                  </div>
                  <div className="dash-citation-chips">
                    {cit.platforms.map((p) => (
                      <span key={p} className="dash-llm-chip">
                        {p}
                      </span>
                    ))}
                  </div>
                  <div className="dash-citation-meta">
                    <span className="dash-citation-count">{cit.count}</span>
                    <span className="dash-citation-external" aria-hidden="true">
                      ↗
                    </span>
                  </div>
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
