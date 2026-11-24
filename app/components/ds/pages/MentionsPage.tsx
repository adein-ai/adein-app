"use client";

import { QuickTaskButton } from "@/app/components/dashboard/QuickTaskButton";
import { seriesColor, useWidth } from "@/app/components/ds/charts";
import { Icon } from "@/app/components/ds/Icon";
import { useModalFocus } from "@/app/components/ds/useModalFocus";
import { Card, CardHead, Group, KpiCard } from "@/app/components/ds/ui";
import { PLAN_GATE_ENABLED } from "@/lib/dashboard-flags";
import type { V3DashboardExtras, V3VerbatimAnswer } from "@/lib/types";
import { ENGINE_LABELS } from "@/lib/visibility/v3/constants";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/*
 * Mentions, rebuilt to the Claude Design handoff (adein-design-system/mentions.zip):
 * summary cards, "Where your answers land" (engine to position flow), the answer list with a side
 * panel, and "Named alongside you". Every number comes from v3.verbatim; nothing is sampled.
 * Not built because the data does not exist yet: "How AI describes you" (descriptor phrases),
 * per-answer intent (V1.5), and change against the previous period on these cards.
 */

// Two destinations keep the flow calm (founder, 2026-11-24); the exact rank lives in the list.
type Bucket = "named" | "absent";

const BUCKETS: { key: Bucket; label: string }[] = [
  { key: "named", label: "Named" },
  { key: "absent", label: "Not named" },
];

const PAGE = 8;

function engineLabel(engine: string): string {
  return (ENGINE_LABELS as Record<string, string>)[engine] ?? engine;
}

function bucketOf(r: V3VerbatimAnswer): Bucket | null {
  if (r.brandMentioned === false) return "absent";
  return r.brandMentioned === true ? "named" : null;
}

function bucketLabel(b: Bucket | null): string {
  return b ? (BUCKETS.find((x) => x.key === b)?.label ?? "") : "every position";
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** First index of a name in the text, on word boundaries; -1 when absent. */
function indexOfName(text: string, name: string): number {
  if (name.trim().length < 2) return -1;
  const m = new RegExp(`(?<![A-Za-z0-9])${escapeRe(name)}(?![A-Za-z0-9])`, "i").exec(text);
  return m ? m.index : -1;
}

function shortDay(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function Highlight({ text, name }: { text: string; name: string }) {
  if (!name.trim()) return <>{text}</>;
  const parts = text.split(new RegExp(`((?<![A-Za-z0-9])${escapeRe(name)}(?![A-Za-z0-9]))`, "i"));
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <mark key={i} className="mx-hit">
            {p}
          </mark>
        ) : (
          <span key={i}>{p}</span>
        )
      )}
    </>
  );
}

interface Filter {
  engine: string | null;
  bucket: Bucket | null;
}

