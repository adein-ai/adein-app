import Link from "next/link";
import { notFound } from "next/navigation";
import { currentOperator } from "@/lib/admin/auth";
import { buildBrandReport } from "@/lib/admin/report";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { PrintButton } from "../../../AdminAction";
import { AdminShell } from "../../../AdminShell";

export const dynamic = "force-dynamic";
const UUID_RE = /^[0-9a-f-]{36}$/i;

const pct = (n: number | null) => (n === null ? "n/a" : `${n.toFixed(1)}%`);
const day = (iso: string | null) => (iso ? iso.slice(0, 10) : "n/a");

export default async function BrandReportPage({ params }: { params: Promise<{ id: string }> }) {
  const operator = await currentOperator();
  if (!operator) notFound();
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const supabase = getSupabaseAdmin();
  if (!supabase) notFound();
  const r = await buildBrandReport(supabase, id);
  if (!r) notFound();

  const maxRate = Math.max(1, ...r.byEngine.map((e) => e.rate ?? 0));

  return (
    <AdminShell>
      <div className="rpt-toolbar"><Link className="adm-btn" href={`/admin/brands/${id}`}>← Back</Link><PrintButton /></div>
      <article className="rpt">
        <h1>{r.brandName}</h1>
        <div className="sub">AI visibility report · market {r.market} · {day(r.periodStart)} to {day(r.periodEnd)} · {r.runsCounted} engine runs, {r.overall.analysed} answers</div>

        <div className="kpis">
          <div className="kpi"><div className="l">Visibility</div><div className="v">{pct(r.overall.rate)}</div><div className="sub">{r.overall.mentioned} of {r.overall.analysed} answers mention the brand</div></div>
          <div className="kpi"><div className="l">Avg. position when mentioned</div><div className="v">{r.prominence === null ? "n/a" : `#${r.prominence}`}</div><div className="sub">lower is better</div></div>
          <div className="kpi"><div className="l">Best engine</div><div className="v">{r.byEngine[0]?.label ?? "n/a"}</div><div className="sub">{r.byEngine[0] ? pct(r.byEngine[0].rate) : ""}</div></div>
          <div className="kpi"><div className="l">Weakest engine</div><div className="v">{r.byEngine[r.byEngine.length - 1]?.label ?? "n/a"}</div><div className="sub">{r.byEngine.length ? pct(r.byEngine[r.byEngine.length - 1].rate) : ""}</div></div>
        </div>

        <h2>Mention rate by engine</h2>
        <table>
          <thead><tr><th>Engine</th><th className="num">Mentioned</th><th className="num">Answers</th><th className="num">Rate</th><th style={{ width: "40%" }}></th></tr></thead>
          <tbody>
            {r.byEngine.map((e) => (
              <tr key={e.label}><td>{e.label}</td><td className="num">{e.mentioned}</td><td className="num">{e.analysed}</td><td className="num">{pct(e.rate)}</td><td><div className="bar"><i style={{ width: `${((e.rate ?? 0) / maxRate) * 100}%` }} /></div></td></tr>
            ))}
            {r.byEngine.length === 0 && <tr><td colSpan={5}>No analysed answers in the window.</td></tr>}
          </tbody>
        </table>

        {r.trend.length > 1 && (
          <>
            <h2>Published visibility over time</h2>
            <table>
              <thead><tr><th>Period end</th><th className="num">Visibility</th><th style={{ width: "50%" }}></th></tr></thead>
              <tbody>
                {r.trend.map((t) => <tr key={t.periodEnd}><td>{day(t.periodEnd)}</td><td className="num">{pct(t.visibility)}</td><td><div className="bar"><i style={{ width: `${t.visibility}%` }} /></div></td></tr>)}
              </tbody>
            </table>
          </>
        )}

        <div className="two">
          <div>
            <h2>Brands AI recommends alongside</h2>
            <table>
              <thead><tr><th>Brand</th><th className="num">Answers</th><th className="num">Share</th></tr></thead>
              <tbody>
                {r.competitors.map((c) => <tr key={c.name}><td>{c.name}</td><td className="num">{c.answers}</td><td className="num">{c.share.toFixed(1)}%</td></tr>)}
                {r.competitors.length === 0 && <tr><td colSpan={3}>No competitor mentions recorded.</td></tr>}
              </tbody>
            </table>
          </div>
          <div>
            <h2>Sources AI cites most</h2>
            <table>
              <thead><tr><th>Domain</th><th className="num">Citations</th></tr></thead>
              <tbody>
                {r.sources.map((s) => <tr key={s.domain}><td>{s.domain}</td><td className="num">{s.citations}</td></tr>)}
                {r.sources.length === 0 && <tr><td colSpan={2}>No citations recorded.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        <div className="page-break" />
        <div className="two">
          <div>
            <h2>Prompts where the brand shows up</h2>
            <table>
              <thead><tr><th>Prompt</th><th className="num">Rate</th><th className="num">Answers</th></tr></thead>
              <tbody>
                {r.bestPrompts.map((p) => <tr key={p.prompt}><td>{p.prompt}</td><td className="num">{p.rate.toFixed(0)}%</td><td className="num">{p.answers}</td></tr>)}
                {r.bestPrompts.length === 0 && <tr><td colSpan={3}>Not enough answers per prompt yet.</td></tr>}
              </tbody>
            </table>
          </div>
          <div>
            <h2>Prompts where it is missing</h2>
            <table>
              <thead><tr><th>Prompt</th><th className="num">Rate</th><th className="num">Answers</th></tr></thead>
              <tbody>
                {r.worstPrompts.map((p) => <tr key={p.prompt}><td>{p.prompt}</td><td className="num">{p.rate.toFixed(0)}%</td><td className="num">{p.answers}</td></tr>)}
                {r.worstPrompts.length === 0 && <tr><td colSpan={3}>Not enough answers per prompt yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        <h2>How to read this</h2>
        <p>Visibility is the share of answers, across the engines listed, in which the brand is named, blended by prompt type: Discovery 80%, Comparison 10%, Branded 10%. Each prompt is asked the same way to every engine. Position is where the brand appears in the answer&apos;s list when it appears at all. Numbers are observations from stored answers over the period shown; they are not projections.</p>
        <div className="foot">Generated {r.generatedAt.slice(0, 16).replace("T", " ")} UTC by ClerAEO · window {r.windowDays} days{r.websiteUrl ? ` · ${r.websiteUrl}` : ""}</div>
      </article>
    </AdminShell>
  );
}
