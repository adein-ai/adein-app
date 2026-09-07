"use client";

import type { DashboardTopicRow } from "@/lib/types";
import { useState } from "react";

interface TopicVisibilityCardProps {
  topics: DashboardTopicRow[];
}

export function TopicVisibilityCard({ topics }: TopicVisibilityCardProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div className="dash-card-title">Topic Visibility</div>
        <div className="dash-card-sub">Visibility by topic, all LLMs</div>
      </div>

      {topics.length === 0 ? (
        <p className="dash-empty-copy">No prompt topics in the latest scan.</p>
      ) : (
        <ul className="dash-topic-list">
          {topics.map((topic) => {
            const isOpen = expandedId === topic.id;
            // A topic with no scoreable answer yet has no number, no bar and no verdict. Rendering
            // the null as 0 read as "you score zero here" when nothing has been measured (R4-U3).
            const unmeasured = topic.score === null;

            return (
              <li key={topic.id} className="dash-topic-item">
                <button
                  type="button"
                  className={`dash-topic-row${isOpen ? " open" : ""}`}
                  onClick={() => setExpandedId(isOpen ? null : topic.id)}
                  aria-expanded={isOpen}
                >
                  <div className="dash-topic-info">
                    <div className="dash-topic-name">{topic.name}</div>
                    <div className="dash-topic-meta">
                      {topic.prompts} prompt{topic.prompts === 1 ? "" : "s"}
                      {unmeasured ? " · not measured yet" : topic.needsAttention ? " · needs attention" : ""}
                    </div>
                  </div>
                  <div className="dash-topic-score-block">
                    {unmeasured ? null : (
                      <div className="dash-topic-track" role="presentation">
                        <div
                          className="dash-topic-bar"
                          style={{ width: `${topic.score}%` }}
                        />
                      </div>
                    )}
                    <span className={`dash-topic-score${unmeasured ? " is-unmeasured" : ""}`}>
                      {unmeasured ? "–" : topic.score}
                    </span>
                  </div>
                  <span className="dash-topic-chevron" aria-hidden>
                    {isOpen ? "−" : "+"}
                  </span>
                </button>

                {isOpen ? (
                  <div className="dash-topic-panel">
                    <p>
                      {unmeasured
                        ? "No answer in this topic could be scored yet, so there is no visibility number for it."
                        : topic.needsAttention
                          ? "Low visibility on this prompt in the latest ChatGPT scan."
                          : "Strong visibility on this prompt in the latest ChatGPT scan."}
                    </p>
                    <div className="dash-topic-stats">
                      <span>
                        {topic.prompts} prompt{topic.prompts === 1 ? "" : "s"} tracked
                      </span>
                      <span>{unmeasured ? "no visibility score yet" : `${topic.score} visibility score`}</span>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
