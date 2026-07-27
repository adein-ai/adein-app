"use client";

import { apiFetch } from "@/lib/auth-client";
import { QuickTaskButton } from "@/app/components/dashboard/QuickTaskButton";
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
  const brandLower = brand?.toLowerCase() ?? null;
  const names = [
    ...(brand ? [{ name: brand, cls: "dash-mention-hit" }] : []),
    ...competitors
      .filter((c) => c.toLowerCase() !== brandLower)
      .map((c) => ({ name: c, cls: "dash-mention-comp-hit" })),
  ].filter((n) => n.name.trim().length >= 3 && /[a-z0-9]/i.test(n.name));
  if (names.length === 0) return [text];

  // Longest name first — JS alternation is first-match, so "Plum BodyLovin'"
  // must beat its own prefix "Plum" or competitor mentions render as brand hits.
  names.sort((a, b) => b.name.length - a.name.length);
  // Lookarounds stop partial hits ("Cler" inside "ClerAEO").
  const pattern = new RegExp(
    `((?<![A-Za-z0-9])(?:${names.map((n) => escapeRegExp(n.name)).join("|")})(?![A-Za-z0-9]))`,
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
    const tone = { positive: 0, neutral: 0, mixed: 0, negative: 0 };
    for (const m of mentioned) {
      if (m.sentiment === "positive") tone.positive += 1;
      else if (m.sentiment === "negative") tone.negative += 1;
      else if (m.sentiment === "mixed") tone.mixed += 1;
      else tone.neutral += 1;
    }
    return {
      total: rows.length,
      mentioned: mentioned.length,
      absent: rows.length - mentioned.length,
      tone,
    };
  }, [data]);

  const platforms = useMemo(
    () => [...new Set((data?.mentions ?? []).map((m) => m.platform))],
    [data]
  );

  // Option A: one card per prompt, engines side by side. Presence filters
  // SELECT groups but never amputate a pair — the comparison is the point.
  const grouped = useMemo(() => {
    if (!data) return [];
    const engineToneFiltered = data.mentions.filter(
      (m) =>
        (platform === "all" || m.platform === platform) &&
        // Tone narrows mentioned rows only; absent rows have no tone and ride
        // along so a pair never loses its absent card (or its task button).
        (sentiment === "all" || !m.mentioned || m.sentiment === sentiment)
    );
    const byPrompt = new Map<string, Mention[]>();
    for (const m of engineToneFiltered) {
      const list = byPrompt.get(m.prompt) ?? [];
      list.push(m);
      byPrompt.set(m.prompt, list);
    }
    return [...byPrompt.entries()]
      .map(([prompt, rows]) => ({
        prompt,
        topic: rows[0]?.topic ?? "General",
        rows: rows.sort((a, b) => a.platform.localeCompare(b.platform)),
        anyAbsent: rows.some((r) => !r.mentioned),
        allMentioned: rows.every((r) => r.mentioned),
      }))
      .filter((g) =>
        presence === "all"
          ? true
          : presence === "absent"
            ? g.anyAbsent
            : g.allMentioned
      );
  }, [data, platform, sentiment, presence]);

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
                of {stats.total} AI answers mention{" "}
                {data.brandName?.trim() ? data.brandName : "you"}
                {stats.absent > 0 ? (
                  <>
                    {" · "}
                    <button
                      type="button"
                      className="mn-absent-link"
                      onClick={() => {
                        setPresence("absent");
                        setSentiment("all");
                        setPlatform("all");
                      }}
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
                  aria-label={`Tone: ${stats.tone.positive} positive, ${stats.tone.neutral} neutral, ${stats.tone.mixed} mixed, ${stats.tone.negative} negative`}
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
                  {stats.tone.mixed > 0 ? (
                    <i
                      className="mn-tone-mix"
                      style={{ width: `${(stats.tone.mixed / stats.mentioned) * 100}%` }}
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
                  {stats.tone.positive} positive · {stats.tone.neutral} neutral
                  {stats.tone.mixed > 0 ? ` · ${stats.tone.mixed} mixed` : ""} ·{" "}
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
                    onClick={() => {
                      setPresence(value);
                      // the tone rail is hidden in the absent view — clear its
                      // filter so the list can't silently dead-end
                      if (value === "absent") setSentiment("all");
                    }}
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
              {presence !== "absent" ? (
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
              ) : null}
            </div>

            {grouped.length === 0 ? (
              <p className="dash-page-sub">No answers match these filters.</p>
            ) : null}

            {grouped.map((g) => (
              <div
                key={g.prompt}
                className={`mn-pair${g.anyAbsent ? " is-absent" : ""}`}
              >
                <div className="mn-pair-head">
                  <span className="mn-pair-prompt">{g.prompt}</span>
                  {g.anyAbsent ? (
                    <QuickTaskButton
                      context={{
                        title: `Show up for "${g.prompt.slice(0, 80)}" — you're missing from ${(
                          data.mentions.filter((m) => m.prompt === g.prompt && !m.mentioned)
                        )
                          .map((r) => PLATFORM_LABEL[r.platform] ?? r.platform)
                          .join(" + ")}`,
                        originSection: "mentions",
                        originLabel: "Mentions · absent answer",
                        originSignature: `mentions:absent:${g.prompt}`,
                        affectedPrompts: [g.prompt],
                      }}
                    />
                  ) : null}
                </div>
                <div className="mn-pair-cols">
                  {g.rows.map((m) => (
                    <div
                      key={m.platform}
                      className={`mn-answer${m.mentioned ? "" : " is-absent"}`}
                    >
                      <div className="mn-answer-head">
                        <span className={`pp-echip pp-echip-${m.platform}`}>
                          {m.platform === "chatgpt"
                            ? "GPT"
                            : m.platform === "claude"
                              ? "CLD"
                              : m.platform.slice(0, 3).toUpperCase()}
                        </span>
                        <b>{PLATFORM_LABEL[m.platform] ?? m.platform}</b>
                        {m.mentioned && m.position ? (
                          <span className="mn-chip mn-chip-rank">#{m.position}</span>
                        ) : null}
                        {m.mentioned ? (
                          <span className={`mn-chip mn-chip-${m.sentiment}`}>
                            {m.sentiment}
                          </span>
                        ) : (
                          <span className="mn-chip mn-chip-absent">absent</span>
                        )}
                      </div>
                      <p className="mn-answer-text">
                        {highlight(m.answer, data.brandName, m.competitors)}
                      </p>
                      {m.mentioned && m.evidence ? (
                        <div className="mn-quote">
                          <span className="mn-quote-mark" aria-hidden>
                            &ldquo;
                          </span>
                          <span>{highlight(m.evidence, data.brandName, [])}</span>
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
