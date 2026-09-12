import Link from "next/link";
import { notFound } from "next/navigation";
import { currentOperator } from "@/lib/admin/auth";
import { loadOverview, loadRecentActions, usd } from "@/lib/admin/data";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { ENGINE_LABELS, type EngineId } from "@/lib/visibility/v3/constants";
import { engineAvailability } from "@/lib/visibility/v3/kill-switch";
import { AdminAction } from "./AdminAction";
import { AdminShell } from "./AdminShell";
import { RunsTable } from "./RunsTable";

export const dynamic = "force-dynamic";

function fmtTime(iso: string | null): string {
  if (!iso) return "never";
  return new Date(iso).toISOString().replace("T", " ").slice(0, 16) + " UTC";
}

export default async function AdminPage() {
  const operator = await currentOperator();
  if (!operator) notFound();
  const supabase = getSupabaseAdmin();
  if (!supabase) notFound();

  const [overview, actions] = await Promise.all([loadOverview(supabase), loadRecentActions(supabase, 15)]);
  const availability = engineAvailability();
  const controlsReady = !overview.campaign.tableMissing;

  return (
    <AdminShell>
    <main className="adm">
      <div className="adm-top">
        <div>
          <h1>Dry-run command center</h1>
          <div className="adm-muted">Accounting since {fmtTime(overview.since)} · operator {operator.email ?? operator.id}</div>
        </div>
        <div className="adm-actions">
          {overview.campaign.paused ? (
            <AdminAction action="campaign.start" label="Start campaign" variant="primary" disabled={!controlsReady} />
          ) : (
            <AdminAction action="campaign.pause" label="Pause campaign" variant="danger" disabled={!controlsReady} confirm="Pause the whole campaign? Nothing new is bought until you start it again." />
          )}
          <AdminAction action="reservations.sweep" label="Sweep stranded holds" confirm="Delete reservations whose runs are already closed? This releases held budget only; the ledger is untouched." />
        </div>
      </div>

      {overview.notices.map((n) => <div key={n} className="adm-notice">{n}</div>)}

      <div className="adm-kpis">
        <div className="adm-kpi"><div className="l">Campaign</div><div className="v">{overview.campaign.paused ? "Paused" : "Running"}</div><div className="s">{overview.campaign.startedAt ? `since ${fmtTime(overview.campaign.startedAt)}` : "not started yet"}</div></div>
        <div className="adm-kpi"><div className="l">Spent</div><div className="v">{usd(overview.totalSpendUsd)}</div><div className="s">ledger, all brands</div></div>
        <div className="adm-kpi"><div className="l">Held</div><div className="v">{usd(overview.totalHeldUsd)}</div><div className="s">open reservations, counts against guards</div></div>
        <div className="adm-kpi"><div className="l">Brands on v3</div><div className="v">{overview.brands.filter((b) => b.v3Enabled).length}</div><div className="s">of {overview.brands.length} workspaces</div></div>
        <div className="adm-kpi"><div className="l">Fallbacks</div><div className="v" style={overview.fallbacks.runs ? { color: "var(--warn)" } : undefined}>{overview.fallbacks.runs}</div><div className="s">ChatGPT via OpenAI API, {usd(overview.fallbacks.costUsd)}</div></div>
        <div className="adm-kpi"><div className="l">Open alerts</div><div className="v" style={overview.alerts.some((a) => a.severity === "critical") ? { color: "var(--neg)" } : undefined}>{overview.alerts.length}</div><div className="s">{overview.alerts.filter((a) => a.severity === "critical").length} critical</div></div>
        {(Object.keys(ENGINE_LABELS) as EngineId[]).filter((e) => availability[e] !== "disabled").map((e) => (
          <div className="adm-kpi" key={e}><div className="l">{ENGINE_LABELS[e]}</div><div className="v">{usd(overview.spendByEngine[e] ?? 0)}</div><div className="s">{availability[e] === "available" ? "available" : "not configured"}</div></div>
        ))}
        <div className="adm-kpi"><div className="l">Analysis</div><div className="v">{usd(overview.spendByEngine.analysis ?? 0)}</div><div className="s">Haiku extraction</div></div>
      </div>

      <section className="adm-section">
        <div className="hd"><h2>Brands</h2><span className="adm-muted">Spend is the ledger since accounting start. Cap counts from each brand&apos;s counter start.</span></div>
        <div className="adm-wrap">
          <table className="adm-table">
            <thead><tr><th>Brand</th><th>Market</th><th>v3</th><th>State</th><th className="num">Spent</th><th className="num">Held</th><th className="num">Cap</th><th className="num">Last scan</th><th className="num">Runs</th><th>Last run</th><th>Next scan</th><th>Actions</th></tr></thead>
            <tbody>
              {overview.brands.map((b) => (
                <tr key={b.workspaceId}>
                  <td><Link href={`/admin/brands/${b.workspaceId}`}>{b.brandName}</Link><div className="adm-muted adm-mono">{b.slug}</div></td>
                  <td>{b.market}</td>
                  <td>{b.v3Enabled ? <span className="adm-pill ok">on</span> : <span className="adm-pill muted">off</span>}</td>
                  <td>{b.paused ? <span className="adm-pill warn">paused</span> : <span className="adm-pill ok">active</span>}</td>
                  <td className="num">{usd(b.spendUsd)}</td>
                  <td className="num">{b.openReservations ? `${usd(b.heldUsd)} (${b.openReservations})` : "0"}</td>
                  <td className="num">{b.capUsd === null ? <span className="adm-muted">none</span> : usd(b.capUsd)}</td>
                  <td className="num">{usd(b.lastScanCostUsd)}</td>
                  <td className="num">{b.runsTotal}{b.runsOpen ? <span className="adm-muted"> ({b.runsOpen} open)</span> : null}</td>
                  <td className="adm-muted">{fmtTime(b.lastRunAt)}</td>
                  <td className="adm-muted">{b.nextScan}</td>
                  <td>
                    <span className="adm-actions">
                      {b.paused
                        ? <AdminAction action="brand.resume" payload={{ workspaceId: b.workspaceId }} label="Resume" disabled={!controlsReady} />
                        : <AdminAction action="brand.pause" payload={{ workspaceId: b.workspaceId }} label="Pause" disabled={!controlsReady} />}
                      <Link className="adm-btn" href={`/admin/brands/${b.workspaceId}/report`}>Report</Link>
                    </span>
                  </td>
                </tr>
              ))}
              {overview.brands.length === 0 && <tr><td colSpan={12} className="adm-muted">No workspaces.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="adm-section">
        <div className="hd"><h2>Open alerts</h2><span className="adm-muted">Raised by the pipeline; acknowledge once handled</span></div>
        {overview.alerts.length === 0 ? <div className="adm-muted">None open.</div> : (
          <div className="adm-wrap">
            <table className="adm-table">
              <thead><tr><th>When</th><th>Severity</th><th>Kind</th><th>Brand</th><th>Message</th><th></th></tr></thead>
              <tbody>
                {overview.alerts.map((a) => {
                  const brand = overview.brands.find((b) => b.workspaceId === a.workspace_id);
                  return (
                    <tr key={a.id}>
                      <td className="adm-muted">{fmtTime(a.created_at)}</td>
                      <td><span className={`adm-pill ${a.severity === "critical" ? "bad" : a.severity === "warning" ? "warn" : ""}`}>{a.severity}</span></td>
                      <td className="adm-mono">{a.kind}</td>
                      <td>{a.workspace_id ? (brand?.brandName ?? a.workspace_id.slice(0, 8)) : <span className="adm-muted">fleet</span>}</td>
                      <td style={{ maxWidth: 520 }}>{a.message}</td>
                      <td><AdminAction action="alert.ack" payload={{ alertId: a.id }} label="Acknowledge" /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="adm-section">
        <div className="hd"><h2>Recent runs</h2><span className="adm-muted">Newest 60 since accounting start</span></div>
        <RunsTable runs={overview.recentRuns} brands={Object.fromEntries(overview.brands.map((b) => [b.workspaceId, b.brandName]))} />
      </section>

      <section className="adm-section">
        <div className="hd"><h2>Operator log</h2></div>
        {actions.length === 0 ? <div className="adm-muted">No actions yet.</div> : (
          <table className="adm-table">
            <thead><tr><th>When</th><th>Action</th><th>Brand</th><th>Detail</th></tr></thead>
            <tbody>
              {actions.map((a) => (
                <tr key={a.id}><td className="adm-muted">{fmtTime(a.created_at)}</td><td>{a.action}</td><td className="adm-mono">{a.workspace_id ? a.workspace_id.slice(0, 8) : ""}</td><td className="adm-mono">{JSON.stringify(a.payload).slice(0, 160)}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
    </AdminShell>
  );
}
