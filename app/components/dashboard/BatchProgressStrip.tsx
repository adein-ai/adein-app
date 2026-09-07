"use client";

import { EngineLogo } from "@/app/components/dashboard/EngineLogo";
import { brandHitCopy, engineLogoId, runStatusCopy } from "@/lib/visibility/v3/ui-labels";

/* Live view of one queued Run Now / onboarding batch. Mirrors the response of
   GET /api/scans/progress?batchId= exactly; nothing here is inferred. Preview
   rows are API-based answers shown as they land, before the batch settles. */

export interface BatchProgressRun {
  id: string;
  engine: string;
  engineLabel: string;
  method: string;
  methodLabel: string;
  status: string;
  expected: number;
  delivered: number;
  ok: number;
  noSurface: number;
  errors: number;
  fallbackOf: string | null;
  deadlineAt: string | null;
}

export interface BatchProgressPreview {
  id: string;
  engine: string;
  engineLabel: string;
  method?: string;
  methodLabel?: string;
  promptText: string;
  answerText: string;
  citations: number;
  status: string;
  brandMentioned: boolean | null;
  createdAt: string;
}

export interface BatchProgressPayload {
  ok: boolean;
  batchId: string;
  kind: string;
  done: boolean;
  status: string;
  runs: BatchProgressRun[];
  preview: BatchProgressPreview[];
}

interface BatchProgressStripProps {
  progress: BatchProgressPayload | null;
  /** Set while the first poll is still in flight. */
  batchId: string;
  error?: string | null;
  /** True once the dashboard has been refetched after the batch settled. */
  refreshed?: boolean;
  onDismiss?: () => void;
}

/** Preview rows are labelled by the method of the run that produced them, never a fixed "API-based". */
function previewMethodLabel(row: BatchProgressPreview, run: BatchProgressRun | undefined): string {
  const method = row.method ?? run?.method;
  const label = row.methodLabel ?? run?.methodLabel;
  if (!method || !label) return "preview";
  return `preview, ${method === "api" ? "API-based" : label}`;
}

const PREVIEW_CHARS = 300;

export function BatchProgressStrip({ progress, batchId, error, refreshed = false, onDismiss }: BatchProgressStripProps) {
  const runs = progress?.runs ?? [];
  const okTotal = runs.reduce((s, r) => s + r.ok, 0);
  const expectedTotal = runs.reduce((s, r) => s + r.expected, 0);
  const runByEngine = new Map(runs.map((r) => [r.engine, r]));
  const title = error && !progress
    ? "Run progress unavailable"
    : !progress
      ? "Run queued, waiting for the first answers"
      : progress.done
        ? progress.status === "completed"
          ? refreshed
            ? "Run finished, dashboard refreshed"
            : "Run finished, refreshing the dashboard"
          : "Run ended without a usable result"
        : `Collecting answers, ${okTotal} of ${expectedTotal} in`;

  return (
    <section className="bp-strip" aria-label="Run progress">
      <div className="bp-head">
        {/* Only the title is announced; re-reading every run pill and preview row on each poll is noise. */}
        <div className="bp-title" aria-live="polite">
          <span className={`bp-dot${progress?.done ? " is-done" : ""}`} aria-hidden />
          <b>{title}</b>
          <span className="bp-batch">batch {batchId.slice(0, 8)}</span>
        </div>
        {onDismiss ? (
          <button type="button" className="dash-goalbar-dismiss" aria-label="Hide run progress" onClick={onDismiss}>
            ×
          </button>
        ) : null}
      </div>
      {error ? <p className="bp-error">{error}</p> : null}
      {runs.length > 0 ? (
        <div className="bp-runs">
          {runs.map((run) => {
            const copy = runStatusCopy(run.status);
            return (
              <div key={run.id} className={`bp-run is-${copy.tone}`}>
                <span className="bp-run-logo">
                  <EngineLogo id={engineLogoId(run.engine)} size={14} tone="mono" />
                </span>
                <span className="bp-run-label">{run.engineLabel}</span>
                <span className={`er-pill is-${copy.tone}`}>{copy.label}</span>
                <span className="bp-run-count">
                  {run.ok}/{run.expected}
                </span>
                <span className="bp-run-method">
                  {run.methodLabel}
                  {run.fallbackOf ? " (fallback)" : ""}
                </span>
              </div>
            );
          })}
        </div>
      ) : null}
      {progress && progress.preview.length > 0 ? (
        <div className="bp-preview">
          <div className="bp-preview-head">Latest answers, shown as they land</div>
          {progress.preview.map((row) => (
            <div key={row.id} className={`bp-preview-row${row.brandMentioned === true ? " is-hit" : row.brandMentioned === false ? " is-miss" : ""}`}>
              <div className="bp-preview-meta">
                <span className="bp-run-logo">
                  <EngineLogo id={engineLogoId(row.engine)} size={13} tone="mono" />
                </span>
                <span className="bp-run-label">{row.engineLabel}</span>
                <span className="er-preview">{previewMethodLabel(row, runByEngine.get(row.engine))}</span>
                <span className="bp-preview-hit">{brandHitCopy(row.brandMentioned)}</span>
                {row.status === "no_surface" ? <span className="bp-preview-hit">no answer surface</span> : null}
              </div>
              <div className="bp-preview-prompt">&ldquo;{row.promptText}&rdquo;</div>
              {row.answerText ? (
                <div className="bp-preview-answer">
                  {row.answerText.slice(0, PREVIEW_CHARS)}
                  {row.answerText.length >= PREVIEW_CHARS ? "…" : ""}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : progress && !progress.done ? (
        <p className="bp-waiting">Answers appear here as each engine returns them. You can leave this page, the run keeps going.</p>
      ) : null}
    </section>
  );
}
