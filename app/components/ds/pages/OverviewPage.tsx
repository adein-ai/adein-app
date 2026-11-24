"use client";

import { LineChart, ShareOfVoice, seriesColor, type LineSeries, type ShareSlice } from "@/app/components/ds/charts";
import { useCitationGaps, type Loadable, type Recommendation } from "@/app/components/ds/data";
import { useNotifications } from "@/app/components/ds/shell";
import {
  BarCell,
  Button,
  Card,
  CardHead,
  CardLink,
  DASH,
  DeltaText,
  EmptyState,
  EngineRow,
  Group,
  KpiCard,
  PrimaryButton,
  RankedRow,
  SegmentedControl,
  Skeleton,
  Tag,
  YouTag,
  formatPct,
  ordinal,
  shortDate,
  timeAgo,
} from "@/app/components/ds/ui";
import { tileStatusCopy } from "@/lib/visibility/v3/ui-labels";
import { ENGINE_IDS, ENGINE_LABELS } from "@/lib/visibility/v3/constants";
import type { DashboardPayload, DashboardRankingRow } from "@/lib/types";
import { useMemo, useState } from "react";

/*
 * Overview, rebuilt to match design-system/reference/overview.dc.html:
 * header (in the shell) → Performance (4 KPI cards; Visibility and Share of voice switch the chart),
 * Visibility over time ⇄ Share of voice + By engine → Competition (Where you stand + Citation gaps)
 * → Next steps (Recommended + Activity). Every number comes from the dashboard payload and the
 * same endpoints the existing pages call. Missing values are a dash, never a zero.
 */

type Metric = "vis" | "sov";

export interface OverviewPageProps {
  data: DashboardPayload | null;
  /** Show deltas and "vs" baselines (the header's "vs previous" switch). */
  compare: boolean;
  windowDays: number;
  periodLabel: string;
  workspaceKey: string;
  recommendations: Loadable<Recommendation[]>;
  onOpen: (hub: string, tab: string) => void;
  onWhyDown: (engine: string) => void;
  onRunCheck: () => void;
  runBusy: boolean;
}

