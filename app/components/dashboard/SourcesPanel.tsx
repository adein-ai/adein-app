"use client";

import { apiFetch } from "@/lib/auth-client";
import type {
  CitationGapRow,
  CitationSummary,
  SourceHealthEntry,
  SourceMixEntry,
} from "@/lib/citation-analysis";
import type { SourceType } from "@/lib/source-types";
import { useCallback, useEffect, useState } from "react";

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
  brandOnPage: "yes" | "no" | "na";
}

interface SourcesPayload {
  brandName: string;
  windowDays: number;
  sampleCount: number;
  pageChecksAvailable: boolean;
  generatedAt: string;
  summary: CitationSummary;
  mix: SourceMixEntry[];
  health: SourceHealthEntry[];
  sources: SourceRowPayload[];
  gap: CitationGapRow[];
}

const MIX_COLORS: Record<string, string> = {
  editorial: "#138A7E",
  review: "#46A398",
  ugc: "#79BBB2",
  youtube: "#ABD3CD",
  marketplace: "#D89A2A",
  press: "#5C616B",
  own_site: "#0F5F56",
  other: "#B8BBC2",
};

export function SourcesPanel() {
  const [data, setData] = useState<SourcesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [windowDays, setWindowDays] = useState(7);

  const load = useCallback(async (days: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/workspace/sources?windowDays=${days}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to load sources");
      setData(json as SourcesPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sources");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(windowDays);
  }, [windowDays, load]);

  const displayedGaps = data?.gap.filter((row) => row.displayed) ?? [];

  return (
    <div className="dash-prompts-page">
      <header className="dash-page-header">
        <h1 className="dash-page-title">Sources</h1>
        <p className="dash-page-sub">
          Where AI assistants get their information about your category — and
          where competitors get cited instead of you.
        </p>
      </header>

      {error ? <p className="dash-prompts-error">{error}</p> : null}
      {loading ? <p className="dash-page-sub">Loading sources…</p> : null}

      {!loading && data && data.sampleCount === 0 ? (
        <div className="dash-card">
          <p className="dash-page-sub">
            No scan data yet — run a scan from the Visibility page first.
          </p>
        </div>
      ) : null}

      {!loading && data && data.sampleCount > 0 ? (
        <>
          <div className="dash-card">
            <div className="dash-card-header">
              <div>
                <div className="dash-card-title">Citation summary</div>
                <div className="dash-card-sub">
                  Updated {new Date(data.generatedAt).toLocaleString()}
                </div>
              </div>
              <div className="dash-window-toggle">
                {[7, 30].map((days) => (
                  <button
                    key={days}
                    type="button"
                    className={`dash-btn ${windowDays === days ? "dash-btn-primary" : ""}`}
                    onClick={() => setWindowDays(days)}
                    disabled={loading}
                  >
                    {days}d
                  </button>
                ))}
              </div>
            </div>

            <div className="dash-summary-stats">
              <div>
                <strong>{data.summary.totalCitations}</strong>
                <span>total citations</span>
              </div>
              <div>
                <strong>{data.summary.uniqueDomains}</strong>
                <span>unique domains</span>
              </div>
              <div>
                <strong>
                  {data.summary.brandFoundPct === null
                    ? "—"
                    : `${data.summary.brandFoundPct}%`}
                </strong>
                <span>brand found on page</span>
              </div>
              <div>
                <strong>{data.summary.largestMissingCategory ?? "—"}</strong>
                <span>largest missing category</span>
              </div>
            </div>

            {data.summary.insight ? (
              <p className="dash-insight">{data.summary.insight}</p>
            ) : null}

            {data.mix.length > 0 ? (
              <>
                <div className="dash-mix-bar" aria-hidden>
                  {data.mix.map((entry) => (
                    <div
                      key={entry.type}
                      style={{
                        width: `${entry.pct}%`,
                        background: MIX_COLORS[entry.type] ?? "#B8BBC2",
                      }}
                      title={`${entry.label}: ${entry.pct}%`}
                    />
                  ))}
                </div>
                <div className="dash-mix-legend">
                  {data.mix.map((entry) => (
                    <span key={entry.type}>
                      <i style={{ background: MIX_COLORS[entry.type] ?? "#B8BBC2" }} />
                      {entry.label} {entry.pct}%
                    </span>
                  ))}
                </div>
              </>
            ) : null}

            {data.health.length > 0 ? (
              <div className="dash-health-row">
                {data.health.map((entry) => (
                  <span
                    key={entry.type}
                    className="dash-health-chip"
                    title={`Your share of ${entry.label} citations vs competitors`}
                  >
                    {entry.label}{" "}
                    <strong
                      style={{
                        color:
                          (entry.health ?? 0) >= 60
                            ? "#137A3B"
                            : (entry.health ?? 0) >= 35
                              ? "#D89A2A"
                              : "#B0341D",
                      }}
                    >
                      {entry.health}
                    </strong>
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          <div className="dash-card">
            <div className="dash-card-header">
              <div className="dash-card-title">All sources</div>
              <div className="dash-card-sub">
                {data.pageChecksAvailable
                  ? "Brand-on-page checks refresh weekly."
                  : "Page checks unavailable — showing N/A until database migration is applied."}
              </div>
            </div>
            <div className="dash-table-wrap">
              <table className="dash-table">
                <thead>
                  <tr>
                    <th>Source</th>
                    <th>Type</th>
                    <th>Platforms</th>
                    <th>Citations</th>
                    <th>Prompts</th>
                    <th>Brand on page</th>
                  </tr>
                </thead>
                <tbody>
                  {data.sources.slice(0, 30).map((row) => (
                    <tr key={row.id} className="dash-table-row">
                      <td>
                        <a
                          href={row.url}
                          target="_blank"
                          rel="noreferrer"
                          className="dash-source-link"
                        >
                          {row.domain}
                          {row.owned ? (
                            <span className="dash-you-tag">OWNED</span>
                          ) : null}
                        </a>
                        <div className="dash-source-path">{row.path}</div>
                      </td>
                      <td>
                        <span className="dash-source-tag" title={row.sourceRule}>
                          {row.sourceType === "ugc"
                            ? "UGC"
                            : row.sourceType.replace("_", " ")}
                        </span>
                      </td>
                      <td>{row.platforms.join(", ")}</td>
                      <td>{row.count}</td>
                      <td>{row.uniquePromptCount}</td>
                      <td>
                        {row.brandOnPage === "yes" ? (
                          <span className="dash-check-yes">Yes</span>
                        ) : row.brandOnPage === "no" ? (
                          <span className="dash-check-no">No</span>
                        ) : (
                          <span
                            className="dash-check-na"
                            title="Not checked yet or page unreachable"
                          >
                            N/A
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="dash-card">
            <div className="dash-card-header">
              <div className="dash-card-title">Citation gaps</div>
              <div className="dash-card-sub">
                Where competitors get cited — and you don&apos;t. Ranked by
                repeatable demand.
              </div>
            </div>
            {displayedGaps.length === 0 ? (
              <p className="dash-page-sub">
                No citation gaps in this window — you appear on every source
                your competitors do.
              </p>
            ) : (
              displayedGaps.map((row) => (
                <div key={row.domain} className="dash-gap-group">
                  <div className="dash-gap-head">
                    <strong>{row.domain}</strong>
                    <span className="dash-source-tag">
                      {row.sourceType === "ugc"
                        ? "UGC"
                        : row.sourceType.replace("_", " ")}
                    </span>
                    <span className="dash-page-sub">
                      {row.competitorCitations} competitor citation
                      {row.competitorCitations === 1 ? "" : "s"} ·{" "}
                      {row.uniquePromptCount} prompt
                      {row.uniquePromptCount === 1 ? "" : "s"} ·{" "}
                      {row.competitors.join(", ")}
                    </span>
                  </div>
                  <details>
                    <summary className="dash-source-path">
                      Example prompts
                    </summary>
                    <ul className="dash-gap-list">
                      {row.examplePrompts.map((example) => (
                        <li key={example.prompt}>
                          <span>{example.prompt}</span>
                          <em>{example.platform}</em>
                        </li>
                      ))}
                    </ul>
                  </details>
                  <p className="dash-gap-action">→ {row.action}</p>
                </div>
              ))
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
