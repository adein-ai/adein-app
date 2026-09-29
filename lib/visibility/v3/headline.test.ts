import assert from "node:assert/strict";
import test from "node:test";
import { METHODOLOGY_VERSION } from "./constants.ts";
import { applyLiveEngineResults, buildCandidateHeadline, buildFreshCheck, buildRunSeries, headlineEligibleRows, settledScheduledBatchRows, settledScheduledRows, toObservations } from "./headline.ts";
import { baselineRows, cohortFromRows, coveringWindowDays } from "./reporting-scope.ts";
import { loadCurrentHeadline, publishHeadline } from "./headline-store.ts";
import type { PipelineDeps } from "./deps.ts";
import type { PublishedHeadline } from "./publication.ts";
import type { V3ReadRow } from "./read-model.ts";
import type { V3ActiveBatch, V3EngineTile } from "@/lib/types";

interface RowSpec {
  kind?: string;
  mentioned?: boolean;
  position?: number | null;
  branded?: boolean;
  status?: string;
  indeterminate?: boolean;
  batchId?: string;
  at?: string;
  method?: string;
  engine?: string;
  noAnalysis?: boolean;
}

/** Only the fields the headline path reads; the rest of the row shape is irrelevant here. */
function row(spec: RowSpec = {}): V3ReadRow {
  const status = spec.status ?? "ok";
  return {
    raw: {
      id: `raw-${Math.random()}`,
      engine: spec.engine ?? "chatgpt",
      status,
      collection_method: spec.method ?? "api",
      is_branded: spec.branded ?? false,
      prompt_text: "best vitamin c serum",
      prompt_id: "p1",
      generated_at: spec.at ?? "2026-09-08T00:00:00Z",
      citations: [],
    },
    analysis: spec.noAnalysis
      ? null
      : {
          status: "ok",
          brand_mentioned: spec.mentioned ?? false,
          brand_position: spec.position ?? null,
          indeterminate: spec.indeterminate ?? false,
          competitor_names: [],
          brand_sentiment: null,
        },
    run: { kind: spec.kind ?? "scheduled", status: "completed", batch_id: spec.batchId ?? "batch-1" },
  } as unknown as V3ReadRow;
}

// --- eligibility ------------------------------------------------------------------------

test("only scheduled runs can feed the published headline", () => {
  const rows = [
    row({ kind: "scheduled", mentioned: true, position: 1 }),
    row({ kind: "on_demand", mentioned: true, position: 1 }),
    row({ kind: "onboarding", mentioned: true, position: 1 }),
    row({ kind: "canary", mentioned: true, position: 1 }),
    row({ kind: "shadow", mentioned: true, position: 1 }),
  ];
  assert.equal(headlineEligibleRows(rows).length, 1);
});

test("repeated fresh checks cannot move the published figure", () => {
  const scheduled = [row({ mentioned: false }), row({ mentioned: false }), row({ mentioned: false })];
  const withChecks = [...scheduled, ...Array.from({ length: 20 }, () => row({ kind: "on_demand", mentioned: true, position: 1 }))];
  const before = buildCandidateHeadline(candidateInput(scheduled));
  const after = buildCandidateHeadline(candidateInput(withChecks));
  assert.equal(before.candidate?.visibility, 0);
  assert.equal(after.candidate?.visibility, 0, "twenty positive fresh checks change nothing");
  assert.equal(after.candidate?.analysedAnswers, 3);
});

test("the day-one baseline includes onboarding but excludes fresh checks and open runs", () => {
  const onboarding = row({ kind: "onboarding", mentioned: true });
  const scheduled = row({ kind: "scheduled", mentioned: false });
  const fresh = row({ kind: "on_demand", mentioned: true });
  const open = row({ kind: "scheduled", mentioned: true });
  open.run.status = "running";
  assert.deepEqual(baselineRows([onboarding, scheduled, fresh, open]), [onboarding, scheduled]);
});

// --- observations -----------------------------------------------------------------------

