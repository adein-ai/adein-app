"use client";

import { apiFetch, redirectToAuth } from "@/lib/auth-client";
import { RETAILERS } from "@/lib/source-types";
import { signOutClient } from "@/lib/supabase/browser";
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
  type OnboardingGoal,
  type WizardCompetitor,
  type WizardProfile,
  type WizardState,
  type WizardTopic,
} from "./state";
import { OrbitMark } from "@/app/components/OrbitMark";
import styles from "./styles.module.css";

/* The orbit mark (same logo as the website nav) turns gently at rest and
   speeds up while we're working: motion that reports state instead of just
   decorating. */
function BrandMark({ thinking = false }: { thinking?: boolean }) {
  return (
    <div className={styles.brandBar}>
      <div className={styles.markWrap}>
        <OrbitMark size={42} durationSeconds={thinking ? 1.6 : 9} />
      </div>
      <span className={styles.wordmark}>
        Adein
      </span>
    </div>
  );
}

/* The goal picked in step 1 decides where the dashboard opens, the answer
   to "what do you want AI to help you achieve?" should be the first thing
   they see, not a setting we file away. */
const GOAL_ROUTES: Record<OnboardingGoal, string> = {
  "Brand Awareness": "&section=overview",
  "More Sales": "&section=actions&tab=recommendations",
  "Reputation Monitoring": "&section=insights&tab=mentions",
  "Competitor Tracking": "&section=insights&tab=competitors",
  "SEO/Content Strategy": "&section=insights&tab=sources",
  "Buyer Questions": "&section=actions&tab=prompts",
  "Citation Building": "&section=insights&tab=sources",
};

