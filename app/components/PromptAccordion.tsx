"use client";

import type { PromptResult } from "@/lib/types";
import { useState } from "react";

export function PromptAccordion({ results }: { results: PromptResult[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="section accordion-section">
      <h2>Detailed prompt analysis</h2>
      <p className="section-intro">
        Every discovery prompt used in this scan, with the AI answer summary and
        visibility result for your brand.
      </p>
      <div className="accordion">
        {results.map((item, index) => (
          <AccordionItem
            key={`${item.topic}-${index}`}
            index={index}
            item={item}
            isOpen={openIndex === index}
            onToggle={() => setOpenIndex(openIndex === index ? null : index)}
          />
        ))}
      </div>
    </div>
  );
}

function AccordionItem({
  index,
  item,
  isOpen,
  onToggle,
}: {
  index: number;
  item: PromptResult;
  isOpen: boolean;
  onToggle: () => void;
}) {
  const panelId = `prompt-panel-${index}`;
  const headerId = `prompt-header-${index}`;

  return (
    <div className={`accordion-item${isOpen ? " open" : ""}`}>
      <button
        type="button"
        id={headerId}
        className="accordion-trigger"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={onToggle}
      >
        <span className="accordion-index">{index + 1}</span>
        <span className="accordion-title">
          <span className="accordion-topic">{item.topic}</span>
          <span className="accordion-prompt-preview">{item.prompt}</span>
        </span>
        <span className={`badge ${item.mentioned ? "badge-yes" : "badge-no"}`}>
          {item.mentioned ? "Mentioned" : "Not mentioned"}
        </span>
        <span className="accordion-chevron" aria-hidden>
          {isOpen ? "−" : "+"}
        </span>
      </button>
      {isOpen ? (
        <div
          id={panelId}
          role="region"
          aria-labelledby={headerId}
          className="accordion-panel"
        >
          <div className="detail-block">
            <h4>Prompt</h4>
            <p className="prompt-text">{item.prompt}</p>
          </div>
          <div className="detail-grid">
            <DetailField label="Mentioned" value={item.mentioned ? "Yes" : "No"} />
            <DetailField
              label="Position"
              value={
                item.position !== null ? `#${item.position}` : "Not ranked"
              }
            />
            <DetailField label="Sentiment" value={item.sentiment} capitalize />
          </div>
          {item.competitors.length > 0 ? (
            <div className="detail-block">
              <h4>Competitors mentioned</h4>
              <ul className="chip-list">
                {item.competitors.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {item.answerSummary ? (
            <div className="detail-block">
              <h4>AI answer summary</h4>
              <p>{item.answerSummary}</p>
            </div>
          ) : null}
          {item.evidence ? (
            <div className="detail-block">
              <h4>Visibility evidence</h4>
              <p className="evidence">{item.evidence}</p>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function DetailField({
  label,
  value,
  capitalize,
}: {
  label: string;
  value: string;
  capitalize?: boolean;
}) {
  return (
    <div className="detail-field">
      <span className="detail-label">{label}</span>
      <span className={`detail-value${capitalize ? " capitalize" : ""}`}>
        {value}
      </span>
    </div>
  );
}
