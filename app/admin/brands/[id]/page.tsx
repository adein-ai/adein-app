import Link from "next/link";
import { notFound } from "next/navigation";
import { currentOperator } from "@/lib/admin/auth";
import { estimateReplacements, loadBrandRuns, loadOverview, usd } from "@/lib/admin/data";
import { FAILURE_TEXT, type Grounding } from "@/lib/opportunities/grounding/validate";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { AdminAction, CapEditor, MarketEditor } from "../../AdminAction";
import { AdminShell } from "../../AdminShell";
import { RunsTable } from "../../RunsTable";

export const dynamic = "force-dynamic";
const UUID_RE = /^[0-9a-f-]{36}$/i;

const V2_FAILURE_TEXT: Record<string, string> = {
  page_type_uncertain: "The cited page type could not be classified confidently.",
  ownership_unverified: "The page owner could not be verified.",
  retailer_not_competitor: "The named source is a retailer, not a competitor.",
  listing_unverified: "The brand's listing on this retailer could not be verified.",
  not_relevant_to_offering: "The action is not relevant to the brand's offering.",
  page_match_uncertain: "The match to the brand's own page is uncertain.",
  no_concrete_action: "No concrete customer action could be supported.",
  inventory_incomplete: "The site inventory is incomplete.",
  fetch_blocked: "The page could not be read because fetching was blocked.",
  sparse_data: "There is not enough scan evidence for this recommendation.",
};

type AdminGrounding = Partial<Grounding> & { holdDetail?: unknown };

function failureCodes(grounding: AdminGrounding | null): string[] {
  const failures = grounding?.validation?.failures;
  return Array.isArray(failures) && failures.length > 0 ? failures.map(String) : ["unknown"];
}

function failureText(code: string): string {
  return FAILURE_TEXT[code as keyof typeof FAILURE_TEXT] ?? V2_FAILURE_TEXT[code] ?? code;
}

