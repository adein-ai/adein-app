"use client";

import { LaunchScreen, type LaunchScreenState } from "@/app/components/launch/LaunchScreen";
import { PromptAnalysisCard } from "@/app/components/dashboard/PromptAnalysisCard";
import { YourPromptsPanel } from "@/app/components/dashboard/YourPromptsPanel";
import { CitationsCard } from "@/app/components/dashboard/CitationsCard";
import { CompetitorsPanel } from "@/app/components/dashboard/CompetitorsPanel";
import { SourcesPanel } from "@/app/components/dashboard/SourcesPanel";
import { SiteHealthPanel } from "@/app/components/dashboard/SiteHealthPanel";
import { IssuesPanel } from "@/app/components/dashboard/IssuesPanel";
import { OpportunitiesPanel } from "@/app/components/dashboard/OpportunitiesPanel";
import { TasksPanel } from "@/app/components/dashboard/TasksPanel";
import { PromptResearchPanel } from "@/app/components/dashboard/PromptResearchPanel";
import { InsightsPanel } from "@/app/components/dashboard/InsightsPanel";
import { BillingPanel } from "@/app/components/dashboard/BillingPanel";
import { PaywallGate } from "@/app/components/dashboard/PaywallGate";
import { CompetitorRadarCard } from "@/app/components/dashboard/CompetitorRadarCard";
import { IndustryRankingCard } from "@/app/components/dashboard/IndustryRankingCard";
import { LLMMatrixCard } from "@/app/components/dashboard/LLMMatrixCard";
import { Sidebar } from "@/app/components/dashboard/Sidebar";
import { Topbar } from "@/app/components/dashboard/Topbar";
import { TopicVisibilityCard } from "@/app/components/dashboard/TopicVisibilityCard";
import { VisibilityScoreCard } from "@/app/components/dashboard/VisibilityScoreCard";
import {
  buildTopicFilterOptions,
  buildTopicsFromPromptRows,
  DATE_RANGE_OPTIONS,
  dateRangeToWindowDays,
  isPlatformConnected,
  PLATFORM_OPTIONS,
  platformFilterKey,
  type DateRange,
  type PlatformFilter,
  type TopicFilter,
} from "@/lib/dashboard-ui";
import type { DashboardPayload } from "@/lib/types";
import {
  greetingName,
  isDashboardNavId,
  launchSectionToNavId,
} from "@/lib/launchpad";
import { apiFetch, getApiBase, redirectToAuth, visibilityApiFetch } from "@/lib/auth-client";
import { signOutClient } from "@/lib/supabase/browser";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

type AppScreen = "launch" | "leaving" | "dash";

interface WorkspaceAccessSummary {
  active: boolean;
  accessState: string;
  source: string;
  trialEndsAt: string | null;
  graceEndsAt: string | null;
  enforcementAvailable: boolean;
}

const STUB_PAGES: Record<string, { title: string; description: string }> = {
  overview: {
    title: "Overview",
    description: "High-level workspace summary — coming in a future sprint.",
  },
  agent: {
    title: "Agent",
    description: "AI agent tasks and automation — coming soon.",
  },
  mentions: {
    title: "Mentions",
    description: "Brand mention explorer across AI answers — coming soon.",
  },
  traffic: {
    title: "Traffic",
    description: "AI-attributed traffic insights — coming soon.",
  },
  articles: {
    title: "Articles",
    description: "Recommended articles and briefs — coming soon.",
  },
};