function you(data: DashboardPayload | null): DashboardRankingRow | null {
  return data?.ranking.find((r) => r.isYou) ?? null;
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

export function OverviewPage({ data, compare, windowDays, periodLabel, workspaceKey, recommendations, onOpen, onWhyDown, onRunCheck, runBusy }: OverviewPageProps) {
  const [metric, setMetric] = useState<Metric>("vis");
  const [switched, setSwitched] = useState(false);
  const pick = (m: Metric) => {
    if (m === metric) return;
    setMetric(m);
    setSwitched(true);
  };

  const me = you(data);
  const measured = Boolean(data && data.scoreDisplay !== null && (!data.v3 || data.v3.sampleCount > 0));

  /* KPIs */
  const visValue = measured && data ? data.scoreDisplay : null;
  const visChange = measured && data && compare ? data.deltaDisplay.value : null;
  const visBase = visValue !== null && visChange !== null ? `vs ${formatPct(round1(visValue - visChange))}` : null;

  const position = me && me.visibility !== null && me.position > 0 ? me.position : null;
  const sov = me && typeof me.sov === "number" ? me.sov : null;
  const owned = useMemo(() => {
    if (!data || !measured) return null;
    if (data.v3?.citationSummary) return data.v3.citationSummary.ownedCount;
    return data.citations.filter((c) => c.owned).reduce((s, c) => s + (c.count || 0), 0);
  }, [data, measured]);
  const trackedBrands = data?.ranking.length ?? 0;

  /* Visibility over time: your real series. Competitor history is not stored per day, so the chart
     draws your line only rather than inventing competitor lines. */
  const trend = useMemo(() => (data?.trend ?? []).filter((p) => Number.isFinite(p.score)), [data]);
  const lineSeries: LineSeries[] = useMemo(
    () => (trend.length > 0 ? [{ id: "you", name: data?.brandName ?? "You", color: "var(--teal)", values: trend.map((p) => round1(p.score)), you: true }] : []),
    [trend, data?.brandName]
  );
  const lineDates = useMemo(() => trend.map((p) => (p.date ? shortDate(p.date) : p.label)), [trend]);

  /* Share of voice slices */
  const slices: ShareSlice[] = useMemo(() => {
    if (!data) return [];
    const rows = data.ranking.filter((r) => typeof r.sov === "number");
    let k = 0;
    const out: ShareSlice[] = rows.map((r) => ({
      id: r.name,
      name: r.name,
      share: r.sov as number,
      color: r.isYou ? "var(--teal)" : seriesColor(k++),
      you: r.isYou,
      change: null,
    }));
    const total = out.reduce((s, x) => s + x.share, 0);
    if (out.length > 0 && total < 99.5) out.push({ id: "__other", name: "Other brands", share: Math.max(0, 100 - total), color: "var(--series-other)", change: null });
    return out;
  }, [data]);

  /* Engines */
  const engines = useMemo(() => {
    if (!data) return [];
    const scores = data.platformScores ?? {};
    const changeOf = (key: string): number | null => {
      const p = scores[key];
      if (!compare || !p || !p.hasData || p.hasPrevious !== true) return null;
      return p.delta;
    };
    if (data.v3) {
      return (data.v3.liveRoster ?? data.v3.roster)
        .filter((t) => t.status !== "coming_soon")
        .map((t) => {
          const copy = tileStatusCopy(t.status, t.engine);
          const value = copy.showsData && t.score !== null ? t.score : null;
          const change = value === null ? null : changeOf(t.engine);
          return { key: t.engine, label: t.label, value, change, missing: value === null ? (copy.showsData ? "No data" : copy.label) : undefined };
        });
    }
    return ENGINE_IDS.filter((k) => scores[k]?.hasData === true && typeof scores[k]?.score === "number").map((k) => ({
      key: k as string,
      label: ENGINE_LABELS[k],
      value: scores[k].score as number,
      change: changeOf(k),
      missing: undefined,
    }));
  }, [data, compare]);
  const dropping = engines.filter((e) => e.value !== null && e.change !== null && e.change <= -1).sort((a, b) => (a.change as number) - (b.change as number))[0] ?? null;

  /* Where you stand */
  type SortKey = "visibility" | "sov" | "position";
  const [sortKey, setSortKey] = useState<SortKey>("visibility");
  const standings = useMemo(() => {
    if (!data) return [];
    const val = (r: DashboardRankingRow): number | null =>
      sortKey === "visibility" ? r.visibility : sortKey === "sov" ? (typeof r.sov === "number" ? r.sov : null) : r.visibility !== null && r.position > 0 ? r.position : null;
    const sorted = [...data.ranking].sort((a, b) => {
      const va = val(a);
      const vb = val(b);
      if (va === null && vb === null) return 0;
      if (va === null) return 1;
      if (vb === null) return -1;
      return sortKey === "position" ? va - vb : vb - va;
    });
    const top = sorted.slice(0, 5);
    const meRow = sorted.find((r) => r.isYou);
    if (meRow && !top.includes(meRow)) top.push(meRow);
    return top.map((r) => ({ row: r, place: sorted.indexOf(r) + 1 }));
  }, [data, sortKey]);
  const hasPrevious = Boolean(data && data.deltaDisplay.value !== null);
  const rankedBrands = data ? data.ranking.filter((r) => r.visibility !== null) : [];
  const myPlace = me && me.visibility !== null ? [...rankedBrands].sort((a, b) => (b.visibility ?? 0) - (a.visibility ?? 0)).indexOf(me) + 1 : 0;

  const gapsState = useCitationGaps(measured ? workspaceKey : "", windowDays);
  // Not measured: nothing to compare, so the card shows its empty state instead of loading forever.
  const gaps: typeof gapsState = measured ? gapsState : { status: "ok", data: { gaps: [] } };
  const activity = useNotifications(workspaceKey);

  if (!data) {
    return (
      <Card still>
        <EmptyState
          size="page"
          icon="eye"
          title="No answers in this period yet"
          action={
            <PrimaryButton icon="refresh" onClick={onRunCheck} disabled={runBusy}>
              {runBusy ? "Checking" : "Run a fresh check"}
            </PrimaryButton>
          }
        >
          Visibility, share of voice and your competitors appear here once AI answers are in.
        </EmptyState>
      </Card>
    );
  }

  return (
    <>
      <Group label="Performance">
        <section aria-label="Key metrics" className="ds-kpi-grid">
          <KpiCard
            label="Visibility"
            icon="eye"
            value={visValue !== null ? formatPct(visValue) : null}
            change={visChange}
            unit="pts"
            baseline={visBase}
            title={`Share of tracked prompts that mention ${data.brandName}. Click to chart it.`}
            pressed={metric === "vis"}
            onClick={() => pick("vis")}
          />
          <KpiCard
            label="Average position"
            icon="position"
            value={position !== null ? position.toFixed(1) : null}
            lowerIsBetter
            title="Your average place in an AI answer when you are mentioned. Lower is better."
          />
          <KpiCard
            label="Share of voice"
            icon="pie"
            value={sov !== null ? `${sov.toFixed(1)}%` : null}
            title={`Your mentions as a share of all mentions across ${trackedBrands} tracked brands. Click to chart it.`}
            pressed={metric === "sov"}
            onClick={() => pick("sov")}
          />
          <KpiCard label="Owned citations" icon="link" value={owned !== null ? String(owned) : null} title="AI answers that link to your own site" />
        </section>

        <div className="ds-row">
          <Card className="ds-col-main" id="trend">
            <CardHead
              title={metric === "vis" ? "Visibility over time" : "Share of voice"}
              sub={metric === "vis" ? (lineSeries.length > 0 ? `${periodLabel} · hover the line` : periodLabel) : "Your slice of all brand mentions"}
              action={
                <SegmentedControl<Metric>
                  sunken
                  label="Metric"
                  value={metric}
                  onChange={pick}
                  options={[
                    { value: "vis", label: "Visibility" },
                    { value: "sov", label: "Share of voice" },
                  ]}
                />
              }
            />
            {metric === "vis" ? (
              lineSeries.length > 0 && lineDates.length > 0 ? (
                <LineChart
                  key="vis"
                  series={lineSeries}
                  dates={lineDates}
                  maxHint={10}
                  swapped={switched}
                  legendNames={{ you: `${data.brandName} (you)` }}
                  ariaLabel={`Line chart: ${data.brandName} visibility over ${lineDates.length} readings, latest ${formatPct(lineSeries[0].values[lineSeries[0].values.length - 1] ?? 0)}.`}
                />
              ) : (
                <div className={`ds-chart-empty${switched ? " ds-swap-in" : ""}`}>The line starts after your first reading.</div>
              )
            ) : slices.length > 0 ? (
              <ShareOfVoice
                key="sov"
                slices={slices}
                swapped={switched}
                ariaLabel={`Donut chart: ${slices.map((s) => `${s.name} ${s.share.toFixed(1)}%`).join(", ")}.`}
              />
            ) : (
              <div className={`ds-chart-empty${switched ? " ds-swap-in" : ""}`}>Share of voice appears once brands are mentioned.</div>
            )}
          </Card>

          <Card className="ds-col-side">
            <CardHead title="By engine" sub="Your visibility per engine" action={<CardLink onClick={() => onOpen("insights", "visibility")}>Details</CardLink>} />
            {engines.length === 0 ? (
              <EmptyState title="No engine results yet">Each engine appears after its first answers.</EmptyState>
            ) : (
              <div className="ds-engines">
                {engines.map((e) => (
                  <EngineRow
                    key={e.key}
                    engine={e.key}
                    label={e.label}
                    value={e.value}
                    change={e.change}
                    dropping={dropping?.key === e.key}
                    missingLabel={e.missing}
                  />
                ))}
              </div>
            )}
            <div className="ds-card__foot">
              <span title={data.v3?.cadenceCopy ?? undefined}>{compare && hasPrevious ? "Change vs previous period" : periodLabel}</span>
              {dropping ? (
                <button type="button" className="ds-link-alert" onClick={() => onWhyDown(dropping.key)}>
                  Why is {dropping.label} down?
                </button>
              ) : null}
            </div>
          </Card>
        </div>
      </Group>

      <Group label="Competition">
        <div className="ds-row">
          <Card variant="flush" className="ds-col-main">
            <CardHead
              title="Where you stand"
              sub={myPlace > 0 ? `You rank ${ordinal(myPlace)} of ${rankedBrands.length} tracked brands` : `${trackedBrands} tracked brands`}
              action={<CardLink onClick={() => onOpen("insights", "competitors")}>All competitors</CardLink>}
            />
            {standings.length === 0 ? (
              <div style={{ padding: "0 24px 16px" }}>
                <EmptyState title="No competitors yet" action={<Button icon="plus" onClick={() => onOpen("insights", "competitors")}>Add a competitor</Button>}>
                  Add the brands you compete with to see where you stand.
                </EmptyState>
              </div>
            ) : (
              <div className="ds-table-wrap">
                <table className="ds-table">
                  <thead>
                    <tr>
                      <th scope="col" style={{ width: 32 }}>#</th>
                      <th scope="col">Brand</th>
                      <SortTh label="Visibility" k="visibility" sortKey={sortKey} onSort={setSortKey} style={{ width: "34%" }} />
                      <SortTh label="Share of voice" k="sov" sortKey={sortKey} onSort={setSortKey} num />
                      <SortTh label="Avg. position" k="position" sortKey={sortKey} onSort={setSortKey} num />
                      <th scope="col" className="num">Change</th>
                    </tr>
                  </thead>
                  <tbody>
                    {standings.map(({ row, place }) => (
                      <tr key={row.name} className={row.isYou ? "is-you" : undefined}>
                        <td className={row.isYou ? undefined : "muted"}>{row.visibility === null ? DASH : place}</td>
                        <td className="strong">
                          {row.name}
                          {row.isYou ? <YouTag /> : null}
                        </td>
                        <td>
                          <BarCell value={row.visibility} you={row.isYou} />
                        </td>
                        <td className="num">{typeof row.sov === "number" ? `${row.sov.toFixed(1)}%` : DASH}</td>
                        <td className="num">{row.visibility !== null && row.position > 0 ? row.position.toFixed(1) : DASH}</td>
                        <td className="num">{compare && hasPrevious ? <DeltaText change={row.change} /> : DASH}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card variant="list" className="ds-col-side">
            <CardHead title="Citation gaps" sub="Cited for competitors, not you" action={<CardLink onClick={() => onOpen("insights", "sources")}>All sources</CardLink>} />
            {gaps.status === "loading" ? (
              <div className="ds-ranked ds-loading" style={{ gap: 18, paddingBottom: 16 }}>
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} width={`${80 - i * 12}%`} />
                ))}
              </div>
            ) : gaps.status === "error" ? (
              <EmptyState title="Couldn't load sources" />
            ) : gaps.data.gaps.length === 0 ? (
              <div style={{ paddingBottom: 16 }}>
                <EmptyState title="No gaps right now">Domains that cite competitors but not you appear here.</EmptyState>
              </div>
            ) : (
              <div className="ds-ranked">
                <div className="ds-list-head">
                  <span>Domain</span>
                  <span>Citations</span>
                </div>
                {(() => {
                  const top = [...gaps.data.gaps].sort((a, b) => b.competitorCitations - a.competitorCitations).slice(0, 5);
                  const max = top[0]?.competitorCitations || 1;
                  return top.map((g) => (
                    <RankedRow
                      key={g.domain}
                      name={g.domain}
                      value={g.competitorCitations}
                      share={(g.competitorCitations / max) * 100}
                      title={g.competitors.length > 0 ? `Cites ${g.competitors.slice(0, 3).join(", ")}` : undefined}
                      onClick={() => onOpen("insights", "sources")}
                    />
                  ));
                })()}
              </div>
            )}
          </Card>
        </div>
      </Group>

      <Group label="Next steps">
        <div className="ds-row">
          <Card variant="list" className="ds-col-main">
            <CardHead title="Recommended" sub="By expected impact" action={<CardLink onClick={() => onOpen("actions", "recommendations")}>All recommendations</CardLink>} />
            {recommendations.status === "loading" ? (
              <div className="ds-actions ds-loading">
                {[0, 1].map((i) => (
                  <div key={i} className="ds-action">
                    <div className="ds-action__main">
                      <Skeleton width="70%" />
                      <Skeleton width="40%" height={12} />
                    </div>
                  </div>
                ))}
              </div>
            ) : recommendations.status === "error" ? (
              <div style={{ paddingBottom: 16 }}>
                <EmptyState title="Couldn't load recommendations" />
              </div>
            ) : recommendations.data.length === 0 ? (
              <div style={{ paddingBottom: 16 }}>
                <EmptyState title="All caught up">New recommendations appear here after each check.</EmptyState>
              </div>
            ) : (
              <div className="ds-actions">
                {recommendations.data.slice(0, 3).map((r) => (
                  <div key={r.id} className="ds-action">
                    <div className="ds-action__main">
                      <span className="ds-action__title">{r.title}</span>
                      {r.meta ? <span className="ds-action__meta">{r.meta}</span> : null}
                    </div>
                    <Tag tone={r.impact === "high" ? "high" : "neutral"} className="ds-tag--impact">
                      {r.impactLabel}
                    </Tag>
                    <Button variant="review" onClick={() => onOpen("actions", "recommendations")}>
                      Review
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card variant="tight" className="ds-col-side">
            <CardHead
              title="Activity"
              sub="Latest updates"
              action={<CardLink onClick={() => window.dispatchEvent(new CustomEvent("adein:open-notifications"))}>View all</CardLink>}
            />
            {activity.items === null && !activity.error ? (
              <div className="ds-loading" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} width={`${75 - i * 10}%`} />
                ))}
              </div>
            ) : activity.error && activity.items === null ? (
              <EmptyState title="Couldn't load activity" action={<Button onClick={() => void activity.reload()}>Try again</Button>} />
            ) : (activity.items ?? []).length === 0 ? (
              <EmptyState title="No activity yet">Checks, recommendations and tasks show up here.</EmptyState>
            ) : (
              <ol className="ds-activity">
                {(activity.items ?? []).slice(0, 4).map((n, i) => (
                  <li key={i}>
                    <span className={`ds-activity__dot${i === 0 && new Date(n.at).getTime() > activity.lastSeen ? " is-new" : ""}`} aria-hidden="true" />
                    <div className="ds-activity__body">
                      <span>{n.title}</span>
                      <span className="ds-activity__meta">{timeAgo(n.at)}</span>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      </Group>
    </>
  );
}

function SortTh<K extends string>({ label, k, sortKey, onSort, num, style }: { label: string; k: K; sortKey: K; onSort: (k: K) => void; num?: boolean; style?: React.CSSProperties }) {
  const active = sortKey === k;
  return (
    <th scope="col" className={num ? "num" : undefined} aria-sort={active ? (k === "position" ? "ascending" : "descending") : undefined} style={style}>
      <button type="button" className="ds-th-sort" data-active={active} onClick={() => onSort(k)}>
        {label}
        {active ? (k === "position" ? " ↑" : " ↓") : ""}
      </button>
    </th>
  );
}

export function OverviewSkeletonDs() {
  return (
    <div className="ds-loading" style={{ display: "flex", flexDirection: "column", gap: 32 }} aria-busy="true" aria-label="Loading overview">
      <div className="ds-kpi-grid">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="ds-card ds-kpi">
            <Skeleton width={110} height={16} />
            <Skeleton width={90} height={30} />
          </div>
        ))}
      </div>
      <div className="ds-row">
        <div className="ds-card ds-col-main" style={{ height: 340 }}>
          <Skeleton width={180} height={16} />
        </div>
        <div className="ds-card ds-col-side" style={{ height: 340 }}>
          <Skeleton width={100} height={16} />
        </div>
      </div>
    </div>
  );
}
