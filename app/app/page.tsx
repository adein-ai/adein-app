"use client";

import { CitationsCard } from "@/app/components/dashboard/CitationsCard";
import { IndustryRankingCard } from "@/app/components/dashboard/IndustryRankingCard";
import { LLMMatrixCard } from "@/app/components/dashboard/LLMMatrixCard";
import { Sidebar } from "@/app/components/dashboard/Sidebar";
import { Topbar } from "@/app/components/dashboard/Topbar";
import { TopicVisibilityCard } from "@/app/components/dashboard/TopicVisibilityCard";
import { VisibilityScoreCard } from "@/app/components/dashboard/VisibilityScoreCard";
import {
  buildDashboardData,
  DATE_RANGE_OPTIONS,
  type DateRange,
  type PlatformFilter,
  type TopicFilter,
} from "@/lib/mock-dashboard";
import { useMemo, useState } from "react";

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
  "your-prompts": {
    title: "Your Prompts",
    description: "Managed prompt library — coming soon.",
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
  const [activeNav, setActiveNav] = useState("visibility");
  const [dateRange, setDateRange] = useState<DateRange>("7d");
  const [platform, setPlatform] = useState<PlatformFilter>("all");
  const [topic, setTopic] = useState<TopicFilter>("all");
  const [scanning, setScanning] = useState(false);
  const [scanBoost, setScanBoost] = useState(0);
  const [lastScanAt, setLastScanAt] = useState<string | null>(null);

  const data = useMemo(
    () =>
      buildDashboardData({
        dateRange,
        platform,
        topic,
        scanBoost,
      }),
    [dateRange, platform, topic, scanBoost]
  );

  const dateRangeLabel =
    DATE_RANGE_OPTIONS.find((o) => o.value === dateRange)?.label ??
    "Last 7 days";

  async function handleRunNow() {
    setScanning(true);
    await new Promise((r) => setTimeout(r, 1800));
    setScanBoost((b) => Math.min(5, b + 0.8));
    setLastScanAt(new Date().toLocaleTimeString());
    setScanning(false);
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
            scanning={scanning}
            onDateRangeChange={setDateRange}
            onPlatformChange={setPlatform}
            onTopicChange={setTopic}
            onRunNow={handleRunNow}
          />

          <main className="dash-main">
            {isVisibility ? (
              <>
                <header className="dash-page-header">
                  <h1 className="dash-page-title">Visibility</h1>
                  <p className="dash-page-sub">
                    How {data.brandName} appears across ChatGPT, Perplexity,
                    Gemini, Claude, Copilot
                  </p>
                  {lastScanAt ? (
                    <p className="dash-scan-note">
                      Last scan completed at {lastScanAt} (demo data refreshed)
                    </p>
                  ) : null}
                </header>

                <div className="dash-row-2">
                  <VisibilityScoreCard
                    score={data.score}
                    delta={data.delta}
                    trend={data.trend}
                    dateRangeLabel={dateRangeLabel}
                  />
                  <IndustryRankingCard rows={data.ranking} />
                </div>

                <LLMMatrixCard
                  platforms={data.matrix.platforms}
                  topics={data.matrix.topics}
                  values={data.matrix.values}
                />

                <div className="dash-row-2">
                  <TopicVisibilityCard topics={data.topics} />
                  <CitationsCard
                    citations={data.citations}
                    brandName={data.brandName}
                  />
                </div>
              </>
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
