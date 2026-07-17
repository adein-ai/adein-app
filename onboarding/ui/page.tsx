"use client";

import { apiFetch, redirectToAuth } from "@/lib/auth-client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { BrandStep } from "./steps/BrandStep";
import { CompetitorsStep } from "./steps/CompetitorsStep";
import { PromptsStep } from "./steps/PromptsStep";
import {
  clearWizardState,
  INITIAL_WIZARD_STATE,
  loadWizardState,
  ONBOARDING_PROMPT_QUOTA,
  saveWizardState,
  selectedPromptCount,
  type WizardCompetitor,
  type WizardProfile,
  type WizardState,
  type WizardTopic,
} from "./state";
import styles from "./styles.module.css";

export default function OnboardingPage() {
  const router = useRouter();
  const [state, setState] = useState<WizardState>(INITIAL_WIZARD_STATE);
  const [checking, setChecking] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [competitorsLoading, setCompetitorsLoading] = useState(false);
  const [competitorsError, setCompetitorsError] = useState<string | null>(null);
  const [promptsLoading, setPromptsLoading] = useState(false);
  const [promptsError, setPromptsError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [successSummary, setSuccessSummary] = useState<{
    competitors: number;
    prompts: number;
    aliases: number;
  } | null>(null);
  const promptsRequested = useRef(false);

  // Gate: already-onboarded users go straight to the dashboard.
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await apiFetch("/api/workspace/me");
        if (!mounted) return;
        if (res.status === 401) {
          redirectToAuth();
          return;
        }
        if (!res.ok) return;
        const data = await res.json();
        if (data.onboardingCompleted && data.workspaceSlug) {
          router.replace(`/app?workspace=${encodeURIComponent(data.workspaceSlug)}`);
          return;
        }
        const restored = loadWizardState();
        if (restored) setState(restored);
      } finally {
        if (mounted) setChecking(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [router]);

  // Best-effort resume across refreshes.
  useEffect(() => {
    if (!checking) saveWizardState(state);
  }, [state, checking]);

  const update = useCallback((patch: Partial<WizardState>) => {
    setState((prev) => ({ ...prev, ...patch }));
  }, []);

  const fetchCompetitors = useCallback(
    async (profile: WizardProfile, brandName: string, websiteUrl: string) => {
      setCompetitorsLoading(true);
      setCompetitorsError(null);
      try {
        const res = await apiFetch("/api/onboarding/suggest-competitors", {
          method: "POST",
          body: JSON.stringify({
            brandName,
            websiteUrl,
            description: profile.description,
            industry: profile.industry,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Could not suggest competitors");
        const competitors: WizardCompetitor[] = (data.competitors ?? []).map(
          (item: {
            name: string;
            domain: string;
            reason?: string;
            confidence?: number;
          }) => ({
            name: item.name,
            domain: item.domain,
            reason: item.reason,
            confidence:
              typeof item.confidence === "number" ? item.confidence : undefined,
            source: "ai" as const,
          })
        );
        setState((prev) => ({
          ...prev,
          competitors:
            prev.competitors.length > 0 ? prev.competitors : competitors,
          competitorsLoaded: true,
        }));
      } catch (err) {
        setCompetitorsError(
          err instanceof Error ? err.message : "Could not suggest competitors"
        );
      } finally {
        setCompetitorsLoading(false);
      }
    },
    []
  );

  async function analyze() {
    setAnalyzing(true);
    setAnalyzeError(null);
    try {
      const res = await apiFetch("/api/onboarding/suggest-brand-profile", {
        method: "POST",
        body: JSON.stringify({
          brandName: state.brandName,
          websiteUrl: state.websiteUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not analyze your brand");
      const profile: WizardProfile = {
        description: data.description ?? "",
        industry: data.industry ?? "Other D2C",
        aliases: data.aliases ?? [],
        domainVariations: data.domainVariations ?? [],
        includeSubdomains: data.includeSubdomains !== false,
        sourcedFrom: data.sourcedFrom === "llm_only" ? "llm_only" : "homepage",
        confidence:
          typeof data.confidence === "number"
            ? data.confidence
            : data.sourcedFrom === "llm_only"
              ? 40
              : 75,
      };
      update({ profile });
      // Prefetch competitors in the background so Step 2 renders instantly.
      void fetchCompetitors(profile, state.brandName, state.websiteUrl);
    } catch (err) {
      setAnalyzeError(
        err instanceof Error ? err.message : "Could not analyze your brand"
      );
    } finally {
      setAnalyzing(false);
    }
  }

  const fetchPrompts = useCallback(async () => {
    const profile = state.profile;
    if (!profile) return;
    setPromptsLoading(true);
    setPromptsError(null);
    try {
      const res = await apiFetch("/api/onboarding/suggest-prompts", {
        method: "POST",
        body: JSON.stringify({
          brandName: state.brandName,
          description: profile.description,
          industry: profile.industry,
          competitors: state.competitors.map((c) => ({ name: c.name })),
          maxPrompts: ONBOARDING_PROMPT_QUOTA,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not suggest prompts");

      let budget = ONBOARDING_PROMPT_QUOTA;
      const topics: WizardTopic[] = (data.topics ?? []).map(
        (topic: { topic: string; prompts: string[] }) => ({
          topic: topic.topic,
          prompts: topic.prompts.map((text) => {
            const selected = budget > 0;
            if (selected) budget -= 1;
            return { text, selected };
          }),
        })
      );
      setState((prev) => ({ ...prev, topics }));
    } catch (err) {
      setPromptsError(
        err instanceof Error ? err.message : "Could not suggest prompts"
      );
    } finally {
      setPromptsLoading(false);
    }
  }, [state.profile, state.brandName, state.competitors]);

  // Prefetch prompts as soon as the user reaches Step 2.
  useEffect(() => {
    if (state.step === 2 && state.profile && !state.topics && !promptsRequested.current) {
      promptsRequested.current = true;
      void fetchPrompts();
    }
  }, [state.step, state.profile, state.topics, fetchPrompts]);

  function togglePrompt(topicIndex: number, promptIndex: number) {
    setState((prev) => {
      if (!prev.topics) return prev;
      const selected = selectedPromptCount(prev.topics);
      const topics = prev.topics.map((topic, ti) => ({
        ...topic,
        prompts: topic.prompts.map((prompt, pi) => {
          if (ti !== topicIndex || pi !== promptIndex) return prompt;
          if (!prompt.selected && selected >= ONBOARDING_PROMPT_QUOTA) {
            return prompt;
          }
          return { ...prompt, selected: !prompt.selected };
        }),
      }));
      return { ...prev, topics };
    });
  }

  function addManualPrompts(lines: string[]) {
    setState((prev) => {
      const topics = prev.topics ? [...prev.topics] : [];
      const existing = new Set(
        topics.flatMap((t) => t.prompts.map((p) => p.text.toLowerCase()))
      );
      let budget =
        ONBOARDING_PROMPT_QUOTA - selectedPromptCount(prev.topics);
      const fresh = lines
        .filter((line) => !existing.has(line.toLowerCase()))
        .map((text) => {
          const selected = budget > 0;
          if (selected) budget -= 1;
          return { text, selected };
        });
      if (fresh.length === 0) return prev;

      const ownIndex = topics.findIndex((t) => t.topic === "Your questions");
      if (ownIndex >= 0) {
        topics[ownIndex] = {
          ...topics[ownIndex],
          prompts: [...topics[ownIndex].prompts, ...fresh],
        };
      } else {
        topics.push({ topic: "Your questions", prompts: fresh });
      }
      return { ...prev, topics };
    });
  }

  async function finish() {
    if (!state.profile || !state.topics) return;
    setSaving(true);
    setSaveError(null);
    try {
      const prompts = state.topics.flatMap((topic) =>
        topic.prompts
          .filter((p) => p.selected)
          .map((p) => ({ topic: topic.topic, text: p.text }))
      );

      const res = await apiFetch("/api/onboarding/complete", {
        method: "POST",
        body: JSON.stringify({
          workspaceName: state.brandName,
          brandName: state.brandName,
          websiteUrl: state.websiteUrl,
          primaryIndustry: state.profile.industry,
          goal: state.goal ?? undefined,
          description: state.profile.description,
          brandAliases: state.profile.aliases,
          includeSubdomains: state.profile.includeSubdomains,
          domainVariations: state.profile.domainVariations,
          socials: [],
          competitors: state.competitors.map((c) => ({
            companyName: c.name,
            websiteUrl: c.domain.startsWith("http")
              ? c.domain
              : `https://${c.domain}`,
          })),
          prompts,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          redirectToAuth();
          return;
        }
        throw new Error(data.error ?? "Failed to complete onboarding");
      }

      const workspaceSlug = String(data.workspaceSlug ?? "").trim();
      if (!workspaceSlug) throw new Error("Workspace was not created");

      // Kick off the first scan; the dashboard polls for its results.
      void apiFetch("/api/scans/run-now", {
        method: "POST",
        body: JSON.stringify({ workspaceSlug }),
      }).catch(() => {});

      clearWizardState();

      // Brief success summary, then hand off to the dashboard.
      setSuccessSummary({
        competitors: state.competitors.length,
        prompts: prompts.length,
        aliases: state.profile.aliases.length,
      });
      window.setTimeout(() => {
        router.push(
          `/app?workspace=${encodeURIComponent(workspaceSlug)}&kickoff=1`
        );
        router.refresh();
      }, 3200);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Failed to complete onboarding"
      );
      setSaving(false);
    }
  }

  if (checking) {
    return (
      <main className={styles.page}>
        <section className={styles.card}>
          <p>Loading…</p>
        </section>
      </main>
    );
  }

  if (successSummary) {
    return (
      <main className={styles.page}>
        <section className={styles.card}>
          <div className={styles.successBox}>
            <div className={styles.successCheck} aria-hidden>
              ✓
            </div>
            <h1>You&apos;re all set</h1>
            <div className={styles.successStats}>
              <div>
                <strong>{successSummary.competitors}</strong>
                <span>competitors found</span>
              </div>
              <div>
                <strong>{successSummary.prompts}</strong>
                <span>prompts generated</span>
              </div>
              <div>
                <strong>{successSummary.aliases}</strong>
                <span>brand aliases identified</span>
              </div>
            </div>
            <p className={styles.successNote}>
              Your first AI visibility scan has started — taking you to your
              dashboard…
            </p>
          </div>
        </section>
      </main>
    );
  }

  const selectedCount = selectedPromptCount(state.topics);
  const canContinueStep1 = Boolean(state.profile) && !analyzing;
  const canContinueStep2 = state.competitors.length > 0 || state.competitorsLoaded;
  const canFinish = selectedCount > 0 && !saving && !promptsLoading;

  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <header className={styles.header}>
          <h1>Set up your brand tracking</h1>
          <p>Step {state.step} of 3 — about 2 minutes</p>
        </header>

        <div className={styles.progress} aria-hidden>
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className={`${styles.dot} ${item === state.step ? styles.active : ""} ${
                item < state.step ? styles.done : ""
              }`}
            />
          ))}
        </div>

        {state.step === 1 ? (
          <BrandStep
            brandName={state.brandName}
            websiteUrl={state.websiteUrl}
            goal={state.goal}
            onChangeGoal={(goal) => update({ goal })}
            profile={state.profile}
            analyzing={analyzing}
            analyzeError={analyzeError}
            onChangeBrandName={(brandName) =>
              update({ brandName, profile: null })
            }
            onChangeWebsiteUrl={(websiteUrl) =>
              update({ websiteUrl, profile: null })
            }
            onAnalyze={() => void analyze()}
            onUpdateProfile={(profile) => update({ profile })}
          />
        ) : null}

        {state.step === 2 ? (
          <CompetitorsStep
            competitors={state.competitors}
            loading={competitorsLoading}
            loadError={competitorsError}
            onRetry={() => {
              if (state.profile) {
                void fetchCompetitors(
                  state.profile,
                  state.brandName,
                  state.websiteUrl
                );
              }
            }}
            onDismiss={(name) =>
              setState((prev) => ({
                ...prev,
                competitors: prev.competitors.filter((c) => c.name !== name),
                dismissedCompetitors: [...prev.dismissedCompetitors, name],
              }))
            }
            onAddManual={(name, domain) =>
              setState((prev) => ({
                ...prev,
                competitors: [
                  ...prev.competitors.filter(
                    (c) => c.name.toLowerCase() !== name.toLowerCase()
                  ),
                  { name, domain, source: "manual" },
                ],
              }))
            }
          />
        ) : null}

        {state.step === 3 ? (
          <PromptsStep
            topics={state.topics}
            loading={promptsLoading}
            loadError={promptsError}
            onRetry={() => void fetchPrompts()}
            onToggle={togglePrompt}
            onAddManual={addManualPrompts}
          />
        ) : null}

        {saveError ? <p className={styles.error}>{saveError}</p> : null}

        <footer className={styles.footer}>
          <button
            type="button"
            className={styles.secondary}
            onClick={() =>
              update({ step: Math.max(1, state.step - 1) as WizardState["step"] })
            }
            disabled={state.step === 1 || saving}
          >
            Back
          </button>
          {state.step < 3 ? (
            <button
              type="button"
              className={styles.primary}
              onClick={() =>
                update({ step: (state.step + 1) as WizardState["step"] })
              }
              disabled={state.step === 1 ? !canContinueStep1 : !canContinueStep2}
            >
              Continue
            </button>
          ) : (
            <button
              type="button"
              className={styles.primary}
              onClick={() => void finish()}
              disabled={!canFinish}
            >
              {saving ? "Starting your scan…" : "Start My AI Visibility Scan"}
            </button>
          )}
        </footer>
      </section>
    </main>
  );
}
