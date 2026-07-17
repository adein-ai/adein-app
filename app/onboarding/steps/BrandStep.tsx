"use client";

import { GOAL_OPTIONS, type OnboardingGoal, type WizardProfile } from "../state";
import styles from "../styles.module.css";
import { useState } from "react";

interface BrandStepProps {
  brandName: string;
  websiteUrl: string;
  goal: OnboardingGoal | null;
  profile: WizardProfile | null;
  analyzing: boolean;
  analyzeError: string | null;
  onChangeBrandName: (value: string) => void;
  onChangeWebsiteUrl: (value: string) => void;
  onChangeGoal: (goal: OnboardingGoal) => void;
  onAnalyze: () => void;
  onUpdateProfile: (profile: WizardProfile) => void;
}

const ANALYZE_MILESTONES = [
  "Reading website…",
  "Understanding products…",
  "Identifying competitors…",
  "Discovering AI mentions…",
  "Building prompt library…",
  "Preparing first scan…",
];

export function BrandStep({
  brandName,
  websiteUrl,
  goal,
  profile,
  analyzing,
  analyzeError,
  onChangeBrandName,
  onChangeWebsiteUrl,
  onChangeGoal,
  onAnalyze,
  onUpdateProfile,
}: BrandStepProps) {
  const [aliasDraft, setAliasDraft] = useState("");
  const canAnalyze = brandName.trim().length > 0 && websiteUrl.trim().length > 2;

  function addAlias() {
    const value = aliasDraft.trim();
    if (!value || !profile) return;
    if (profile.aliases.some((a) => a.toLowerCase() === value.toLowerCase())) {
      setAliasDraft("");
      return;
    }
    onUpdateProfile({ ...profile, aliases: [...profile.aliases, value] });
    setAliasDraft("");
  }

  function removeAlias(alias: string) {
    if (!profile) return;
    onUpdateProfile({
      ...profile,
      aliases: profile.aliases.filter((a) => a !== alias),
    });
  }

  return (
    <div className={styles.section}>
      {!profile && !analyzing ? (
        <div className={styles.heroExample} aria-hidden>
          <p className={styles.heroTitle}>
            When shoppers ask AI &ldquo;best vitamin C serum?&rdquo;
          </p>
          <div className={styles.heroBars}>
            <div className={styles.heroRow}>
              <span>Competitor A</span>
              <div className={styles.heroTrack}>
                <div className={styles.heroFill} style={{ width: "72%" }} />
              </div>
              <em>72%</em>
            </div>
            <div className={styles.heroRow}>
              <span>Your brand?</span>
              <div className={styles.heroTrack}>
                <div className={`${styles.heroFill} ${styles.heroFillMuted}`} style={{ width: "18%" }} />
              </div>
              <em>?</em>
            </div>
          </div>
          <p className={styles.heroSub}>
            Let&apos;s find out how often AI recommends you — and fix it.
          </p>
        </div>
      ) : null}

      <h2>Tell us about your brand</h2>
      <div className={styles.grid}>
        <label className={styles.field}>
          <span>Brand name</span>
          <input
            value={brandName}
            placeholder="e.g. Glow Naturals"
            onChange={(e) => onChangeBrandName(e.target.value)}
            disabled={analyzing}
          />
        </label>
        <label className={styles.field}>
          <span>Website</span>
          <input
            value={websiteUrl}
            placeholder="https://yourbrand.com"
            onChange={(e) => onChangeWebsiteUrl(e.target.value)}
            disabled={analyzing}
          />
        </label>
      </div>

      {!profile && !analyzing ? (
        <>
          <div className={styles.field}>
            <span>What do you want AI to help you achieve?</span>
            <div className={styles.goalRow} role="radiogroup">
              {GOAL_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={goal === option}
                  className={`${styles.goalPill} ${goal === option ? styles.goalPillActive : ""}`}
                  onClick={() => onChangeGoal(option)}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            className={styles.primary}
            onClick={onAnalyze}
            disabled={!canAnalyze || !goal}
          >
            Analyze My AI Visibility
          </button>
        </>
      ) : null}

      {analyzing ? <AnalyzeProgress /> : null}

      {analyzeError && !analyzing ? (
        <div>
          <p className={styles.error}>{analyzeError}</p>
          <button type="button" className={styles.secondary} onClick={onAnalyze}>
            Try again
          </button>
        </div>
      ) : null}

      {profile && !analyzing ? (
        <div className={styles.profileResult}>
          <div className={styles.confidenceRow}>
            <span className={styles.confidenceBadge}>
              {profile.confidence}% confidence
            </span>
            <span className={styles.confidenceHint}>
              Our AI&apos;s understanding of your brand — everything below is
              editable.
            </span>
          </div>
          {profile.sourcedFrom === "llm_only" ? (
            <p className={styles.aiGuessNote}>
              We couldn&apos;t read your site directly, so this is our best
              guess — please review.
            </p>
          ) : null}
          <label className={styles.field}>
            <span>What you sell (editable)</span>
            <textarea
              rows={2}
              value={profile.description}
              onChange={(e) =>
                onUpdateProfile({ ...profile, description: e.target.value })
              }
            />
          </label>
          <label className={styles.field}>
            <span>Industry</span>
            <input
              value={profile.industry}
              onChange={(e) =>
                onUpdateProfile({ ...profile, industry: e.target.value })
              }
            />
          </label>
          <div className={styles.field}>
            <span>Also known as (name variations we&apos;ll track)</span>
            <div className={styles.chipRow}>
              {profile.aliases.map((alias) => (
                <span key={alias} className={styles.chip}>
                  {alias}
                  <button
                    type="button"
                    aria-label={`Remove ${alias}`}
                    onClick={() => removeAlias(alias)}
                  >
                    ×
                  </button>
                </span>
              ))}
              <input
                className={styles.chipInput}
                value={aliasDraft}
                placeholder="+ add variation"
                onChange={(e) => setAliasDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addAlias();
                  }
                }}
                onBlur={addAlias}
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function AnalyzeProgress() {
  return (
    <div className={styles.analyzeBox}>
      <div className={styles.spinner} aria-hidden />
      <div>
        {ANALYZE_MILESTONES.map((message, index) => (
          <p
            key={message}
            className={styles.analyzeLine}
            style={{ animationDelay: `${index * 1.4}s` }}
          >
            ✓ {message}
          </p>
        ))}
      </div>
    </div>
  );
}
