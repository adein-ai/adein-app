"use client";

import type { PlatformFilter } from "@/lib/dashboard-ui";
import type { DashboardPromptAnalysisRow } from "@/lib/types";
import { useMemo, useState } from "react";

const PLATFORM_LABELS: Record<string, string> = {
  chatgpt: "ChatGPT",
  claude: "Claude",
  perplexity: "Perplexity",
  gemini: "Gemini",
  copilot: "Copilot",
};

function platformLabel(platform: string): string {
  return PLATFORM_LABELS[platform] ?? platform;
}

function platformChip(platform: string): string {
  if (platform === "chatgpt") return "GPT";
  if (platform === "claude") return "CLD";
  return platform.slice(0, 4).toUpperCase();
}

interface PromptAnalysisCardProps {
  rows: DashboardPromptAnalysisRow[];
  brandName: string;
  activePlatforms?: string[];
  platformFilter?: PlatformFilter;
}

export function PromptAnalysisCard({
  rows,
  brandName,
  activePlatforms = [],
  platformFilter = "all",
}: PromptAnalysisCardProps) {
  const sortedRows = useMemo(
    () =>
      [...rows].sort((a, b) => {
        const topicOrder = a.topic.localeCompare(b.topic);
        if (topicOrder !== 0) return topicOrder;
        return a.platform.localeCompare(b.platform);
      }),
    [rows]
  );

  const [activeId, setActiveId] = useState<string | null>(
    sortedRows[0]?.id ?? null
  );

  const subtitle = useMemo(() => {
    if (platformFilter === "chatgpt") {
      return `ChatGPT visibility and response per prompt for ${brandName}`;
    }
    if (platformFilter === "claude") {
      return `Claude visibility and response per prompt for ${brandName}`;
    }
    if (activePlatforms.length > 1) {
      return `${activePlatforms.join(" and ")} responses per prompt for ${brandName}`;
    }
    if (activePlatforms.length === 1) {
      return `${activePlatforms[0]} visibility and response per prompt for ${brandName}`;
    }
    return `AI visibility and response per prompt for ${brandName}`;
  }, [activePlatforms, brandName, platformFilter]);

  if (sortedRows.length === 0) {
    return (
      <div className="dash-card">
        <div className="dash-card-header">
          <div className="dash-card-title">Prompt Analysis</div>
          <div className="dash-card-sub">Per-prompt AI visibility and response summary</div>
        </div>
        <p className="dash-empty-copy">No prompt results from the latest scan.</p>
      </div>
    );
  }

  const active =
    sortedRows.find((row) => row.id === activeId) ?? sortedRows[0];
  const activePlatform = platformLabel(active.platform);

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div className="dash-card-title">Prompt Analysis</div>
        <div className="dash-card-sub">{subtitle}</div>
      </div>

      <div className="dash-prompt-layout">
        <ul className="dash-prompt-list">
          {sortedRows.map((row) => {
            const isActive = row.id === active.id;
            return (
              <li key={row.id}>
                <button
                  type="button"
                  className={`dash-prompt-item${isActive ? " active" : ""}`}
                  onClick={() => setActiveId(row.id)}
                >
                  <span className="dash-llm-chip dash-prompt-platform">
                    {platformChip(row.platform)}
                  </span>
                  <span className="dash-prompt-score">{row.score}%</span>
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
            <span>{activePlatform}</span>
            <span>Visibility {active.score}%</span>
            <span>Sentiment {active.sentiment}</span>
            {active.position ? <span>Position #{active.position}</span> : null}
          </div>
          <div className="dash-prompt-block">
            <div className="dash-prompt-block-title">{activePlatform} response</div>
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
