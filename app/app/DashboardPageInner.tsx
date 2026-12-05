"use client";

import { FRESH_CHECK_BLURB, FRESH_CHECK_LABEL } from "@/lib/visibility/v3/ui-labels";
import { LaunchScreen, type LaunchScreenState } from "@/app/components/launch/LaunchScreen";
import { PromptPerformanceCard } from "@/app/components/dashboard/PromptPerformanceCard";
import { PromptsSection } from "@/app/components/dashboard/PromptsSection";
import { CompetitorsPanel } from "@/app/components/dashboard/CompetitorsPanel";
import { SourcesPanel } from "@/app/components/dashboard/SourcesPanel";
import { SiteHealthPanel } from "@/app/components/dashboard/SiteHealthPanel";
import { OpportunitiesPanel } from "@/app/components/dashboard/OpportunitiesPanel";
import { TasksPanel } from "@/app/components/dashboard/TasksPanel";
import { InsightsPanel } from "@/app/components/dashboard/InsightsPanel";
import { BillingPanel } from "@/app/components/dashboard/BillingPanel";
import {
  type BatchProgressPayload,
} from "@/app/components/dashboard/BatchProgressStrip";
import { PaywallGate } from "@/app/components/dashboard/PaywallGate";
import { PlanStatusCard } from "@/app/components/ds/PlanStatusCard";
import type { FreeScanSummary } from "@/lib/billing/free-scans";
import { freeScanAllowance } from "@/lib/billing/free-scans-ui";
import { MentionsPanel } from "@/app/components/dashboard/MentionsPanel";
import { Icon } from "@/app/components/ds/Icon";
import { ctaLabels, useRecommendations } from "@/app/components/ds/data";
import { MAX_CUSTOM_DAYS, PERIOD_PRESETS } from "@/lib/period-range";
import { OverviewPage, OverviewSkeletonDs } from "@/app/components/ds/pages/OverviewPage";
import { VisibilityPageDs } from "@/app/components/ds/pages/VisibilityPage";
import {
  AppSidebar,
  CommandPalette,
  NAV_GROUPS,
  NAV_SETTINGS,
  PageHeader,
  Wallpaper,
  type HeaderFilter,
  type NavTarget,
  type PaletteAction,
  type PeriodControl,
} from "@/app/components/ds/shell";
import {
  Button,
  Card,
  CardHead,
  ChipGroup,
  EmptyState,
  EngineMark,
  PrimaryButton,
  PrimaryCta,
  Skeleton,
  Tag,
  type MenuItem,
} from "@/app/components/ds/ui";
import { ProfilePanel } from "@/app/components/dashboard/ProfilePanel";
import { BrandPanel } from "@/app/components/dashboard/BrandPanel";
import { TeamPanel } from "@/app/components/dashboard/TeamPanel";
import { IntegrationsPanel } from "@/app/components/dashboard/IntegrationsPanel";
import {
  buildTopicFilterOptions,
  buildTopicsFromPromptRows,
  buildPlatformFilterOptions,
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
  isDashboardNavId,
} from "@/lib/launchpad";
import { clearWorkspaceMeCache, fetchWorkspaceMe } from "@/lib/workspace-me-client";
import { apiFetch, getApiBase, redirectToAuth, visibilityApiFetch } from "@/lib/auth-client";
import { signOutClient } from "@/lib/supabase/browser";
import { OPEN_RUN_STATUSES } from "@/lib/visibility/v3/constants";
import { engineFilterNoScoreMessage, onDemandCopy } from "@/lib/visibility/v3/ui-labels";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

type AppScreen = "launch" | "leaving" | "dash";

/** v3 batch polling: every 4 s, give up after 20 minutes. */
const LIVE_FEED_MAX_MS = 6 * 60_000;
const BATCH_POLL_MS = 4_000;
const BATCH_POLL_MAX_MS = 20 * 60_000;

