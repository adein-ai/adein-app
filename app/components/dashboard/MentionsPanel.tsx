"use client";

import { apiFetch } from "@/lib/auth-client";
import { EngineLogo } from "@/app/components/dashboard/EngineLogo";
import { QuickTaskButton } from "@/app/components/dashboard/QuickTaskButton";
import type { V3DashboardExtras, V3VerbatimAnswer } from "@/lib/types";
import { PLAN_GATE_ENABLED } from "@/lib/dashboard-flags";
import { ENGINE_LABELS } from "@/lib/visibility/v3/constants";
import {
  EVIDENCE_COPY,
  POSITION_UNAVAILABLE_NOTE,
  engineLogoId,
} from "@/lib/visibility/v3/ui-labels";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

interface MentionsPanelProps {
  /** v3 read model: verbatim answers replace the legacy summary feed entirely. */
  v3?: V3DashboardExtras | null;
  brandName?: string;
  /** Tracked competitor names, used only to highlight and count names that appear in stored answer text. */
  competitors?: string[];
}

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

/* One source for engine names (U17): the legacy feed used its own five-entry copy. */
const PLATFORM_LABEL: Record<string, string> = ENGINE_LABELS;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Highlight the brand (teal mark) and competitors (neutral mark) in answer text. */
function highlight(
  text: string,
  brand: string | null,
  competitors: string[],
  cls: { brandCls: string; compCls: string } = { brandCls: "dash-mention-hit", compCls: "dash-mention-comp-hit" }
): ReactNode[] {
  if (!text) return [text];
  const brandLower = brand?.toLowerCase() ?? null;
  const names = [
    ...(brand ? [{ name: brand, cls: cls.brandCls }] : []),
    ...competitors
      .filter((c) => c.toLowerCase() !== brandLower)
      .map((c) => ({ name: c, cls: cls.compCls })),
  ].filter((n) => n.name.trim().length >= 3 && /[a-z0-9]/i.test(n.name));
  if (names.length === 0) return [text];

  // Longest name first, JS alternation is first-match, so "Plum BodyLovin'"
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

export function MentionsPanel({ v3 = null, brandName = "", competitors = [] }: MentionsPanelProps) {
  const [data, setData] = useState<MentionsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [platform, setPlatform] = useState<string>("all");
  const [sentiment, setSentiment] = useState<string>("all");
  const [presence, setPresence] = useState<PresenceFilter>("all");
  const isV3 = v3 !== null;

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
    // The legacy feed summarises answers from the old pipeline; a v3 workspace
    // shows stored verbatim answers instead and never fetches the summaries.
    if (isV3) return;
    void load();
  }, [load, isV3]);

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
  // SELECT groups but never amputate a pair, the comparison is the point.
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

  if (v3) {
    return <VerbatimMentions v3={v3} brandName={brandName} competitors={competitors} />;
  }

  return (
    <div className="dash-prompts-page">
      <header className="dash-page-header">
        <h1 className="dash-page-title">Mentions</h1>
        <p className="dash-page-sub">
          The actual AI answers behind your visibility, where your brand shows up,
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
          No answers yet, run a scan to see the raw AI responses.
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
                      // the tone rail is hidden in the absent view, clear its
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
                        title: `Show up for "${g.prompt.slice(0, 80)}", you're missing from ${(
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

/* v3 Mentions (dashboard redesign, CHANGES.md section 4): read the room, then read the receipts.
   Synthesis cards first, then the stored answers grouped by question. Answers stay verbatim;
   this layer only reorganises fields already on V3VerbatimAnswer. */

const PREVIEW_MIN_CHARS = 180;
const MN_HIGHLIGHT = { brandCls: "mn-hit", compCls: "mn-comp" } as const;

function engineLabelFor(engine: string): string {
  return (ENGINE_LABELS as Record<string, string>)[engine] ?? engine;
}

function formatDay(iso: string): string | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** Competitor names that literally appear in a piece of answer text (same boundary rules as highlight). */
function namesIn(text: string, names: string[]): string[] {
  const found: string[] = [];
  for (const name of names) {
    if (name.trim().length < 3 || !/[a-z0-9]/i.test(name)) continue;
    const re = new RegExp(`(?<![A-Za-z0-9])${escapeRegExp(name)}(?![A-Za-z0-9])`, "i");
    if (re.test(text)) found.push(name);
  }
  return found;
}

function toneDotClass(row: V3VerbatimAnswer): string {
  if (row.brandMentioned === false) return "w";
  if (row.brandMentioned === true) {
    if (row.sentiment === "positive") return "g";
    if (row.sentiment === "negative") return "b";
  }
  return "n";
}

function consensusText(row: V3VerbatimAnswer): string {
  const eng = engineLabelFor(row.engine);
  if (row.brandMentioned === true) return row.brandPosition ? `${eng} named #${row.brandPosition}` : `${eng} named`;
  if (row.brandMentioned === false) return `${eng} not named`;
  return `${eng} analysing`;
}

