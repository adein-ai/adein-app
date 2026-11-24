"use client";

import { QuickTaskButton } from "@/app/components/dashboard/QuickTaskButton";
import { Icon } from "@/app/components/ds/Icon";
import { useModalFocus } from "@/app/components/ds/useModalFocus";
import { Card, CardHead, Group, KpiCard } from "@/app/components/ds/ui";
import type { DomainSplitRow } from "@/lib/citation-analysis";
import { PLAN_GATE_ENABLED } from "@/lib/dashboard-flags";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

/*
 * Sources, rebuilt to the Claude Design reference (sources.zip, 2026-11).
 * Every number comes from /api/workspace/sources: `split` gives each cited
 * site's answers broken into mention you / rivals only / no brand.
 */

interface PageRow {
  domain: string;
  path: string;
  url: string;
  title?: string | null;
  owned: boolean;
  count: number;
}

export interface SourcesPageData {
  totalCitations: number;
  previousTotal: number | null;
  previousSites: number | null;
  ownCount: number;
  sites: number;
  split: DomainSplitRow[];
  pages: PageRow[];
}

type Bucket = "side" | "barely" | "never";
const SIDE_SHARE = 0.2;
const GAPS_DEFAULT = 8;
const LIST_TOP = 3;

function bucketOf(row: DomainSplitRow): Bucket {
  if (row.mentionYou === 0) return "never";
  return row.mentionYou / row.answers >= SIDE_SHARE ? "side" : "barely";
}

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

export function SourcesPageDs({ data }: { data: SourcesPageData }) {
  const [open, setOpen] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const lists = useMemo(() => {
    const out: Record<Bucket, DomainSplitRow[]> = { side: [], barely: [], never: [] };
    for (const row of data.split) out[bucketOf(row)].push(row);
    return out;
  }, [data.split]);

  const gaps = useMemo(
    () =>
      data.split
        .filter((r) => r.rivalsOnly > r.mentionYou)
        .sort((a, b) => b.rivalsOnly - b.mentionYou - (a.rivalsOnly - a.mentionYou) || b.answers - a.answers),
    [data.split]
  );
  const scale = Math.max(1, ...gaps.map((g) => Math.max(g.rivalsOnly, g.mentionYou)));
  const shownGaps = showAll ? gaps : gaps.slice(0, GAPS_DEFAULT);
  const openRow = open ? data.split.find((r) => r.domain === open) ?? null : null;

  const ownPct = data.totalCitations > 0 ? Math.round((data.ownCount / data.totalCitations) * 100) : null;

  return (
    <>
      <Group label="Summary">
        <div className="ds-kpi-grid so-kpis">
          <KpiCard
            label="Citations"
            icon="link"
            value={String(data.totalCitations)}
            change={data.previousTotal !== null ? data.totalCitations - data.previousTotal : null}
            digits={0}
            baseline={data.previousTotal !== null ? `vs ${data.previousTotal}` : null}
          />
          <KpiCard
            label="Cite your site"
            icon="file"
            value={String(data.ownCount)}
            baseline={ownPct !== null ? `${ownPct}% of all` : null}
          />
          <KpiCard
            label="Sites cited"
            icon="eye"
            value={String(data.sites)}
            change={data.previousSites !== null ? data.sites - data.previousSites : null}
            digits={0}
            baseline={data.previousSites !== null ? `vs ${data.previousSites}` : null}
          />
          <KpiCard label="Never mention you" icon="globe" value={String(lists.never.length)} baseline="outreach targets" />
        </div>
      </Group>

      <Group label="Sites">
        <div className="so-lists">
          <SiteList kind="side" title="On your side" rows={lists.side} onOpen={setOpen} />
          <SiteList kind="barely" title="Barely mention you" rows={lists.barely} onOpen={setOpen} />
          <SiteList kind="never" title="Never mention you" rows={lists.never} onOpen={setOpen} />
        </div>
      </Group>

      <Card className="so-gaps">
        <CardHead
          title="Gaps by site"
          action={
            <span className="so-legend">
              <span><i className="is-rival" />Rivals</span>
              <span><i className="is-you" />You</span>
              <span><i className="is-never" />Never</span>
            </span>
          }
        />
        {gaps.length === 0 ? (
          <p className="so-empty">No site mentions your rivals more than you in this period.</p>
        ) : (
          <>
            <div className="so-grow so-ghead" aria-hidden="true">
              <span>Site</span>
              <span className="so-axis">
                <span className="so-axis-l">← mention rivals</span>
                <span className="so-axis-r">mention you →</span>
              </span>
              <span className="so-gapnum">Gap</span>
              <span />
            </div>
            <ul className="so-glist">
              {shownGaps.map((g) => {
                const left = (g.rivalsOnly / scale) * 100;
                const right = (g.mentionYou / scale) * 100;
                return (
                  <li key={g.domain}>
                    <button
                      type="button"
                      className="so-grow"
                      onClick={() => setOpen(g.domain)}
                      title={`${g.rivalsOnly} name rivals only · ${g.mentionYou} name you`}
                    >
                      <span className="so-site">{g.domain}</span>
                      <span className="so-axis">
                        <span className="so-half so-half-l">
                          <span className="so-line is-rival" style={{ width: `${left}%` }}><i /></span>
                        </span>
                        <span className="so-mid" />
                        <span className="so-half so-half-r">
                          {g.mentionYou === 0 ? (
                            <span className="so-ring" />
                          ) : (
                            <span className="so-line is-you" style={{ width: `${right}%` }}><i /></span>
                          )}
                        </span>
                      </span>
                      <span className="so-gapnum">−{g.rivalsOnly - g.mentionYou}</span>
                      <Icon name="chevronRight" size={14} />
                    </button>
                  </li>
                );
              })}
            </ul>
            {gaps.length > GAPS_DEFAULT ? (
              <button type="button" className="ds-card__link so-more" onClick={() => setShowAll((v) => !v)}>
                {showAll ? "Show fewer" : `Show all ${gaps.length} sites`}
              </button>
            ) : null}
          </>
        )}
      </Card>

      {openRow ? (
        <SitePanel row={openRow} pages={data.pages.filter((p) => p.domain === openRow.domain)} onClose={() => setOpen(null)} />
      ) : null}
    </>
  );
}

