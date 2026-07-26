"use client";

import { apiFetch } from "@/lib/auth-client";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

/* Mentions redesign (2026-07-27, full design authority):
   tone-split verdict header → filter rail (engine · tone · mentioned/absent)
   → evidence feed with brand + competitor highlighting. */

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

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Highlight the brand (teal mark) and competitors (neutral mark) in answer text. */
function highlight(
  text: string,
  brand: string | null,
  competitors: string[]
): ReactNode[] {
  if (!text) return [text];
  const names = [
    ...(brand ? [{ name: brand, cls: "dash-mention-hit" }] : []),
    ...competitors.map((c) => ({ name: c, cls: "dash-mention-comp-hit" })),
  ].filter((n) => n.name.trim().length >= 3);
  if (names.length === 0) return [text];

  const pattern = new RegExp(
    `(${names.map((n) => escapeRegExp(n.name)).join("|")})`,
    "gi"
  );
  const classFor = (part: string): string | null => {
    const lower = part.toLowerCase();
    const hit = names.find((n) => n.name.toLowerCase() === lower);
    return hit?.cls ?? null;
  };
  return text.split(pattern).map((part, i) => {
    const cls = classFor(part);
    return cls ? (
      <mark key={i} className={cls}>
        {part}
      </mark>
    ) : (
      part
    );
  });
}

type PresenceFilter = "all" | "mentioned" | "absent";

export function MentionsPanel() {
  const [data, setData] = useState<MentionsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [platform, setPlatform] = useState<string>("all");
  const [sentiment, setSentiment] = useState<string>("all");
  const [presence, setPresence] = useState<PresenceFilter>("all");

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

  const stats = useMemo(() => {
    const rows = data?.mentions ?? [];
    const mentioned = rows.filter((m) => m.mentioned);
    const tone = { positive: 0, neutral: 0, negative: 0 };
    for (const m of mentioned) {
      if (m.sentiment === "positive") tone.positive += 1;
      else if (m.sentiment === "negative") tone.negative += 1;
      else tone.neutral += 1;
    }
    return {
      total: rows.length,
      mentioned: mentioned.length,
      absent: rows.length - mentioned.length,
      tone,
    };
  }, [data]);

  const visible = useMemo(() => {
    if (!data) return [];
    return data.mentions.filter(
      (m) =>
        (platform === "all" || m.platform === platform) &&
        (sentiment === "all" || m.sentiment === sentiment) &&
        (presence === "all" ||
          (presence === "mentioned" ? m.mentioned : !m.mentioned))
    );
  }, [data, platform, sentiment, presence]);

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
          and who&apos;s cited alongside you.
          {data?.scanAt
            ? ` Latest scan ${new Date(data.scanAt).toLocaleDateString()}.`
            : ""}
        </p>
      </header>

      {error ? <p className="dash-prompts-error">{error}</p> : null}
      {loading ? <p className="dash-page-sub">Loading answers…</p> : null}
      {!loading && data && data.mentions.length === 0 ? (
        <p className="dash-page-sub">
          No answers yet — run a scan to see the raw AI responses.
        </p>
      ) : null}

      {!loading && data && data.mentions.length > 0 ? (
        <>
          {/* tone-split verdict header */}
          <div className="mn-verdict">
            <div className="mn-verdict-main">
              <span className="mn-verdict-num">{stats.mentioned}</span>
              <span className="mn-verdict-copy">
                of {stats.total} AI answers mention {data.brandName ?? "you"}
                {stats.absent > 0 ? (
                  <>
                    {" · "}
                    <button
                      type="button"
                      className="mn-absent-link"
                      onClick={() => setPresence("absent")}
                    >
                      {stats.absent} without you
                    </button>
                  </>
                ) : (
                  " · none without you"
                )}
              </span>
            </div>
            {stats.mentioned > 0 ? (
              <div className="mn-tone">
                <div
                  className="mn-tone-bar"
                  role="img"
                  aria-label={`Tone: ${stats.tone.positive} positive, ${stats.tone.neutral} neutral, ${stats.tone.negative} negative`}
                >
                  {stats.tone.positive > 0 ? (
                    <i
                      className="mn-tone-pos"
                      style={{ width: `${(stats.tone.positive / stats.mentioned) * 100}%` }}
                    />
                  ) : null}
                  {stats.tone.neutral > 0 ? (
                    <i
                      className="mn-tone-neu"
                      style={{ width: `${(stats.tone.neutral / stats.mentioned) * 100}%` }}
                    />
                  ) : null}
                  {stats.tone.negative > 0 ? (
                    <i
                      className="mn-tone-neg"
                      style={{ width: `${(stats.tone.negative / stats.mentioned) * 100}%` }}
                    />
                  ) : null}
                </div>
                <span className="mn-tone-legend">
                  {stats.tone.positive} positive · {stats.tone.neutral} neutral ·{" "}
                  {stats.tone.negative} negative
                </span>
              </div>
            ) : null}
          </div>

          <div className="dash-card">
            <div className="mn-filters">
              <div className="dash-opp-filters" role="group" aria-label="Presence">
                {(
                  [
                    ["all", `All answers (${stats.total})`],
                    ["mentioned", `Mentioned (${stats.mentioned})`],
                    ["absent", `Without you (${stats.absent})`],
                  ] as Array<[PresenceFilter, string]>
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={`dash-btn ${presence === value ? "dash-btn-primary" : ""}`}
                    onClick={() => setPresence(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="dash-opp-filters" role="group" aria-label="Engine">
                <button
                  type="button"
                  className={`dash-btn ${platform === "all" ? "dash-btn-primary" : ""}`}
                  onClick={() => setPlatform("all")}
                >
                  All engines
                </button>
                {platforms.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className={`dash-btn ${platform === p ? "dash-btn-primary" : ""}`}
                    onClick={() => setPlatform(p)}
                  >
                    {PLATFORM_LABEL[p] ?? p}
                  </button>
                ))}
              </div>
              <div className="dash-opp-filters" role="group" aria-label="Tone">
                {["all", "positive", "neutral", "mixed", "negative"].map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`dash-btn ${sentiment === s ? "dash-btn-primary" : ""}`}
                    onClick={() => setSentiment(s)}
                  >
                    {s === "all" ? "All tones" : s.charAt(0).toUpperCase() + s.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            {visible.length === 0 ? (
              <p className="dash-page-sub">No answers match these filters.</p>
            ) : null}

            {visible.map((m, i) => (
              <div
                key={`${m.platform}-${m.prompt}-${i}`}
                className={`dash-mention-card${m.mentioned ? "" : " is-absent"}`}
              >
                <div className="dash-mention-top">
                  <span className="dash-mention-platform">
                    {PLATFORM_LABEL[m.platform] ?? m.platform}
                  </span>
                  <span
                    className={`dash-mention-badge ${m.mentioned ? "hit" : "miss"}`}
                  >
                    {m.mentioned
                      ? `Mentioned${m.position ? ` · #${m.position}` : ""}`
                      : "You're absent"}
                  </span>
                  {m.mentioned ? (
                    <span className={`dash-mention-sent ${m.sentiment}`}>
                      {m.sentiment}
                    </span>
                  ) : null}
                  <span className="dash-mention-topic">{m.topic}</span>
                </div>
                <div className="dash-mention-prompt">{m.prompt}</div>
                <p className="dash-mention-answer">
                  {highlight(m.answer, data.brandName, m.competitors)}
                </p>
                {m.competitors.length > 0 ? (
                  <p className="dash-mention-comps">
                    Also named: {m.competitors.join(" · ")}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