type MnPresence = "all" | "mentioned" | "absent";
type MnView = "grouped" | "flat";

interface MnGroup {
  prompt: string;
  branded: boolean;
  rows: V3VerbatimAnswer[];
}

function Seg<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<[T, string]>;
  onChange: (v: T) => void;
}) {
  return (
    <div className="mn-seg" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  );
}

export function MentionsSkeleton() {
  return (
    <div className="rd" aria-busy="true" aria-label="Loading mentions">
      <div className="rd-ttl">
        <div>
          <span className="rd-sk" style={{ width: 140, height: 22, marginBottom: 8 }} />
          <span className="rd-sk" style={{ width: 380 }} />
        </div>
      </div>
      <div className="mn-kp">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rd-cd mn-kc">
            <span className="rd-sk" style={{ width: 110 }} />
            <span className="rd-sk" style={{ width: 90, height: 32, marginTop: 6 }} />
            <span className="rd-sk" style={{ height: 4, marginTop: 6 }} />
          </div>
        ))}
      </div>
      <section className="rd-s">
        {[0, 1].map((i) => (
          <div key={i} className="rd-cd mn-group">
            <div className="mn-gh">
              <span className="rd-sk" style={{ width: "55%", height: 16 }} />
              <span className="rd-sk" style={{ width: "70%", marginTop: 10 }} />
            </div>
            {[0, 1].map((j) => (
              <div key={j} className="mn-ans">
                <span className="rd-sk" style={{ width: 200 }} />
                <span className="rd-sk" style={{ marginTop: 10 }} />
                <span className="rd-sk" style={{ width: "80%", marginTop: 6 }} />
              </div>
            ))}
          </div>
        ))}
      </section>
    </div>
  );
}