test("indeterminate answers leave the denominator, no_surface stays in it", () => {
  const rows = [
    row({ mentioned: true, position: 1 }),
    row({ indeterminate: true }),
    row({ status: "no_surface" }),
  ];
  const observations = toObservations(rows);
  assert.equal(observations.length, 2);
  assert.equal(observations.filter((o) => o.mentioned).length, 1);
});

test("a row with no analysis yet is not counted as an absence", () => {
  const observations = toObservations([row({ mentioned: true, position: 1 }), row({ noAnalysis: true })]);
  assert.equal(observations.length, 1);
});

test("branded answers are carried through, classed, and blended into visibility 80 / 10 / 10", () => {
  const observations = toObservations([row({ branded: true, mentioned: true, position: 1 }), row({ mentioned: false })]);
  assert.equal(observations.filter((o) => o.branded).length, 1);
  assert.deepEqual(observations.map((o) => o.promptClass), ["branded", "discovery"]);
  const build = buildCandidateHeadline(candidateInput([row({ branded: true, mentioned: true, position: 1 }), row({ mentioned: false })]));
  assert.equal(build.candidate?.analysedAnswers, 2);
  assert.equal(build.candidate?.mentionedAnswers, 1);
  // Discovery 0%, Branded 100%, no Comparison: (0.8 x 0 + 0.1 x 100) / 0.9.
  assert.equal(Number(build.candidate?.visibility?.toFixed(2)), 11.11);
});

// --- candidate --------------------------------------------------------------------------

function candidateInput(rows: V3ReadRow[], overrides: Partial<Parameters<typeof buildCandidateHeadline>[0]> = {}) {
  return {
    workspaceId: "ws1",
    rows,
    periodStart: new Date("2026-08-11T00:00:00Z"),
    periodEnd: new Date("2026-09-08T00:00:00Z"),
    batchKey: "batch-1",
    batchComplete: true,
    observedAt: new Date("2026-09-08T06:00:00Z"),
    ...overrides,
  };
}

test("an empty window yields no candidate, never a zero percent headline", () => {
  const build = buildCandidateHeadline(candidateInput([]));
  assert.equal(build.candidate, null);
  assert.equal(build.reason, "no_analysed_answers");
});

test("a candidate carries the period, the counts and the methodology identity", () => {
  const rows = [row({ mentioned: true, position: 1 }), row({ mentioned: false }), row({ mentioned: true, position: 4 }), row({ mentioned: false })];
  const build = buildCandidateHeadline(candidateInput(rows));
  assert.equal(build.candidate?.visibility, 50);
  assert.equal(build.candidate?.mentionedAnswers, 2);
  assert.equal(build.candidate?.analysedAnswers, 4);
  assert.equal(build.candidate?.methodologyVersion, METHODOLOGY_VERSION);
  assert.equal(build.candidate?.periodStart, "2026-08-11T00:00:00.000Z");
  assert.deepEqual(build.candidate?.cohortBatchIds, ["batch-1"]);
  assert.deepEqual(build.candidate?.cohortAnswerIds, rows.map((item) => item.raw.id));
});

test("a mention without a determinable position is reported, not hidden", () => {
  const build = buildCandidateHeadline(candidateInput([row({ mentioned: true, position: null }), row({ mentioned: false })]));
  assert.equal(build.positionUnavailable, 1);
  assert.equal(build.candidate?.visibility, 50, "visibility still counts the mention");
});

test("a fresh check reports itself with its own counts and its own timestamp", () => {
  const rows = [
    row({ kind: "on_demand", mentioned: true, position: 2, batchId: "check-2", at: "2026-09-09T10:00:00Z" }),
    row({ kind: "on_demand", mentioned: false, batchId: "check-2", at: "2026-09-09T10:00:01Z" }),
    row({ mentioned: true, position: 1 }),
  ];
  const check = buildFreshCheck(rows);
  assert.equal(check?.analysedAnswers, 2, "the scheduled row is not part of a fresh check");
  assert.equal(check?.visibility, 50);
  // The check's own newest answer, never the current time.
  assert.equal(check?.observedAt, "2026-09-09T10:00:01Z");
});

