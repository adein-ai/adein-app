"use client";

import { LineChart, QuadrantChart, cornerName, seriesColor, type LineSeries } from "@/app/components/ds/charts";
import { Matrix } from "@/app/components/dashboard/VisibilityPage";
import {
  BarCell,
  Card,
  CardHead,
  CardLink,
  DASH,
  EmptyState,
  EngineMark,
  Group,
  KpiCard,
  SegmentedControl,
  YouTag,
  formatPct,
  ordinal,
  shortDate,
} from "@/app/components/ds/ui";
import { classifySourceType, SOURCE_TYPE_LABELS } from "@/lib/source-types";
import type { DashboardCitationRow, DashboardPayload } from "@/lib/types";
import { ENGINE_LABELS } from "@/lib/visibility/v3/constants";
import { entitledTiles, formatSampleCount, observedEngineCount, tileStatusCopy } from "@/lib/visibility/v3/ui-labels";
import { useMemo, useState } from "react";

/*
 * Visibility, rebuilt on the design system with the Overview's parts: Performance KPIs, the trend
 * line + prompt-type breakdown, a "Break it down" card (engine / competitor / topic / source) and
 * "Where you sit" (the existing quadrant and matrix, moved into raised cards). Same payload fields
 * the previous page read; missing values are a dash, never a zero.
 */

type Dimension = "engine" | "competitor" | "topic" | "source";

