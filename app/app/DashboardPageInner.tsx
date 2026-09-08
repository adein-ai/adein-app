"use client";

import { FRESH_CHECK_BLURB, FRESH_CHECK_LABEL } from "@/lib/visibility/v3/ui-labels";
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
import {
  BatchProgressStrip,
  type BatchProgressPayload,
} from "@/app/components/dashboard/BatchProgressStrip";
import { BrandBattleCard } from "@/app/components/dashboard/BrandBattleCard";
import { MethodologyPanel } from "@/app/components/dashboard/MethodologyPanel";
import { PaywallGate } from "@/app/components/dashboard/PaywallGate";
import { VisibilityQuadrant } from "@/app/components/dashboard/VisibilityQuadrant";
import { IndustryRankingCard } from "@/app/components/dashboard/IndustryRankingCard";
import { LLMMatrixCard } from "@/app/components/dashboard/LLMMatrixCard";
import { MentionsPanel } from "@/app/components/dashboard/MentionsPanel";
import { OverviewPanel } from "@/app/components/dashboard/OverviewPanel";
import { BrandPanel } from "@/app/components/dashboard/BrandPanel";
import { TeamPanel } from "@/app/components/dashboard/TeamPanel";
import { IntegrationsPanel } from "@/app/components/dashboard/IntegrationsPanel";
import { AlertsPanel } from "@/app/components/dashboard/AlertsPanel";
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
import { GOAL_OPTIONS, type OnboardingGoal } from "@/app/onboarding/state";
import type { DashboardPayload } from "@/lib/types";
import {
  greetingName,
  isDashboardNavId,
  launchSectionToNavId,
} from "@/lib/launchpad";
import { apiFetch, getApiBase, redirectToAuth, visibilityApiFetch } from "@/lib/auth-client";
import { signOutClient } from "@/lib/supabase/browser";
import { v3LimitsForPlan } from "@/lib/visibility/v3/plans";
import { engineFilterNoScoreMessage, onDemandCopy, tileReasonCopy } from "@/lib/visibility/v3/ui-labels";
import { useRouter, useSearchParams } from "next/navigation";
import { promptQuotaForPlan } from "@/lib/plan";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type AppScreen = "launch" | "leaving" | "dash";

/** v3 batch polling: every 4 s, give up after 20 minutes. */
const BATCH_POLL_MS = 4_000;
const BATCH_POLL_MAX_MS = 20 * 60_000;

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

/** The goal is stored as free text on the brand profile, so an older or
 *  hand-edited value can be anything; only a known goal keys the copy maps. */
function isOnboardingGoal(value: unknown): value is OnboardingGoal {
  return (
    typeof value === "string" && (GOAL_OPTIONS as readonly string[]).includes(value)
  );
}

function platformLabel(filter: PlatformFilter): string {
  return PLATFORM_OPTIONS.find((item) => item.value === filter)?.label ?? filter;
}