interface WorkspaceAccessSummary {
  active: boolean;
  accessState: string;
  source: string;
  trialEndsAt: string | null;
  graceEndsAt: string | null;
  enforcementAvailable: boolean;
  isDryRun?: boolean;
  /** Free trial scans (day 0 + day 7); null when unreadable, absent on an older server. */
  freeScans?: FreeScanSummary | null;
}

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
  const topicDetail = searchParams.get("topicDetail");
  const [appScreen, setAppScreen] = useState<AppScreen>(
    isDashboardNavId(initialSection) ? "dash" : "launch"
  );
  const [activeNav, setActiveNav] = useState(
    isDashboardNavId(initialSection) ? initialSection : "overview"
  );
  const [activeTab, setActiveTab] = useState(() => resolveTab(initialSection, initialTab));
  const [dateRange, setDateRange] = useState<DateRange>("7d");
  // The default v3 request keeps its published/latest-scan reporting scope.
  // Presets and custom dates are explicit rolling-window choices.
  const [period, setPeriod] = useState<string>("");
  const [secondaryPeriod, setSecondaryPeriod] = useState<string>("7");
  const [customRange, setCustomRange] = useState<{ from: string; to: string } | null>(null);
  const [platform, setPlatform] = useState<PlatformFilter>("all");
  const [topic, setTopic] = useState<TopicFilter>("all");
  const [scanning, setScanning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [workspaceSlug, setWorkspaceSlug] = useState<string>("");
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [userEmail, setUserEmail] = useState("");
  const [workspaceLabel, setWorkspaceLabel] = useState("Workspace");
  const [brandName, setBrandName] = useState("");
  const [plan, setPlan] = useState("standard");
  const [workspaceAccess, setWorkspaceAccess] = useState<WorkspaceAccessSummary | null>(null);
  // Re-read plan and free-scan state (after a scan starts, settles or is refused). Best effort:
  // a failed read keeps the last known state rather than inventing one.
  const refreshAccess = useCallback(async () => {
    try {
      const res = await fetchWorkspaceMe({ fresh: true });
      if (!res.ok) return;
      const me = res.data as { access?: unknown };
      if (me?.access && typeof me.access === "object") setWorkspaceAccess(me.access as WorkspaceAccessSummary);
    } catch {
      // keep the last known state
    }
  }, []);
  // Which pipeline this workspace reads, from /api/workspace/me. The legacy
  // kickoff narration (stages, "2 to 3 minutes") must never run on v3, where a
  // batch has its own progress strip (U25).
  const [pipeline, setPipeline] = useState<"v3" | "legacy" | null>(null);
  const [activePlatforms, setActivePlatforms] = useState<string[]>([]);
  const [sideCollapsed, setSideCollapsed] = useState(false);
  // v3 queued batch (Run Now answered 202, or the payload carries an open
  // onboarding batch): polled until it settles, then the dashboard refetches.
  // No progress box on screen; the top bar shows the scanning state.
  const [activeBatchId, setActiveBatchId] = useState<string | null>(null);
  // The workspace a batch belongs to; a workspace switch must not keep polling
  // the previous workspace's batch (U15).
  const batchWorkspace = useRef<string | null>(null);
  // Batches this tab already watched to the end; never re-adopt one from a
  // refetched payload that still lists it.
  const settledBatchIds = useRef<Set<string>>(new Set());

  useEffect(() => {
    try {
      if (window.matchMedia("(max-width: 720px)").matches || window.localStorage.getItem("adein:sidebar") === "collapsed") {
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
        window.localStorage.setItem("adein:sidebar", next ? "collapsed" : "open");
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
      params.delete("topicDetail");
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

  const openTopicDetails = useCallback(
    (topicName: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("section", "insights");
      params.set("tab", "visibility");
      params.set("topicDetail", topicName);
      router.replace(`/app?${params.toString()}`, { scroll: false });
    },
    [router, searchParams]
  );

  const closeTopicDetails = useCallback(() => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("topicDetail");
    router.replace(`/app?${params.toString()}`, { scroll: false });
  }, [router, searchParams]);

  // Post-login transition only: the orbit no longer offers a category
  // choice (the sidebar already lists every page), so it always opens on
  // Overview once the mark has spun for a beat.
  const enterDashboardFromLaunch = useCallback(() => {
    const tab = defaultTabFor("overview");
    setActiveNav("overview");
    setActiveTab(tab ?? "");
    setAppScreen("leaving");
    window.setTimeout(() => {
      setAppScreen("dash");
      updateNavInUrl("overview", tab);
    }, 480);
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
        const res = await fetchWorkspaceMe();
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
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const me = res.data as any;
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
        if (email) {
          setUserEmail(email);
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

  // Mid-scan refreshes can overlap; only the newest request may write the payload, so a slow
  // earlier response never overwrites a newer one.
  const loadSeq = useRef(0);
  async function loadDashboard(slug: string, options?: { quiet?: boolean }) {
    const seq = ++loadSeq.current;
    if (!options?.quiet) setLoading(true);
    setError(null);
    try {
      const windowDays = dateRangeToWindowDays(dateRange);
      const apiBase = getApiBase();
      const periodQuery =
        period === "custom" && customRange
          ? `&from=${customRange.from}&to=${customRange.to}`
          : period
            ? `&period=${period}`
            : "";
      const dashboardPath = apiBase
        ? `/v1/dashboard?workspaceSlug=${encodeURIComponent(slug)}&windowDays=${windowDays}${periodQuery}`
        : `/api/dashboard?workspaceSlug=${encodeURIComponent(slug)}&windowDays=${windowDays}${periodQuery}`;
      const res = await visibilityApiFetch(dashboardPath);
      const json = await res.json();
      if (seq !== loadSeq.current) return;
      if (!res.ok) {
        if (res.status === 401) {
          redirectToAuth();
          return;
        }
        if (res.status === 404) {
          if (!options?.quiet) setData(null);
          return;
        }
        throw new Error(json.error ?? "Failed to load dashboard");
      }
      setData(json as DashboardPayload);
      setWorkspaceLabel(String(json.brandName ?? workspaceSlug));
      if (json.brandName) setBrandName(String(json.brandName));
    } catch (err) {
      if (seq !== loadSeq.current) return;
      // A background refresh that fails keeps the dashboard on screen; the next one tries again.
      if (options?.quiet) return;
      setError(err instanceof Error ? err.message : "Failed to load dashboard");
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }

  // The batch poll below is set up once per batch; it calls through this ref so a refresh always
  // uses the current date range and filters, not the ones from when polling started.
  const loadDashboardRef = useRef(loadDashboard);
  useEffect(() => {
    loadDashboardRef.current = loadDashboard;
  });

  useEffect(() => {
    if (!workspaceSlug) return;
    void loadDashboard(workspaceSlug);
  // Engine and topic filters apply on the client (viewData); the request does not carry them, so
  // changing one must not refetch the same payload.
  }, [workspaceSlug, dateRange, period, customRange]);

  // Adopt an open batch the read model reports (the onboarding first scan is
  // queued before this page ever mounts), unless this tab already saw it end.
  useEffect(() => {
    const open = data?.v3?.activeBatch;
    if (!open || open.settled || activeBatchId) return;
    // A payload still belonging to the previous workspace must not seed a batch for this one.
    if (data?.workspaceSlug && data.workspaceSlug !== workspaceSlug) return;
    if (settledBatchIds.current.has(open.batchId)) return;
    batchWorkspace.current = data?.workspaceSlug ?? workspaceSlug;
    setActiveBatchId(open.batchId);
  }, [data, activeBatchId, workspaceSlug]);

  // Switching workspace drops any batch state that belonged to the previous one.
  const previousSlug = useRef<string>("");
  useEffect(() => {
    if (previousSlug.current && previousSlug.current !== workspaceSlug) {
      setActiveBatchId(null);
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
    // Engines finish at different times. Each time another one finishes, refetch quietly so its
    // tile shows the new result without waiting for the whole scan. Starting at -1 makes the first
    // poll refresh once too, so the cards switch to "Updating" as soon as the scan is running.
    let finishedRuns = -1;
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
        void loadDashboardRef.current(workspaceSlug, { quiet: true });
      }
      // A settled batch may have used a free scan: the plan card re-reads its counts.
      void refreshAccess();
    };
    const poll = async () => {
      if (stopped) return;
      if (Date.now() - startedAt > BATCH_POLL_MAX_MS) {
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
          finish(false);
          return;
        }
        if (!res.ok) return; // 5xx: transient, try again next tick
        const json = (await res.json()) as BatchProgressPayload & { settled?: boolean };
        if (json.done || json.settled) {
          finish(true);
          return;
        }
        const finished = (json.runs ?? []).filter((run) => !(OPEN_RUN_STATUSES as readonly string[]).includes(run.status)).length;
        if (finished !== finishedRuns) {
          finishedRuns = finished;
          void loadDashboardRef.current(workspaceSlug, { quiet: true });
        }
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
  }, [activeBatchId, workspaceSlug, refreshAccess]);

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
  const [kickoffStage, setKickoffStage] = useState(0);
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
  // The live feed stops for good after LIVE_FEED_MAX_MS: no first scan takes longer, and a hint
  // with no scan behind it must not keep a 3-second poll running for the life of the tab.
  const [liveFeedExpired, setLiveFeedExpired] = useState(false);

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
    // Only once /me has said "legacy": while the pipeline was still unknown (null) this polled a
    // v3 workspace too, and with no data it polled every 3s for as long as the tab stayed open.
    pipeline === "legacy" &&
    // The 6-minute expiry ends a hint-only poll. Once a run was started here or live events
    // arrived, the evidence timer below (kickoffTimedOut) decides instead, so a running first
    // scan never loses its screen early, and a later Run Now in this tab polls again.
    (!liveFeedExpired || scanning || liveEvents.length > 0) &&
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
    const expiry = window.setTimeout(() => setLiveFeedExpired(true), LIVE_FEED_MAX_MS);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.clearTimeout(expiry);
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
      "Computing your visibility…",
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

  const dateRangeLabel = data?.v3 ? (data.v3.reportingScope?.label ?? `Last ${data.v3.windowDays} days`) :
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
    let v3 = data.v3;

    if (topic !== "all") {
      const selected = data.topics.find((row) => row.id === topic);
      topics = selected ? [selected] : [];
      promptAnalysis = data.promptAnalysis.filter((row) => row.topic === selected?.name);
    }

    const platformKey = platformFilterKey(platform);
    if (platformKey) {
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
        // The headline remains a scoped current figure; this is a real historical series for the
        // selected engine. One scan renders one observation, and later scans append naturally.
        trend = data.engineTrends?.[platformKey] ?? [];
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
      topics,
      promptAnalysis,
      matrix: { ...data.matrix, values: matrixValues },
      ...(v3 ? { v3 } : {}),
    };
  }, [data, platform, topic]);

  // Design system (design-system/, the approved Claude Design handoff): every page renders inside
  // the new shell with its own two-row header. Data logic above is unchanged.
  const busy = scanning || Boolean(activeBatchId);
  const windowDays = data?.v3?.windowDays ?? dateRangeToWindowDays(dateRange);
  const { state: recState, reload: reloadRecs } = useRecommendations(workspaceSlug, data?.lastScanAt ?? null);
  const recs = useMemo(() => {
    if (recState.status !== "ok") return null;
    if (data?.v3 && period === "custom" && !(activeNav === "actions" && activeTab === "recommendations")) return recState.data;
    const days = data?.v3
      ? activeNav === "actions" && activeTab === "recommendations"
        ? Number(secondaryPeriod)
        : Number(period) || data.v3.windowDays
      : dateRangeToWindowDays(dateRange);
    const since = Date.now() - days * 86_400_000;
    return recState.data.filter((r) => !r.lastSeenAt || new Date(r.lastSeenAt).getTime() >= since);
  }, [recState, data?.v3, period, secondaryPeriod, dateRange, activeNav, activeTab]);
  const [compare, setCompare] = useState(true);

  const periodControl: PeriodControl = data?.v3
    ? {
        kind: "select",
        value: period,
        options: [
          { value: "", label: data.v3.reportingScope?.label ?? `Reporting period, ${data.v3.windowDays} days` },
          ...PERIOD_PRESETS.map((n) => ({ value: String(n), label: `Last ${n} days` })),
          ...(period === "custom" && customRange ? [{ value: "custom", label: customRangeLabel(customRange) }] : []),
        ],
        onChange: (v) => {
          if (v === "custom") return;
          setPeriod(v);
          setCustomRange(null);
        },
        custom: {
          from: customRange?.from ?? "",
          to: customRange?.to ?? "",
          maxDays: MAX_CUSTOM_DAYS,
          onApply: (from, to) => {
            setCustomRange({ from, to });
            setPeriod("custom");
          },
        },
      }
    : {
        kind: "select",
        value: dateRange,
        options: DATE_RANGE_OPTIONS.map((o) => ({ value: o.value, label: o.label.replace("Last ", "") })),
        onChange: (v) => setDateRange(v as DateRange),
      };

  const secondaryPeriodControl: PeriodControl = {
    kind: "select",
    value: secondaryPeriod,
    options: PERIOD_PRESETS.map((n) => ({ value: String(n), label: `Last ${n} days` })),
    onChange: setSecondaryPeriod,
  };

  const engineControl = {
    value: platform as string,
    // Engines that are not connected are not filters; they stay out of the chip row.
    options: buildPlatformFilterOptions(engineRoster, v3FilterRoster ?? undefined)
      .filter((o) => !o.disabled || o.value === platform)
      .map((o) => ({
      value: o.value as string,
      label: o.value === "all" ? "All engines" : o.label,
      disabled: o.disabled,
      title: o.disabled ? `${o.label}: no stored answers in this period` : undefined,
    })),
    onChange: (v: string) => setPlatform(v as PlatformFilter),
  };

  const topicFilter: HeaderFilter[] =
    topicOptions.length > 1
      ? [
          {
            id: "topic",
            label: "Topic",
            value: topic,
            options: topicOptions.map((o) => ({ value: o.value as string, label: o.value === "all" ? "All topics" : o.label })),
            onChange: (v) => setTopic(v as TopicFilter),
            extra: [{ id: "manage", label: "Manage topics…", onSelect: () => openHubTab("actions", "prompts") }],
          },
        ]
      : [];

  // Without an active plan the paid monthly quota means nothing: the free-scan state decides what the
  // Run Now control says and whether it is enabled (G8). The server re-checks on every click.
  const noActivePlan = Boolean(
    workspaceAccess && workspaceAccess.enforcementAvailable && !workspaceAccess.active && !workspaceAccess.isDryRun
  );
  const runAllowance = noActivePlan
    ? freeScanAllowance(workspaceAccess?.freeScans ?? null)
    : onDemandCopy(data?.v3?.onDemand ?? null);
  const freshHint = [runAllowance?.text, FRESH_CHECK_BLURB].filter(Boolean).join(" ") || null;
  const runMenu: MenuItem[] = [
    {
      id: "fresh",
      label: busy ? (data?.v3 || pipeline === "v3" ? "Run queued" : "Checking…") : FRESH_CHECK_LABEL,
      icon: "refresh",
      hint: runAllowance?.exhausted ? runAllowance.text : freshHint,
      disabled: busy || Boolean(runAllowance?.exhausted),
      onSelect: () => void handleRunNow(),
    },
  ];

  const recCta =
    recs !== null ? (
      (() => {
        const labels = ctaLabels(recs);
        return (
          <PrimaryCta
            count={recs.length}
            restLabel={labels.rest}
            rollLabel={labels.roll}
            ariaLabel={labels.aria}
            onClick={() => openHubTab("actions", "recommendations")}
          />
        );
      })()
    ) : null;

  function pageHeader(
    title: string,
    opts: { period?: boolean; engines?: boolean; topic?: boolean; compare?: boolean; primary?: ReactNode; menu?: MenuItem[] | null } = {}
  ) {
    return (
      <PageHeader
        title={title}
        updatedAt={data?.lastScanAt ?? null}
        workspaceKey={workspaceSlug}
        primary={opts.primary}
        period={opts.period
          ? data?.v3 && ((activeNav === "insights" && activeTab === "sources") || (activeNav === "actions" && activeTab === "recommendations"))
            ? secondaryPeriodControl
            : periodControl
          : null}
        engines={opts.engines ? engineControl : null}
        filters={opts.topic ? topicFilter : []}
        compare={opts.compare ? { on: compare, onToggle: () => setCompare((c) => !c) } : null}
        menu={opts.menu === null ? [] : opts.menu ?? runMenu}
      />
    );
  }

  const goTo = (target: NavTarget) => {
    if (target.tab) openHubTab(target.hub, target.tab);
    else handleNavChange(target.hub);
    if (window.matchMedia("(max-width: 720px)").matches) setSideCollapsed(true);
  };

  const paletteActions: PaletteAction[] = [
    ...(recs && recs.length > 0
      ? [{ id: "top-rec", label: "Start top recommendation", icon: "bulb" as const, section: "Actions" as const, run: () => openHubTab("actions", "recommendations") }]
      : []),
    { id: "run", label: FRESH_CHECK_LABEL, icon: "refresh", section: "Actions", run: () => void handleRunNow() },
    { id: "add-competitor", label: "Add a competitor", icon: "plus", section: "Actions", run: () => openHubTab("insights", "competitors") },
    ...[...NAV_GROUPS.flatMap((g) => g.items), NAV_SETTINGS].map((n) => ({
      id: `go-${n.id}`,
      label: n.label,
      icon: n.icon,
      section: "Jump to" as const,
      run: () => goTo(n),
    })),
  ];

  async function handleRunNow() {
    if (!workspaceSlug) return;
    // Every entry point (menu, palette, empty states) shares the menu's guard: no run while one is
    // open or the on-demand quota is used up.
    if (scanning || activeBatchId || runAllowance?.exhausted) return;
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
        batchWorkspace.current = workspaceSlug;
        setActiveBatchId(json.batchId);
        if (noActivePlan) void refreshAccess();
        // The quota line refreshes with the next dashboard load, which can be
        // 20 minutes away; count the run now so the hint is not stale (U14).
        // Onboarding runs are quota-exempt.
        // Free scans (unpaid) are not Run Now checks either; the plan card counts those.
        if (json.kind !== "onboarding" && !noActivePlan) {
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
      // A refusal can mean the free-scan state moved on (another tab, day 7 passed): re-read it.
      if (noActivePlan) void refreshAccess();
    }
  }

  async function handleLogout() {
    try {
      clearWorkspaceMeCache();
      await apiFetch("/api/auth/logout", { method: "POST" });
      await signOutClient();
    } finally {
      router.replace("/auth");
      router.refresh();
    }
  }

  const launchState: LaunchScreenState =
    appScreen === "launch" ? "launch" : appScreen === "leaving" ? "leaving" : "hidden";
  const onDemand = runAllowance;

  const visibilityBlockOnScreen =
    kickoffWaiting || (activeNav === "insights" && activeTab === "visibility");

  const billingActive = activeNav === "workspace" && activeTab === "billing";
  const showPaywall =
    workspaceAccess &&
    workspaceAccess.enforcementAvailable &&
    workspaceAccess.accessState !== "active" &&
    // Dry-run brands have no subscription layer: no paywall, no trial banner.
    !workspaceAccess.isDryRun &&
    !billingActive;
  // Locked (free trial or lapsed): a non-blocking plan card on every section instead of the old
  // full-screen overlay, so the user can read their data and watch the first scan (G2). Grace and
  // cancel-at-period-end keep their existing banners.
  const showPlanCard = Boolean(showPaywall && workspaceAccess && !workspaceAccess.active);

  const firstScanRunning = (
    <>
      {pageHeader("Overview", { menu: null })}
      <Card still>
        <CardHead
          title="Your first AI visibility check is running"
          sub={workspaceGoal ? `Set up for ${workspaceGoal}` : undefined}
        />
        {liveEvents.length === 0 ? (
          <ol className="ds-activity">
            {KICKOFF_STAGES.map((stage, index) => (
              <li key={stage}>
                <span className={`ds-activity__dot${index === kickoffStage ? " is-new" : ""}`} aria-hidden="true" />
                <div className="ds-activity__body">
                  <span style={{ color: index <= kickoffStage ? "var(--text-1)" : "var(--text-3)" }}>{stage}</span>
                  {index < kickoffStage ? <span className="ds-activity__meta">Done</span> : null}
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <div className="ds-actions">
            <div className="ds-stats">
              <div className="ds-stat">
                <span className="ds-stat__label">Answers in</span>
                <span className="ds-stat__value">{liveEvents.length}</span>
              </div>
              <div className="ds-stat">
                <span className="ds-stat__label">Mentioned in</span>
                <span className="ds-stat__value">{liveEvents.filter((e) => e.mentioned).length}</span>
              </div>
            </div>
            {[...liveEvents]
              .slice(-8)
              .reverse()
              .map((event) => (
                <div key={event.id} className="ds-action">
                  <EngineMark engine={event.platform} label={event.platform} />
                  <div className="ds-action__main">
                    <span className="ds-action__title">&ldquo;{event.prompt}&rdquo;</span>
                    <span className="ds-action__meta">
                      {event.mentioned ? `Mentioned${event.position ? `, #${event.position}` : ""}` : "Not mentioned"}
                    </span>
                  </div>
                  <Tag tone={event.mentioned ? "up" : "neutral"}>{event.mentioned ? "Mentioned" : "Missed"}</Tag>
                </div>
              ))}
          </div>
        )}
        <p className="ds-note" title="Every answer lands here as it arrives. You can leave this page; the check keeps running.">
          Usually ready in 2 to 3 minutes
        </p>
      </Card>
    </>
  );

  const noScan = (title: string) => (
    <>
      {pageHeader(title, { menu: null })}
      <Card still>
        <EmptyState
          size="page"
          icon="eye"
          title={kickoffTimedOut ? "Your first check is taking longer than expected" : "No checks yet"}
          action={
            <PrimaryButton icon="refresh" onClick={() => void handleRunNow()} disabled={busy}>
              {busy ? "Checking" : FRESH_CHECK_LABEL}
            </PrimaryButton>
          }
        >
          {kickoffTimedOut ? "Run a fresh check or come back shortly." : "Run your first check to see how AI answers mention you."}
        </EmptyState>
      </Card>
    </>
  );

  function legacy(node: ReactNode) {
    return <div className="ds-legacy">{node}</div>;
  }

  function renderPage(): ReactNode {
    // First-scan wait wins over every section: the live feed must greet the user wherever they land.
    if (kickoffWaiting) return firstScanRunning;

    const isOverview = activeNav === "overview";
    const isVisibility = activeNav === "insights" && activeTab === "visibility";

    if (loading) {
      return (
        <>
          {pageHeader(pageTitle(activeNav, activeTab), { menu: null })}
          {isOverview ? <OverviewSkeletonDs /> : <PageSkeleton />}
        </>
      );
    }
    if (error) {
      return (
        <>
          {pageHeader(pageTitle(activeNav, activeTab), { menu: null })}
          <Card still>
            <EmptyState
              size="page"
              title="Unable to load the dashboard"
              action={<Button icon="refresh" onClick={() => void loadDashboard(workspaceSlug)}>Retry</Button>}
            >
              {error}
            </EmptyState>
          </Card>
        </>
      );
    }

    if (isOverview) {
      return (
        <>
          {pageHeader("Overview", { period: true, engines: true, topic: true, compare: true, primary: recCta })}
          <OverviewPage
            data={viewData}
            compare={compare}
            windowDays={windowDays}
            periodLabel={dateRangeLabel}
            workspaceKey={workspaceSlug}
            recommendations={recState}
            onOpen={openHubTab}
            onWhyDown={(engine) => {
              setPlatform(engine as PlatformFilter);
              openHubTab("insights", "visibility");
            }}
            onRunCheck={() => void handleRunNow()}
            runBusy={busy}
          />
        </>
      );
    }

    if (isVisibility) {
      if (!viewData) return noScan("Visibility");
      if (topicDetail) {
        return (
          <>
            {pageHeader(`Topic: ${topicDetail}`, { menu: null })}
            {legacy(
              <PromptPerformanceCard
                rows={viewData.promptAnalysis}
                brandName={viewData.brandName}
                detailTopic={topicDetail}
                onOpenTopic={openTopicDetails}
                onBackFromTopic={closeTopicDetails}
              />
            )}
          </>
        );
      }
      return (
        <>
          {pageHeader("Visibility", { period: true, engines: true, topic: true, compare: true })}
          <VisibilityPageDs
            data={viewData}
            compare={compare}
            periodLabel={dateRangeLabel}
            scanError={scanError}
            onDemandText={onDemand?.text ?? null}
            onDismissScanError={() => setScanError(null)}
            onOpen={openHubTab}
            onOpenTopic={openTopicDetails}
          />
        </>
      );
    }

    if (activeNav === "insights") {
      if (activeTab === "competitors") {
        return (
          <>
            {pageHeader("Competitors")}
            {legacy(<CompetitorsPanel />)}
          </>
        );
      }
      if (activeTab === "mentions") {
        return (
          <>
            {pageHeader("Mentions", { period: Boolean(data) })}
            {legacy(
              <MentionsPanel
                v3={data?.v3 ?? null}
                brandName={data?.brandName ?? brandName}
                competitors={(data?.ranking ?? []).filter((r) => !r.isYou).map((r) => r.name)}
              />
            )}
          </>
        );
      }
      if (activeTab === "sources") {
        return (
          <>
            {pageHeader("Sources", { period: true })}
            {legacy(
              <SourcesPanel
                onRunFreshCheck={() => void handleRunNow()}
                windowDays={data?.v3 ? Number(secondaryPeriod) : dateRangeToWindowDays(dateRange)}
              />
            )}
          </>
        );
      }
      if (activeTab === "traffic") {
        return (
          <>
            {pageHeader("AI traffic", { menu: null })}
            {legacy(<InsightsPanel viewData={data} dateRangeLabel={dateRangeLabel} onOpen={openHubTab} />)}
          </>
        );
      }
      return null;
    }

    if (activeNav === "actions") {
      if (activeTab === "recommendations") {
        return (
          <>
            {pageHeader("Recommendations", { period: true })}
            {legacy(
              <OpportunitiesPanel
                  onOpenTasks={() => {
                    void reloadRecs();
                    handleTabChange("tasks");
                  }}
                  dashboard={data}
                  windowDays={data?.v3 ? Number(secondaryPeriod) : dateRangeToWindowDays(dateRange)}
                />
            )}
          </>
        );
      }
      if (activeTab === "tasks") {
        return (
          <>
            {pageHeader("Tasks", { menu: null })}
            {legacy(<TasksPanel onOpen={openHubTab} />)}
          </>
        );
      }
      if (activeTab === "prompts") {
        return (
          <>
            {pageHeader("Prompts")}
            {legacy(
              <PromptsSection
                promptAnalysis={data?.promptAnalysis ?? null}
                lastScanAt={data?.lastScanAt ?? null}
                battle={data?.v3 ? data.v3.brandBattle : null}
                brandName={data?.brandName ?? brandName}
                onOpenRecommendations={() => openHubTab("actions", "recommendations")}
                onUnlock={() => openHubTab("workspace", "billing")}
              />
            )}
          </>
        );
      }
      if (activeTab === "site-health") {
        return (
          <>
            {pageHeader("Site health", { menu: null })}
            {legacy(<SiteHealthPanel onOpenBrand={() => openHubTab("workspace", "brand")} />)}
          </>
        );
      }
      return null;
    }

    if (activeNav === "profile") {
      return (
        <>
          {pageHeader("My profile", { menu: null })}
          {legacy(
            <div className="rd">
              <ProfilePanel brandName={brandName || data?.brandName || workspaceLabel} plan={plan} userEmail={userEmail} />
            </div>
          )}
        </>
      );
    }

    if (activeNav === "workspace") {
      const settingsTabs = HUB_TABS.workspace.map((t: NavItem) => ({ value: t.id, label: t.label }));
      return (
        <>
          <PageHeader
            title="Settings"
            updatedAt={null}
            workspaceKey={workspaceSlug}
            controls={<ChipGroup label="Settings sections" options={settingsTabs} value={activeTab} onChange={handleTabChange} />}
          />
          {legacy(
            // Settings panels are styled under an .rd ancestor (the old Settings page provided it).
            <div className="rd st-page">
              {activeTab === "brand" ? <BrandPanel />
                : activeTab === "team" ? <TeamPanel />
                : activeTab === "billing" ? <BillingPanel />
                : activeTab === "integrations" ? <IntegrationsPanel roster={data?.v3?.roster ?? null} />
                : null}
            </div>
          )}
        </>
      );
    }

    return null;
  }

  return (
    <>
      <LaunchScreen state={launchState} onEnter={enterDashboardFromLaunch} />

      <div className={`dash-screen${appScreen === "dash" ? " show" : ""}`}>
        <div className="ds-app">
          <div className="ds-shell">
            <AppSidebar
              hub={activeNav}
              tab={activeTab}
              onGo={goTo}
              brandName={brandName || viewData?.brandName || ""}
              userEmail={userEmail}
              plan={plan}
              recommendationCount={recs ? recs.length : null}
              collapsed={sideCollapsed}
              onToggleCollapse={toggleSidebar}
              onUpgrade={() => goTo({ hub: "workspace", tab: "billing" })}
              planStatus={noActivePlan && workspaceAccess ? workspaceAccess : null}
              onProfile={() => goTo({ hub: "profile" })}
              onLogout={handleLogout}
            />
            <main className="ds-main">
              <Wallpaper />
              <div className="ds-main__inner">
                <div className="ds-page">
                  {scanError && !visibilityBlockOnScreen ? (
                    <div className="ds-page-alert" role="alert">
                      <span>That check didn&apos;t run: {scanError}</span>
                      <button type="button" className="ds-page-alert__close" aria-label="Dismiss" onClick={() => setScanError(null)}>
                        <Icon name="close" />
                      </button>
                    </div>
                  ) : null}
                  {showPlanCard && workspaceAccess ? (
                    <PlanStatusCard
                      access={workspaceAccess}
                      busy={busy}
                      onUpgrade={() => openHubTab("workspace", "billing")}
                      onRunFreeScan={() => void handleRunNow()}
                    />
                  ) : showPaywall ? (
                    <div className="ds-legacy">
                      <PaywallGate
                        accessState={workspaceAccess!.accessState}
                        trialEndsAt={workspaceAccess!.trialEndsAt}
                        graceEndsAt={workspaceAccess!.graceEndsAt}
                        onOpenBilling={() => openHubTab("workspace", "billing")}
                      />
                    </div>
                  ) : null}
                  {renderPage()}
                </div>
              </div>
            </main>
          </div>
          <CommandPalette actions={paletteActions} />
        </div>
      </div>
    </>
  );
}

const PAGE_TITLES: Record<string, string> = {
  overview: "Overview",
  "insights:visibility": "Visibility",
  "insights:competitors": "Competitors",
  "insights:mentions": "Mentions",
  "insights:sources": "Sources",
  "insights:traffic": "AI traffic",
  "actions:recommendations": "Recommendations",
  "actions:tasks": "Tasks",
  "actions:prompts": "Prompts",
  "actions:site-health": "Site health",
  workspace: "Settings",
  profile: "My profile",
};

function pageTitle(hub: string, tab: string): string {
  return PAGE_TITLES[`${hub}:${tab}`] ?? PAGE_TITLES[hub] ?? "Overview";
}

function PageSkeleton() {
  return (
    <div className="ds-loading" style={{ display: "flex", flexDirection: "column", gap: 16 }} aria-busy="true" aria-label="Loading">
      <div className="ds-card" style={{ height: 160 }}>
        <Skeleton width={160} height={16} />
        <Skeleton width="60%" />
      </div>
      <div className="ds-card" style={{ height: 280 }}>
        <Skeleton width={200} height={16} />
      </div>
    </div>
  );
}

/** "1 Nov to 10 Nov" for a custom Period range. */
function customRangeLabel(range: { from: string; to: string }): string {
  const fmt = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return `${fmt(range.from)} to ${fmt(range.to)}`;
}
