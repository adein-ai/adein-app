"use client";

import { apiFetch } from "@/lib/auth-client";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

interface Mention {
  prompt: string;
  topic: string;
  platform: string;
  mentioned: boolean;
  position: number | null;
  sentiment: string;
  competitors: string[];
  answer: string;
  evidence: string;
}

interface MentionsPayload {
  brandName: string | null;
  scanAt: string | null;
  mentions: Mention[];
  error?: string;
}

const PLATFORM_LABEL: Record<string, string> = {
  chatgpt: "ChatGPT",
  claude: "Claude",
  perplexity: "Perplexity",
  gemini: "Gemini",
  copilot: "Copilot",
};

function highlight(text: string, brand: string | null): ReactNode[] {
  if (!brand || !text) return [text];
  const parts = text.split(new RegExp(`(${brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi"));
  return parts.map((part, i) =>
    part.toLowerCase() === brand.toLowerCase() ? (
      <mark key={i} className="dash-mention-hit">{part}</mark>
    ) : (
      part
    )
  );
}

export function MentionsPanel() {
  const [data, setData] = useState<MentionsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [platform, setPlatform] = useState<string>("all");
  const [sentiment, setSentiment] = useState<string>("all");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/api/workspace/mentions");
      const json = (await res.json()) as MentionsPayload;
      if (!res.ok) throw new Error(json.error ?? "Failed to load mentions");
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load mentions");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(() => {
    if (!data) return [];
    return data.mentions.filter(
      (m) =>
        (platform === "all" || m.platform === platform) &&
        (sentiment === "all" || m.sentiment === sentiment)
    );
  }, [data, platform, sentiment]);

  const platforms = useMemo(
    () => [...new Set((data?.mentions ?? []).map((m) => m.platform))],
    [data]
  );

  return (
    <div className="dash-prompts-page">
      <header className="dash-page-header">
        <h1 className="dash-page-title">Mentions</h1>
        <p className="dash-page-sub">
          The actual AI answers behind your score — where your brand shows up,
          and who's cited alongside you.
          {data?.scanAt ? ` Latest scan ${new Date(data.scanAt).toLocaleDateString()}.` : ""}
        </p>
      </header>

      {error ? <p className="dash-prompts-error">{error}</p> : null}
      {loading ? <p className="dash-page-sub">Loading answers…</p> : null}
      {!loading && data && data.mentions.length === 0 ? (
        <p className="dash-page-sub">No answers yet — run a scan to see the raw AI responses.</p>
      ) : null}

      {!loading && data && data.mentions.length > 0 ? (
        <div className="dash-card">
          <div className="dash-card-header">
            <div className="dash-opp-filters">
              <button type="button" className={`dash-btn ${platform === "all" ? "dash-btn-primary" : ""}`} onClick={() => setPlatform("all")}>All platforms</button>
              {platforms.map((p) => (
                <button key={p} type="button" className={`dash-btn ${platform === p ? "dash-btn-primary" : ""}`} onClick={() => setPlatform(p)}>
                  {PLATFORM_LABEL[p] ?? p}
                </button>
              ))}
            </div>
            <div className="dash-opp-filters">
              {["all", "positive", "neutral", "mixed", "negative"].map((s) => (
                <button key={s} type="button" className={`dash-btn ${sentiment === s ? "dash-btn-primary" : ""}`} onClick={() => setSentiment(s)}>
                  {s === "all" ? "All sentiment" : s.charAt(0).toUpperCase() + s.slice(1)}
                </button>
              ))}
            </div>
          </div>

          {visible.map((m, i) => (
            <div key={i} className="dash-mention-card">
              <div className="dash-mention-top">
                <span className="dash-mention-platform">{PLATFORM_LABEL[m.platform] ?? m.platform}</span>
                <span className={`dash-mention-badge ${m.mentioned ? "hit" : "miss"}`}>
                  {m.mentioned ? `Mentioned${m.position ? ` · pos ${m.position}` : ""}` : "Not mentioned"}
                </span>
                <span className={`dash-mention-sent ${m.sentiment}`}>{m.sentiment}</span>
                <span className="dash-mention-topic">{m.topic}</span>
              </div>
              <div className="dash-mention-prompt">{m.prompt}</div>
              <p className="dash-mention-answer">{highlight(m.answer, data.brandName)}</p>
              {m.competitors.length > 0 ? (
                <p className="dash-mention-comps">Also named: {m.competitors.join(" · ")}</p>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