export default function DashboardPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialSection = searchParams.get("section");
  const [appScreen, setAppScreen] = useState<AppScreen>(
    isDashboardNavId(initialSection) ? "dash" : "launch"
  );
  const [activeNav, setActiveNav] = useState(
    isDashboardNavId(initialSection) ? initialSection : "visibility"
  );
  const [dateRange, setDateRange] = useState<DateRange>("7d");
  const [platform, setPlatform] = useState<PlatformFilter>("all");
  const [topic, setTopic] = useState<TopicFilter>("all");
  const [scanning, setScanning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [workspaceSlug, setWorkspaceSlug] = useState<string>("");
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [userLabel, setUserLabel] = useState("ME");
  const [workspaceLabel, setWorkspaceLabel] = useState("Workspace");

  const updateSectionInUrl = useCallback(
    (section: string | null) => {
      const params = new URLSearchParams(searchParams.toString());
      if (section) {
        params.set("section", section);
      } else {
        params.delete("section");
      }
      const query = params.toString();
      router.replace(query ? `/app?${query}` : "/app", { scroll: false });
    },
    [router, searchParams]
  );

  const openSectionFromLaunch = useCallback(
    (sectionLabel: string) => {
      const navId = launchSectionToNavId(sectionLabel);
      setActiveNav(navId);
      setAppScreen("leaving");
      window.setTimeout(() => {
        setAppScreen("dash");
        updateSectionInUrl(navId);
      }, 480);
    },
    [updateSectionInUrl]
  );

  const backToOrbit = useCallback(() => {
    setAppScreen("launch");
    updateSectionInUrl(null);
  }, [updateSectionInUrl]);

  const handleNavChange = useCallback(
    (navId: string) => {
      setActiveNav(navId);
      if (appScreen !== "dash") {
        setAppScreen("dash");
      }
      updateSectionInUrl(navId);
    },
    [appScreen, updateSectionInUrl]
  );

  useEffect(() => {
    const section = searchParams.get("section");
    if (isDashboardNavId(section)) {
      setActiveNav(section);
      setAppScreen("dash");
      return;
    }
    setAppScreen("launch");
  }, [searchParams]);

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
          setError("Failed to resolve workspace");
          setLoading(false);
          return;
        }

        const me = await res.json();
        if (!me.onboardingCompleted || !me.workspaceSlug) {
          router.replace("/onboarding");
          return;
        }

        const fromQuery =
          typeof window !== "undefined"
            ? new URLSearchParams(window.location.search).get("workspace")?.trim() ??
              ""
            : "";
        const slug = fromQuery || String(me.workspaceSlug);

        if (fromQuery && fromQuery !== me.workspaceSlug) {
          router.replace(`/app?workspace=${encodeURIComponent(me.workspaceSlug)}`);
          return;
        }

        setWorkspaceSlug(slug);
        setWorkspaceGoal(typeof me.goal === "string" ? me.goal : null);
        if (me.access && typeof me.access === "object") {
          setWorkspaceAccess(me.access as WorkspaceAccessSummary);
        }
        const email = String(me.email ?? "").trim();
        if (email) {
          setUserLabel(email.slice(0, 2).toUpperCase());
        }
      } catch {
        if (mounted) {
          setError("Failed to resolve workspace");
          setLoading(false);
        }
      }
    })();

    return () => {
      mounted = false;
    };
  }, [router]);

  async function loadDashboard(slug: string, options?: { quiet?: boolean }) {
    if (!options?.quiet) setLoading(true);
    setError(null);
    try {
      const windowDays = dateRangeToWindowDays(dateRange);
      const apiBase = getApiBase();
      const dashboardPath = apiBase
        ? `/v1/dashboard?workspaceSlug=${encodeURIComponent(slug)}&windowDays=${windowDays}`
        : `/api/dashboard?workspaceSlug=${encodeURIComponent(slug)}&windowDays=${windowDays}`;
      const res = await visibilityApiFetch(dashboardPath);
      const json = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          redirectToAuth();
          return;
        }
        if (res.status === 404) {
          setData(null);
          return;
        }
        throw new Error(json.error ?? "Failed to load dashboard");
      }
      setData(json as DashboardPayload);
      setWorkspaceLabel(String(json.brandName ?? workspaceSlug));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!workspaceSlug) return;
    void loadDashboard(workspaceSlug);
  }, [workspaceSlug, dateRange, platform, topic]);

  // Post-onboarding kickoff: the first scan runs server-side; poll until
  // results land (or give up after 6 minutes).
  const kickoffRequested = searchParams.get("kickoff") === "1";
  const [kickoffTimedOut, setKickoffTimedOut] = useState(false);
  const [workspaceGoal, setWorkspaceGoal] = useState<string | null>(null);
  const [workspaceAccess, setWorkspaceAccess] = useState<WorkspaceAccessSummary | null>(null);
  const [kickoffStage, setKickoffStage] = useState(0);
  const kickoffWaiting = kickoffRequested && !data && !kickoffTimedOut;

  const KICKOFF_STAGES = [
    "Querying ChatGPT…",
    "Querying Perplexity…",
    "Querying Gemini, Claude & Copilot…",
    "Detecting brand mentions & sentiment…",
    "Collecting citations & sources…",
    "Computing your visibility score…",
  ];

  useEffect(() => {
    if (!kickoffWaiting) return;
    const stageTimer = window.setInterval(() => {
      setKickoffStage((prev) => Math.min(prev + 1, KICKOFF_STAGES.length - 1));
    }, 20_000);
    return () => window.clearInterval(stageTimer);
  }, [kickoffWaiting]);

  const GOAL_KICKOFF_COPY: Record<string, string> = {
    "Brand Awareness":
      "We'll show how often AI assistants mention your brand — your share of voice.",
    "More Sales":
      "We'll surface the buying-intent questions where your brand should appear.",
    "Reputation Monitoring":
      "We'll track the sentiment AI assistants attach to your brand.",
    "Competitor Tracking":
      "We'll rank you against your competitors inside AI answers.",
    "SEO/Content Strategy":
      "We'll find the sources AI cites — and the content gaps you can fill.",
  };

  useEffect(() => {
    if (!kickoffRequested || !workspaceSlug || data) return;
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      if (Date.now() - startedAt > 6 * 60_000) {
        window.clearInterval(timer);
        setKickoffTimedOut(true);
        return;
      }
      void loadDashboard(workspaceSlug, { quiet: true });
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [kickoffRequested, workspaceSlug, data]);

  const dateRangeLabel =
    DATE_RANGE_OPTIONS.find((o) => o.value === dateRange)?.label ??
    "Last 7 days";

  const topicOptions = useMemo(
    () => buildTopicFilterOptions(data?.topics ?? []),
    [data?.topics]
  );

  const viewData = useMemo(() => {
    if (!data) return null;

    let topics = data.topics;
    let promptAnalysis = data.promptAnalysis;
    let matrixValues = data.matrix.values;
    let score = data.score;
    let scoreDisplay = data.scoreDisplay;
    let delta = data.delta;
    let deltaDisplay = data.deltaDisplay;

    if (topic !== "all") {
      const selected = data.topics.find((row) => row.id === topic);
      topics = selected ? [selected] : [];
      promptAnalysis = data.promptAnalysis.filter(
        (row) => row.topic === selected?.name
      );
    }

    const platformKey = platformFilterKey(platform);
    if (platformKey) {
      if (isPlatformConnected(platform, data.activePlatforms)) {
        const platformScore = data.platformScores[platformKey];
        if (platformScore?.hasData !== false && platformScore?.score != null) {
          score = platformScore.score;
          scoreDisplay = platformScore.score;
          delta = platformScore.delta;
          deltaDisplay = {
            value: Math.abs(platformScore.delta) >= 5 ? platformScore.delta : null,
            label:
              Math.abs(platformScore.delta) >= 5
                ? platformScore.delta >= 0
                  ? "up"
                  : "down"
                : "flat",
          };
        }
        promptAnalysis = promptAnalysis.filter(
          (row) => row.platform === platformKey
        );
        topics = buildTopicsFromPromptRows(
          promptAnalysis.map((row) => ({
            topic: row.topic,
            mentioned: row.mentioned,
            score: row.score,
          }))
        );
      } else {
        score = 0;
        scoreDisplay = 0;
        delta = 0;
        deltaDisplay = { value: null, label: "flat" };
        promptAnalysis = [];
        topics = [];
        matrixValues = matrixValues.map((row) => row.map(() => null));
      }
    }

    return {
      ...data,
      score,
      scoreDisplay,
      delta,
      deltaDisplay,
      topics,
      promptAnalysis,
      matrix: {
        ...data.matrix,
        values: matrixValues,
      },
    };
  }, [data, platform, topic]);

  const platformNote =
    platform !== "all" && data && !isPlatformConnected(platform, data.activePlatforms)
      ? `${PLATFORM_OPTIONS.find((item) => item.value === platform)?.label ?? platform} is not connected yet — showing 0 until that engine is enabled.`
      : null;

  const visibilitySubtitle = data
    ? data.activePlatforms.length > 0
      ? `AI visibility for ${data.brandName} across ${data.activePlatforms.join(", ")}. Unconnected platforms show 0 until enabled.`
      : `AI visibility for ${data.brandName}. Configure OpenAI or Anthropic API keys to run scans.`
    : "";

  async function handleRunNow() {
    if (!workspaceSlug) return;
    setScanning(true);
    setScanError(null);
    try {
      const apiBase = getApiBase();
      const runNowPath = apiBase ? "/v1/scans/run-now" : "/api/scans/run-now";
      const res = await visibilityApiFetch(runNowPath, {
        method: "POST",
        body: JSON.stringify({ workspaceSlug }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          redirectToAuth();
          return;
        }
        throw new Error(json.error ?? "Failed to run scan");
      }
      if (json.dashboard) {
        setData(json.dashboard as DashboardPayload);
      } else {
        await loadDashboard(workspaceSlug);
      }
    } catch (err) {
      setScanError(err instanceof Error ? err.message : "Failed to run scan");
    } finally {
      setScanning(false);
    }
  }

  async function handleLogout() {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
      await signOutClient();
    } finally {
      router.replace("/auth");
      router.refresh();
    }
  }

  const isVisibility = activeNav === "visibility";
  const stub = STUB_PAGES[activeNav];
  const greetingBrand = greetingName(viewData?.brandName ?? workspaceLabel);
  const launchState: LaunchScreenState =
    appScreen === "launch"
      ? "launch"
      : appScreen === "leaving"
        ? "leaving"
        : "hidden";

  return (
    <>
      <LaunchScreen
        state={launchState}
        onSelect={openSectionFromLaunch}
        greetingBrand={greetingBrand}
        workspaceLabel={viewData?.brandName ?? workspaceLabel}
        accountInitials={userLabel}
      />

      <div className={`dash-screen${appScreen === "dash" ? " show" : ""}`}>
        <div className="dash-app">
          <div className="dash-shell">
            <Sidebar
              activeNav={activeNav}
              onNavChange={handleNavChange}
              onBackToOrbit={backToOrbit}
            />

            <div className="dash-content">
          <Topbar
            dateRange={dateRange}
            platform={platform}
            topic={topic}
            topicOptions={topicOptions}
            scanning={scanning}
            onDateRangeChange={setDateRange}
            onPlatformChange={setPlatform}
            onTopicChange={setTopic}
            onRunNow={handleRunNow}
            onLogout={handleLogout}
            userLabel={userLabel}
          />

          <main className="dash-main">
            {workspaceAccess &&
            workspaceAccess.enforcementAvailable &&
            workspaceAccess.accessState !== "active" &&
            activeNav !== "billing" ? (
              <PaywallGate
                accessState={workspaceAccess.accessState}
                trialEndsAt={workspaceAccess.trialEndsAt}
                graceEndsAt={workspaceAccess.graceEndsAt}
                onOpenBilling={() => handleNavChange("billing")}
              />
            ) : null}
            {loading ? (
              <div className="dash-stub">
                <h1 className="dash-page-title">Loading dashboard</h1>
                <p className="dash-page-sub">Fetching latest workspace data</p>
              </div>
            ) : error ? (
              <div className="dash-stub">
                <h1 className="dash-page-title">Unable to load dashboard</h1>
                <p className="dash-page-sub">{error}</p>
                <button
                  type="button"
                  className="dash-btn dash-btn-primary"
                  onClick={() => void loadDashboard(workspaceSlug)}
                >
                  Retry
                </button>
              </div>
            ) : isVisibility && viewData ? (
              <>
                <header className="dash-page-header">
                  <h1 className="dash-page-title">Visibility</h1>
                  <p className="dash-page-sub">{visibilitySubtitle}</p>
                  {platformNote ? (
                    <p className="dash-scan-note">{platformNote}</p>
                  ) : null}
                  {scanError ? (
                    <p className="dash-page-sub" style={{ color: "#b0341d" }}>
                      {scanError}
                    </p>
                  ) : null}
                  {viewData.lastScanAt ? (
                    <p className="dash-scan-note">
                      Latest scan:{" "}
                      {new Date(viewData.lastScanAt).toLocaleString()} · scan #
                      {viewData.scanCount}. Run now again to refresh all cards.
                    </p>
                  ) : null}
                </header>

                <div className="dash-row-2">
                  <VisibilityScoreCard
                    score={viewData.score}
                    scoreDisplay={viewData.scoreDisplay}
                    confidence={viewData.confidence}
                    delta={viewData.delta}
                    deltaDisplay={viewData.deltaDisplay}
                    trend={viewData.trend}
                    dateRangeLabel={dateRangeLabel}
                    scoreVersion={viewData.scoreVersion}
                  />
                  <IndustryRankingCard
                    rows={viewData.ranking}
                    onViewAll={() => handleNavChange("competitors")}
                  />
                </div>

                <CompetitorRadarCard radar={viewData.radar} />

                <LLMMatrixCard
                  platforms={viewData.matrix.platforms}
                  brands={viewData.matrix.brands}
                  values={viewData.matrix.values}
                  matrixReady={viewData.matrixReady}
                />

                <PromptAnalysisCard
                  rows={viewData.promptAnalysis}
                  brandName={viewData.brandName}
                  activePlatforms={viewData.activePlatforms}
                  platformFilter={platform}
                />

                <div className="dash-row-2">
                  <TopicVisibilityCard topics={viewData.topics} />
                  <CitationsCard
                    citations={viewData.citations}
                    brandName={viewData.brandName}
                    onViewAll={() => handleNavChange("sources")}
                  />
                </div>
              </>
            ) : activeNav === "competitors" ? (
              <CompetitorsPanel />
            ) : activeNav === "sources" ? (
              <SourcesPanel />
            ) : activeNav === "billing" ? (
              <BillingPanel />
            ) : activeNav === "insights" ? (
              <InsightsPanel onOpenOpportunities={() => handleNavChange("opportunities")} />
            ) : activeNav === "opportunities" ? (
              <OpportunitiesPanel onOpenTasks={() => handleNavChange("tasks")} />
            ) : activeNav === "tasks" ? (
              <TasksPanel />
            ) : activeNav === "prompt-research" ? (
              <PromptResearchPanel />
            ) : activeNav === "site-health" ? (
              <SiteHealthPanel />
            ) : activeNav === "issues" ? (
              <IssuesPanel />
            ) : activeNav === "your-prompts" ? (
              <YourPromptsPanel />
            ) : isVisibility && kickoffWaiting ? (
              <div className="dash-stub">
                <h1 className="dash-page-title">
                  Your first AI visibility scan is running
                </h1>
                {workspaceGoal && GOAL_KICKOFF_COPY[workspaceGoal] ? (
                  <p className="dash-page-sub">
                    {GOAL_KICKOFF_COPY[workspaceGoal]}
                  </p>
                ) : null}
                <div className="dash-kickoff-stages">
                  {KICKOFF_STAGES.map((stage, index) => (
                    <p
                      key={stage}
                      className="dash-page-sub"
                      style={{
                        opacity: index <= kickoffStage ? 1 : 0.35,
                        fontWeight: index === kickoffStage ? 600 : 400,
                        margin: "4px 0",
                      }}
                    >
                      {index < kickoffStage ? "✓" : index === kickoffStage ? "●" : "○"}{" "}
                      {stage}
                    </p>
                  ))}
                </div>
                <p className="dash-page-sub">
                  Usually ready in 2–3 minutes — this page refreshes
                  automatically.
                </p>
              </div>
            ) : isVisibility ? (
              <div className="dash-stub">
                <h1 className="dash-page-title">
                  {kickoffTimedOut ? "Scan is taking longer than expected" : "No scans yet"}
                </h1>
                <p className="dash-page-sub">
                  {kickoffTimedOut
                    ? "Your first scan hasn't finished yet — use Run now or check back shortly."
                    : "Run your first scan to populate visibility cards with live OpenAI results"}
                </p>
                {scanError ? (
                  <p className="dash-page-sub" style={{ color: "#b0341d" }}>
                    {scanError}
                  </p>
                ) : null}
                <button
                  type="button"
                  className="dash-btn dash-btn-primary"
                  onClick={handleRunNow}
                  disabled={scanning}
                >
                  {scanning ? "Scanning..." : "Run now"}
                </button>
              </div>
            ) : stub ? (
              <div className="dash-stub">
                <h1 className="dash-page-title">{stub.title}</h1>
                <p className="dash-page-sub">{stub.description}</p>
                <button
                  type="button"
                  className="dash-btn dash-btn-primary"
                  onClick={() => handleNavChange("visibility")}
                >
                  Back to Visibility
                </button>
              </div>
            ) : null}
          </main>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