export function MentionsPageDs({ v3, brandName, competitors }: { v3: V3DashboardExtras; brandName: string; competitors: string[] }) {
  const you = brandName.trim() || "You";
  const rows = useMemo(() => v3.verbatim.filter((r) => bucketOf(r) !== null), [v3.verbatim]);
  const engines = useMemo(() => [...new Set(rows.map((r) => r.engine))], [rows]);
  const colorOf = (engine: string) => seriesColor(engines.indexOf(engine));

  const named = rows.filter((r) => r.brandMentioned === true);
  const first = rows.filter((r) => r.brandMentioned === true && r.brandPosition === 1).length;
  const absent = rows.filter((r) => r.brandMentioned === false).length;

  // Brands named in the same answers as you, and in all answers (for "top rival").
  const rivalCounts = useMemo(() => {
    const all = new Map<string, number>();
    const together = new Map<string, number>();
    for (const r of rows) {
      for (const c of competitors) {
        if (indexOfName(r.answerText, c) < 0) continue;
        all.set(c, (all.get(c) ?? 0) + 1);
        if (r.brandMentioned === true) together.set(c, (together.get(c) ?? 0) + 1);
      }
    }
    const sort = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1]);
    return { all: sort(all), together: sort(together) };
  }, [rows, competitors]);
  const topRival = rivalCounts.all[0] ?? null;

  const [filter, setFilter] = useState<Filter>({ engine: null, bucket: null });
  const [showAll, setShowAll] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const listed = useMemo(() => {
    // Best position first; named without a rank after ranked; not named last.
    const rank = (r: V3VerbatimAnswer) => (r.brandMentioned === false ? 1000 : (r.brandPosition ?? 500));
    return rows
      .filter((r) => (!filter.engine || r.engine === filter.engine) && (!filter.bucket || bucketOf(r) === filter.bucket))
      .sort((a, b) => rank(a) - rank(b) || a.prompt.localeCompare(b.prompt));
  }, [rows, filter]);
  const shown = showAll ? listed : listed.slice(0, PAGE);
  const filtered = Boolean(filter.engine || filter.bucket);
  const listTitle = filtered ? `${filter.engine ? engineLabel(filter.engine) : "All engines"} → ${bucketLabel(filter.bucket)}` : "All answers";

  const openIndex = openId ? listed.findIndex((r) => r.rawAnswerId === openId) : -1;
  const openRow = openIndex >= 0 ? listed[openIndex] : null;

  if (rows.length === 0) {
    return (
      <Card still>
        <CardHead title="No answers yet" />
        <p className="mx-empty">Answers appear here after your first scan finishes.</p>
      </Card>
    );
  }

  return (
    <>
      <Group label="Summary">
        <div className="ds-kpi-grid">
          <KpiCard label="Named in answers" icon="at" value={String(named.length)} baseline={`of ${rows.length}`} />
          <KpiCard label="Ranked #1" icon="position" value={String(first)} />
          <KpiCard label="Top rival" icon="users" value={topRival ? topRival[0] : null} baseline={topRival ? `in ${topRival[1]} answers` : undefined} />
          <KpiCard label="Not named" icon="eye" value={String(absent)} />
        </div>
      </Group>

      <Group label="Answers">
        <Card still>
          <div className="mx-flow-head">
            <h3 className="ds-card__title">Where your answers land</h3>
            <span className="mx-flow-total">
              <b>{named.length}</b> of {rows.length} answers name you
            </span>
          </div>
          <Flow
            rows={rows}
            engines={engines}
            colorOf={colorOf}
            filter={filter}
            onPick={(f) => {
              setFilter(f);
              setShowAll(false);
            }}
          />
        </Card>

          <Card still className="mx-side">
            <CardHead title="Named alongside you" />
            {rivalCounts.together.length === 0 ? (
              <p className="mx-empty">No tracked competitor appears in the answers that name you.</p>
            ) : (
              <ul className="mx-along">
                {rivalCounts.together.map(([name, n], i) => (
                  <li key={name}>
                    <i style={{ background: seriesColor(i) }} aria-hidden="true" />
                    <span className="mx-along-name">{name}</span>
                    <span className="mx-along-bar" aria-hidden="true">
                      <b style={{ width: `${(n / rivalCounts.together[0][1]) * 100}%` }} />
                    </span>
                    <span className="mx-along-n">{n}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card still className="mx-list-card">
            <div className="mx-list-head">
              <div>
                <h3 className="ds-card__title">{listTitle}</h3>
                <span className="mx-list-sub">
                  {listed.length} {listed.length === 1 ? "answer" : "answers"} · best position first
                </span>
              </div>
              {filtered ? (
                <button type="button" className="ds-card__link" onClick={() => setFilter({ engine: null, bucket: null })}>
                  Show all
                </button>
              ) : null}
            </div>
            <ul className="mx-list">
              {shown.map((r) => {
                const b = bucketOf(r) as Bucket;
                return (
                  <li key={r.rawAnswerId}>
                    <button type="button" className="mx-row" onClick={() => setOpenId(r.rawAnswerId)}>
                      <i className="mx-eng" style={{ background: colorOf(r.engine) }} aria-hidden="true" />
                      <span className="mx-row-text">
                        <span className="mx-row-q">{r.prompt}</span>
                        <span className="mx-row-meta">
                          {engineLabel(r.engine)}
                          {r.isBranded ? " · Brand" : ""}
                        </span>
                      </span>
                      <span className={`mx-pos${b === "absent" ? " is-absent" : ""}`}>
                        {b === "absent" ? "Not named" : r.brandPosition ? `#${r.brandPosition}` : "Named"}
                      </span>
                      <Icon name="chevronRight" size={14} />
                    </button>
                  </li>
                );
              })}
            </ul>
            {listed.length > PAGE ? (
              <button type="button" className="ds-card__link mx-more" onClick={() => setShowAll((v) => !v)}>
                {showAll ? "Show fewer" : `Show all ${listed.length}`}
              </button>
            ) : null}
          </Card>

      </Group>

      {openRow ? (
        <AnswerPanel
          row={openRow}
          you={you}
          brandName={brandName}
          competitors={competitors}
          colorOf={colorOf}
          index={openIndex}
          total={listed.length}
          onClose={() => setOpenId(null)}
          onStep={(d) => {
            const next = listed[openIndex + d];
            if (next) setOpenId(next.rawAnswerId);
          }}
        />
      ) : null}
    </>
  );
}

/* Engine to position flow, drawn by hand (no chart dependency). */

function Flow({
  rows,
  engines,
  colorOf,
  filter,
  onPick,
}: {
  rows: V3VerbatimAnswer[];
  engines: string[];
  colorOf: (e: string) => string;
  filter: Filter;
  onPick: (f: Filter) => void;
}) {
  const [hover, setHover] = useState<Filter | null>(null);
  // Drawn at the card's real width, so text stays at page size instead of scaling with the card.
  const { ref, width: W } = useWidth<HTMLDivElement>(1000);
  const H = 360;
  const X0 = 150;
  const X1 = W - 150;
  const BAR = 4;
  const GAP = 22;
  const buckets = BUCKETS.filter((b) => rows.some((r) => bucketOf(r) === b.key));
  const total = rows.length;
  const scaleL = (H - GAP * (engines.length - 1)) / total;
  const scaleR = (H - GAP * (buckets.length - 1)) / total;

  const count = (e: string | null, b: Bucket | null) => rows.filter((r) => (!e || r.engine === e) && (!b || bucketOf(r) === b)).length;

  const left: Record<string, { y: number; h: number }> = {};
  let y = 0;
  for (const e of engines) {
    const h = count(e, null) * scaleL;
    left[e] = { y, h };
    y += h + GAP;
  }
  const right: Record<string, { y: number; h: number }> = {};
  y = 0;
  for (const b of buckets) {
    const h = count(null, b.key) * scaleR;
    right[b.key] = { y, h };
    y += h + GAP;
  }
  // Ribbons stack at the engine in position order, and at the position in engine order.
  const outY: Record<string, number> = Object.fromEntries(engines.map((e) => [e, left[e].y]));
  const inY: Record<string, number> = Object.fromEntries(buckets.map((b) => [b.key, right[b.key].y]));
  const links: { e: string; b: Bucket; d: string }[] = [];
  for (const e of engines) {
    for (const b of buckets) {
      const n = count(e, b.key);
      if (!n) continue;
      const hl = n * scaleL;
      const hr = n * scaleR;
      const y0 = outY[e];
      const y1 = inY[b.key];
      outY[e] += hl;
      inY[b.key] += hr;
      const xa = X0 + BAR;
      const xb = X1;
      const mx = (xa + xb) / 2;
      const d = `M${xa},${y0} C${mx},${y0} ${mx},${y1} ${xb},${y1} L${xb},${y1 + hr} C${mx},${y1 + hr} ${mx},${y0 + hl} ${xa},${y0 + hl} Z`;
      links.push({ e, b: b.key, d });
    }
  }
  const active = hover ?? (filter.engine || filter.bucket ? filter : null);
  const lit = (e: string | null, b: Bucket | null) => !active || ((!active.engine || active.engine === e) && (!active.bucket || active.bucket === b));
  const tipRows = hover ? rows.filter((r) => (!hover.engine || r.engine === hover.engine) && (!hover.bucket || bucketOf(r) === hover.bucket)) : [];

  return (
    <div ref={ref} className="mx-flow" onMouseLeave={() => setHover(null)}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Every answer, from engine to your position in it" style={{ display: "block", overflow: "visible", maxWidth: "100%" }}>
        {links.map((l) => (
          <path
            key={`${l.e}-${l.b}`}
            role="button"
            tabIndex={0}
            aria-label={`${engineLabel(l.e)}: ${l.b === "named" ? "Named" : "Not named"}`}
            d={l.d}
            fill={l.b === "absent" ? "var(--alert)" : "var(--teal)"}
            fillOpacity={lit(l.e, l.b) ? (hover ? 0.34 : l.b === "absent" ? 0.13 : 0.17) : 0.04}
            style={{ cursor: "pointer", transition: "fill-opacity 160ms ease" }}
            onMouseEnter={() => setHover({ engine: l.e, bucket: l.b })}
            onClick={() => onPick({ engine: l.e, bucket: l.b })}
            onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onPick({ engine: l.e, bucket: l.b }); } }}
          />
        ))}
        {engines.map((e) => {
          const n = count(e, null);
          const nNamed = rows.filter((r) => r.engine === e && r.brandMentioned === true).length;
          const on = !active || !active.engine || active.engine === e;
          return (
            <g
              key={e}
              role="button"
              tabIndex={0}
              aria-label={`Filter ${engineLabel(e)} answers`}
              style={{ cursor: "pointer", opacity: on ? 1 : 0.35, transition: "opacity 160ms ease" }}
              onMouseEnter={() => setHover({ engine: e, bucket: null })}
              onClick={() => onPick({ engine: e, bucket: null })}
              onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onPick({ engine: e, bucket: null }); } }}
            >
              <rect x={X0} y={left[e].y} width={BAR} height={Math.max(2, left[e].h)} rx={2} fill="var(--series-neutral-bar)" />
              <text x={X0 - 14} y={left[e].y + left[e].h / 2 - 3} textAnchor="end" className="mx-node-t">
                {engineLabel(e)}
              </text>
              <text x={X0 - 14} y={left[e].y + left[e].h / 2 + 15} textAnchor="end" className="mx-node-s">
                {nNamed} of {n} named
              </text>
            </g>
          );
        })}
        {buckets.map((b) => {
          const n = count(null, b.key);
          const on = !active || !active.bucket || active.bucket === b.key;
          const isAbsent = b.key === "absent";
          return (
            <g
              key={b.key}
              role="button"
              tabIndex={0}
              aria-label={`Filter ${b.label} answers`}
              style={{ cursor: "pointer", opacity: on ? 1 : 0.35, transition: "opacity 160ms ease" }}
              onMouseEnter={() => setHover({ engine: null, bucket: b.key })}
              onClick={() => onPick({ engine: null, bucket: b.key })}
              onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onPick({ engine: null, bucket: b.key }); } }}
            >
              <rect x={X1} y={right[b.key].y} width={BAR} height={Math.max(2, right[b.key].h)} rx={2} fill={isAbsent ? "var(--alert)" : "var(--teal)"} />
              <text x={X1 + BAR + 14} y={right[b.key].y + right[b.key].h / 2 - 3} className={`mx-node-t${isAbsent ? " is-absent" : ""}`}>
                {b.label}
              </text>
              <text x={X1 + BAR + 14} y={right[b.key].y + right[b.key].h / 2 + 15} className="mx-node-s">
                {n} {n === 1 ? "answer" : "answers"}
              </text>
            </g>
          );
        })}
      </svg>
      {hover && tipRows.length > 0 ? (
        <div className="mx-tip" role="status">
          <p className="mx-tip-k">
            {hover.engine ? engineLabel(hover.engine) : "All engines"} → {bucketLabel(hover.bucket)}
          </p>
          <p className="mx-tip-n">
            <b>{tipRows.length}</b> {tipRows.length === 1 ? "answer" : "answers"}
          </p>
          <ul>
            {tipRows.slice(0, 5).map((r) => (
              <li key={r.rawAnswerId}>
                <i style={{ background: colorOf(r.engine) }} aria-hidden="true" />
                <span>{r.prompt}</span>
                <b className={r.brandMentioned === false ? "is-absent" : undefined}>{r.brandMentioned === false ? "Not named" : r.brandPosition ? `#${r.brandPosition}` : "Named"}</b>
              </li>
            ))}
          </ul>
          {tipRows.length > 5 ? <p className="mx-tip-more">and {tipRows.length - 5} more</p> : null}
          <p className="mx-tip-cta">Click to see these answers</p>
        </div>
      ) : null}
    </div>
  );
}

