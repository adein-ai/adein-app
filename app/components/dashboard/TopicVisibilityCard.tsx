"use client";

import type { TopicRow } from "@/lib/mock-dashboard";
import { useState } from "react";

interface TopicVisibilityCardProps {
  topics: TopicRow[];
}

export function TopicVisibilityCard({ topics }: TopicVisibilityCardProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div className="dash-card-title">Topic Visibility</div>
        <div className="dash-card-sub">Top 5 topics, last 7 days</div>
      </div>

      <ul className="dash-topic-list">
        {topics.map((topic) => {
          const isOpen = expandedId === topic.id;

          return (
            <li key={topic.id} className="dash-topic-item">
              <button
                type="button"
                className={`dash-topic-row${isOpen ? " open" : ""}`}
                onClick={() =>
                  setExpandedId(isOpen ? null : topic.id)
                }
                aria-expanded={isOpen}
              >
                <div className="dash-topic-info">
                  <div className="dash-topic-name">{topic.name}</div>
                  <div className="dash-topic-meta">
                    {topic.prompts} prompts
                    {topic.needsAttention ? " · needs attention" : ""}
                  </div>
                </div>
                <div className="dash-topic-score-block">
                  <div
                    className="dash-topic-bar"
                    role="presentation"
                    style={{ width: `${topic.score}%` }}
                  />
                  <span className="dash-topic-score">{topic.score}%</span>
                </div>
                <span className="dash-topic-chevron" aria-hidden>
                  {isOpen ? "−" : "+"}
                </span>
              </button>

              {isOpen ? (
                <div className="dash-topic-panel">
                  <p>
                    {topic.needsAttention
                      ? "Your brand underperforms on this topic. Consider content gaps and competitor mentions."
                      : "Solid visibility on discovery prompts in this topic cluster."}
                  </p>
                  <div className="dash-topic-stats">
                    <span>{topic.prompts} prompts tracked</span>
                    <span>{topic.score}% visibility</span>
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
