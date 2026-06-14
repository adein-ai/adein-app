"use client";

import type { CitationRow } from "@/lib/mock-dashboard";
import { useState } from "react";

interface CitationsCardProps {
  citations: CitationRow[];
  brandName: string;
}

export function CitationsCard({ citations, brandName }: CitationsCardProps) {
  const [activeId, setActiveId] = useState<string | null>(null);

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div className="dash-card-title">Recent Citations</div>
        <div className="dash-card-sub">
          Domains AI engines cite when mentioning {brandName}
        </div>
      </div>

      <ul className="dash-citation-list">
        {citations.map((cit) => {
          const isActive = activeId === cit.id;

          return (
            <li key={cit.id}>
              <button
                type="button"
                className={`dash-citation-row${isActive ? " active" : ""}`}
                onClick={() => setActiveId(isActive ? null : cit.id)}
                aria-expanded={isActive}
              >
                <div className="dash-citation-main">
                  <div className="dash-citation-domain">
                    {cit.domain}
                    {cit.owned ? (
                      <span className="dash-owned-tag">OWNED</span>
                    ) : null}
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
                <div className="dash-citation-count">{cit.count}</div>
              </button>

              {isActive ? (
                <div className="dash-citation-panel">
                  <p>
                    Cited {cit.count} times across{" "}
                    {cit.platforms.join(", ")} when {brandName} is mentioned.
                  </p>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
