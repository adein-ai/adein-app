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
        Cler<em>AEO</em>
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
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [competitorsLoading, setCompetitorsLoading] = useState(false);
  const [competitorsError, setCompetitorsError] = useState<string | null>(null);
  const [promptsLoading, setPromptsLoading] = useState(false);
  const [promptsError, setPromptsError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [scanKickoffError, setScanKickoffError] = useState<string | null>(null);
  const [successSummary, setSuccessSummary] = useState<{
    competitors: number;
    prompts: number;
    aliases: number;
    workspaceSlug: string;
  } | null>(null);
  const [postPhase, setPostPhase] = useState<"summary" | "verify">("summary");
  const [verification, setVerification] = useState<{
    domain: string;
    dnsRecord: string;
    metaTag: string;
    verified: boolean;
  } | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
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

  async function analyze() {
    setAnalyzing(true);
    setAnalyzeError(null);
    const gen = identityGen.current;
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
      if (gen !== identityGen.current) return;
      update({ profile });
      // Prefetch competitors in the background so Step 2 renders instantly.
      void fetchCompetitors(profile, state.brandName, state.websiteUrl, state.market);
    } catch (err) {
      if (gen !== identityGen.current) return;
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
          goal: state.goal ?? undefined,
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
      // Fetch verification instructions in the background, the workspace
      // exists now, so the optional step 4 can show real records.
      void (async () => {
        try {
          const vres = await apiFetch("/api/workspace/domain-verification");
          const vjson = await vres.json();
          if (vres.ok) {
            setVerification({
              domain: String(vjson.domain ?? ""),
              dnsRecord: String(vjson.dnsRecord ?? ""),
              metaTag: String(vjson.metaTag ?? ""),
              verified: Boolean(vjson.verified),
            });
          }
        } catch {
          // optional step degrades to the skip path
        }
      })();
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
    router.push(
      `/app?workspace=${encodeURIComponent(successSummary.workspaceSlug)}&kickoff=1${
        (state.goal && GOAL_ROUTES[state.goal]) ?? "&section=overview"
      }`
    );
    router.refresh();
  };

  async function verifyNow() {
    setVerifying(true);
    setVerifyMsg(null);
    try {
      const res = await apiFetch("/api/workspace/domain-verification", {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok || !json.verified) {
        throw new Error(
          json.error ?? "Couldn't find the record yet, DNS can take a few minutes."
        );
      }
      setVerifyMsg("Verified, your site audit is unlocked!");
      window.setTimeout(goToDashboard, 1600);
    } catch (err) {
      setVerifyMsg(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setVerifying(false);
    }
  }

  if (successSummary && postPhase === "verify") {
    return (
      <main className={styles.page}>
        <BrandMark thinking={verifying} />
        <section className={styles.card}>
          <header className={styles.header}>
            <h1>
              One more minute unlocks your site audit{" "}
              <span className={styles.optionalTag}>Optional</span>
            </h1>
            {/* The audit is unlocked here, not run here: it starts from
                Workspace → Brand once the domain is verified. */}
            <p>
              Step 4 of 4 · Prove {verification?.domain || "your domain"} is
              yours and your site audit unlocks, AI readiness score, blocked
              crawlers, broken cited pages, run it from Workspace → Brand.
            </p>
          </header>
          <div className={styles.verifyWhy}>
            <span aria-hidden>🔒</span>
            <p>
              <b>Why we ask:</b> we only crawl a site whose owner proved
              it&apos;s theirs. Add either record, press Verify, or skip and do
              it any time from Workspace → Brand.
            </p>
          </div>
          {verification ? (
            <>
              <div className={styles.verifyRecord}>
                <span>Option 1 · DNS TXT record on {verification.domain}</span>
                <code>{verification.dnsRecord}</code>
              </div>
              <div className={styles.verifyRecord}>
                <span>Option 2 · meta tag in your homepage &lt;head&gt;</span>
                <code>{verification.metaTag}</code>
              </div>
            </>
          ) : (
            <p className={styles.note}>Loading your verification records…</p>
          )}
          {verifyMsg ? (
            <p className={styles.note} role="status">
              {verifyMsg}
            </p>
          ) : null}
          {scanKickoffError ? (
            <p className={styles.error} role="alert">
              {scanKickoffError}
            </p>
          ) : null}
          <div className={styles.footer}>
            <button
              type="button"
              className={styles.secondary}
              onClick={goToDashboard}
              disabled={verifying}
            >
              Skip for now, I&apos;ll do it later
            </button>
            <button
              type="button"
              className={styles.primary}
              onClick={() => void verifyNow()}
              disabled={verifying || !verification}
            >
              {verifying ? "Checking…" : "Verify domain"}
            </button>
          </div>
        </section>
      </main>
    );
  }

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
            <div className={styles.footer}>
              {!verification?.verified ? (
                <button
                  type="button"
                  className={styles.secondary}
                  onClick={() => setPostPhase("verify")}
                >
                  Unlock site audit first (1 min)
                </button>
              ) : (
                <span />
              )}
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
            goal={state.goal}
            onChangeGoal={(goal) => update({ goal })}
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
        ) : null}

        </div>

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
            state.step === 1 && !state.profile ? (
              <span className={styles.note}>
                Analyze your site to continue
              </span>
            ) : (
              <button
                type="button"
                className={styles.primary}
                onClick={() =>
                  update({ step: (state.step + 1) as WizardState["step"] })
                }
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
    </main>
  );
}