/* Side panel for one answer. */

function AnswerPanel({
  row,
  you,
  brandName,
  competitors,
  colorOf,
  index,
  total,
  onClose,
  onStep,
}: {
  row: V3VerbatimAnswer;
  you: string;
  brandName: string;
  competitors: string[];
  colorOf: (e: string) => string;
  index: number;
  total: number;
  onClose: () => void;
  onStep: (d: number) => void;
}) {
  const [full, setFull] = useState(false);
  const panelRef = useModalFocus();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowDown" || e.key === "ArrowRight") onStep(1);
      if (e.key === "ArrowUp" || e.key === "ArrowLeft") onStep(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, onStep]);

  // Order of mention: where each brand first appears in the stored answer text.
  const order = [{ name: brandName, isYou: true }, ...competitors.map((c) => ({ name: c, isYou: false }))]
    .map((b) => ({ ...b, at: indexOfName(row.answerText, b.name) }))
    .filter((b) => b.at >= 0)
    .sort((a, b) => a.at - b.at);
  const snippet = row.mentionEvidence?.[0]?.snippet ?? null;
  const domains = [...new Set(row.citations.map((c) => c.domain))];
  const verdict: ReactNode =
    row.brandMentioned === false ? (
      <span className="is-absent">Not named</span>
    ) : (
      <span className="is-named">{row.brandPosition ? `Named #${row.brandPosition}` : "Named"}</span>
    );

  // Portalled to the app root: a blurred card ancestor would otherwise trap position: fixed.
  const host = typeof document !== "undefined" ? (document.querySelector(".ds-app") ?? document.body) : null;
  if (!host) return null;
  return createPortal(
    <div className="mx-scrim" onClick={onClose}>
      <aside ref={panelRef} tabIndex={-1} className="mx-panel" role="dialog" aria-modal="true" aria-label="Answer detail" onClick={(e) => e.stopPropagation()}>
        <header className="mx-panel-head">
          <div>
            <p className="mx-panel-k">
              <i style={{ background: colorOf(row.engine) }} aria-hidden="true" />
              <b>{engineLabel(row.engine)}</b> · {shortDay(row.generatedAt)}
            </p>
            <h3 className="mx-panel-q">{row.prompt}</h3>
            <p className="mx-panel-v">
              {verdict}
              {row.brandMentioned === true && row.sentiment ? ` · ${row.sentiment[0].toUpperCase()}${row.sentiment.slice(1)}` : ""}
            </p>
          </div>
          <button type="button" className="mx-icon" aria-label="Close" onClick={onClose}>
            <Icon name="close" size={16} />
          </button>
        </header>
        <div className="mx-panel-body">
          {order.length > 0 ? (
            <section>
              <h4>Order of mention</h4>
              <ol className="mx-order">
                {order.map((b, i) => (
                  <li key={b.name} className={b.isYou ? "is-you" : undefined}>
                    <span>{i + 1}</span>
                    <i aria-hidden="true" />
                    {b.isYou ? `${you} (you)` : b.name}
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
          <section>
            <h4>What it said</h4>
            <p className="mx-said">
              <Highlight text={full || !snippet ? row.answerText : snippet} name={brandName} />
            </p>
            {snippet && row.answerText.length > snippet.length ? (
              <button type="button" className="ds-card__link" onClick={() => setFull((v) => !v)}>
                {full ? "Show less" : "Show full answer"}
              </button>
            ) : null}
          </section>
          {domains.length > 0 ? (
            <section>
              <h4>Sources</h4>
              <p className="mx-sources">
                {domains.map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </p>
            </section>
          ) : null}
        </div>
        <footer className="mx-panel-foot">
          {!PLAN_GATE_ENABLED ? (
            <QuickTaskButton
              triggerLabel="Create task"
              triggerClassName="ds-primary"
              context={{
                title:
                  row.brandMentioned === false
                    ? `Get named for "${row.prompt.slice(0, 80)}" on ${engineLabel(row.engine)}`
                    : `Move up on "${row.prompt.slice(0, 80)}" on ${engineLabel(row.engine)}`,
                originSection: "mentions",
                originLabel: "Mentions · answer",
                originSignature: `mentions:answer:${row.rawAnswerId}`,
                affectedPrompts: [row.prompt],
              }}
            />
          ) : (
            <span />
          )}
          <span className="mx-step">
            {index + 1} of {total}
            <button type="button" className="mx-icon" aria-label="Previous answer" disabled={index <= 0} onClick={() => onStep(-1)}>
              <Icon name="chevronLeft" size={14} />
            </button>
            <button type="button" className="mx-icon" aria-label="Next answer" disabled={index >= total - 1} onClick={() => onStep(1)}>
              <Icon name="chevronRight" size={14} />
            </button>
          </span>
        </footer>
      </aside>
    </div>,
    host
  );
}