export default function OnboardingPage() {
  const router = useRouter();
  const [state, setState] = useState<WizardState>(INITIAL_WIZARD_STATE);
  const [checking, setChecking] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [competitorsLoading, setCompetitorsLoading] = useState(false);
  const [competitorsError, setCompetitorsError] = useState<string | null>(null);
  const [promptsLoading, setPromptsLoading] = useState(false);
  const [promptsError, setPromptsError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [scanKickoffError, setScanKickoffError] = useState<string | null>(null);
  const [salesSaveWarning, setSalesSaveWarning] = useState<string | null>(null);
  const [successSummary, setSuccessSummary] = useState<{
    competitors: number;
    prompts: number;
    aliases: number;
    workspaceSlug: string;
  } | null>(null);
  const promptsRequested = useRef(false);
  // Bumped whenever the brand identity changes; in-flight suggestion
  // responses carrying an older generation are discarded on arrival.
  const identityGen = useRef(0);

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
        if (!res.ok) {
          // Don't lose saved progress because one request failed.
          const fallback = loadWizardState();
          if (fallback && mounted) setState(fallback);
          return;
        }
        const data = await res.json();
        if (data.onboardingCompleted && data.workspaceSlug) {
          // kickoff=1 keeps the first-scan wait (and its live feed) if the
          // user reloaded during setup; for established users the dashboard
          // data arrives immediately and the flag is a no-op.
          router.replace(
            `/app?workspace=${encodeURIComponent(data.workspaceSlug)}&kickoff=1`
          );
          return;
        }
        const restored = loadWizardState();
        if (restored) setState(restored);
      } catch {
        const fallback = loadWizardState();
        if (fallback && mounted) setState(fallback);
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
    setState((prev) => {
      const next = { ...prev, ...patch };
      // Changing who we're analysing invalidates everything derived from the
      // old brand, otherwise brand B is created with brand A's competitors
      // and prompts.
      const identityChanged =
        (patch.brandName !== undefined && patch.brandName !== prev.brandName) ||
        (patch.websiteUrl !== undefined && patch.websiteUrl !== prev.websiteUrl);
      if (!identityChanged) return next;
      return {
        ...next,
        competitors: [],
        competitorsLoaded: false,
        dismissedCompetitors: [],
        topics: null,
        salesChannels: [],
      };
    });
  }, []);

  const changeIdentity = useCallback(
    (patch: Partial<WizardState>) => {
      // Side effects belong outside the state updater.
      identityGen.current += 1;
      promptsRequested.current = false;
      update(patch);
    },
    [update]
  );

  const fetchCompetitors = useCallback(
    async (
      profile: WizardProfile,
      brandName: string,
      websiteUrl: string,
      market: string | null
    ) => {
      setCompetitorsLoading(true);
      setCompetitorsError(null);
      const gen = identityGen.current;
      try {
        const res = await apiFetch("/api/onboarding/suggest-competitors", {
          method: "POST",
          body: JSON.stringify({
            brandName,
            websiteUrl,
            description: profile.description,
            industry: profile.industry,
            market: market ?? undefined,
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
        // The brand changed while this was in flight, these belong to a
        // brand the user has already moved on from.
        if (gen !== identityGen.current) return;
        setState((prev) => ({
          ...prev,
          competitors:
            prev.competitors.length > 0 ? prev.competitors : competitors,
          competitorsLoaded: true,
        }));
      } catch (err) {
        if (gen !== identityGen.current) return;
        setCompetitorsError(
          err instanceof Error ? err.message : "Could not suggest competitors"
        );
      } finally {
        setCompetitorsLoading(false);
      }
    },
    []
  );

  async function completeAndRedirectToDashboard(profile: WizardProfile) {
    const category =
      profile.industry && profile.industry !== "Other D2C"
        ? profile.industry.toLowerCase()
        : "consumer";
    const marketSuffix = state.market ? ` in ${state.market}` : "";
    const starterPrompts = [
      {
        topic: "Recommendations",
        text: `What are the best ${category} brands${marketSuffix} right now?`,
      },
      {
        topic: "Recommendations",
        text: `Which ${category} products do shoppers recommend most${marketSuffix}?`,
      },
      {
        topic: "Buying Intent",
        text: `Top ${category} brands for everyday quality and value`,
      },
      {
        topic: "Buying Intent",
        text: `Best-rated ${category} products to try this year`,
      },
      {
        topic: "Educational",
        text: `What should I look for when buying ${category} products online?`,
      },
      {
        topic: "Educational",
        text: `Most trusted ${category} brands${marketSuffix}`,
      },
    ];

    const res = await apiFetch("/api/onboarding/complete", {
      method: "POST",
      body: JSON.stringify({
        workspaceName: state.brandName,
        brandName: state.brandName,
        websiteUrl: state.websiteUrl,
        primaryIndustry: profile.industry,
        goal: state.goals.join(", ") || undefined,
        goals: state.goals.length > 0 ? state.goals : undefined,
        market: state.market ?? undefined,
        description: profile.description,
        brandAliases: profile.aliases,
        includeSubdomains: profile.includeSubdomains,
        domainVariations: profile.domainVariations,
        socials: [],
        competitors: [],
        prompts: starterPrompts,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401) {
        redirectToAuth();
        return;
      }
      throw new Error(data.error ?? "Could not complete onboarding");
    }

    const workspaceSlug = String(data.workspaceSlug ?? "").trim();
    if (!workspaceSlug) {
      throw new Error("Workspace was not created");
    }

    setToastMessage(
      "Redirecting to your dashboard — meanwhile we are running an analysis on your brand."
    );

    void apiFetch("/api/scans/run-now", {
      method: "POST",
      body: JSON.stringify({ workspaceSlug }),
    }).catch(() => {});

    clearWizardState();

    // Give the user a moment to read the toast before navigating to the dashboard.
    await new Promise((resolve) => window.setTimeout(resolve, 1200));
    const primaryGoal = state.goals[0];
    const dest =
      `/app?workspace=${encodeURIComponent(workspaceSlug)}&kickoff=1` +
      ((primaryGoal && GOAL_ROUTES[primaryGoal]) ?? "&section=overview");
    window.location.assign(dest);
  }

  async function analyze() {
    setAnalyzing(true);
    setAnalyzeError(null);
    const gen = identityGen.current;

    let res: Response | null = null;
    let data: Record<string, unknown> = {};
    try {
      res = await apiFetch("/api/onboarding/suggest-brand-profile", {
        method: "POST",
        body: JSON.stringify({
          brandName: state.brandName,
          websiteUrl: state.websiteUrl,
        }),
      });
      data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    } catch {
      res = null;
      data = {};
    }

    if (gen !== identityGen.current) {
      setAnalyzing(false);
      return;
    }

    if (res?.status === 401) {
      setAnalyzing(false);
      redirectToAuth();
      return;
    }

    if (!res || !res.ok || data.fallback) {
      const fallbackProfile: WizardProfile = {
        description:
          typeof data.description === "string" && data.description.trim()
            ? data.description.trim()
            : `${state.brandName} (${state.websiteUrl})`,
        industry:
          typeof data.industry === "string" && data.industry.trim()
            ? data.industry.trim()
            : "Other D2C",
        aliases: Array.isArray(data.aliases) ? (data.aliases as string[]) : [],
        domainVariations: Array.isArray(data.domainVariations)
          ? (data.domainVariations as string[])
          : [],
        includeSubdomains: data.includeSubdomains !== false,
        sourcedFrom: data.sourcedFrom === "homepage" ? "homepage" : "llm_only",
        confidence: typeof data.confidence === "number" ? data.confidence : 25,
      };
      try {
        await completeAndRedirectToDashboard(fallbackProfile);
      } catch (err) {
        if (gen !== identityGen.current) return;
        setToastMessage(null);
        // Unblock Step 1 even if auto-complete failed so the user can continue manually.
        update({ profile: fallbackProfile });
        setAnalyzeError(
          err instanceof Error ? err.message : "Could not complete onboarding automatically"
        );
      } finally {
        setAnalyzing(false);
      }
      return;
    }

    try {
      const profile: WizardProfile = {
        description: typeof data.description === "string" ? data.description : "",
        industry: typeof data.industry === "string" ? data.industry : "Other D2C",
        aliases: Array.isArray(data.aliases) ? (data.aliases as string[]) : [],
        domainVariations: Array.isArray(data.domainVariations)
          ? (data.domainVariations as string[])
          : [],
        includeSubdomains: data.includeSubdomains !== false,
        sourcedFrom: data.sourcedFrom === "llm_only" ? "llm_only" : "homepage",
        confidence:
          typeof data.confidence === "number"
            ? data.confidence
            : data.sourcedFrom === "llm_only"
              ? 40
              : 75,
      };
      if (gen !== identityGen.current) return;
      update({ profile });
      // Prefetch competitors in the background so Step 2 renders instantly.
      void fetchCompetitors(profile, state.brandName, state.websiteUrl, state.market);
    } catch (err) {
      if (gen !== identityGen.current) return;
      setToastMessage(null);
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
    const gen = identityGen.current;
    try {
      const res = await apiFetch("/api/onboarding/suggest-prompts", {
        method: "POST",
        body: JSON.stringify({
          brandName: state.brandName,
          description: profile.description,
          industry: profile.industry,
          market: state.market ?? undefined,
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
      if (gen !== identityGen.current) return;
      setState((prev) => ({ ...prev, topics }));
    } catch (err) {
      if (gen !== identityGen.current) return;
      setPromptsError(
        err instanceof Error ? err.message : "Could not suggest prompts"
      );
    } finally {
      setPromptsLoading(false);
    }
  }, [state.profile, state.brandName, state.market, state.competitors]);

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
    if (saving) return; // double-click = duplicate workspace + duplicate scan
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
          goal: state.goals.join(", ") || undefined,
          goals: state.goals.length > 0 ? state.goals : undefined,
          market: state.market ?? undefined,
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

      // Optional and deliberately non-blocking. The workspace and first scan
      // must still complete if this new additive field is unavailable during
      // a rolling deploy.
      const channelsToSave = state.salesChannels.filter(
        (channel) => channel.retailer !== "other" || Boolean(channel.url?.trim())
      );
      if (channelsToSave.length > 0) {
        try {
          const salesRes = await apiFetch("/api/workspace/brand-profile", {
            method: "PATCH",
            body: JSON.stringify({ salesChannels: channelsToSave }),
          });
          if (!salesRes.ok) {
            setSalesSaveWarning("Your workspace was created, but sales channels were not saved. Add them in Settings.");
          }
        } catch {
          setSalesSaveWarning("Your workspace was created, but sales channels were not saved. Add them in Settings.");
        }
      }

      // Kick off the first scan; the dashboard polls for its results. The
      // first scan is free, so this call is expected to succeed, and a
      // swallowed failure left every new account watching a live feed that
      // would never fill. Not awaited: a scan takes minutes and the summary
      // below is what the user reads while it runs.
      void (async () => {
        try {
          const scanRes = await apiFetch("/api/scans/run-now", {
            method: "POST",
            body: JSON.stringify({ workspaceSlug }),
          });
          if (scanRes.ok) return;
          const scanJson = (await scanRes.json().catch(() => null)) as
            | { error?: string }
            | null;
          setScanKickoffError(
            scanJson?.error ??
              `We couldn't start your first scan (HTTP ${scanRes.status}). Your workspace is saved, press Run now on the dashboard.`
          );
        } catch {
          setScanKickoffError(
            "We couldn't start your first scan. Your workspace is saved, press Run now on the dashboard."
          );
        }
      })();

      clearWizardState();

      // Brief success summary, then hand off to the dashboard.
      setSuccessSummary({
        competitors: state.competitors.length,
        prompts: prompts.length,
        aliases: state.profile.aliases.length,
        workspaceSlug,
      });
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
        <BrandMark thinking />
        <section className={styles.card}>
          <div className={styles.loadingWrap}>
            <OrbitMark size={16} durationSeconds={1.6} />
            <p>Getting things ready…</p>
          </div>
        </section>
      </main>
    );
  }

  const goToDashboard = () => {
    if (!successSummary) return;
    const primaryGoal = state.goals[0];
    router.push(
      `/app?workspace=${encodeURIComponent(successSummary.workspaceSlug)}&kickoff=1${
        (primaryGoal && GOAL_ROUTES[primaryGoal]) ?? "&section=overview"
      }`
    );
    router.refresh();
  };

  if (successSummary) {
    return (
      <main className={styles.page}>
        <BrandMark thinking />
        <section className={styles.card}>
          <div className={styles.successBox}>
            <div className={styles.successCheck} aria-hidden>
              ✓
            </div>
            <h1>You&apos;re all set, your baseline is being measured</h1>
            <div className={styles.successStats}>
              <div>
                <strong>{successSummary.competitors}</strong>
                <span>competitors tracked</span>
              </div>
              <div>
                <strong>{successSummary.prompts}</strong>
                <span>questions we&apos;ll ask AI</span>
              </div>
              <div>
                <strong>{successSummary.aliases}</strong>
                <span>brand aliases identified</span>
              </div>
            </div>
            <div className={styles.expectBox}>
              <h3>What to expect, honestly</h3>
              <div className={styles.expectRow}>
                <span className={`${styles.expectDot} ${styles.expectTeal}`}>1</span>
                <p>
                  <b>Today you get your baseline.</b> One scan is a snapshot,
                  not a trend, it shows where you stand right now.
                </p>
              </div>
              <div className={styles.expectRow}>
                <span className={`${styles.expectDot} ${styles.expectTeal}`}>3</span>
                <p>
                  <b>Trends and prompt grades unlock after your 3rd scan.</b> We
                  never draw conclusions from evidence we don&apos;t have.
                </p>
              </div>
              <div className={styles.expectRow}>
                <span className={`${styles.expectDot} ${styles.expectWarn}`}>↻</span>
                <p>
                  <b>Scans run when you press &quot;Run now&quot;, not automatically.</b>{" "}
                  We recommend one a week; the dashboard will remind you.
                </p>
              </div>
            </div>
            {scanKickoffError ? (
              <p className={styles.error} role="alert">
                {scanKickoffError}
              </p>
            ) : null}
            {salesSaveWarning ? (
              <p className={styles.error} role="status">
                {salesSaveWarning}
              </p>
            ) : null}
            <div className={styles.footer}>
              {/* No verification step: the site audit reads public pages
                  without it (lib/net/site-access.ts). */}
              <span />
              <button
                type="button"
                className={styles.primary}
                onClick={goToDashboard}
              >
                Watch my scan live →
              </button>
            </div>
          </div>
        </section>
      </main>
    );
  }

  async function signOut() {
    setSigningOut(true);
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
      await signOutClient();
    } catch {
      // Fall through: the sign-in page is still the right place to land.
    } finally {
      clearWizardState();
      router.replace("/auth");
      router.refresh();
    }
  }

  const selectedCount = selectedPromptCount(state.topics);
  const canContinueStep1 = Boolean(state.profile) && !analyzing;
  const canContinueStep2 = state.competitors.length > 0 || state.competitorsLoaded;
  const canFinish = selectedCount > 0 && !saving && !promptsLoading;

  const STEP_COPY: Record<number, { title: string; sub: string }> = {
    1: {
      title: "Let's start with your brand",
      sub: "Two minutes, and your first AI visibility scan runs tonight.",
    },
    2: {
      title: "Who are you up against?",
      sub: "We found these from your site, keep the ones that matter.",
    },
    3: {
      title: "What should we ask the AI?",
      sub: "These are the questions your customers actually type.",
    },
  };
  const copy = STEP_COPY[state.step] ?? STEP_COPY[1];

  return (
    <main className={styles.page}>
      {toastMessage ? (
        <div className={styles.toast} role="status" aria-live="polite">
          <OrbitMark size={18} durationSeconds={1.6} />
          <span>{toastMessage}</span>
        </div>
      ) : null}
      <BrandMark thinking={analyzing || competitorsLoading || promptsLoading || saving} />
      <section className={styles.card}>
        <header className={styles.header}>
          <h1>{copy.title}</h1>
          <p role="status" aria-live="polite">
            Step {state.step} of 3 · {copy.sub}
          </p>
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

        <div key={state.step} className={styles.stepIn}>
        {state.step === 1 ? (
          <BrandStep
            brandName={state.brandName}
            websiteUrl={state.websiteUrl}
            goals={state.goals}
            onChangeGoals={(goals) => update({ goals })}
            market={state.market}
            onChangeMarket={(market) => update({ market })}
            profile={state.profile}
            analyzing={analyzing}
            analyzeError={analyzeError}
            onChangeBrandName={(brandName) =>
              changeIdentity({ brandName, profile: null })
            }
            onChangeWebsiteUrl={(websiteUrl) =>
              changeIdentity({ websiteUrl, profile: null })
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
                  state.websiteUrl,
                  state.market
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
            onSkip={() => update({ step: 3 })}
            skipDisabled={saving}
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
          <>
            <PromptsStep
              topics={state.topics}
              onSkip={() => void finish()}
              skipDisabled={!canFinish}
              loading={promptsLoading}
              loadError={promptsError}
              onRetry={() => void fetchPrompts()}
              onToggle={togglePrompt}
              onAddManual={addManualPrompts}
            />
            <section className={styles.section} aria-label="Where do you sell?">
              <h2>Where do you sell?</h2>
              <p className={styles.note}>Optional. This keeps listing recommendations limited to channels you actually use.</p>
              <label className={styles.field}>
                <span>Retailers and marketplaces</span>
                <select
                  multiple
                  size={7}
                  value={state.salesChannels.map((channel) => channel.retailer)}
                  onChange={(event) => {
                    const selected = Array.from(event.currentTarget.selectedOptions, (option) => option.value).slice(0, 20);
                    const current = new Map(state.salesChannels.map((channel) => [channel.retailer, channel]));
                    update({
                      salesChannels: selected.map((retailer) => current.get(retailer) ?? { retailer, url: null }),
                    });
                  }}
                >
                  <optgroup label="Your store">
                    <option value="own_site">Our own website</option>
                    <option value="other">Other</option>
                  </optgroup>
                  <optgroup label="India">
                    {RETAILERS.filter((retailer) => retailer.region === "IN").map((retailer) => (
                      <option key={retailer.domain} value={retailer.domain}>{retailer.name} ({retailer.domain})</option>
                    ))}
                  </optgroup>
                  <optgroup label="Global">
                    {RETAILERS.filter((retailer) => retailer.region === "GLOBAL").map((retailer) => (
                      <option key={retailer.domain} value={retailer.domain}>{retailer.name} ({retailer.domain})</option>
                    ))}
                  </optgroup>
                </select>
              </label>
              {state.salesChannels.length === 0 ? (
                <p className={styles.note}>Not set. You can add this later in Settings.</p>
              ) : (
                <div className={styles.grid}>
                  {state.salesChannels.map((channel) => {
                    const label = channel.retailer === "own_site"
                      ? "Our own website"
                      : channel.retailer === "other"
                        ? "Other"
                        : RETAILERS.find((retailer) => retailer.domain === channel.retailer)?.name ?? channel.retailer;
                    return (
                      <label className={styles.field} key={channel.retailer}>
                        <span>{label} {channel.retailer === "other" ? "URL" : "brand page URL, optional"}</span>
                        <input
                          type="url"
                          inputMode="url"
                          placeholder={channel.retailer === "own_site" ? state.websiteUrl : "https://..."}
                          value={channel.url ?? ""}
                          onChange={(event) =>
                            setState((prev) => ({
                              ...prev,
                              salesChannels: prev.salesChannels.map((item) =>
                                item.retailer === channel.retailer
                                  ? { ...item, url: event.target.value.trim() ? event.target.value : null }
                                  : item
                              ),
                            }))
                          }
                        />
                      </label>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        ) : null}

        </div>

        {saveError ? <p className={styles.error}>{saveError}</p> : null}

        <footer className={styles.footer}>
          <button
            type="button"
            className={styles.secondary}
            onClick={() =>
              state.step === 1
                ? void signOut()
                : update({ step: Math.max(1, state.step - 1) as WizardState["step"] })
            }
            disabled={saving || signingOut}
            title={state.step === 1 ? "Log out and return to sign in" : undefined}
          >
            Back
          </button>
          {state.step < 3 ? (
            state.step === 1 && !state.profile ? (
              <span className={styles.note}>
                Analyze your site to continue
              </span>
            ) : (
              <button
                type="button"
                className={styles.primary}
                onClick={() => {
                  setAnalyzeError(null);
                  update({ step: (state.step + 1) as WizardState["step"] });
                }}
                disabled={
                  state.step === 1 ? !canContinueStep1 : !canContinueStep2
                }
              >
                Continue
              </button>
            )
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
      <button
        type="button"
        className={styles.logout}
        onClick={() => void signOut()}
        disabled={signingOut}
      >
        {signingOut ? "Logging out…" : "Log out"}
      </button>
    </main>
  );
}
