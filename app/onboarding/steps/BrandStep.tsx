"use client";

import {
  GOAL_OPTIONS,
  MARKET_OPTIONS,
  type OnboardingGoal,
  type OnboardingMarket,
  type WizardProfile,
} from "../state";
import { OrbitMark } from "@/app/components/OrbitMark";
import styles from "../styles.module.css";
import { useEffect, useState } from "react";

interface BrandStepProps {
  brandName: string;
  websiteUrl: string;
  goal: OnboardingGoal | null;
  market: OnboardingMarket | null;
  profile: WizardProfile | null;
  analyzing: boolean;
  analyzeError: string | null;
  onChangeBrandName: (value: string) => void;
  onChangeWebsiteUrl: (value: string) => void;
  onChangeGoal: (goal: OnboardingGoal) => void;
  onChangeMarket: (market: OnboardingMarket) => void;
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
  market,
  profile,
  analyzing,
  analyzeError,
  onChangeBrandName,
  onChangeWebsiteUrl,
  onChangeGoal,
  onChangeMarket,
  onAnalyze,
  onUpdateProfile,
}: BrandStepProps) {
  const [aliasDraft, setAliasDraft] = useState("");
  // Each answer unlocks the next question, nothing is on screen before it
  // is relevant. Reveals are STICKY: once a field has appeared it stays, so
  // editing an earlier answer can never strand the user on a dead-end screen.
  const nameFilled = brandName.trim().length > 0;
  const siteFilled = websiteUrl.trim().length > 3;
  const [siteRevealed, setSiteRevealed] = useState(nameFilled);
  const [goalRevealed, setGoalRevealed] = useState(nameFilled && siteFilled);
  useEffect(() => {
    if (nameFilled) setSiteRevealed(true);
  }, [nameFilled]);
  useEffect(() => {
    if (nameFilled && siteFilled) setGoalRevealed(true);
  }, [nameFilled, siteFilled]);
  const hasName = siteRevealed;
  const hasSite = goalRevealed;
  const canAnalyze = nameFilled && siteFilled;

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
            Let&apos;s find out how often AI recommends you, and fix it.
          </p>
        </div>
      ) : null}

      <label className={styles.field}>
        <span>What&apos;s your brand called?</span>
        <input
          value={brandName}
          placeholder="e.g. Glow Naturals"
          onChange={(e) => onChangeBrandName(e.target.value)}
          disabled={analyzing}
          autoFocus={brandName.length === 0}
        />
      </label>

      {hasName ? (
        <label className={`${styles.field} ${styles.reveal}`} role="group" aria-live="polite">
          <span>Where can we find you?</span>
          <input
            value={websiteUrl}
            placeholder="https://yourbrand.com"
            onChange={(e) => onChangeWebsiteUrl(e.target.value)}
            disabled={analyzing}
          />
        </label>
      ) : null}

      {!profile && !analyzing && hasName && hasSite ? (
        <div className={`${styles.field} ${styles.reveal}`}>
          <span>What do you want AI to help you achieve?</span>
          <div
            className={styles.goalRow}
            role="radiogroup"
            aria-label="What do you want AI to help you achieve?"
          >
            {GOAL_OPTIONS.map((option, index) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={goal === option}
                // Roving tabstop + arrow keys: the pattern a radiogroup promises.
                tabIndex={goal === option || (!goal && index === 0) ? 0 : -1}
                className={`${styles.goalPill} ${goal === option ? styles.goalPillActive : ""}`}
                onClick={() => onChangeGoal(option)}
                onKeyDown={(e) => {
                  if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" &&
                      e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
                  e.preventDefault();
                  const forward = e.key === "ArrowRight" || e.key === "ArrowDown";
                  const next =
                    (index + (forward ? 1 : -1) + GOAL_OPTIONS.length) %
                    GOAL_OPTIONS.length;
                  onChangeGoal(GOAL_OPTIONS[next]);
                  const group = e.currentTarget.parentElement;
                  const buttons = group?.querySelectorAll("button");
                  (buttons?.[next] as HTMLButtonElement | undefined)?.focus();
                }}
              >
                {option}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {!profile && !analyzing && hasName && hasSite && goal ? (
        // Primary market, asked before the first scan on purpose: engines are
        // sampled and competitors suggested for THIS market. Tools that skip
        // the question silently default to the US (ClayHog teardown 2026-08-09).
        <label className={`${styles.field} ${styles.reveal}`}>
          <span>Where are your customers?</span>
          <select
            value={market ?? ""}
            onChange={(e) => onChangeMarket(e.target.value as OnboardingMarket)}
            aria-label="Primary market"
          >
            <option value="" disabled>
              Choose your primary market
            </option>
            {MARKET_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {!profile && !analyzing && !analyzeError && hasName && hasSite && goal && market ? (
        <div className={styles.reveal}>
          <button
            type="button"
            className={styles.primary}
            onClick={onAnalyze}
            disabled={!canAnalyze}
          >
            Analyze my AI visibility
          </button>
        </div>
      ) : null}

      <span className="sr-only" role="status">
        {analyzing ? "Analyzing your site, this can take up to a minute" : ""}
      </span>
      {analyzing ? <AnalyzeProgress /> : null}

      {analyzeError && !analyzing ? (
        <div>
          <p className={styles.error}>{analyzeError}</p>
          <button
            type="button"
            className={styles.secondary}
            onClick={onAnalyze}
            disabled={!canAnalyze}
          >
            Try again
          </button>
        </div>
      ) : null}

      {profile && !analyzing ? (
        <div className={`${styles.profileResult} ${styles.reveal}`}>
          <div className={styles.confidenceRow}>
            <span className={styles.confidenceBadge}>
              {profile.confidence}% confidence
            </span>
            <span className={styles.confidenceHint}>
              Our AI&apos;s understanding of your brand, everything below is
              editable.
            </span>
          </div>
          {profile.sourcedFrom === "llm_only" ? (
            <p className={styles.aiGuessNote}>
              We couldn&apos;t read your site directly, so this is our best
              guess, please review.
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
                aria-label="Add a name variation"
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
  const [reached, setReached] = useState(0);
  const [elapsed, setElapsed] = useState(0);

  const atLast = reached >= ANALYZE_MILESTONES.length - 1;
  const settled = atLast && elapsed > ANALYZE_MILESTONES.length;

  useEffect(() => {
    // Advance through the milestones but never past the last one, the real
    // work decides when this unmounts, so we must not claim to be finished.
    // Once the copy has settled there is nothing left to tick.
    if (settled) return;
    const timer = window.setInterval(() => {
      setReached((prev) => Math.min(prev + 1, ANALYZE_MILESTONES.length - 1));
      setElapsed((prev) => prev + 1);
    }, 1400);
    return () => window.clearInterval(timer);
  }, [settled]);

  return (
    <div className={styles.analyzeBox}>
      {ANALYZE_MILESTONES.slice(0, reached + 1).map((message, index) => {
        const done = index < reached;
        return (
          <p key={message} className={styles.analyzeLine}>
            {done ? (
              <span aria-hidden style={{ color: "var(--pos)" }}>
                ✓
              </span>
            ) : (
              <OrbitMark size={16} durationSeconds={1.6} />
            )}
            {message}
          </p>
        );
      })}
      {/* Past the last milestone the panel would otherwise look frozen —
          a long analysis is normal, so say so instead of going silent. */}
      {settled ? (
        <p className={styles.note}>
          Still working, a thorough read of your site can take up to a minute.
        </p>
      ) : null}
    </div>
  );
}