/** "ChatGPT", "ChatGPT and Claude", "ChatGPT, Claude and Perplexity". */
function listSentence(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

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
  // Which pipeline this workspace reads, from /api/workspace/me. The legacy
  // kickoff narration (stages, "2 to 3 minutes") must never run on v3, where a
  // batch has its own progress strip (U25).
  const [pipeline, setPipeline] = useState<"v3" | "legacy" | null>(null);
  const [activePlatforms, setActivePlatforms] = useState<string[]>([]);
  const [sideCollapsed, setSideCollapsed] = useState(false);
  // v3 queued batch (Run Now answered 202, or the payload carries an open
  // onboarding batch): polled until it settles, shown as a progress strip.
  const [activeBatchId, setActiveBatchId] = useState<string | null>(null);
  const [batchProgress, setBatchProgress] = useState<BatchProgressPayload | null>(null);
  const [batchError, setBatchError] = useState<string | null>(null);
  const [batchStripHidden, setBatchStripHidden] = useState(false);
  // True once the dashboard was refetched after the batch settled (U13).
  const [batchRefreshed, setBatchRefreshed] = useState(false);
  // The workspace a batch belongs to; a workspace switch must not keep polling
  // the previous workspace's batch (U15).
  const batchWorkspace = useRef<string | null>(null);
  // Batches this tab already watched to the end; never re-adopt one from a
  // refetched payload that still lists it.
  const settledBatchIds = useRef<Set<string>>(new Set());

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
        setWorkspaceGoal(isOnboardingGoal(me.goal) ? me.goal : null);
        setPlan(typeof me.plan === "string" ? me.plan : "standard");
        setPipeline(me.pipeline === "v3" ? "v3" : "legacy");
        // The engines the server can actually reach. /api/workspace/me
        // swallows the "no keys configured" throw and answers [], so an
        // empty roster is a real answer, not a loading state.
        setActivePlatforms(
          Array.isArray(me.activePlatforms)
            ? me.activePlatforms.filter(
                (label: unknown): label is string => typeof label === "string"
              )
            : []
        );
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

  // Adopt an open batch the read model reports (the onboarding first scan is
  // queued before this page ever mounts), unless this tab already saw it end.
  useEffect(() => {
    const open = data?.v3?.activeBatch;
    if (!open || open.settled || activeBatchId) return;
    // A payload still belonging to the previous workspace must not seed a batch for this one.
    if (data?.workspaceSlug && data.workspaceSlug !== workspaceSlug) return;
    if (settledBatchIds.current.has(open.batchId)) return;
    setBatchStripHidden(false);
    setBatchRefreshed(false);
    batchWorkspace.current = data?.workspaceSlug ?? workspaceSlug;
    setActiveBatchId(open.batchId);
  }, [data, activeBatchId, workspaceSlug]);

  // Switching workspace drops any batch state that belonged to the previous one.
  const previousSlug = useRef<string>("");
  useEffect(() => {
    if (previousSlug.current && previousSlug.current !== workspaceSlug) {
      setActiveBatchId(null);
      setBatchProgress(null);
      setBatchError(null);
      setBatchRefreshed(false);
      setScanning(false);
      batchWorkspace.current = null;
    }
    previousSlug.current = workspaceSlug;
  }, [workspaceSlug]);

  // Poll GET /api/scans/progress?batchId= while a batch is open. Stops when the
  // batch settles, on any 4xx (gone, not ours, bad id) or after 20 minutes;
  // a settled batch refetches the dashboard so the cards pick up the answers.
  useEffect(() => {
    if (!activeBatchId || !workspaceSlug) return;
    // A batch adopted or started under another workspace is not ours to poll.
    if (batchWorkspace.current && batchWorkspace.current !== workspaceSlug) return;
    const batchId = activeBatchId;
    let stopped = false;
    const startedAt = Date.now();
    // `timer` is assigned below before the first poll runs; finish() only
    // fires from inside a poll, so it never reads it early.
    const finish = (refetch: boolean) => {
      if (stopped) return;
      stopped = true;
      window.clearInterval(timer);
      settledBatchIds.current.add(batchId);
      setActiveBatchId(null);
      setScanning(false);
      if (refetch) {
        void loadDashboard(workspaceSlug, { quiet: true }).then(() => setBatchRefreshed(true));
      }
    };
    const poll = async () => {
      if (stopped) return;
      if (Date.now() - startedAt > BATCH_POLL_MAX_MS) {
        setBatchError("Still collecting after 20 minutes. The run keeps going on the server; refresh later to see the answers.");
        finish(true);
        return;
      }
      try {
        const res = await apiFetch(`/api/scans/progress?batchId=${encodeURIComponent(batchId)}`);
        if (stopped) return;
        if (res.status === 401) {
          redirectToAuth();
          return;
        }
        if (res.status >= 400 && res.status < 500) {
          const json = (await res.json().catch(() => null)) as { error?: string } | null;
          setBatchError(json?.error ?? "Progress for this run is no longer available.");
          finish(false);
          return;
        }
        if (!res.ok) return; // 5xx: transient, try again next tick
        const json = (await res.json()) as BatchProgressPayload & { settled?: boolean };
        setBatchProgress(json);
        if (json.done || json.settled) finish(true);
      } catch {
        // network blip: keep polling
      }
    };
    const timer = window.setInterval(() => void poll(), BATCH_POLL_MS);
    void poll();
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBatchId, workspaceSlug]);

  // /api/workspace/me answers first with the legacy key-based list; on v3 the
  // dashboard payload carries the roster (entitlement minus kill switch minus
  // unconfigured), which is the only honest source for "which engines run" (U11).
  const engineRoster = useMemo(
    () => (data?.v3 ? data.activePlatforms : activePlatforms.length > 0 ? activePlatforms : data?.activePlatforms ?? []),
    [activePlatforms, data]
  );
  // v3 filter rows: entitled engines by id, and which of them have a stored answer in the window.
  const v3FilterRoster = useMemo(() => {
    if (!data?.v3) return null;
    return {
      // A tile missing for a known reason (collector opt-out) is not a filterable column either.
      entitledEngines: data.v3.roster
        .filter((t) => t.status !== "addon" && t.status !== "coming_soon" && t.status !== "not_configured" && !t.reason)
        .map((t) => t.engine),
      observedEngines: data.v3.roster.filter((t) => t.sampleCount > 0).map((t) => t.engine),
    };
  }, [data]);

  // An engine can stop being connected between visits (key pulled from the
  // env). Left selected, every card would filter on a scan that never ran and
  // the topbar would print the raw filter id, so fall back to the whole view.
  useEffect(() => {
    if (platform !== "all" && !isPlatformConnected(platform, engineRoster)) {
      setPlatform("all");
    }
  }, [platform, engineRoster]);

  // kickoff=1 is a one-shot hint from onboarding, not a mode. It used to ride
  // along in every router.replace, so each tab change re-armed a fresh
  // 6-minute poll: read it once, then strip it off the URL below.
  const [kickoffHint] = useState(() => searchParams.get("kickoff") === "1");
  const [kickoffTimedOut, setKickoffTimedOut] = useState(false);
  const [workspaceGoal, setWorkspaceGoal] = useState<OnboardingGoal | null>(null);
  const [workspaceAccess, setWorkspaceAccess] = useState<WorkspaceAccessSummary | null>(null);
  const [kickoffStage, setKickoffStage] = useState(0);
  // Goal bar: shown until dismissed, the goal chosen at onboarding should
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
  useEffect(() => {
    if (searchParams.get("kickoff") !== "1") return;
    const params = new URLSearchParams(searchParams.toString());
    params.delete("kickoff");
    const query = params.toString();
    router.replace(query ? `/app?${query}` : "/app", { scroll: false });
  }, [router, searchParams]);

  interface LiveEvent {
    id: string;
    platform: string;
    prompt: string;
    mentioned: boolean;
    position: number | null;
    summary: string;
  }
  const [liveEvents, setLiveEvents] = useState<LiveEvent[]>([]);

  // The hint is PERMISSION TO POLL, not proof a scan is running — onboarding
  // attaches kickoff=1 to every already-onboarded visitor, so trusting it
  // alone narrated a six-minute scan over nothing. Poll while hinted…
  const kickoffPolling =
    Boolean(workspaceSlug) &&
    !loading &&
    !data &&
    !kickoffTimedOut &&
    // A v3 batch has its own progress strip; the legacy narration would
    // describe stages that pipeline never runs, so it is gated on the
    // pipeline itself, not only on a batch being visible.
    !activeBatchId &&
    pipeline !== "v3" &&
    (kickoffHint || scanning);
  // …but narrate only on evidence: a run started from this tab, or live
  // events actually arriving from /api/workspace/scan-live.
  const kickoffWaiting = kickoffPolling && (scanning || liveEvents.length > 0);

  useEffect(() => {
    if (!kickoffPolling) return;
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
  }, [kickoffPolling]);

  // The stages name the engines the scan will really contact. The old list
  // hardcoded Perplexity, Gemini and Copilot, narrating requests that never
  // left the building. An empty roster means no keys are configured, so only
  // the analysis half is honest.
  const KICKOFF_STAGES = useMemo(() => {
    const analysis = [
      "Detecting brand mentions & sentiment…",
      "Collecting citations & sources…",
      "Computing your visibility score…",
    ];
    if (engineRoster.length === 0) return analysis;
    return [...engineRoster.map((label) => `Querying ${label}…`), ...analysis];
  }, [engineRoster]);

  // The roster resolves after the first paint, so a stage index parked past
  // the end of a shorter list would highlight nothing.
  useEffect(() => {
    setKickoffStage((prev) => Math.min(prev, KICKOFF_STAGES.length - 1));
  }, [KICKOFF_STAGES.length]);

  useEffect(() => {
    if (!kickoffWaiting) return;
    const stageTimer = window.setInterval(() => {
      setKickoffStage((prev) => Math.min(prev + 1, KICKOFF_STAGES.length - 1));
    }, 20_000);
    return () => window.clearInterval(stageTimer);
  }, [kickoffWaiting, KICKOFF_STAGES.length]);

  const GOAL_KICKOFF_COPY: Record<OnboardingGoal, string> = {
    "Brand Awareness": "We'll show how often AI assistants mention your brand, your share of voice.",
    "More Sales": "We'll surface the buying-intent questions where your brand should appear.",
    "Reputation Monitoring": "We'll track the sentiment AI assistants attach to your brand.",
    "Competitor Tracking": "We'll rank you against your competitors inside AI answers.",
    "SEO/Content Strategy": "We'll find the sources AI cites, and the content gaps you can fill.",
    "Buyer Questions": "We'll show which buyer questions AI answers without you in the answer.",
    "Citation Building": "We'll list the sources AI already cites, so you know where a mention is worth earning.",
  };

  useEffect(() => {
    // Keyed on kickoffWaiting (evidence), not the poll permission: a hint-only
    // visit with no scan must stay "No scans yet", never age into "taking
    // longer than expected" for a scan that never existed.
    if (!kickoffWaiting || !workspaceSlug) return;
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
  }, [kickoffWaiting, workspaceSlug]);

  const dateRangeLabel = data?.v3 ? `Last ${data.v3.windowDays} days` :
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
    let confidence = data.confidence;
    let trend = data.trend;
    let delta = data.delta;
    let deltaDisplay = data.deltaDisplay;
    let scoreBreakdown = data.scoreBreakdown;
    let v3 = data.v3;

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
        // v3: the headline is now this engine's own number, so the sample line beneath it must
        // count this engine's answers, never the all-engine total (R3-U4).
        const tile = data.v3?.roster.find((t) => t.engine === platformKey);
        if (data.v3 && (platformScore?.hasData === false || platformScore?.score == null)) {
          // v3: an entitled engine with no analysed answer in the window has no
          // number. Not a zero, not the headline score either (U11). The reason is worded off the
          // tile's stored-answer count so it cannot contradict the sample line above it (R4-U2).
          scoreDisplay = null;
          confidence = {
            tier: "low",
            message: engineFilterNoScoreMessage({
              label: platformLabel(platform),
              sampleCount: tile?.sampleCount ?? 0,
              hasAnalysedData: platformScore?.hasData === true,
            }),
          };
          deltaDisplay = { value: null, label: "flat" };
          trend = [];
        }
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
        if (data.v3 && tile) {
          v3 = { ...data.v3, engineFilter: { engine: tile.engine, label: tile.label, sampleCount: tile.sampleCount } };
        }
        topics = buildTopicsFromPromptRows(
          promptAnalysis.map((row) => ({
            topic: row.topic,
            mentioned: row.mentioned,
            score: row.score,
          }))
        );
      } else {
        // This engine has never been asked anything, so there is no number.
        // Zeroing the score read as "you scored zero on Perplexity" when the
        // truth is that no scan ever went there. A null display on a low
        // confidence tier makes the score card print the reason instead.
        scoreDisplay = null;
        confidence = {
          tier: "low",
          message: `${platformLabel(platform)} is not connected, no scan has ever queried it.`,
        };
        deltaDisplay = { value: null, label: "flat" };
        trend = [];
        promptAnalysis = [];
        topics = [];
        matrixValues = matrixValues.map((row) => row.map(() => null));
      }
    }

    return {
      ...data,
      score,
      scoreDisplay,
      confidence,
      trend,
      delta,
      deltaDisplay,
      scoreBreakdown,
      topics,
      promptAnalysis,
      matrix: { ...data.matrix, values: matrixValues },
      ...(v3 ? { v3 } : {}),
    };
  }, [data, platform, topic]);

  const filteredTileReason =
    platform !== "all" && data?.v3
      ? tileReasonCopy(data.v3.roster.find((t) => t.engine === platform)?.reason)
      : null;
  const platformNote =
    filteredTileReason
      ? `${platformLabel(platform)}: ${filteredTileReason} Nothing here is a zero, it is an absence.`
      : platform !== "all" && data && !isPlatformConnected(platform, data.activePlatforms)
      ? `${platformLabel(platform)} is not wired up yet, so these cards have nothing to show for it. Nothing here is a zero, it is an absence.`
      : platform !== "all" && data?.v3 && !(v3FilterRoster?.observedEngines ?? []).includes(platform)
        ? `${platformLabel(platform)} has no stored answer in this window yet, so these cards have nothing to show for it. Nothing here is a zero, it is an absence.`
        : null;

  const visibilitySubtitle = data
    ? data.activePlatforms.length > 0
      ? data.v3
        ? data.v3.sampleCount === 0
          ? `AI visibility for ${data.brandName}, monitored on ${listSentence(data.activePlatforms)}. No answer is stored yet; an engine with no stored answer in the window is left out of the numbers, never counted as a zero.`
          : `AI visibility for ${data.brandName}, collected from ${listSentence(data.activePlatforms)}. An engine with no stored answer in the window is left out of the numbers, never counted as a zero.`
        : `AI visibility for ${data.brandName}, measured on ${listSentence(data.activePlatforms)}. Engines we don't query are left out of the numbers, never counted as a zero.`
      : data.v3
        ? `AI visibility for ${data.brandName}. No engine is on the roster yet; check Workspace, Alerts for engine status.`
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
      // A gateway timeout answers with HTML, and parsing it first turned a
      // real 504 into "Unexpected token <", which nobody can act on.
      const json = (await res.json().catch(() => null)) as
        | { error?: string; message?: string; dashboard?: unknown; batchId?: string; queued?: boolean; kind?: string }
        | null;
      if (!res.ok) {
        if (res.status === 401) {
          redirectToAuth();
          return;
        }
        // 402 (quota / entitlement) and 409 (a batch is already open) carry
        // the server's own sentence in `message`; `error` is the machine code
        // ("quota_exhausted") and must never be the banner text (U1).
        throw new Error(json?.message ?? json?.error ?? `Scan failed (HTTP ${res.status})`);
      }
      // v3: 202 + batchId means the run is queued; the polling effect takes
      // over and clears `scanning` when the batch settles.
      if (res.status === 202 && typeof json?.batchId === "string" && json.batchId) {
        setBatchProgress(null);
        setBatchError(null);
        setBatchStripHidden(false);
        setBatchRefreshed(false);
        batchWorkspace.current = workspaceSlug;
        setActiveBatchId(json.batchId);
        // The quota line refreshes with the next dashboard load, which can be
        // 20 minutes away; count the run now so the hint is not stale (U14).
        // Onboarding runs are quota-exempt.
        if (json.kind !== "onboarding") {
          setData((current) =>
            current?.v3
              ? {
                  ...current,
                  v3: {
                    ...current.v3,
                    onDemand: {
                      ...current.v3.onDemand,
                      used: Math.min(current.v3.onDemand.limit, current.v3.onDemand.used + 1),
                    },
                  },
                }
              : current
          );
        }
        return;
      }
      if (json?.dashboard) setData(json.dashboard as DashboardPayload);
      else await loadDashboard(workspaceSlug);
      setScanning(false);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : "Failed to run scan");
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
  // v3 on-demand quota: the Run Now button says how many runs are left and is
  // disabled with that reason at zero. Legacy workspaces have no quota line.
  const onDemand = onDemandCopy(data?.v3?.onDemand ?? null);
  const launchState: LaunchScreenState =
    appScreen === "launch" ? "launch" : appScreen === "leaving" ? "leaving" : "hidden";

  // Run now sits in the topbar on every page, but the only surface that ever
  // printed its error was the Visibility block: a failed scan started from
  // Workspace → Billing used to disappear without a word.
  const visibilityBlockOnScreen =
    kickoffWaiting || (activeNav === "insights" && activeTab === "visibility");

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
            <p className="dash-page-sub" style={{ color: "var(--neg)" }}>{scanError}</p>
          ) : null}
          {viewData.v3 ? (
            <p className="dash-scan-note">
              {viewData.v3.cadenceCopy}
              {viewData.lastScanAt ? ` · latest answer ${new Date(viewData.lastScanAt).toLocaleString()}` : ""}
              {onDemand ? ` · ${onDemand.text}` : ""}
            </p>
          ) : viewData.lastScanAt ? (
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
            methodChanges={viewData.v3?.methodChanges ?? []}
          />
          <IndustryRankingCard rows={viewData.ranking} onViewAll={() => openHubTab("insights", "competitors")} />
        </div>
        <PromptPerformanceCard
          rows={viewData.promptAnalysis}
          brandName={viewData.brandName}
        />
        <LLMMatrixCard
          activePlatforms={viewData.matrix.platforms}
          brands={viewData.matrix.brands}
          values={viewData.matrix.values}
          matrixReady={viewData.matrixReady}
          roster={viewData.v3?.roster ?? null}
          windowDays={viewData.v3?.windowDays ?? null}
        />
        <VisibilityQuadrant quadrant={viewData.quadrant} />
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
              <p key={stage} className="dash-page-sub" style={{ color: index === kickoffStage ? "var(--ink-900)" : "var(--ink-500)", fontWeight: index === kickoffStage ? 600 : 400, margin: "4px 0" }}>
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
                        ? `✓ Mentioned${event.position ? `, recommended #${event.position}` : ""}`
                        : "✗ Not mentioned in this answer"}
                    </span>
                  </span>
                </div>
              ))}
          </div>
        )}
        <p className="dash-page-sub">Usually ready in 2 to 3 minutes, every answer lands here as it arrives. You can leave this page; the scan keeps running.</p>
      </div>
    ) : (
      <div className="dash-stub">
        <h1 className="dash-page-title">{kickoffTimedOut ? "Scan is taking longer than expected" : "No scans yet"}</h1>
        <p className="dash-page-sub">
          {kickoffTimedOut
            ? "Your first scan hasn't finished yet, run a fresh check or check back shortly."
            : "Run your first scan to populate visibility cards with live results."}
        </p>
        {scanError ? <p className="dash-page-sub" style={{ color: "var(--neg)" }}>{scanError}</p> : null}
        <button type="button" className="dash-btn dash-btn-primary" onClick={handleRunNow} disabled={scanning}>
          {scanning ? "Scanning…" : FRESH_CHECK_LABEL}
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
            : activeTab === "mentions" ? <MentionsPanel v3={data?.v3 ?? null} brandName={data?.brandName ?? brandName} />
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
                {promptsSub === "tracked" ? (
                  <>
                    <YourPromptsPanel
                      onOpenRecommendations={() => openHubTab("actions", "recommendations")}
                    />
                    {data?.v3 ? (
                      <BrandBattleCard battle={data.v3.brandBattle} brandName={data.brandName} />
                    ) : null}
                  </>
                ) : (
                  <PromptResearchPanel />
                )}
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
          {activeTab === "brand" ? <BrandPanel plan={plan} />
            : activeTab === "team" ? <TeamPanel />
            : activeTab === "billing" ? <BillingPanel />
            : activeTab === "integrations" ? (
              <IntegrationsPanel
                roster={data?.v3?.roster ?? null}
                cadenceCopy={data?.v3?.cadenceCopy ?? null}
                onOpenBilling={() => openHubTab("workspace", "billing")}
              />
            )
            : activeTab === "alerts" ? <AlertsPanel />
            : activeTab === "methodology" ? (
              <MethodologyPanel
                v3={data?.v3 ?? null}
                plan={plan}
                onOpenBrandSettings={() => openHubTab("workspace", "brand")}
              />
            )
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
                viewData?.v3?.configuredPromptCount ?? (viewData
                  ? new Set(viewData.promptAnalysis.map((p) => p.prompt)).size
                  : null)
              }
              promptsQuota={promptQuotaForPlan(plan)}
              onUpgrade={() => openHubTab("workspace", "billing")}
            />
            <div className="dash-content">
              <Topbar
                dateRange={dateRange}
                minimumWindowDays={data?.v3 ? v3LimitsForPlan(plan).windowDays : undefined}
                platform={platform}
                activePlatforms={engineRoster}
                topic={topic}
                topicOptions={topicOptions}
                roster={v3FilterRoster}
                // A batch adopted from the payload (onboarding, or one started
                // in another tab) is as open as one started here (U14).
                scanning={scanning || Boolean(activeBatchId)}
                queuedLabel={data?.v3 || pipeline === "v3" ? "Run queued" : null}
                runNowHint={[onDemand?.text, FRESH_CHECK_BLURB].filter(Boolean).join(" ") || null}
                runNowDisabledReason={onDemand?.exhausted ? onDemand.text : null}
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
                {activeBatchId || (batchProgress && !batchStripHidden) || batchError ? (
                  !batchStripHidden ? (
                    <BatchProgressStrip
                      batchId={activeBatchId ?? batchProgress?.batchId ?? ""}
                      progress={batchProgress}
                      error={batchError}
                      refreshed={batchRefreshed}
                      onDismiss={
                        activeBatchId
                          ? undefined
                          : () => {
                              setBatchStripHidden(true);
                              setBatchError(null);
                            }
                      }
                    />
                  ) : null
                ) : null}
                {scanError && !visibilityBlockOnScreen ? (
                  <div className="dash-goalbar" role="alert">
                    <span className="dash-goalbar-icon" aria-hidden>
                      ⚠
                    </span>
                    <div className="dash-goalbar-main">
                      <b style={{ color: "var(--neg)" }}>
                        That scan didn&apos;t run
                      </b>
                      <span>{scanError}</span>
                    </div>
                    <button
                      type="button"
                      className="dash-goalbar-dismiss"
                      aria-label="Dismiss scan error"
                      onClick={() => setScanError(null)}
                    >
                      ×
                    </button>
                  </div>
                ) : null}
                {data && !data.v3 && data.scanCount > 0 && data.scanCount < 3 ? (
                  <div className="dash-goalbar">
                    <span className="dash-goalbar-icon" aria-hidden>
                      📍
                    </span>
                    <div className="dash-goalbar-main">
                      <b>
                        This is your baseline, scan {data.scanCount} of 3
                      </b>
                      <span>
                        One scan is a snapshot. Trends, week-over-week arrows
                        and prompt grades unlock at scan 3, we don&apos;t draw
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
                !data.v3 &&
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
                        days old, scans don&apos;t run automatically
                      </b>
                      <span>
                        Run a fresh check to refresh. We recommend one scan a week
                        so your trend line stays honest.
                      </span>
                    </div>
                    <button
                      type="button"
                      className="dash-btn dash-btn-primary"
                      onClick={handleRunNow}
                      disabled={scanning}
                    >
                      {scanning ? "Scanning…" : FRESH_CHECK_LABEL}
                    </button>
                  </div>
                ) : null}
                {workspaceGoal &&
                !goalBarDismissed &&
                !(data && !data.v3 && data.scanCount > 0 && data.scanCount < 3) &&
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