interface Row {
  key: string;
  label: string;
  /** 0..100 bar width; null = not measured. */
  value: number | null;
  display: string;
  sub?: string;
  you?: boolean;
  /** Your own data (engine, topic rows): teal bar without the row tint. */
  mine?: boolean;
  tag?: string;
  engine?: string;
  title?: string;
  onClick?: () => void;
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

export function VisibilityPageDs({
  data,
  compare,
  periodLabel,
  scanError,
  onDemandText,
  onDismissScanError,
  onOpen,
  onOpenTopic,
}: {
  data: DashboardPayload;
  compare: boolean;
  periodLabel: string;
  scanError: string | null;
  onDemandText: string | null;
  onDismissScanError: () => void;
  onOpen: (hub: string, tab: string) => void;
  onOpenTopic: (topic: string) => void;
}) {
  const v3 = data.v3 ?? null;
  const measured = data.scoreDisplay !== null && (!v3 || v3.sampleCount > 0);
  const me = data.ranking.find((r) => r.isYou) ?? null;
  const ranked = data.ranking.filter((r) => r.visibility !== null).sort((a, b) => (b.visibility as number) - (a.visibility as number));
  const place = me && me.visibility !== null ? ranked.indexOf(me) + 1 : 0;

  const visValue = measured ? data.scoreDisplay : null;
  const visChange = measured && compare ? data.deltaDisplay.value : null;
  const answers = v3 ? (v3.engineFilter ? v3.engineFilter.sampleCount : v3.sampleCount) : new Set((data.promptAnalysis ?? []).map((r) => r.prompt)).size;
  const entitled = v3 ? entitledTiles(v3.roster).length : (data.activePlatforms ?? []).length;
  const observed = v3 ? observedEngineCount(v3.roster) : Object.values(data.platformScores ?? {}).filter((p) => p.hasData).length;

  /* Trend */
  const trend = useMemo(() => data.trend.filter((p) => Number.isFinite(p.score)), [data.trend]);
  const series: LineSeries[] = useMemo(
    () => (trend.length > 0 ? [{ id: "you", name: data.brandName, color: "var(--teal)", values: trend.map((p) => round1(p.score)), you: true }] : []),
    [trend, data.brandName]
  );
  const dates = useMemo(() => trend.map((p) => (p.date ? shortDate(p.date) : p.label)), [trend]);
  const methodChanges = v3?.methodChanges ?? [];

  /* Prompt types */
  const byClass = v3?.visibilityByClass ?? null;
  const classRows: Array<{ key: string; label: string; value: number | null; title: string }> = [
    { key: "discovery", label: "Discovery", value: byClass?.discovery ?? null, title: "Category questions that never name a brand" },
    { key: "comparison", label: "Comparison", value: byClass?.comparison ?? null, title: "Questions that compare brands or ask for alternatives" },
    { key: "branded", label: "Branded", value: byClass?.branded ?? null, title: "Questions that name your brand" },
  ];

  /* Breakdown */
  const [dim, setDim] = useState<Dimension>("engine");
  const rows = useMemo(() => buildRows(dim, data, onOpenTopic), [dim, data, onOpenTopic]);
  const [matrixOpen, setMatrixOpen] = useState(false);

  return (
    <>
      {scanError ? (
        <div className="ds-page-alert" role="alert">
          <span>
            That check didn&apos;t run: {scanError}
            {onDemandText ? ` (${onDemandText})` : ""}
          </span>
          <button type="button" className="ds-page-alert__close" aria-label="Dismiss" onClick={onDismissScanError}>
            ×
          </button>
        </div>
      ) : null}

      <Group label="Performance">
        <section aria-label="Key metrics" className="ds-kpi-grid">
          <KpiCard
            label="Visibility"
            icon="eye"
            value={visValue !== null ? formatPct(visValue) : null}
            change={visChange}
            unit="pts"
            baseline={visValue !== null && visChange !== null ? `vs ${formatPct(round1(visValue - visChange))}` : null}
            title={`Share of analysed answers that mention ${data.brandName}${v3?.engineFilter ? ` on ${v3.engineFilter.label}` : ""}.`}
          />
          <KpiCard
            label="Rank"
            icon="position"
            value={place > 0 ? ordinal(place) : null}
            baseline={place > 0 ? `of ${ranked.length} brands` : null}
            title="Your place among tracked brands by visibility."
          />
          <KpiCard label="Answers analysed" icon="message" value={answers > 0 ? String(answers) : null} title={v3 ? "AI answers behind these numbers in this period." : "Prompts behind these numbers."} />
          <KpiCard
            label="Engines measured"
            icon="overview"
            value={entitled > 0 ? `${observed}/${entitled}` : null}
            title="Engines with at least one stored answer in this period, of the engines on your plan."
          />
        </section>

        <div className="ds-row">
          <Card className="ds-col-main">
            <CardHead title="Visibility over time" sub={series.length > 0 ? `${periodLabel} · hover the line` : periodLabel} />
            {series.length > 0 ? (
              <LineChart series={series} dates={dates} maxHint={10} legendNames={{ you: `${data.brandName} (you)` }} ariaLabel={`Line chart: ${data.brandName} visibility over ${dates.length} readings.`} />
            ) : (
              <div className="ds-chart-empty">The line starts after your first reading.</div>
            )}
            {methodChanges.length > 0 ? (
              <p className="ds-chart-note" title={methodChanges.map((m) => `${shortDate(m.date)}: ${m.engine} ${m.from} to ${m.to}`).join("\n")}>
                Collection method changed {methodChanges.length === 1 ? "once" : `${methodChanges.length} times`}
              </p>
            ) : null}
          </Card>

          <Card className="ds-col-side">
            <CardHead title="By prompt type" sub="Mention rate per class" />
            {byClass ? (
              <div className="ds-engines">
                {classRows.map((c) => (
                  <div key={c.key} className="ds-engine" title={c.title}>
                    <div className="ds-engine__top">
                      <span className="ds-engine__name">{c.label}</span>
                      {c.value === null ? <span className="ds-engine__value is-none">No data</span> : <span className="ds-engine__value">{formatPct(c.value, 0)}</span>}
                    </div>
                    <div className="ds-track" aria-hidden="true">
                      {c.value !== null ? <span style={{ width: `${Math.max(0, Math.min(100, c.value))}%` }} /> : null}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="No prompt classes yet">Discovery, comparison and branded rates appear after analysed answers.</EmptyState>
            )}
          </Card>
        </div>
      </Group>

      <Group label="Breakdown">
        <Card variant="flush" still>
          <CardHead
            title="Break it down"
            sub={dim === "engine" ? "Visibility per engine" : dim === "competitor" ? "Visibility per brand" : dim === "topic" ? "Visibility per topic" : "Cited domains"}
            action={
              <SegmentedControl<Dimension>
                sunken
                label="Break down by"
                value={dim}
                onChange={(d) => {
                  setDim(d);
                  setMatrixOpen(false);
                }}
                options={[
                  { value: "engine", label: "Engine" },
                  { value: "competitor", label: "Competitor" },
                  { value: "topic", label: "Topic" },
                  { value: "source", label: "Source" },
                ]}
              />
            }
          />
          {rows.length === 0 ? (
            <div style={{ padding: "0 24px 16px" }}>
              <EmptyState title={emptyTitle(dim)} />
            </div>
          ) : (
            <div className="ds-table-wrap">
              <table className="ds-table">
                <thead>
                  <tr>
                    <th scope="col">{dim === "engine" ? "Engine" : dim === "competitor" ? "Brand" : dim === "topic" ? "Topic" : "Domain"}</th>
                    <th scope="col" style={{ width: "42%" }}>
                      {dim === "source" ? "Citations" : "Visibility"}
                    </th>
                    <th scope="col" className="num">
                      {dim === "topic" ? "Prompts" : dim === "source" ? "Type" : dim === "engine" ? "Answers" : "Avg. position"}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr
                      key={r.key}
                      className={`${r.you ? "is-you" : ""}${r.onClick ? " is-clickable" : ""}`}
                      onClick={r.onClick}
                      title={r.title}
                    >
                      <td className="strong">
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                          {r.engine ? <EngineMark engine={r.engine} label={r.label} /> : null}
                          {r.onClick ? (
                            <button type="button" className="ds-card__link" style={{ color: "var(--text-1)", fontWeight: 500 }} onClick={(e) => { e.stopPropagation(); r.onClick?.(); }}>
                              {r.label}
                            </button>
                          ) : (
                            r.label
                          )}
                          {r.you ? r.tag ? <span className="ds-tag ds-tag--you">{r.tag}</span> : <YouTag /> : null}
                        </span>
                      </td>
                      <td>{r.value === null ? <span className="ds-dtext--flat">{r.display}</span> : <BarCell value={r.value} you={r.you || r.mine} display={r.display} />}</td>
                      <td className="num muted">{r.sub ?? DASH}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {dim === "competitor" ? (
            <div className="ds-card__foot" style={{ margin: "0 24px", paddingBottom: 8 }}>
              <CardLink onClick={() => setMatrixOpen((o) => !o)}>{matrixOpen ? "Hide engine matrix" : "Show engine matrix"}</CardLink>
              <CardLink onClick={() => onOpen("insights", "competitors")}>All competitors</CardLink>
            </div>
          ) : dim === "source" ? (
            <div className="ds-card__foot" style={{ margin: "0 24px", paddingBottom: 8 }}>
              <span />
              <CardLink onClick={() => onOpen("insights", "sources")}>All sources</CardLink>
            </div>
          ) : dim === "topic" ? (
            <div className="ds-card__foot" style={{ margin: "0 24px", paddingBottom: 8 }}>
              <span />
              <CardLink onClick={() => onOpen("actions", "prompts")}>All prompts</CardLink>
            </div>
          ) : null}
        </Card>
        {dim === "competitor" && matrixOpen ? (
          <Card still>
            <CardHead title="Engine matrix" sub="Visibility per brand and engine" />
            <div className="ds-legacy">
              <Matrix viewData={data} />
            </div>
          </Card>
        ) : null}
      </Group>

      {data.quadrant.length > 1 ? (
        <Group label="Where you sit">
          <Card still>
            <CardHead title="Visibility vs position" sub="Every tracked brand" action={<CardLink onClick={() => onOpen("insights", "competitors")}>All competitors</CardLink>} />
            {(() => {
              let k = 0;
              const pts = data.quadrant
                .filter((r) => r.visibility !== null && r.positionStrength !== null)
                .map((r) => ({
                  name: r.name,
                  x: r.visibility as number,
                  y: r.positionStrength as number,
                  you: r.isBrand,
                  color: r.isBrand ? "var(--teal)" : seriesColor(k++),
                }));
              const meP = pts.find((p) => p.you);
              const omitted = data.quadrant.length - pts.length;
              return (
                <>
                  <QuadrantChart points={pts} ariaLabel="Scatter chart: visibility across, position strength up, split into Niche players, Leaders, Laggers and Contenders." />
                  <div className="ds-card__foot">
                    <span>{meP ? `You: ${cornerName(meP.x, meP.y)}` : "You are not plotted yet"}</span>
                    {omitted > 0 ? <span title="A brand missing a visibility or position reading stays off the chart; missing is not zero.">{omitted} not plotted</span> : null}
                  </div>
                </>
              );
            })()}
          </Card>
        </Group>
      ) : null}
    </>
  );
}

function emptyTitle(dim: Dimension): string {
  if (dim === "engine") return "Engine results appear after your first check";
  if (dim === "competitor") return "No brands to compare yet";
  if (dim === "topic") return "No prompt topics yet";
  return "No cited domains yet";
}

function buildRows(dim: Dimension, data: DashboardPayload, onOpenTopic: (topic: string) => void): Row[] {
  if (dim === "engine") {
    const v3 = data.v3 ?? null;
    if (v3) {
      const rows = entitledTiles(v3.roster).map((t): Row => {
        const copy = tileStatusCopy(t.status, t.engine);
        const value = copy.showsData && t.score !== null ? t.score : null;
        return {
          key: t.engine,
          label: t.label,
          engine: t.engine,
          mine: true,
          value,
          display: value === null ? (copy.showsData ? "No data" : copy.label) : formatPct(value),
          sub: formatSampleCount(t.sampleCount, t.expectedCount),
          title: [t.methodLabel, t.modelLabel, copy.detail, t.note].filter(Boolean).join(" · ") || undefined,
        };
      });
      return [...rows.filter((r) => r.value !== null).sort((a, b) => (b.value as number) - (a.value as number)), ...rows.filter((r) => r.value === null)];
    }
    const scores = data.platformScores ?? {};
    const active = new Set((data.activePlatforms ?? []).map((l) => l.toLowerCase()));
    return Object.entries(scores)
      .filter(([key]) => active.has(((ENGINE_LABELS as Record<string, string>)[key] ?? key).toLowerCase()))
      .map(([key, s]): Row => {
        const has = s.hasData === true && typeof s.score === "number";
        const label = (ENGINE_LABELS as Record<string, string>)[key] ?? key;
        return { key, label, engine: key, mine: true, value: has ? (s.score as number) : null, display: has ? formatPct(s.score as number, 0) : "No data", sub: `${s.promptCount} prompts` };
      })
      .sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
  }
  if (dim === "competitor") {
    return [...data.ranking]
      .sort((a, b) => {
        if (a.visibility === null && b.visibility === null) return a.rank - b.rank;
        if (a.visibility === null) return 1;
        if (b.visibility === null) return -1;
        return b.visibility - a.visibility;
      })
      .map((r) => ({
        key: r.name,
        label: r.name,
        value: r.visibility,
        display: r.visibility === null ? "No data" : formatPct(r.visibility),
        sub: r.visibility !== null && r.position > 0 ? r.position.toFixed(1) : undefined,
        you: Boolean(r.isYou),
      }));
  }
  if (dim === "topic") {
    return [...data.topics]
      .sort((a, b) => {
        if (a.score === null && b.score === null) return a.name.localeCompare(b.name);
        if (a.score === null) return 1;
        if (b.score === null) return -1;
        return b.score - a.score;
      })
      .map((t) => ({
        key: t.id,
        label: t.name,
        value: t.score,
        display: t.score === null ? "No data" : formatPct(t.score, 0),
        sub: String(t.prompts),
        mine: true,
        onClick: () => onOpenTopic(t.name),
      }));
  }
  const byDomain = new Map<string, { domain: string; count: number; owned: boolean }>();
  for (const c of data.citations as DashboardCitationRow[]) {
    const entry = byDomain.get(c.domain) ?? { domain: c.domain, count: 0, owned: false };
    entry.count += c.count || 0;
    entry.owned = entry.owned || c.owned;
    byDomain.set(c.domain, entry);
  }
  const list = [...byDomain.values()].sort((a, b) => b.count - a.count || a.domain.localeCompare(b.domain));
  const max = list.reduce((m, e) => Math.max(m, e.count), 0);
  return list.slice(0, 25).map((e) => ({
    key: e.domain,
    label: e.domain,
    value: max > 0 ? (e.count / max) * 100 : 0,
    display: String(e.count),
    sub: SOURCE_TYPE_LABELS[classifySourceType(e.domain, e.owned).type],
    you: e.owned,
    tag: "Owned",
  }));
}

