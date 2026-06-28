"use client";

import { PromptAnalysisCard } from "@/app/components/dashboard/PromptAnalysisCard";
import { YourPromptsPanel } from "@/app/components/dashboard/YourPromptsPanel";
import { CitationsCard } from "@/app/components/dashboard/CitationsCard";
import { CompetitorRadarCard } from "@/app/components/dashboard/CompetitorRadarCard";
import { IndustryRankingCard } from "@/app/components/dashboard/IndustryRankingCard";
import { LLMMatrixCard } from "@/app/components/dashboard/LLMMatrixCard";
import { Sidebar } from "@/app/components/dashboard/Sidebar";
import { Topbar } from "@/app/components/dashboard/Topbar";
import { TopicVisibilityCard } from "@/app/components/dashboard/TopicVisibilityCard";
import { VisibilityScoreCard } from "@/app/components/dashboard/VisibilityScoreCard";
import {
  buildTopicFilterOptions,
  DATE_RANGE_OPTIONS,
  PLATFORM_OPTIONS,
  type DateRange,
  type PlatformFilter,
  type TopicFilter,
} from "@/lib/dashboard-ui";
import type { DashboardPayload } from "@/lib/types";
import { apiFetch, redirectToAuth } from "@/lib/auth-client";
import { signOutClient } from "@/lib/supabase/browser";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

const STUB_PAGES: Record<string, { title: string; description: string }> = {
  overview: {
    title: "Overview",
    description: "High-level workspace summary — coming in a future sprint.",
  },
  agent: {
    title: "Agent",
    description: "AI agent tasks and automation — coming soon.",
  },
  tasks: {
    title: "Tasks",
    description: "Action items and workflow queue — coming soon.",
  },
  mentions: {
    title: "Mentions",
    description: "Brand mention explorer across AI answers — coming soon.",
  },
  sources: {
    title: "Sources",
    description: "Citation and domain analytics — coming soon.",
  },
  traffic: {
    title: "Traffic",
    description: "AI-attributed traffic insights — coming soon.",
  },
  "prompt-research": {
    title: "Prompt Research",
    description: "Discovery prompt research tools — coming soon.",
  },
  opportunities: {
    title: "Opportunities",
    description: "Content gap opportunities — coming soon.",
  },
  articles: {
    title: "Articles",
    description: "Recommended articles and briefs — coming soon.",
  },
  "site-health": {
    title: "Site Health",
    description: "On-page technical health — coming soon.",
  },
  issues: {
    title: "Issues",
    description: "Open site and visibility issues — coming soon.",
  },
};

export default function DashboardPage() {
  const router = useRouter();
  const [activeNav, setActiveNav] = useState("visibility");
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

  async function loadDashboard(slug: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch(
        `/api/dashboard?workspaceSlug=${encodeURIComponent(slug)}`
      );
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
    let delta = data.delta;

    if (topic !== "all") {
      const selected = data.topics.find((row) => row.id === topic);
      topics = selected ? [selected] : [];
      promptAnalysis = data.promptAnalysis.filter(
        (row) => row.topic === selected?.name
      );
    }

    if (platform !== "all" && platform !== "chatgpt") {
      score = 0;
      delta = 0;
      matrixValues = matrixValues.map((row) =>
        row.map((value, index) =>
          data.matrix.platforms[index] === "ChatGPT" ? 0 : value
        )
      );
    }

    return {
      ...data,
      score,
      delta,
      topics,
      promptAnalysis,
      matrix: {
        ...data.matrix,
        values: matrixValues,
      },
    };
  }, [data, platform, topic]);

  const platformNote =
    platform !== "all" && platform !== "chatgpt"
      ? `${PLATFORM_OPTIONS.find((item) => item.value === platform)?.label ?? platform} is not connected yet — showing 0 until that engine is enabled.`
      : null;

  async function handleRunNow() {
    if (!workspaceSlug) return;
    setScanning(true);
    setScanError(null);
    try {
      const res = await apiFetch("/api/scans/run-now", {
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

  return (
    <div className="dash-app">
      <div className="dash-shell">
        <Sidebar activeNav={activeNav} onNavChange={setActiveNav} />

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
                  <p className="dash-page-sub">
                    ChatGPT visibility for {viewData.brandName}. Other platforms
                    show 0 until connected.
                  </p>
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
                    delta={viewData.delta}
                    trend={viewData.trend}
                    dateRangeLabel={dateRangeLabel}
                  />
                  <IndustryRankingCard rows={viewData.ranking} />
                </div>

                <CompetitorRadarCard radar={viewData.radar} />

                <LLMMatrixCard
                  platforms={viewData.matrix.platforms}
                  brands={viewData.matrix.brands}
                  values={viewData.matrix.values}
                />

                <PromptAnalysisCard
                  rows={viewData.promptAnalysis}
                  brandName={viewData.brandName}
                />

                <div className="dash-row-2">
                  <TopicVisibilityCard topics={viewData.topics} />
                  <CitationsCard
                    citations={viewData.citations}
                    brandName={viewData.brandName}
                  />
                </div>
              </>
            ) : activeNav === "your-prompts" ? (
              <YourPromptsPanel />
            ) : isVisibility ? (
              <div className="dash-stub">
                <h1 className="dash-page-title">No scans yet</h1>
                <p className="dash-page-sub">
                  Run your first scan to populate visibility cards with live
                  OpenAI results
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
                  onClick={() => setActiveNav("visibility")}
                >
                  Back to Visibility
                </button>
              </div>
            ) : null}
          </main>
        </div>
      </div>
    </div>
  );
}
