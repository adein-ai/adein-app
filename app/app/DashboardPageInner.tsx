"use client";

import { LaunchScreen, type LaunchScreenState } from "@/app/components/launch/LaunchScreen";
import { PromptPerformanceCard } from "@/app/components/dashboard/PromptPerformanceCard";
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
import { MentionsPanel } from "@/app/components/dashboard/MentionsPanel";
import { OverviewPanel } from "@/app/components/dashboard/OverviewPanel";
import { BrandPanel } from "@/app/components/dashboard/BrandPanel";
import { TeamPanel } from "@/app/components/dashboard/TeamPanel";
import { IntegrationsPanel } from "@/app/components/dashboard/IntegrationsPanel";
import { TabStrip } from "@/app/components/dashboard/TabStrip";
import { Sidebar } from "@/app/components/dashboard/Sidebar";
import { Topbar } from "@/app/components/dashboard/Topbar";
import { TopicVisibilityCard } from "@/app/components/dashboard/TopicVisibilityCard";
import { VisibilityHero } from "@/app/components/dashboard/VisibilityHero";
import { VisibilityScoreCard } from "@/app/components/dashboard/VisibilityScoreCard";
import {
  buildTopicFilterOptions,
  buildTopicsFromPromptRows,
  DATE_RANGE_OPTIONS,
  dateRangeToWindowDays,
  defaultTabFor,
  HUB_TABS,
  isPlatformConnected,
  isValidTab,
  PLATFORM_OPTIONS,
  platformFilterKey,
  type DateRange,
  type NavItem,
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

const PROMPT_SUBTABS: readonly NavItem[] = [
  { id: "tracked", label: "Tracked", icon: "ti-list-check" },
  { id: "discover", label: "Discover", icon: "ti-search" },
];
const SITE_SUBTABS: readonly NavItem[] = [
  { id: "audit", label: "Audit", icon: "ti-stethoscope" },
  { id: "issues", label: "Issues", icon: "ti-alert-triangle" },
];

function resolveTab(section: string | null, tab: string | null): string {
  const hub = isDashboardNavId(section) ? section : "overview";
  if (tab && isValidTab(hub, tab)) return tab;
  return defaultTabFor(hub) ?? "";
}

export default function DashboardPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialSection = searchParams.get("section");
  const initialTab = searchParams.get("tab");
  const [appScreen, setAppScreen] = useState<AppScreen>(
    isDashboardNavId(initialSection) ? "dash" : "launch"
  );
  const [activeNav, setActiveNav] = useState(
    isDashboardNavId(initialSection) ? initialSection : "overview"
  );
  const [activeTab, setActiveTab] = useState(() => resolveTab(initialSection, initialTab));
  const [promptsSub, setPromptsSub] = useState("tracked");
  const [siteSub, setSiteSub] = useState("audit");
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
  const [brandName, setBrandName] = useState("");
  const [plan, setPlan] = useState("standard");
  const [sideCollapsed, setSideCollapsed] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem("cleraeo:sidebar") === "collapsed") {
        setSideCollapsed(true);
      }
    } catch {
      // storage unavailable
    }
  }, []);

  const toggleSidebar = useCallback(() => {
    setSideCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("cleraeo:sidebar", next ? "collapsed" : "open");
      } catch {
        // storage unavailable
      }
      return next;
    });
  }, []);

  const updateNavInUrl = useCallback(
    (section: string | null, tab: string | null) => {
      const params = new URLSearchParams(searchParams.toString());
      if (section) params.set("section", section);
      else params.delete("section");
      if (tab) params.set("tab", tab);
      else params.delete("tab");
      const query = params.toString();
      router.replace(query ? `/app?${query}` : "/app", { scroll: false });
    },
    [router, searchParams]
  );

  const openHubTab = useCallback(
    (hub: string, tab: string) => {
      setActiveNav(hub);
      setActiveTab(tab);
      if (appScreen !== "dash") setAppScreen("dash");
      updateNavInUrl(hub, tab);
    },
    [appScreen, updateNavInUrl]
  );

  const openSectionFromLaunch = useCallback(
    (sectionLabel: string) => {
      const navId = launchSectionToNavId(sectionLabel);
      if (navId === "agent") return; // reserved, not selectable
      const tab = defaultTabFor(navId);
      setActiveNav(navId);
      setActiveTab(tab ?? "");
      setAppScreen("leaving");
      window.setTimeout(() => {
        setAppScreen("dash");
        updateNavInUrl(navId, tab);
      }, 480);
    },
    [updateNavInUrl]
  );

  const backToOrbit = useCallback(() => {
    setAppScreen("launch");
    updateNavInUrl(null, null);
  }, [updateNavInUrl]);

  const handleNavChange = useCallback(
    (navId: string) => {
      const tab = defaultTabFor(navId);
      setActiveNav(navId);
      setActiveTab(tab ?? "");
      if (appScreen !== "dash") setAppScreen("dash");
      updateNavInUrl(navId, tab);
    },
    [appScreen, updateNavInUrl]
  );

  const handleTabChange = useCallback(
    (tabId: string) => {
      setActiveTab(tabId);
      updateNavInUrl(activeNav, tabId);
    },
    [activeNav, updateNavInUrl]
  );

  useEffect(() => {
    const section = searchParams.get("section");
    const tab = searchParams.get("tab");
    if (isDashboardNavId(section)) {
      setActiveNav(section);
      setActiveTab(resolveTab(section, tab));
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
            ? new URLSearchParams(window.location.search).get("workspace")?.trim() ?? ""
            : "";
        const slug = fromQuery || String(me.workspaceSlug);
        if (fromQuery && fromQuery !== me.workspaceSlug) {
          router.replace(`/app?workspace=${encodeURIComponent(me.workspaceSlug)}`);
          return;
        }
        setWorkspaceSlug(slug);
        setWorkspaceGoal(typeof me.goal === "string" ? me.goal : null);
        setPlan(typeof me.plan === "string" ? me.plan : "standard");
        if (typeof me.brandName === "string" && me.brandName) setBrandName(me.brandName);
        if (me.access && typeof me.access === "object") {
          setWorkspaceAccess(me.access as WorkspaceAccessSummary);
        }
        const email = String(me.email ?? "").trim();
        if (email) setUserLabel(email.slice(0, 2).toUpperCase());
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
      if (json.brandName) setBrandName(String(json.brandName));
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

  const kickoffRequested = searchParams.get("kickoff") === "1";
  const [kickoffTimedOut, setKickoffTimedOut] = useState(false);
  const [workspaceGoal, setWorkspaceGoal] = useState<string | null>(null);
  const [workspaceAccess, setWorkspaceAccess] = useState<WorkspaceAccessSummary | null>(null);
  const [kickoffStage, setKickoffStage] = useState(0);
  // Goal bar: shown until dismissed — the goal chosen at onboarding should
  // greet them, not vanish into a database column.
  const [goalBarDismissed, setGoalBarDismissed] = useState(true);
  useEffect(() => {
    try {
      setGoalBarDismissed(
        window.localStorage.getItem("cleraeo:goalbar-dismissed") === "1"
      );
    } catch {
      setGoalBarDismissed(false);
    }
  }, []);
  const kickoffWaiting = kickoffRequested && !data && !kickoffTimedOut;
  interface LiveEvent {
    id: string;
    platform: string;
    prompt: string;
    mentioned: boolean;
    position: number | null;
    summary: string;
  }
  const [liveEvents, setLiveEvents] = useState<LiveEvent[]>([]);
  useEffect(() => {
    if (!kickoffWaiting) return;
    let stopped = false;
    const poll = async () => {
      try {
        const res = await apiFetch("/api/workspace/scan-live");
        if (!res.ok || stopped) return;
        const json = await res.json();
        if (Array.isArray(json.events) && json.events.length > 0) {
          setLiveEvents(json.events as LiveEvent[]);
        }
      } catch {
        // feed is best-effort; the stage list below still shows progress
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 3_000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [kickoffWaiting]);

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
    "Brand Awareness": "We'll show how often AI assistants mention your brand — your share of voice.",
    "More Sales": "We'll surface the buying-intent questions where your brand should appear.",
    "Reputation Monitoring": "We'll track the sentiment AI assistants attach to your brand.",
    "Competitor Tracking": "We'll rank you against your competitors inside AI answers.",
    "SEO/Content Strategy": "We'll find the sources AI cites — and the content gaps you can fill.",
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
    DATE_RANGE_OPTIONS.find((o) => o.value === dateRange)?.label ?? "Last 7 days";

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
    let scoreBreakdown = data.scoreBreakdown;

    if (topic !== "all") {
      const selected = data.topics.find((row) => row.id === topic);
      topics = selected ? [selected] : [];
      promptAnalysis = data.promptAnalysis.filter((row) => row.topic === selected?.name);
    }

    const platformKey = platformFilterKey(platform);
    if (platformKey) {
      scoreBreakdown = null;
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
        promptAnalysis = promptAnalysis.filter((row) => row.platform === platformKey);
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
      scoreBreakdown,
      topics,
      promptAnalysis,
      matrix: { ...data.matrix, values: matrixValues },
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
      if (json.dashboard) setData(json.dashboard as DashboardPayload);
      else await loadDashboard(workspaceSlug);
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

  const greetingBrand = greetingName(brandName || viewData?.brandName || workspaceLabel);
  const launchState: LaunchScreenState =
    appScreen === "launch" ? "launch" : appScreen === "leaving" ? "leaving" : "hidden";

  const billingActive = activeNav === "workspace" && activeTab === "billing";
  const showPaywall =
    workspaceAccess &&
    workspaceAccess.enforcementAvailable &&
    workspaceAccess.accessState !== "active" &&
    !billingActive;

  const visibilityBlock =
    viewData ? (
      <>
        <header className="dash-page-header">
          <h1 className="dash-page-title">Visibility</h1>
          <p className="dash-page-sub">{visibilitySubtitle}</p>
          {platformNote ? <p className="dash-scan-note">{platformNote}</p> : null}
          {scanError ? (
            <p className="dash-page-sub" style={{ color: "#b0341d" }}>{scanError}</p>
          ) : null}
          {viewData.lastScanAt ? (
            <p className="dash-scan-note">
              Latest scan: {new Date(viewData.lastScanAt).toLocaleString()} · scan #{viewData.scanCount}. Run now again to refresh all cards.
            </p>
          ) : null}
        </header>
        <VisibilityHero
          viewData={viewData}
          dateRangeLabel={dateRangeLabel}
          onOpen={openHubTab}
        />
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
          <IndustryRankingCard rows={viewData.ranking} onViewAll={() => openHubTab("insights", "competitors")} />
        </div>
        <PromptPerformanceCard
          rows={viewData.promptAnalysis}
          brandName={viewData.brandName}
        />
        <LLMMatrixCard
          platforms={viewData.matrix.platforms}
          brands={viewData.matrix.brands}
          values={viewData.matrix.values}
          matrixReady={viewData.matrixReady}
        />
        <CompetitorRadarCard radar={viewData.radar} />
        <div className="dash-row-2">
          <TopicVisibilityCard topics={viewData.topics} />
          <CitationsCard
            citations={viewData.citations}
            brandName={viewData.brandName}
            onViewAll={() => openHubTab("insights", "sources")}
          />
        </div>
      </>
    ) : kickoffWaiting ? (
      <div className="dash-stub">
        <h1 className="dash-page-title">Your first AI visibility scan is running</h1>
        {workspaceGoal && GOAL_KICKOFF_COPY[workspaceGoal] ? (
          <p className="dash-page-sub">{GOAL_KICKOFF_COPY[workspaceGoal]}</p>
        ) : null}
        {liveEvents.length === 0 ? (
          <div className="dash-kickoff-stages">
            {KICKOFF_STAGES.map((stage, index) => (
              <p key={stage} className="dash-page-sub" style={{ opacity: index <= kickoffStage ? 1 : 0.35, fontWeight: index === kickoffStage ? 600 : 400, margin: "4px 0" }}>
                {index < kickoffStage ? "✓" : index === kickoffStage ? "●" : "○"} {stage}
              </p>
            ))}
          </div>
        ) : (
          <div className="dash-livefeed">
            <div className="dash-livefeed-meter">
              <span>
                <b>{liveEvents.length}</b> answer{liveEvents.length === 1 ? "" : "s"} in ·
                mentioned in <b>{liveEvents.filter((e) => e.mentioned).length}</b>
              </span>
            </div>
            {[...liveEvents]
              .slice(-8)
              .reverse()
              .map((event) => (
                <div
                  key={event.id}
                  className={`dash-livefeed-row ${event.mentioned ? "is-hit" : "is-miss"}`}
                >
                  <span className={`pp-echip pp-echip-${event.platform}`}>
                    {event.platform === "chatgpt" ? "GPT" : event.platform === "claude" ? "CLD" : event.platform.slice(0, 3).toUpperCase()}
                  </span>
                  <span className="dash-livefeed-main">
                    <span className="dash-livefeed-q">&ldquo;{event.prompt}&rdquo;</span>
                    <span className="dash-livefeed-v">
                      {event.mentioned
                        ? `✓ Mentioned${event.position ? ` — recommended #${event.position}` : ""}`
                        : "✗ Not mentioned in this answer"}
                    </span>
                  </span>
                </div>
              ))}
          </div>
        )}
        <p className="dash-page-sub">Usually ready in 2–3 minutes — every answer lands here as it arrives. You can leave this page; the scan keeps running.</p>
      </div>
    ) : (
      <div className="dash-stub">
        <h1 className="dash-page-title">{kickoffTimedOut ? "Scan is taking longer than expected" : "No scans yet"}</h1>
        <p className="dash-page-sub">
          {kickoffTimedOut
            ? "Your first scan hasn't finished yet — use Run now or check back shortly."
            : "Run your first scan to populate visibility cards with live results."}
        </p>
        {scanError ? <p className="dash-page-sub" style={{ color: "#b0341d" }}>{scanError}</p> : null}
        <button type="button" className="dash-btn dash-btn-primary" onClick={handleRunNow} disabled={scanning}>
          {scanning ? "Scanning…" : "Run now"}
        </button>
      </div>
    );

  function renderContent() {
    // First-scan wait wins over every section: the user chose a landing page
    // by goal, and the live feed must be there to greet them, not hidden on
    // one specific tab.
    if (kickoffWaiting) {
      return visibilityBlock;
    }
    if (loading) {
      return (
        <div className="dash-stub">
          <h1 className="dash-page-title">Loading dashboard</h1>
          <p className="dash-page-sub">Fetching latest workspace data</p>
        </div>
      );
    }
    if (error) {
      return (
        <div className="dash-stub">
          <h1 className="dash-page-title">Unable to load dashboard</h1>
          <p className="dash-page-sub">{error}</p>
          <button type="button" className="dash-btn dash-btn-primary" onClick={() => void loadDashboard(workspaceSlug)}>Retry</button>
        </div>
      );
    }

    if (activeNav === "overview") {
      return (
        <OverviewPanel
          viewData={viewData}
          dateRangeLabel={dateRangeLabel}
          greetingBrand={greetingBrand}
          onOpen={openHubTab}
        />
      );
    }

    if (activeNav === "insights") {
      return (
        <>
          <TabStrip tabs={HUB_TABS.insights} active={activeTab} onChange={handleTabChange} />
          {activeTab === "visibility" ? visibilityBlock
            : activeTab === "competitors" ? <CompetitorsPanel />
            : activeTab === "mentions" ? <MentionsPanel />
            : activeTab === "sources" ? <SourcesPanel />
            : activeTab === "traffic" ? <InsightsPanel onOpenOpportunities={() => openHubTab("actions", "recommendations")} />
            : null}
        </>
      );
    }

    if (activeNav === "actions") {
      return (
        <>
          <TabStrip tabs={HUB_TABS.actions} active={activeTab} onChange={handleTabChange} />
          {activeTab === "recommendations" ? <OpportunitiesPanel onOpenTasks={() => handleTabChange("tasks")} />
            : activeTab === "tasks" ? <TasksPanel />
            : activeTab === "prompts" ? (
              <>
                <TabStrip size="sub" tabs={PROMPT_SUBTABS} active={promptsSub} onChange={setPromptsSub} />
                {promptsSub === "tracked" ? <YourPromptsPanel /> : <PromptResearchPanel />}
              </>
            ) : activeTab === "site-health" ? (
              <>
                <TabStrip size="sub" tabs={SITE_SUBTABS} active={siteSub} onChange={setSiteSub} />
                {siteSub === "audit" ? <SiteHealthPanel /> : <IssuesPanel />}
              </>
            ) : null}
        </>
      );
    }

    if (activeNav === "workspace") {
      return (
        <>
          <TabStrip tabs={HUB_TABS.workspace} active={activeTab} onChange={handleTabChange} />
          {activeTab === "brand" ? <BrandPanel />
            : activeTab === "team" ? <TeamPanel />
            : activeTab === "billing" ? <BillingPanel />
            : activeTab === "integrations" ? <IntegrationsPanel />
            : null}
        </>
      );
    }

    return null;
  }

  return (
    <>
      <LaunchScreen
        state={launchState}
        onSelect={openSectionFromLaunch}
        greetingBrand={greetingBrand}
        workspaceLabel={brandName || viewData?.brandName || workspaceLabel}
        accountInitials={userLabel}
      />

      <div className={`dash-screen${appScreen === "dash" ? " show" : ""}`}>
        <div className="dash-app">
          {sideCollapsed ? (
            <button
              type="button"
              className="dash-side-reopen"
              onClick={toggleSidebar}
              aria-label="Show sidebar"
              title="Show sidebar"
            >
              <i className="ti ti-layout-sidebar-left-expand" aria-hidden="true" />
            </button>
          ) : null}
          <div className={`dash-shell${sideCollapsed ? " side-collapsed" : ""}`}>
            <Sidebar
              activeNav={activeNav}
              activeTab={activeTab}
              onNavChange={handleNavChange}
              onOpenTab={openHubTab}
              collapsed={sideCollapsed}
              onToggleCollapse={toggleSidebar}
              onBackToOrbit={backToOrbit}
              plan={plan}
              promptsUsed={
                viewData
                  ? new Set(viewData.promptAnalysis.map((p) => p.prompt)).size
                  : null
              }
              promptsQuota={plan === "pro" ? 40 : 20}
              onUpgrade={() => openHubTab("workspace", "billing")}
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
                brandName={brandName || workspaceLabel}
                plan={plan}
                workspaceKey={workspaceSlug}
              />
              <main className="dash-main">
                {data && data.scanCount > 0 && data.scanCount < 3 ? (
                  <div className="dash-goalbar">
                    <span className="dash-goalbar-icon" aria-hidden>
                      📍
                    </span>
                    <div className="dash-goalbar-main">
                      <b>
                        This is your baseline — scan {data.scanCount} of 3
                      </b>
                      <span>
                        One scan is a snapshot. Trends, week-over-week arrows
                        and prompt grades unlock at scan 3 — we don&apos;t draw
                        conclusions from evidence we don&apos;t have.
                      </span>
                    </div>
                    <span className="dash-goalbar-chip">
                      {3 - data.scanCount} more scan
                      {3 - data.scanCount === 1 ? "" : "s"} to unlock trends
                    </span>
                  </div>
                ) : null}
                {data &&
                data.lastScanAt &&
                Date.now() - new Date(data.lastScanAt).getTime() >
                  7 * 86_400_000 ? (
                  <div className="dash-goalbar is-stale">
                    <span className="dash-goalbar-icon" aria-hidden>
                      ↻
                    </span>
                    <div className="dash-goalbar-main">
                      <b>
                        Your data is{" "}
                        {Math.floor(
                          (Date.now() - new Date(data.lastScanAt).getTime()) /
                            86_400_000
                        )}{" "}
                        days old — scans don&apos;t run automatically
                      </b>
                      <span>
                        Press Run now to refresh. We recommend one scan a week
                        so your trend line stays honest.
                      </span>
                    </div>
                    <button
                      type="button"
                      className="dash-btn dash-btn-primary"
                      onClick={handleRunNow}
                      disabled={scanning}
                    >
                      {scanning ? "Scanning…" : "Run now"}
                    </button>
                  </div>
                ) : null}
                {workspaceGoal &&
                !goalBarDismissed &&
                !(data && data.scanCount > 0 && data.scanCount < 3) &&
                !(
                  data &&
                  data.lastScanAt &&
                  Date.now() - new Date(data.lastScanAt).getTime() >
                    7 * 86_400_000
                ) &&
                GOAL_KICKOFF_COPY[workspaceGoal] ? (
                  <div className="dash-goalbar">
                    <span className="dash-goalbar-icon" aria-hidden>
                      🎯
                    </span>
                    <div className="dash-goalbar-main">
                      <b>
                        Set up for your goal:{" "}
                        <em>{workspaceGoal}</em>
                      </b>
                      <span>{GOAL_KICKOFF_COPY[workspaceGoal]}</span>
                    </div>
                    <button
                      type="button"
                      className="dash-goalbar-dismiss"
                      aria-label="Dismiss goal bar"
                      onClick={() => {
                        setGoalBarDismissed(true);
                        try {
                          window.localStorage.setItem(
                            "cleraeo:goalbar-dismissed",
                            "1"
                          );
                        } catch {
                          // best effort
                        }
                      }}
                    >
                      ×
                    </button>
                  </div>
                ) : null}
                {showPaywall ? (
                  <PaywallGate
                    accessState={workspaceAccess!.accessState}
                    trialEndsAt={workspaceAccess!.trialEndsAt}
                    graceEndsAt={workspaceAccess!.graceEndsAt}
                    onOpenBilling={() => openHubTab("workspace", "billing")}
                  />
                ) : null}
                {renderContent()}
              </main>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