function SiteList({
  kind,
  title,
  rows,
  onOpen,
}: {
  kind: Bucket;
  title: string;
  rows: DomainSplitRow[];
  onOpen: (domain: string) => void;
}) {
  const extra = rows.length - LIST_TOP;
  const line = (r: DomainSplitRow) => (
    <li key={r.domain}>
      <button type="button" onClick={() => onOpen(r.domain)}>
        <span>{r.domain}</span>
        <span className="so-val">{kind === "never" ? plural(r.answers, "citation") : `${r.mentionYou} of ${r.answers}`}</span>
      </button>
    </li>
  );
  return (
    <div className={`so-list is-${kind}${extra > 0 ? " can-grow" : ""}`} tabIndex={extra > 0 ? 0 : undefined}>
      <div className="ds-card so-list-card">
        <div className="so-list-head">
          <h3>{title}</h3>
          <b>{rows.length}</b>
        </div>
        {rows.length === 0 ? (
          <p className="so-empty">None in this period.</p>
        ) : (
          <>
            <ul className="so-rows so-rows-top">{rows.slice(0, LIST_TOP).map(line)}</ul>
            {extra > 0 ? (
              <>
                <ul className="so-rows so-rows-rest">{rows.slice(LIST_TOP).map(line)}</ul>
                <p className="so-foot so-foot-more">+ {extra} more</p>
                <p className="so-foot so-foot-all">Showing all {rows.length}</p>
              </>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

function SitePanel({ row, pages, onClose }: { row: DomainSplitRow; pages: PageRow[]; onClose: () => void }) {
  const panelRef = useModalFocus();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const bucket = bucketOf(row);
  const verdict =
    bucket === "never" ? "Never mentions you" : bucket === "barely" ? "Barely mentions you" : "On your side";
  const total = Math.max(1, row.answers);
  const maxRival = Math.max(1, ...row.rivals.map((r) => r.count));
  const sortedPages = [...pages].sort((a, b) => b.count - a.count).slice(0, 8);

  const host = typeof document !== "undefined" ? (document.querySelector(".ds-app") ?? document.body) : null;
  if (!host) return null;
  return createPortal(
    <div className="mx-scrim" onClick={onClose}>
      <aside ref={panelRef} tabIndex={-1} className="mx-panel" role="dialog" aria-modal="true" aria-label={`${row.domain} detail`} onClick={(e) => e.stopPropagation()}>
        <header className="mx-panel-head">
          <div>
            <p className="mx-panel-k">Cited {plural(row.answers, "time")}</p>
            <h3 className="mx-panel-q">{row.domain}</h3>
            <p className={`mx-panel-v so-verdict is-${bucket}`}>{verdict}</p>
          </div>
          <button type="button" className="mx-icon" aria-label="Close" onClick={onClose}>
            <Icon name="close" size={16} />
          </button>
        </header>
        <div className="mx-panel-body">
          <section>
            <h4>Its citations</h4>
            <div className="so-split" aria-hidden="true">
              {row.mentionYou > 0 ? <span className="is-you" style={{ flexGrow: row.mentionYou / total }} /> : null}
              {row.rivalsOnly > 0 ? <span className="is-rival" style={{ flexGrow: row.rivalsOnly / total }} /> : null}
              {row.noBrand > 0 ? <span className="is-none" style={{ flexGrow: row.noBrand / total }} /> : null}
            </div>
            <p className="so-split-key">
              <span><b className="is-you">{row.mentionYou}</b> mention you</span>
              <span><b>{row.rivalsOnly}</b> mention rivals only</span>
              <span><b>{row.noBrand}</b> mention no brand</span>
            </p>
          </section>
          {row.rivals.length > 0 ? (
            <section>
              <h4>Mentions instead</h4>
              <ul className="so-rivals">
                {row.rivals.map((r) => (
                  <li key={r.name}>
                    <span>{r.name}</span>
                    <span className="so-rbar"><i style={{ width: `${(r.count / maxRival) * 100}%` }} /></span>
                    <span className="so-val">{r.count}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {sortedPages.length > 0 ? (
            <section>
              <h4>Pages AI cites</h4>
              <ul className="so-pages">
                {sortedPages.map((p) => (
                  <li key={p.url}>
                    <a href={p.url} target="_blank" rel="noreferrer noopener">{p.title || p.path || p.domain}</a>
                    <span className="so-val">{p.count}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
        <footer className="mx-panel-foot">
          {!PLAN_GATE_ENABLED ? (
            <QuickTaskButton
              triggerLabel="Create outreach task"
              triggerClassName="ds-primary"
              context={{
                title: `Get ${row.domain} to mention us`,
                originSection: "sources",
                originLabel: `Sources · ${row.domain}`,
                originSignature: `sources:outreach:${row.domain}`,
              }}
            />
          ) : (
            <span />
          )}
        </footer>
      </aside>
    </div>,
    host
  );
}
