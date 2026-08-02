"use client";

import {
  ONBOARDING_PROMPT_QUOTA,
  selectedPromptCount,
  type WizardTopic,
} from "../state";
import styles from "../styles.module.css";
import { useState } from "react";

interface PromptsStepProps {
  topics: WizardTopic[] | null;
  loading: boolean;
  loadError: string | null;
  onRetry: () => void;
  onToggle: (topicIndex: number, promptIndex: number) => void;
  onAddManual: (lines: string[]) => void;
  /** One-click accept of the selected prompts — starts the first scan. */
  onSkip: () => void;
  skipDisabled: boolean;
}

export function PromptsStep({
  topics,
  onSkip,
  skipDisabled,
  loading,
  loadError,
  onRetry,
  onToggle,
  onAddManual,
}: PromptsStepProps) {
  const [showManual, setShowManual] = useState(false);
  const [manualDraft, setManualDraft] = useState("");

  const selected = selectedPromptCount(topics);
  const atQuota = selected >= ONBOARDING_PROMPT_QUOTA;

  function addManual() {
    const lines = manualDraft
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length === 0) return;
    onAddManual(lines);
    setManualDraft("");
    setShowManual(false);
  }

  return (
    <div className={styles.section}>
      <div className={styles.promptsHeader}>
        <h2>Questions we&apos;ll track for you</h2>
        <span
          className={`${styles.quotaBadge} ${atQuota ? styles.quotaFull : ""}`}
        >
          {selected}/{ONBOARDING_PROMPT_QUOTA} selected
        </span>
      </div>
      {!loading && !loadError && topics && selected > 0 ? (
        <div className={styles.fastLane}>
          <p>
            <b>These look right?</b> Start your first scan with them — you can
            swap any prompt later from the Prompt Portfolio.
          </p>
          <button type="button" onClick={onSkip} disabled={skipDisabled}>
            Looks good — start my scan →
          </button>
        </div>
      ) : null}
      <p className={styles.note}>
        These are the questions shoppers ask AI assistants. We&apos;ll check
        every day whether your brand shows up in the answers.
      </p>

      {loading ? (
        <div className={styles.stack}>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className={styles.skeletonRow} />
          ))}
        </div>
      ) : null}

      {loadError && !loading ? (
        <div>
          <p className={styles.error}>{loadError}</p>
          <button type="button" className={styles.secondary} onClick={onRetry}>
            Try again
          </button>
        </div>
      ) : null}

      {topics && !loading && !loadError
        ? topics.map((topic, topicIndex) => (
            <div key={topic.topic} className={styles.topicGroup}>
              <h3>{topic.topic}</h3>
              {topic.prompts.map((prompt, promptIndex) => (
                <label
                  key={prompt.text}
                  className={`${styles.promptRow} ${
                    prompt.selected ? styles.promptSelected : ""
                  } ${!prompt.selected && atQuota ? styles.promptDisabled : ""}`}
                >
                  <input
                    type="checkbox"
                    checked={prompt.selected}
                    disabled={!prompt.selected && atQuota}
                    onChange={() => onToggle(topicIndex, promptIndex)}
                  />
                  <span>{prompt.text}</span>
                </label>
              ))}
            </div>
          ))
        : null}

      {!loading && !loadError ? (
        showManual ? (
          <div className={styles.field}>
            <span>One question per line</span>
            <textarea
              rows={3}
              aria-label="Your own questions, one per line"
              value={manualDraft}
              placeholder="e.g. What is the best vitamin C serum for oily skin?"
              onChange={(e) => setManualDraft(e.target.value)}
            />
            <div className={styles.manualActions}>
              <button
                type="button"
                className={styles.secondary}
                onClick={() => setShowManual(false)}
              >
                Cancel
              </button>
              <button type="button" className={styles.primary} onClick={addManual}>
                Add
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className={styles.secondary}
            onClick={() => setShowManual(true)}
          >
            + Add your own
          </button>
        )
      ) : null}
    </div>
  );
}
