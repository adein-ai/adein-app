"use client";

import type { WizardCompetitor } from "../state";
import styles from "../styles.module.css";
import { useState } from "react";

interface CompetitorsStepProps {
  competitors: WizardCompetitor[];
  loading: boolean;
  loadError: string | null;
  onRetry: () => void;
  onDismiss: (name: string) => void;
  onAddManual: (name: string, domain: string) => void;
  /** One-click accept of the AI suggestions — jumps to the next step. */
  onSkip: () => void;
  skipDisabled: boolean;
}

export function CompetitorsStep({
  competitors,
  loading,
  loadError,
  onRetry,
  onDismiss,
  onAddManual,
  onSkip,
  skipDisabled,
}: CompetitorsStepProps) {
  const [showManual, setShowManual] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [domainDraft, setDomainDraft] = useState("");

  function addManual() {
    const name = nameDraft.trim();
    const domain = domainDraft.trim();
    if (!name || !domain) return;
    onAddManual(name, domain);
    setNameDraft("");
    setDomainDraft("");
    setShowManual(false);
  }

  return (
    <div className={styles.section}>
      <h2>Your competitors</h2>
      <p className={styles.note}>
        We&apos;ll benchmark you against these brands in AI answers. Remove any
        that don&apos;t fit — no typing needed.
      </p>

      {!loading && !loadError && competitors.length > 0 ? (
        <div className={styles.fastLane}>
          <p>
            <b>In a hurry?</b> Our suggestions are usually right — you can edit
            everything later in Workspace → Brand.
          </p>
          <button type="button" onClick={onSkip} disabled={skipDisabled}>
            Looks good — skip ahead →
          </button>
        </div>
      ) : null}

      {loading ? (
        <div className={styles.stack}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={styles.skeletonCard} />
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

      {!loading && !loadError ? (
        <div className={styles.stack}>
          {competitors.map((competitor) => (
            <div key={competitor.name} className={styles.suggestionCard}>
              <div>
                <strong>{competitor.name}</strong>
                <span className={styles.cardDomain}>{competitor.domain}</span>
                {typeof competitor.confidence === "number" ? (
                  <span className={styles.cardConfidence}>
                    {competitor.confidence}% match
                  </span>
                ) : null}
                {competitor.reason ? (
                  <p className={styles.cardReason}>{competitor.reason}</p>
                ) : null}
              </div>
              <button
                type="button"
                className={styles.dismissBtn}
                aria-label={`Remove ${competitor.name}`}
                onClick={() => onDismiss(competitor.name)}
              >
                ×
              </button>
            </div>
          ))}
          {competitors.length === 0 ? (
            <p className={styles.note}>
              No competitors yet — add at least one below.
            </p>
          ) : null}
        </div>
      ) : null}

      {showManual ? (
        <div className={styles.competitorRow}>
          <input
            aria-label="Competitor brand name"
            placeholder="Brand name"
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
          />
          <input
            aria-label="Competitor website"
            placeholder="website.com"
            value={domainDraft}
            onChange={(e) => setDomainDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addManual();
              }
            }}
          />
          <button type="button" onClick={addManual}>
            Add
          </button>
        </div>
      ) : (
        <button
          type="button"
          className={styles.secondary}
          onClick={() => setShowManual(true)}
        >
          + Add a competitor
        </button>
      )}
    </div>
  );
}
