"use client";

import { apiFetch } from "@/lib/auth-client";
import { KpiCard } from "@/app/components/ds/ui";
import type { CitationGapRow, CitationSummary, SourceMixEntry } from "@/lib/citation-analysis";
import { PLAN_GATE_ENABLED } from "@/lib/dashboard-flags";
import { SOURCE_TYPE_LABELS, type SourceType } from "@/lib/source-types";
import { ENGINE_LABELS } from "@/lib/visibility/v3/constants";
import { QuickTaskButton } from "@/app/components/dashboard/QuickTaskButton";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { DomainSplitRow } from "@/lib/citation-analysis";
import { SourcesPageDs } from "@/app/components/ds/pages/SourcesPage";

/*
 * Sources, redesigned per docs/Dashboard Redesign/CHANGES.md section 6.
 * Presentation only. Same /api/workspace/sources payload, plus one additive
 * read-only field (`previous`) so later-scan deltas can show. Source health
 * scores are not shown (the formula is untouched). Null is never shown as zero.
 */

interface SourceRowPayload {
  id: string;
  domain: string;
  path: string;
  url: string;
  sourceType: SourceType;
  sourceRule: string;
  owned: boolean;
  platforms: string[];
  count: number;
  uniquePromptCount: number;
  examplePrompts: string[];
  brandOnPage: "yes" | "no" | "na";
  competitorOwned: string | null;
}

interface SourcesPayload {
  brandName: string;
  windowDays: number;
  sampleCount: number;
  pageChecksAvailable: boolean;
  generatedAt: string;
  summary: CitationSummary;
  mix: SourceMixEntry[];
  sources: SourceRowPayload[];
  gap: CitationGapRow[];
  /** Per-site split (2026-11 redesign). */
  split?: DomainSplitRow[];
  /** Read-only previous window. Absent or null until a previous window holds citations. */
  previous?: { windowDays: number; totalCitations: number; domains: Record<string, number> } | null;
}

interface DomainGroup {
  domain: string;
  count: number;
  type: SourceType;
  rival: string | null;
  owned: boolean;
  engines: string[];
  pages: SourceRowPayload[];
}

// Mirrors INSIGHT_MIN_OCCURRENCES in lib/citation-analysis.ts (the existing cold-start guard).
// That module is server-side logic, so the number is repeated here rather than imported.
const SMALL_SAMPLE = 20;
const DOMAINS_DEFAULT = 10;
const GAPS_DEFAULT = 7;
const PAGE_STEP = 10;

function typeLabel(type: SourceType): string {
  return type === "other" ? "Not classified" : SOURCE_TYPE_LABELS[type];
}