test("only the newest fresh check is reported, never a blend of the month's checks", () => {
  const rows = [
    row({ kind: "on_demand", mentioned: true, position: 1, batchId: "check-1", at: "2026-09-01T10:00:00Z" }),
    row({ kind: "on_demand", mentioned: true, position: 1, batchId: "check-1", at: "2026-09-01T10:00:01Z" }),
    row({ kind: "on_demand", mentioned: false, batchId: "check-2", at: "2026-09-08T10:00:00Z" }),
  ];
  const check = buildFreshCheck(rows);
  assert.equal(check?.analysedAnswers, 1, "the older check is a separate result");
  assert.equal(check?.visibility, 0);
  assert.equal(check?.observedAt, "2026-09-08T10:00:00Z");
});

test("no manual run means no fresh check panel at all", () => {
  assert.equal(buildFreshCheck([row({ mentioned: true, position: 1 })]), null);
});

// --- store ------------------------------------------------------------------------------

/** Minimal PostgREST stand-in: enough select/order/upsert to exercise the unique constraint. */
function stubDeps(): { deps: PipelineDeps; rows: Array<Record<string, unknown>> } {
  const rows: Array<Record<string, unknown>> = [];
  function table(name: string) {
    const filters: Array<(r: Record<string, unknown>) => boolean> = [];
    let orderKey: string | null = null;
    let ascending = true;
    let sliceFrom = 0;
    let sliceTo: number | null = null;
    const q: Record<string, unknown> = {
      select: () => q,
      eq: (c: string, v: unknown) => {
        filters.push((r) => r[c] === v);
        return q;
      },
      lte: (c: string, v: string) => {
        filters.push((r) => String(r[c]) <= v);
        return q;
      },
      order: (c: string, o?: { ascending?: boolean }) => {
        orderKey = c;
        ascending = o?.ascending !== false;
        return q;
      },
      limit: (n: number) => {
        sliceTo = sliceFrom + n;
        return q;
      },
      range: (from: number, to: number) => {
        sliceFrom = from;
        sliceTo = to + 1;
        return q;
      },
      update: () => ({ eq: () => ({ eq: () => ({ error: null }) }) }),
      upsert: (values: Record<string, unknown>, opts: { onConflict: string; ignoreDuplicates: boolean }) => {
        const keys = opts.onConflict.split(",");
        const clash = rows.some((r) => keys.every((k) => r[k] === values[k]));
        if (clash && opts.ignoreDuplicates) return { select: () => ({ data: [], error: null }) };
        const inserted = { id: `id-${rows.length + 1}`, ...values };
        rows.push(inserted);
        return { select: () => ({ data: [{ id: inserted.id }], error: null }) };
      },
      then: undefined,
    };
    function resolve() {
      let out = rows.filter((r) => filters.every((f) => f(r)));
      if (orderKey) {
        const key = orderKey;
        out = [...out].sort((a, b) => String(a[key]).localeCompare(String(b[key])) * (ascending ? 1 : -1));
      }
      return out.slice(sliceFrom, sliceTo ?? undefined);
    }
    (q as { maybeSingle: () => unknown }).maybeSingle = () => ({ data: resolve()[0] ?? null, error: null });
    // A range() query is awaited directly rather than through maybeSingle.
    (q as { then: unknown }).then = (fn: (v: unknown) => unknown) => fn({ data: resolve(), error: null });
    void name;
    return q;
  }
  return { deps: { supabase: { from: table } } as unknown as PipelineDeps, rows };
}

function headline(overrides: Partial<PublishedHeadline> = {}): PublishedHeadline {
  return {
    workspaceId: "ws1",
    periodStart: "2026-08-11T00:00:00Z",
    periodEnd: "2026-09-08T00:00:00Z",
    visibility: 40,
    mentionedAnswers: 144,
    analysedAnswers: 360,
    prominence: 20,
    smoothedProminence: null,
    methodologyVersion: METHODOLOGY_VERSION,
    batchKey: "batch-1",
    state: "published",
    verifiedAt: "2026-09-08T06:00:00Z",
    ...overrides,
  };
}