export default async function BrandAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const operator = await currentOperator();
  if (!operator) notFound();
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const supabase = getSupabaseAdmin();
  if (!supabase) notFound();

  const [overview, runs, estimate, heldResult, inventoryResult] = await Promise.all([
    loadOverview(supabase),
    loadBrandRuns(supabase, id),
    estimateReplacements(supabase, id),
    supabase
      .from("opportunities")
      .select("id, title, rec_type, grounding, last_seen_at")
      .eq("workspace_id", id)
      .eq("status", "held")
      .order("last_seen_at", { ascending: false })
      .limit(50),
    supabase.from("site_inventories").select("inventory, built_at").eq("workspace_id", id).maybeSingle(),
  ]);
  const held = heldResult.error ? [] : (heldResult.data ?? []);
  const heldError = heldResult.error ? heldResult.error.message : null;
  const heldReasonCounts = new Map<string, number>();
  for (const row of held) {
    for (const code of failureCodes(row.grounding as AdminGrounding | null)) {
      heldReasonCounts.set(code, (heldReasonCounts.get(code) ?? 0) + 1);
    }
  }
  const inventory = (inventoryResult.data?.inventory ?? null) as { ok?: boolean; reason?: string | null; urls?: unknown[]; notes?: unknown[] } | null;
  const inventoryLine = inventory
    ? `Site inventory ${inventory.ok ? "ok" : `unavailable (${inventory.reason ?? "unknown"})`}, ${Array.isArray(inventory.urls) ? inventory.urls.length : 0} URLs, built ${String(inventoryResult.data?.built_at ?? "").slice(0, 10)}.`
    : "No site inventory yet (built on the next recommendation refresh for a verified domain).";
  const inventoryNotes = Array.isArray(inventory?.notes) ? inventory.notes.map(String) : [];
  const brand = overview.brands.find((b) => b.workspaceId === id);
  if (!brand) notFound();
  const controlsReady = !overview.campaign.tableMissing;

  return (
    <AdminShell>
    <main className="adm">
      <div className="adm-top">
        <div>
          <nav><Link href="/admin">← Command center</Link></nav>
          <h1>{brand.brandName}</h1>
          <div className="adm-muted adm-mono">{brand.workspaceId} · {brand.slug}</div>
        </div>
        <div className="adm-actions">
          {brand.paused
            ? <AdminAction action="brand.resume" payload={{ workspaceId: id }} label="Resume purchases" variant="primary" disabled={!controlsReady} />
            : <AdminAction action="brand.pause" payload={{ workspaceId: id }} label="Pause purchases" variant="danger" disabled={!controlsReady} />}
          <Link className="adm-btn primary" href={`/admin/brands/${id}/report`}>Open report</Link>
        </div>
      </div>

      {overview.notices.map((n) => <div key={n} className="adm-notice">{n}</div>)}

      <div className="adm-kpis">
        <div className="adm-kpi"><div className="l">State</div><div className="v">{brand.paused ? "Paused" : "Active"}</div><div className="s">v3 {brand.v3Enabled ? "on" : "off (env list)"}</div></div>
        <div className="adm-kpi"><div className="l">Spent</div><div className="v">{usd(brand.spendUsd)}</div><div className="s">since accounting start</div></div>
        <div className="adm-kpi"><div className="l">Held</div><div className="v">{usd(brand.heldUsd)}</div><div className="s">{brand.openReservations} open reservation(s)</div></div>
        <div className="adm-kpi"><div className="l">Cap</div><div className="v">{brand.capUsd === null ? "none" : usd(brand.capUsd)}</div><div className="s">{brand.capSince ? `counter since ${brand.capSince.slice(0, 10)}` : ""}</div></div>
        <div className="adm-kpi"><div className="l">Last scan</div><div className="v">{usd(brand.lastScanCostUsd)}</div><div className="s">{brand.runsTotal} runs total</div></div>
        {Object.entries(brand.spendByEngine).map(([e, v]) => <div className="adm-kpi" key={e}><div className="l">{e}</div><div className="v">{usd(v)}</div></div>)}
      </div>

      <div className="adm-grid2">
        <section className="adm-section">
          <h2>Budget</h2>
          <p className="adm-muted">The cap blocks the next purchase that would take this brand past it. Changing the cap never rewrites what was spent; &quot;Restart counter&quot; only moves the point the cap counts from.</p>
          <div className="adm-actions">
            <CapEditor workspaceId={id} current={brand.capUsd} />
            <AdminAction action="brand.cap_reset_counter" payload={{ workspaceId: id }} label="Restart counter" confirm="Restart this brand's cap counter from now? The ledger is not changed." disabled={!controlsReady} />
            <AdminAction action="reservations.sweep" payload={{ workspaceId: id }} label="Sweep holds" confirm="Delete this brand's reservations whose runs are already closed?" />
          </div>
          <h2 style={{ marginTop: 18 }}>Market</h2>
          <div className="adm-actions"><MarketEditor workspaceId={id} current={brand.market} /></div>
        </section>

        <section className="adm-section">
          <h2>Answers</h2>
          <p className="adm-muted">Reprocess re-runs the analysis on answers already paid for (no vendor spend). Replace buys new answers only for prompts that have none in the latest scheduled batch.</p>
          <div className="adm-actions" style={{ marginBottom: 12 }}>
            <AdminAction action="brand.reprocess" payload={{ workspaceId: id }} label="Reprocess stored answers" />
          </div>
          {estimate.batchId ? (
            <>
              <table className="adm-table">
                <thead><tr><th>Engine</th><th className="num">Missing</th><th className="num">Estimate</th></tr></thead>
                <tbody>
                  {estimate.perEngine.map((e) => <tr key={e.engine}><td>{e.label}</td><td className="num">{e.missing}</td><td className="num">{usd(e.estimateUsd)}</td></tr>)}
                  {estimate.perEngine.length === 0 && <tr><td colSpan={3} className="adm-muted">Latest batch ({estimate.scheduledFor}) is complete.</td></tr>}
                </tbody>
              </table>
              {estimate.inFlight > 0 && <div className="adm-muted" style={{ marginTop: 6 }}>{estimate.inFlight} run(s) in that batch are still collecting and are not counted; check back when they close.</div>}
              {estimate.totalMissing > 0 && (
                <div className="adm-actions" style={{ marginTop: 10 }}>
                  <AdminAction action="brand.replace" payload={{ workspaceId: id }} label={`Request ${estimate.totalMissing} replacement(s) · est. ${usd(estimate.totalUsd)}`} variant="primary" confirm={`Buy ${estimate.totalMissing} replacement answer(s) for about ${usd(estimate.totalUsd)}? They queue now and the tick runs them unless paused.`} />
                </div>
              )}
              <div className="adm-muted" style={{ marginTop: 6 }}>Estimate uses measured 09-09 per-answer rates; ChatGPT replacements go through the OpenAI API, not Oxylabs.</div>
            </>
          ) : <div className="adm-muted">No finished scheduled batch yet.</div>}
        </section>
      </div>

      <section className="adm-section">
        <div className="hd"><h2>Held recommendations</h2><span className="adm-muted">Failed grounding checks, hidden from the customer</span></div>
        <p className="adm-muted">{inventoryLine}</p>
        {inventoryNotes.map((n) => <p key={n} className="adm-muted">{n}</p>)}
        {heldReasonCounts.size > 0 ? (
          <div className="adm-actions" style={{ margin: "10px 0 12px" }} aria-label="Held recommendation counts by reason">
            {[...heldReasonCounts.entries()]
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([code, count]) => (
                <span className="adm-pill" key={code} title={failureText(code)}>
                  {code}: {count}
                </span>
              ))}
          </div>
        ) : null}
        <div style={{ overflowX: "auto" }}>
        <table className="adm-table">
          <thead><tr><th>Recommendation</th><th>Type</th><th>Why held</th><th>Last seen</th></tr></thead>
          <tbody>
            {held.map((row) => {
              const g = row.grounding as AdminGrounding | null;
              const failures = failureCodes(g);
              const reason = g?.inventory?.reason ? ` (inventory: ${g.inventory.reason})` : "";
              const detail = typeof g?.holdDetail === "string" && g.holdDetail.trim() ? g.holdDetail.trim() : null;
              return (
                <tr key={String(row.id)}>
                  <td>{String(row.title)}</td>
                  <td className="adm-mono">{String(row.rec_type)}</td>
                  <td>
                    <div>{failures.map(failureText).join(" ") + reason}</div>
                    {detail ? <div className="adm-muted" style={{ marginTop: 4 }}>{detail}</div> : null}
                  </td>
                  <td className="adm-mono">{String(row.last_seen_at).slice(0, 10)}</td>
                </tr>
              );
            })}
            {heldError && <tr><td colSpan={4} className="adm-muted">Could not load held recommendations: {heldError}</td></tr>}
            {!heldError && held.length === 0 && <tr><td colSpan={4} className="adm-muted">No held recommendations.</td></tr>}
          </tbody>
        </table>
        </div>
      </section>

      <section className="adm-section">
        <div className="hd"><h2>Runs</h2><span className="adm-muted">Newest 120</span></div>
        <RunsTable runs={runs} />
      </section>
    </main>
    </AdminShell>
  );
}