function engineLabel(id: string): string {
  return (ENGINE_LABELS as Record<string, string>)[id] ?? id;
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

function share(count: number, total: number): string {
  return total > 0 ? `${((count / total) * 100).toFixed(1)}%` : "0.0%";
}

function Delta({ delta, label }: { delta: number; label: string }) {
  if (delta === 0) return <span className="sr-delta">No change {label}</span>;
  return (
    <span className="sr-delta">
      <i className={delta > 0 ? "up" : "dn"} aria-hidden="true">{delta > 0 ? "▲" : "▼"}</i>
      <span className="sr-sr">{delta > 0 ? "Up" : "Down"}</span> {Math.abs(delta)} {label}
    </span>
  );
}

export function SourcesPanel({ onRunFreshCheck, windowDays: windowProp }: { onRunFreshCheck?: () => void; windowDays?: number } = {}) {
  const [data, setData] = useState<SourcesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [windowState, setWindowDays] = useState(7);
  const windowDays = windowProp ?? windowState;
  const [view, setView] = useState<"domain" | "type">("domain");
  const [openDomain, setOpenDomain] = useState<string | null>(null);
  const [showAllDomains, setShowAllDomains] = useState(false);
  const [openGap, setOpenGap] = useState<string | null>(null);
  const [showAllGaps, setShowAllGaps] = useState(false);
  const [showHow, setShowHow] = useState(false);
  const [query, setQuery] = useState("");
  const [pageType, setPageType] = useState<SourceType | "all" | "no_mention">("all");
  const [pagesShown, setPagesShown] = useState(PAGE_STEP);

  const load = useCallback(async (days: number, signal: AbortSignal) => {
    setLoading(true);
    setError(false);
    try {
      const res = await apiFetch(`/api/workspace/sources?windowDays=${days}`, { signal });
      const json = await res.json();
      // A response that lands after the window changed or the page unmounted
      // belongs to a request nobody is waiting for, drop it.
      if (signal.aborted) return;
      if (!res.ok) throw new Error(json.error ?? "Failed to load sources");
      setData(json as SourcesPayload);
    } catch {
      if (signal.aborted) return;
      setError(true);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(windowDays, controller.signal);
    return () => controller.abort();
  }, [windowDays, attempt, load]);

  const sources = useMemo(() => data?.sources ?? [], [data]);
  const total = data?.summary.totalCitations ?? 0;

  const domains = useMemo<DomainGroup[]>(() => {
    const map = new Map<string, DomainGroup>();
    for (const row of sources) {
      const g = map.get(row.domain);
      if (g) {
        g.count += row.count;
        g.pages.push(row);
        for (const p of row.platforms) if (!g.engines.includes(p)) g.engines.push(p);
        if (!g.rival && row.competitorOwned) g.rival = row.competitorOwned;
      } else {
        map.set(row.domain, {
          domain: row.domain,
          count: row.count,
          type: row.sourceType,
          rival: row.competitorOwned,
          owned: row.owned,
          engines: [...row.platforms],
          pages: [row],
        });
      }
    }
    return [...map.values()].sort((a, b) => b.count - a.count || a.domain.localeCompare(b.domain));
  }, [sources]);

  const prev = data?.previous ?? null;
  const prevLabel = prev ? `vs previous ${prev.windowDays} days` : "";

  const ownCount = sources.filter((r) => r.owned).reduce((s, r) => s + r.count, 0);
  const checkedPages = sources.filter((r) => !r.owned && r.brandOnPage !== "na").length;
  const anyChecks = checkedPages > 0 && data?.summary.brandFoundPct !== null;

  const gaps = useMemo(() => (Array.isArray(data?.gap) ? data.gap.filter((g) => g.displayed) : null), [data]);

  const typeOptions = useMemo(
    () => [...(data?.mix ?? [])].sort((a, b) => b.count - a.count).map((m) => m.type),
    [data]
  );

  const filteredPages = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sources.filter((r) => {
      if (pageType === "no_mention") {
        if (r.owned || r.brandOnPage !== "no") return false;
      } else if (pageType !== "all" && r.sourceType !== pageType) return false;
      if (q && !`${r.domain}${r.path}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [sources, query, pageType]);

  const date = data
    ? new Date(data.generatedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
    : "";

  const header = (
    <div className="rd-ttl">
      <div>
        <h1>Sources</h1>
        {data && !loading && !error && data.sampleCount > 0 && total > 0 ? (
          <p>
            {data.brandName} · {data.windowDays}-day window to {date} · {plural(total, "citation")} across{" "}
            {plural(domains.length, "domain")} · from {plural(data.sampleCount, "answer")}
          </p>
        ) : (
          <p>Where AI assistants get their information about your category.</p>
        )}
      </div>
      <div className="sr-seg" role="group" aria-label="Window">
        {[7, 30].map((d) => (
          <button key={d} type="button" aria-pressed={windowDays === d} onClick={() => setWindowDays(d)}>
            {d} days
          </button>
        ))}
      </div>
    </div>
  );

  if (error && !loading) {
    return (
      <div className="rd">
        {header}
        <div className="rd-cd rd-s">
          <div className="rd-err">
            <span>Sources couldn&apos;t load.</span>
            <button type="button" className="rd-btn" onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (loading || !data) {
    return (
      <div className="rd" aria-busy="true">
        {header}
        <div className="sr-kp">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="rd-cd sr-kc">
              <span className="rd-sk" style={{ width: "50%" }} />
              <span className="rd-sk" style={{ width: "36%", height: 28 }} />
              <span className="rd-sk" style={{ width: "70%" }} />
            </div>
          ))}
        </div>
        <div className="rd-s">
          <div className="rd-sh"><div><h2>Who AI cites</h2></div></div>
          <div className="rd-cd sr-rows">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="sr-skrow">
                <span className="rd-sk" style={{ width: `${70 - i * 8}%` }} />
                <span className="rd-sk" style={{ width: "40%" }} />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (data.sampleCount === 0) {
    return (
      <div className="rd">
        {header}
        <div className="rd-cd rd-s sr-empty">
          <strong>No citations yet</strong>
          <span>Sources appear here after your first completed scan.</span>
          {onRunFreshCheck ? (
            <button type="button" className="sr-btn" onClick={onRunFreshCheck}>
              Run a fresh check
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  if (total === 0) {
    return (
      <div className="rd">
        {header}
        <div className="rd-cd rd-s sr-empty">
          <strong>No citations in this window</strong>
          <span>Try a longer window or run a fresh check.</span>
        </div>
      </div>
    );
  }

  if (Array.isArray(data.split)) {
    return (
      <SourcesPageDs
        data={{
          totalCitations: total,
          previousTotal: prev ? prev.totalCitations : null,
          previousSites: prev && Object.keys(prev.domains).length > 0 ? Object.keys(prev.domains).length : null,
          ownCount,
          sites: domains.length,
          split: data.split,
          pages: sources,
        }}
      />
    );
  }

  const smallSample = total < SMALL_SAMPLE;
  const top10 = domains.slice(0, DOMAINS_DEFAULT);
  const top10Sum = top10.reduce((s, d) => s + d.count, 0);
  const onceCount = domains.filter((d) => d.count === 1).length;
  const multiEngine = domains.filter((d) => d.engines.length > 1).length;
  const shownDomains = showAllDomains ? domains : top10;
  const maxDomain = domains[0]?.count ?? 1;
  const typeRows = [...data.mix].sort((a, b) => b.count - a.count);
  const maxType = typeRows[0]?.count ?? 1;
  const shownGaps = gaps ? (showAllGaps ? gaps : gaps.slice(0, GAPS_DEFAULT)) : [];

  return (
    <div className="rd">
      {header}

      <section className="ds-kpi-grid" aria-label="Key metrics">
        <KpiCard
          label="Citations"
          icon="link"
          value={String(total)}
          change={prev ? total - prev.totalCitations : null}
          digits={0}
          baseline={prev ? `vs ${prev.totalCitations}` : plural(data.sampleCount, "answer")}
          title={`Citations across ${plural(data.sampleCount, "answer")}${smallSample ? ". Small sample, so ranks can shift with one answer" : ""}.`}
        />
        <KpiCard
          label="Domains"
          icon="globe"
          value={String(domains.length)}
          title={domains.length > DOMAINS_DEFAULT ? `Top ${DOMAINS_DEFAULT} supply ${top10Sum} citations (${share(top10Sum, total)}).` : `${plural(domains.length, "domain")} cited.`}
        />
        <KpiCard label="Your own site" icon="file" value={String(ownCount)} baseline={total > 0 ? `of ${total}` : null} title={`${ownCount} of ${total} citations point to your own site.`} />
        <KpiCard
          label="Pages that mention you"
          icon="eye"
          value={anyChecks ? `${data.summary.brandFoundPct}%` : null}
          baseline={anyChecks ? `of ${plural(checkedPages, "page")}` : null}
          title={anyChecks ? "Cited pages that name your brand, of the pages we checked." : "Checked weekly, none complete yet."}
        />
      </section>

      {/* Who AI cites */}
      <section className="rd-s" aria-label="Who AI cites">
        <div className="rd-sh">
          <div>
            <h2>Who AI cites</h2>
            <p>{view === "domain" ? "Sources ranked by how often the engines cited them" : "Citations grouped by the kind of site"}</p>
          </div>
          <div className="sr-seg" role="group" aria-label="Group by">
            <button type="button" aria-pressed={view === "domain"} onClick={() => setView("domain")}>By domain</button>
            <button type="button" aria-pressed={view === "type"} onClick={() => setView("type")}>By type</button>
          </div>
        </div>
        <div className="rd-cd">
          <div className="sr-rows">
            {view === "domain"
              ? shownDomains.map((d, i) => {
                  const open = openDomain === d.domain;
                  const dDelta = prev ? d.count - (prev.domains[d.domain] ?? 0) : 0;
                  return (
                    <div key={d.domain} className="sr-item">
                      <button
                        type="button"
                        className="sr-r"
                        aria-expanded={open}
                        onClick={() => setOpenDomain(open ? null : d.domain)}
                      >
                        <span className="sr-rank">{i + 1}</span>
                        <span className="sr-lab">
                          <span className="sr-name">
                            <i className={`ti ti-chevron-right sr-chev${open ? " is-open" : ""}`} aria-hidden="true" />
                            {d.domain}
                          </span>
                          <span className="sr-sub">
                            {d.rival ? `Rival site: ${d.rival}` : typeLabel(d.type)} · {d.engines.map(engineLabel).join(", ")} ·{" "}
                            {plural(d.pages.length, "page")}
                            {prev && dDelta !== 0 ? (
                              <>
                                {" · "}
                                <Delta delta={dDelta} label={prevLabel} />
                              </>
                            ) : null}
                          </span>
                        </span>
                        <span className={`sr-track${d.owned ? " is-you" : ""}`}><i style={{ width: `${(d.count / maxDomain) * 100}%` }} /></span>
                        <span className="sr-val">
                          <b>{d.count}</b>
                          <span>{share(d.count, total)}</span>
                        </span>
                      </button>
                      {open ? (
                        <div className="sr-pages">
                          {d.pages.map((p) => (
                            <div key={p.id} className="sr-pg">
                              <a href={p.url} target="_blank" rel="noreferrer">{p.path}</a>
                              <span>{p.count}</span>
                            </div>
                          ))}
                          <p className="sr-rule">
                            {typeLabel(d.type)}: {d.pages[0]?.sourceRule ?? "No rule matched"}
                          </p>
                        </div>
                      ) : null}
                    </div>
                  );
                })
              : typeRows.map((t, i) => (
                  <div key={t.type} className="sr-item">
                    <div className="sr-r is-static">
                      <span className="sr-rank">{i + 1}</span>
                      <span className="sr-lab">
                        <span className="sr-name">{typeLabel(t.type)}</span>
                        <span className="sr-sub">
                          {plural(t.uniqueDomains, "domain")}
                          {t.type === "other" ? " · no classification rule matched" : ""}
                        </span>
                      </span>
                      <span className="sr-track"><i style={{ width: `${(t.count / maxType) * 100}%` }} /></span>
                      <span className="sr-val">
                        <b>{t.count}</b>
                        <span>{t.pct.toFixed(1)}%</span>
                      </span>
                    </div>
                  </div>
                ))}
          </div>
          <div className="sr-foot">
            {view === "domain" ? (
              <>
                <span>
                  {onceCount} of {domains.length} domains are cited exactly once. {multiEngine} are cited by more than one engine.
                </span>
                {domains.length > DOMAINS_DEFAULT ? (
                  <button type="button" className="rd-link" onClick={() => setShowAllDomains((v) => !v)}>
                    {showAllDomains ? `Show top ${DOMAINS_DEFAULT}` : `Show all ${domains.length} domains`}
                  </button>
                ) : null}
              </>
            ) : (
              <>
                <span>Types come from a fixed rule list (known publishers, marketplaces, video and community sites, keywords).</span>
                <button type="button" className="rd-link" aria-expanded={showHow} onClick={() => setShowHow((v) => !v)}>
                  How types are assigned
                </button>
              </>
            )}
          </div>
          {view === "type" && showHow ? (
            <p className="sr-how">
              Each domain is matched against fixed lists of known community, video, marketplace, review, news and editorial
              sites, then against domain keywords and news top-level domains. Your own domain is Own site. A domain that
              matches nothing is Not classified.
            </p>
          ) : null}
        </div>
      </section>

      {/* Where rivals are cited and you are not */}
      <section className="rd-s" aria-label="Where rivals are cited and you are not">
        <div className="rd-sh">
          <div>
            <h2>Where rivals are cited and you are not</h2>
            <p>Ranked by how many prompts the domain appeared in</p>
          </div>
          {gaps && gaps.length > GAPS_DEFAULT ? (
            <button type="button" className="rd-link" onClick={() => setShowAllGaps((v) => !v)}>
              {showAllGaps ? "Show fewer" : `Show all ${gaps.length}`}
            </button>
          ) : null}
        </div>
        <div className="rd-cd">
          {!gaps ? (
            <div className="rd-err">
              <span>Where rivals are cited couldn&apos;t load.</span>
              <button type="button" className="rd-btn" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
            </div>
          ) : gaps.length === 0 ? (
            <div className="rd-empty">No domains in this window where rivals are cited and you are not.</div>
          ) : (
            <div className="sr-gaps">
              {shownGaps.map((g) => {
                const open = openGap === g.domain;
                return (
                  <div key={g.domain} className="sr-item">
                    <button
                      type="button"
                      className="sr-g"
                      aria-expanded={open}
                      onClick={() => setOpenGap(open ? null : g.domain)}
                    >
                      <i className={`ti ti-chevron-right sr-chev${open ? " is-open" : ""}`} aria-hidden="true" />
                      <span className="sr-lab">
                        <span className="sr-name">{g.domain}</span>
                        <span className="sr-sub">{typeLabel(g.sourceType)}</span>
                      </span>
                      <span className="sr-rivals">
                        {g.competitors.slice(0, 3).join(", ")}
                        {g.competitors.length > 3 ? ` +${g.competitors.length - 3}` : ""}
                      </span>
                      <span className="sr-count">{plural(g.uniquePromptCount, "prompt")}</span>
                    </button>
                    {open ? (
                      <div className="sr-gopen">
                        <p className="sr-cf">Cited for</p>
                        {g.examplePrompts.map((ex) => (
                          <div key={`${ex.platform}|${ex.prompt}`} className="sr-ex">
                            <span>{engineLabel(ex.platform)}</span>
                            <span>{ex.prompt}</span>
                          </div>
                        ))}
                        <div className="sr-gfoot">
                          <span>
                            {plural(g.competitorCitations, "rival citation")} · {plural(g.competitorCount, "rival brand")} · you are
                            not cited on this domain
                          </span>
                          {!PLAN_GATE_ENABLED ? (
                            <QuickTaskButton
                              triggerLabel="Create task"
                              triggerClassName="sr-btn"
                              context={{
                                title: `Get ${data.brandName} cited on ${g.domain}`,
                                originSection: "sources",
                                originLabel: `Sources · ${g.domain}`,
                                originSignature: `sources:win:${g.domain}`,
                                affectedPrompts: g.examplePrompts.map((ex) => ex.prompt).slice(0, 5),
                              }}
                            />
                          ) : null}
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* All cited pages */}
      <section className="rd-s" aria-label="All cited pages">
        <div className="rd-sh">
          <div>
            <h2>All cited pages</h2>
            <p>Every page the engines cited in this window</p>
          </div>
        </div>
        <div className="rd-cd">
          <div className="sr-tools">
            <input
              type="search"
              className="sr-search"
              placeholder="Search pages"
              aria-label="Search pages"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPagesShown(PAGE_STEP);
              }}
            />
            <div className="sr-seg" role="group" aria-label="Filter by type">
              <button type="button" aria-pressed={pageType === "all"} onClick={() => { setPageType("all"); setPagesShown(PAGE_STEP); }}>
                All
              </button>
              {typeOptions.map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={pageType === t}
                  onClick={() => { setPageType(t); setPagesShown(PAGE_STEP); }}
                >
                  {typeLabel(t)}
                </button>
              ))}
              {anyChecks ? (
                <button
                  type="button"
                  aria-pressed={pageType === "no_mention"}
                  onClick={() => { setPageType("no_mention"); setPagesShown(PAGE_STEP); }}
                >
                  Doesn&apos;t mention you
                </button>
              ) : null}
            </div>
          </div>
          <div className="rd-tbl">
            {filteredPages.length === 0 ? (
              <div className="rd-empty">No pages match.</div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Page</th>
                    <th>Type</th>
                    <th>Engines</th>
                    <th className="num">Citations</th>
                    <th className="num">Prompts</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPages.slice(0, pagesShown).map((r) => (
                    <tr key={r.id}>
                      <td className="sr-pcell">
                        <a href={r.url} target="_blank" rel="noreferrer">
                          <b>{r.domain}</b>
                          <span>{r.path}</span>
                        </a>
                      </td>
                      <td>{r.competitorOwned ? `Rival site: ${r.competitorOwned}` : typeLabel(r.sourceType)}</td>
                      <td>{r.platforms.map(engineLabel).join(", ")}</td>
                      <td className="num">{r.count}</td>
                      <td className="num">{r.uniquePromptCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <div className="sr-foot">
            <span>
              {anyChecks
                ? `${Math.min(pagesShown, filteredPages.length)} of ${filteredPages.length} shown`
                : `${Math.min(pagesShown, filteredPages.length)} of ${filteredPages.length} shown. Whether each page mentions you is checked weekly. That filter appears here once a check completes.`}
            </span>
            {filteredPages.length > pagesShown ? (
              <button type="button" className="rd-link" onClick={() => setPagesShown((n) => n + PAGE_STEP)}>
                Show more
              </button>
            ) : null}
          </div>
        </div>
      </section>
    </div>
  );
}
