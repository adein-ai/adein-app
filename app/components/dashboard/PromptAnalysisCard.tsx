"use client";

import type { DashboardPromptAnalysisRow } from "@/lib/types";
import { useState } from "react";

interface PromptAnalysisCardProps {
  rows: DashboardPromptAnalysisRow[];
  brandName: string;
}

export function PromptAnalysisCard({ rows, brandName }: PromptAnalysisCardProps) {
  const [activeId, setActiveId] = useState<string | null>(
    rows[0]?.id ?? null
  );

  if (rows.length === 0) {
    return (
      <div className="dash-card">
        <div className="dash-card-header">
          <div className="dash-card-title">Prompt Analysis</div>
          <div className="dash-card-sub">
            Per-prompt ChatGPT visibility and response summary
          </div>
        </div>
        <p className="dash-empty-copy">No prompt results from the latest scan.</p>
      </div>
    );
  }

  const active =
    rows.find((row) => row.id === activeId) ?? rows[0];

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div className="dash-card-title">Prompt Analysis</div>
        <div className="dash-card-sub">
          Live ChatGPT score and response per prompt for {brandName}
        </div>
      </div>

      <div className="dash-prompt-layout">
        <ul className="dash-prompt-list">
          {rows.map((row) => {
            const isActive = row.id === active.id;
            return (
              <li key={row.id}>
                <button
                  type="button"
                  className={`dash-prompt-item${isActive ? " active" : ""}`}
                  onClick={() => setActiveId(row.id)}
                >
                  <span className="dash-prompt-score">{row.score}</span>
                  <span className="dash-prompt-text">{row.topic}</span>
                  <span
                    className={`dash-prompt-badge${row.mentioned ? " mentioned" : ""}`}
                  >
                    {row.mentioned ? "Mentioned" : "Not mentioned"}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <div className="dash-prompt-detail">
          <p className="dash-prompt-question">{active.prompt}</p>
          <div className="dash-prompt-meta">
            <span>Score {active.score}</span>
            <span>Sentiment {active.sentiment}</span>
            {active.position ? <span>Position #{active.position}</span> : null}
          </div>
          <div className="dash-prompt-block">
            <div className="dash-prompt-block-title">ChatGPT response</div>
            <p>{active.answerSummary || "No response summary captured."}</p>
          </div>
          <div className="dash-prompt-block">
            <div className="dash-prompt-block-title">Visibility evidence</div>
            <p>{active.evidence || "No visibility evidence captured."}</p>
          </div>
          {active.competitors.length > 0 ? (
            <div className="dash-prompt-block">
              <div className="dash-prompt-block-title">Competitors mentioned</div>
              <div className="dash-prompt-chips">
                {active.competitors.map((name) => (
                  <span key={name} className="dash-llm-chip">
                    {name}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