function VerbatimMentions({
  v3,
  brandName,
  competitors,
}: {
  v3: V3DashboardExtras;
  brandName: string;
  competitors: string[];
}) {
  const [engine, setEngine] = useState<string>("all");
  const [presence, setPresence] = useState<MnPresence>("all");
  const [view, setView] = useState<MnView>("grouped");
  const rows = v3.verbatim;
  const you = brandName.trim() || "you";
  const engines = useMemo(() => [...new Set(rows.map((r) => r.engine))], [rows]);

  // Synthesis. Only analysed rows are counted; brandMentioned === null is neither named nor absent.
  const synth = useMemo(() => {
    const analysed = rows.filter((r) => r.brandMentioned !== null);
    const named = rows.filter((r) => r.brandMentioned === true);
    const tone = { positive: 0, neutral: 0, mixed: 0, negative: 0 };
    let toned = 0;
    for (const r of named) {
      if (r.sentiment === "positive") tone.positive += 1;
      else if (r.sentiment === "negative") tone.negative += 1;
      else if (r.sentiment === "mixed") tone.mixed += 1;
      else if (r.sentiment === "neutral") tone.neutral += 1;
      else continue;
      toned += 1;
    }
    const alongside = new Set<string>();
    for (const r of named) for (const n of namesIn(r.answerText, competitors)) alongside.add(n.toLowerCase());
    return { analysed: analysed.length, named: named.length, tone, toned, alongside: alongside.size };
  }, [rows, competitors]);

  const matchesPresence = (r: V3VerbatimAnswer) =>
    presence === "all" || (presence === "mentioned" ? r.brandMentioned === true : r.brandMentioned === false);

  const groups = useMemo<MnGroup[]>(() => {
    const byPrompt = new Map<string, MnGroup>();
    for (const r of rows) {
      const g = byPrompt.get(r.prompt) ?? { prompt: r.prompt, branded: false, rows: [] };
      g.rows.push(r);
      if (r.isBranded) g.branded = true;
      byPrompt.set(r.prompt, g);
    }
    return [...byPrompt.values()].map((g) => ({
      ...g,
      rows: [...g.rows].sort((a, b) => engineLabelFor(a.engine).localeCompare(engineLabelFor(b.engine))),
    }));
  }, [rows]);

  // Grouped view: filters select groups, never remove an engine from a comparison.
  const shownGroups = groups.filter(
    (g) =>
      (engine === "all" || g.rows.some((r) => r.engine === engine)) &&
      (presence === "all" || g.rows.some((r) => matchesPresence(r)))
  );
  const shownFlat = rows.filter((r) => (engine === "all" || r.engine === engine) && matchesPresence(r));
  const noMatch = view === "grouped" ? shownGroups.length === 0 : shownFlat.length === 0;

  const latest = rows.map((r) => r.generatedAt).sort().pop();
  const latestDay = latest ? formatDay(latest) : null;
  const scope = [
    brandName.trim() || null,
    latestDay ? `latest scan ${latestDay}` : null,
    v3.verbatimTotal > rows.length
      ? `${rows.length} most recent of ${v3.verbatimTotal} answers across ${engines.length} engine${engines.length === 1 ? "" : "s"}`
      : `${rows.length} answer${rows.length === 1 ? "" : "s"} across ${engines.length} engine${engines.length === 1 ? "" : "s"}`,
  ].filter(Boolean);

  return (
    <div className="rd">
      <div className="rd-ttl">
        <div>
          <h1>Mentions</h1>
          {rows.length > 0 ? <p>{scope.join(" · ")}</p> : null}
        </div>
      </div>
      {v3.previewNotice ? <p className="rd-note" style={{ marginTop: 12 }}>{v3.previewNotice}</p> : null}

      {rows.length === 0 ? (
        <div className="rd-cd rd-empty" style={{ marginTop: 32 }}>
          No answers stored yet. They appear here as each engine returns them.
        </div>
      ) : (
        <>
          <div className="mn-kp">
            <div className="rd-cd mn-kc">
              <div className="rd-kh">
                <span><i className="rd-dot" style={{ background: "var(--rd-vis)" }} />Presence in answers</span>
              </div>
              {synth.analysed > 0 ? (
                <>
                  <div className="mn-kv">
                    {synth.named}
                    <span className="mn-kv-of"> of {synth.analysed} analysed</span>
                  </div>
                  <div
                    className="rd-bar"
                    role="img"
                    aria-label={`${synth.named} of ${synth.analysed} analysed answers name ${you}`}
                  >
                    <i style={{ width: `${(synth.named / synth.analysed) * 100}%` }} />
                  </div>
                </>
              ) : (
                <div className="mn-kv is-none">No data</div>
              )}
            </div>

            <div className="rd-cd mn-kc">
              <div className="rd-kh">
                <span><i className="rd-dot" style={{ background: "var(--rd-rank)" }} />How answers describe you</span>
              </div>
              {synth.toned > 0 ? (
                <>
                  <div className="mn-kv">
                    {synth.toned}
                    <span className="mn-kv-of"> {synth.toned === 1 ? "answer" : "answers"} with a tone</span>
                  </div>
                  <div
                    className="mn-tonebar"
                    role="img"
                    aria-label={`${synth.tone.positive} positive, ${synth.tone.neutral} neutral, ${synth.tone.mixed} mixed, ${synth.tone.negative} negative`}
                  >
                    {(["positive", "neutral", "mixed", "negative"] as const).map((t) =>
                      synth.tone[t] > 0 ? (
                        <i key={t} className={`mn-tone2-${t}`} style={{ width: `${(synth.tone[t] / synth.toned) * 100}%` }} title={`${synth.tone[t]} ${t}`} />
                      ) : null
                    )}
                  </div>
                  <div className="mn-legend">
                    {(["positive", "neutral", "mixed", "negative"] as const).map((t) =>
                      synth.tone[t] > 0 ? (
                        <span key={t}>
                          <i className={`rd-dot mn-tdot-${t}`} />
                          {synth.tone[t]} {t}
                        </span>
                      ) : null
                    )}
                  </div>
                </>
              ) : (
                <div className="mn-kv is-none">No data</div>
              )}
            </div>

            <div className="rd-cd mn-kc">
              <div className="rd-kh">
                <span><i className="rd-dot" style={{ background: "var(--rd-sov)" }} />Named alongside you</span>
              </div>
              {competitors.length > 0 && synth.named > 0 ? (
                <div className="mn-kv">
                  {synth.alongside}
                  <span className="mn-kv-of"> {synth.alongside === 1 ? "brand" : "brands"}</span>
                </div>
              ) : (
                <div className="mn-kv is-none">No data</div>
              )}
            </div>
          </div>

          <section className="rd-s" aria-labelledby="mn-answers">
            <div className="rd-sh">
              <div>
                <h2 id="mn-answers">Answers</h2>
                <p>The stored answers, word for word. {v3.cadenceCopy}.</p>
              </div>
            </div>
            <div className="mn-filters">
              <Seg<MnPresence>
                label="Presence"
                value={presence}
                onChange={setPresence}
                options={[
                  ["all", `All (${rows.length})`],
                  ["mentioned", `Mentioned (${rows.filter((r) => r.brandMentioned === true).length})`],
                  ["absent", `Without you (${rows.filter((r) => r.brandMentioned === false).length})`],
                ]}
              />
              <Seg<string>
                label="Engine"
                value={engine}
                onChange={setEngine}
                options={[["all", "All engines"], ...engines.map((e): [string, string] => [e, engineLabelFor(e)])]}
              />
              <Seg<MnView>
                label="View"
                value={view}
                onChange={setView}
                options={[["grouped", "By question"], ["flat", "Flat"]]}
              />
            </div>

            {noMatch ? (
              <div className="rd-cd rd-empty">No answers match these filters.</div>
            ) : view === "grouped" ? (
              shownGroups.map((g) => (
                <MentionGroup key={g.prompt} group={g} you={you} brandName={brandName} competitors={competitors} />
              ))
            ) : (
              <div className="rd-cd mn-group">
                {shownFlat.map((r) => (
                  <AnswerRow key={r.rawAnswerId} row={r} brandName={brandName} competitors={competitors} showPrompt />
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function MentionGroup({
  group,
  you,
  brandName,
  competitors,
}: {
  group: MnGroup;
  you: string;
  brandName: string;
  competitors: string[];
}) {
  const analysed = group.rows.filter((r) => r.brandMentioned !== null);
  const absentRows = group.rows.filter((r) => r.brandMentioned === false);
  const rivals = useMemo(() => {
    const seen = new Map<string, string>();
    for (const r of absentRows) for (const n of namesIn(r.answerText, competitors)) seen.set(n.toLowerCase(), n);
    return [...seen.values()];
  }, [absentRows, competitors]);
  const gateOpen = !PLAN_GATE_ENABLED;

  return (
    <div className="rd-cd mn-group">
      <div className="mn-gh">
        <div className="mn-gtop">
          <h3 className="mn-gq">{group.prompt}</h3>
          <span className="mn-tag">{group.branded ? "Branded comparison" : "Open-market question"}</span>
        </div>
        <div className="mn-cons">
          {group.rows.map((r) => (
            <span key={r.rawAnswerId}>
              <i className={`rd-dot mn-cdot-${toneDotClass(r)}`} />
              {consensusText(r)}
            </span>
          ))}
        </div>
      </div>
      {absentRows.length > 0 ? (
        <div className="mn-miss">
          <p>
            You&apos;re missing from {absentRows.length} of {analysed.length} answers to this question.
            {rivals.length > 0 ? ` When AI answered it, it named ${rivals.join(", ")}, not ${you}.` : ""}
          </p>
          {gateOpen ? (
            <QuickTaskButton
              triggerLabel="Turn into a task"
              triggerClassName="rd-btn"
              context={{
                title: `Show up for "${group.prompt.slice(0, 80)}", you're missing from ${absentRows
                  .map((r) => engineLabelFor(r.engine))
                  .join(" + ")}`,
                originSection: "mentions",
                originLabel: "Mentions · absent answer",
                originSignature: `mentions:absent:${group.prompt}`,
                affectedPrompts: [group.prompt],
              }}
            />
          ) : null}
        </div>
      ) : null}
      {group.rows.map((r) => (
        <AnswerRow key={r.rawAnswerId} row={r} brandName={brandName} competitors={competitors} />
      ))}
    </div>
  );
}

function AnswerRow({
  row,
  brandName,
  competitors,
  showPrompt = false,
}: {
  row: V3VerbatimAnswer;
  brandName: string;
  competitors: string[];
  showPrompt?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [showEvidence, setShowEvidence] = useState(false);
  const [showSources, setShowSources] = useState(false);
  const evidence = row.mentionEvidence ?? [];
  const long = row.answerText.length > PREVIEW_MIN_CHARS;
  const verified = row.citations.filter((c) => c.verified).length;
  const day = formatDay(row.generatedAt);
  const meta = [
    row.methodLabel,
    day,
    row.runKind === "on_demand" ? "fresh check" : row.runKind === "onboarding" ? "first look" : null,
  ].filter(Boolean);
  return (
    <article className="mn-ans">
      <div className="mn-meta">
        <span className="mn-eng">
          <EngineLogo id={engineLogoId(row.engine)} size={14} tone="mono" />
          {engineLabelFor(row.engine)}
        </span>
        <span>{meta.join(" · ")}</span>
        <span className="mn-chips">
          {row.brandMentioned === true && row.brandPosition ? <span className="mn-chip">#{row.brandPosition}</span> : null}
          {row.positionUnavailable ? <span className="mn-chip">position unavailable</span> : null}
          {row.brandMentioned === true && row.sentiment ? (
            <span className="mn-chip">
              <i className={`rd-dot mn-tdot-${row.sentiment}`} />
              {row.sentiment}
            </span>
          ) : null}
          {row.brandMentioned === false ? <span className="mn-chip">Not named</span> : null}
          {row.brandMentioned === null ? <span className="mn-chip">Analysing</span> : null}
        </span>
      </div>
      {showPrompt ? <p className="mn-p">&ldquo;{row.prompt}&rdquo;</p> : null}
      <p className={`mn-text${open ? "" : " is-clamped"}`}>
        {highlight(row.answerText, brandName || null, competitors, MN_HIGHLIGHT)}
      </p>
      <div className="mn-acts">
        {long ? (
          <button type="button" className="rd-link" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            {open ? "Show less" : "Show full answer"}
          </button>
        ) : null}
        {evidence.length > 0 ? (
          <button type="button" className="rd-link" aria-expanded={showEvidence} onClick={() => setShowEvidence((v) => !v)}>
            {showEvidence ? "Hide why this counts" : `Why this counts (${evidence.length})`}
          </button>
        ) : null}
      </div>
      {showEvidence && evidence.length > 0 ? (
        <ul className="mn-ev">
          {evidence.map((e, i) => (
            <li key={`${e.alias}-${i}`}>
              <p>{e.snippet || "No snippet stored for this mention."}</p>
              <span>
                {e.alias} · {EVIDENCE_COPY[e.kind] ?? "Counted before the current detection rules; not re-checked."}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {row.positionUnavailable ? <p className="rd-note">{POSITION_UNAVAILABLE_NOTE}</p> : null}
      <div className="mn-src">
        {row.citations.length === 0 ? (
          <span>No sources cited</span>
        ) : (
          <>
            <span>
              {row.citations.length} {row.citations.length === 1 ? "source" : "sources"} cited
              {verified > 0 ? ` · ${verified} verified` : ""}
            </span>
            <button type="button" className="rd-link" aria-expanded={showSources} onClick={() => setShowSources((v) => !v)}>
              {showSources ? "Hide sources" : "See sources"}
            </button>
          </>
        )}
      </div>
      {showSources && row.citations.length > 0 ? (
        <div className="mn-srclist">
          {row.citations.map((c, i) => (
            <span key={`${c.url}-${i}`} title={c.url}>
              {c.domain}
              <em>{c.verified ? "verified" : "extracted"}</em>
            </span>
          ))}
        </div>
      ) : null}
    </article>
  );
}
