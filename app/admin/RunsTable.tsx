import type { RunLite } from "@/lib/admin/data";
import { usd } from "@/lib/admin/data";
import { AdminAction } from "./AdminAction";

function pill(status: string) {
  const cls = status === "completed" ? "ok" : status === "partial" ? "warn" : ["failed", "expired", "cancelled"].includes(status) ? "bad" : "";
  return <span className={`adm-pill ${cls}`}>{status}</span>;
}

export function RunsTable({ runs, brands }: { runs: RunLite[]; brands?: Record<string, string> }) {
  if (runs.length === 0) return <div className="adm-muted">No runs.</div>;
  return (
    <div className="adm-wrap">
      <table className="adm-table">
        <thead><tr>{brands && <th>Brand</th>}<th>Day</th><th>Kind</th><th>Engine</th><th>Method</th><th>Status</th><th className="num">OK / expected</th><th className="num">Cost</th><th>Note</th><th></th></tr></thead>
        <tbody>
          {runs.map((r) => (
            <tr key={r.id}>
              {brands && <td>{brands[r.workspace_id] ?? r.workspace_id.slice(0, 8)}</td>}
              <td className="adm-muted">{r.scheduled_for}</td>
              <td>{r.kind}</td>
              <td>{r.engine}</td>
              <td>{r.collection_method === "api_fallback" ? <span className="adm-pill warn">fallback</span> : r.collection_method}{r.vendor ? <span className="adm-muted"> · {r.vendor}</span> : null}</td>
              <td>{pill(r.status)}</td>
              <td className="num">{r.ok_count ?? "–"} / {r.expected_count ?? "–"}</td>
              <td className="num">{usd(r.cost_usd)}</td>
              <td className="adm-muted" style={{ maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={r.error ?? r.fallback_reason ?? ""}>{r.fallback_reason ?? r.error ?? ""}</td>
              <td>{r.status === "submitted" && <AdminAction action="run.collect" payload={{ runId: r.id }} label="Collect now" />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