test("publishing the same batch twice writes once and does not advance smoothing", async () => {
  const { deps, rows } = stubDeps();
  const first = await publishHeadline(headline(), 0, deps);
  assert.equal(first.written, true);
  assert.equal(first.smoothedProminence, 20, "the first publication seeds the series");

  const replay = await publishHeadline(headline(), 0, deps);
  assert.equal(replay.written, false);
  assert.equal(rows.length, 1, "a refresh must not create a second published row");
  assert.equal(replay.smoothedProminence, 20, "and must not advance the trend");
});

test("a later batch advances the smoothed trend by the smoothing rule", async () => {
  const { deps } = stubDeps();
  await publishHeadline(headline(), 0, deps);
  const next = await publishHeadline(
    headline({ batchKey: "batch-2", periodEnd: "2026-09-15T00:00:00Z", prominence: 60 }),
    0,
    deps
  );
  assert.equal(next.written, true);
  assert.equal(next.smoothedProminence, 0.3 * 60 + 0.7 * 20);
});

test("a methodology change restarts the smoothing series rather than blending", async () => {
  const { deps } = stubDeps();
  await publishHeadline(headline(), 0, deps);
  const next = await publishHeadline(
    headline({ batchKey: "batch-2", periodEnd: "2026-09-15T00:00:00Z", prominence: 60, methodologyVersion: "method-next" }),
    0,
    deps
  );
  assert.equal(next.smoothedProminence, 60, "the new series starts at its own first value");
});

test("the current headline reads back with its counts intact", async () => {
  const { deps } = stubDeps();
  await publishHeadline(headline(), 3, deps);
  const current = await loadCurrentHeadline("ws1", deps);
  assert.equal(current?.visibility, 40);
  assert.equal(current?.analysedAnswers, 360);
  assert.equal(current?.positionUnavailable, 3);
});

test("in-flight answers and completed siblings of an open batch cannot enter the headline", () => {
  const complete = row({ mentioned: false, batchId: "old" });
  const running = row({ mentioned: true, batchId: "new" });
  running.run.status = "running";
  assert.equal(buildCandidateHeadline(candidateInput([complete, running])).candidate?.visibility, 0);
  running.run.status = "completed";
  const runs = [complete.run, running.run, { ...running.run, status: "queued" as const }];
  const result = buildCandidateHeadline({ ...candidateInput([complete, running]), runs });
  assert.equal(result.candidate?.visibility, 0);
  assert.equal(result.candidate?.analysedAnswers, 1);
});

// --- reporting scope helpers (2026-09-14) -------------------------------------------------

test("buildRunSeries leaves out a scan whose runs are still open", () => {
  const rows = [
    row({ kind: "on_demand", batchId: "done", mentioned: true, position: 1, at: "2026-09-13T10:00:00Z" }),
    row({ kind: "on_demand", batchId: "running", mentioned: false, at: "2026-09-14T10:00:00Z" }),
  ];
  const runs = [
    { batch_id: "done", status: "completed" },
    { batch_id: "running", status: "submitted" },
  ];
  assert.deepEqual(buildRunSeries(rows, runs).map((p) => p.batchKey), ["done"]);
  // Without the run inventory every batch with an analysed answer still counts (old behaviour).
  assert.deepEqual(buildRunSeries(rows).map((p) => p.batchKey), ["done", "running"]);
});

test("settledScheduledBatchRows keeps every row of settled scheduled batches, observed or not", () => {
  const rows = [
    row({ kind: "scheduled", batchId: "b1" }),
    row({ kind: "scheduled", batchId: "b1", status: "error", noAnalysis: true }),
    row({ kind: "on_demand", batchId: "b2" }),
  ];
  assert.equal(settledScheduledBatchRows(rows).length, 2);
  assert.equal(settledScheduledRows(rows).length, 1);
});

test("a reporting cohort's samples are exactly the answers the headline counts", () => {
  const rows = [
    row({ batchId: "b1", mentioned: true, position: 1 }),
    row({ batchId: "b1", mentioned: false }),
    row({ batchId: "b1", indeterminate: true }),
    row({ batchId: "b1", branded: true, mentioned: true, position: 1 }),
    row({ batchId: "b1", engine: "gemini", method: "api_fallback", mentioned: true, position: 1 }),
    row({ batchId: "b1", engine: "gemini", method: "api", mentioned: false }),
  ];
  const cohort = cohortFromRows(rows, new Map(), { start: null, end: null, batchKey: "b1" });
  const eligible = cohort.samples.filter((s) => !s.indeterminate);
  const headline = toObservations(headlineEligibleRows(rows));
  assert.equal(eligible.length, headline.length);
  assert.equal(eligible.filter((s) => s.brandMentioned).length, headline.filter((o) => o.mentioned).length);
  assert.equal(cohort.brandBattle.length, 1);
});

test("coveringWindowDays reaches the oldest answer so builders never clip a cohort", () => {
  const now = new Date("2026-09-14T12:00:00Z");
  const samples = [{ sampledAt: "2026-08-10T00:00:00Z" }, { sampledAt: "2026-09-13T00:00:00Z" }] as never[];
  assert.equal(coveringWindowDays(samples, now, 28), 37);
  assert.equal(coveringWindowDays([], now, 28), 28);
});

// --- live engine tiles while a scan runs ------------------------------------------------

function tile(engine: string, score: number | null): V3EngineTile {
  return {
    engine, label: engine, status: "active", method: "api", methodLabel: "API, IN", locationLabel: "IN",
    previewLabel: null, score, mentionRate: score === null ? null : score / 100, sampleCount: 16, expectedCount: 16,
    lastObservedAt: "2026-09-16T06:00:00Z", modelLabel: null, note: null, reason: null,
  };
}

function batch(runs: Array<[string, string]>, settled = false): V3ActiveBatch {
  return {
    batchId: "live-1", kind: "on_demand", createdAt: "2026-09-24T08:00:00Z", settled,
    runs: runs.map(([engine, status]) => ({ engine, status, method: "api", okCount: 0, expectedCount: 4, deliveredCount: 0 })),
  };
}

test("a finished engine shows its new result while the rest of the scan is still running", () => {
  const rows = [
    row({ engine: "gemini", batchId: "live-1", kind: "on_demand", mentioned: true, position: 1, at: "2026-09-24T08:00:40Z" }),
    row({ engine: "gemini", batchId: "live-1", kind: "on_demand", mentioned: false, at: "2026-09-24T08:00:39Z" }),
    row({ engine: "gemini", batchId: "old", mentioned: false }),
  ];
  const tiles = applyLiveEngineResults(
    [tile("gemini", 20), tile("claude", 40), tile("perplexity", 40)],
    batch([["gemini", "completed"], ["claude", "running"]]),
    rows
  );
  const [gemini, claude, perplexity] = tiles;
  assert.equal(gemini.score, 50, "only the running scan's rows count");
  assert.equal(gemini.sampleCount, 2);
  assert.equal(gemini.liveState, "updated");
  assert.equal(gemini.lastObservedAt, "2026-09-24T08:00:40Z");
  assert.equal(claude.score, 40, "a running engine keeps the previous figure");
  assert.equal(claude.liveState, "updating");
  assert.equal(perplexity.liveState, undefined, "an engine not in the scan is untouched");
});

test("a finished engine with no usable answer keeps its previous figure, never a new zero", () => {
  const rows = [row({ engine: "gemini", batchId: "live-1", kind: "on_demand", noAnalysis: true })];
  const [gemini] = applyLiveEngineResults([tile("gemini", 20)], batch([["gemini", "failed"], ["claude", "running"]]), rows);
  assert.equal(gemini.score, 20);
  assert.equal(gemini.liveState, "no_result");
});

test("no running scan, a settled one, or a scheduled one leaves the tiles exactly as they were", () => {
  const tiles = [tile("gemini", 20)];
  assert.equal(applyLiveEngineResults(tiles, { ...batch([["gemini", "running"]]), kind: "scheduled" }, []), tiles);
  assert.equal(applyLiveEngineResults(tiles, null, []), tiles);
  assert.equal(applyLiveEngineResults(tiles, batch([["gemini", "completed"]], true), []), tiles);
});
