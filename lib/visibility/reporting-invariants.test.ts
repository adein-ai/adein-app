import assert from "node:assert/strict";
import test from "node:test";
import { cohortFromRows, coveringWindowDays } from "./v3/reporting-scope.ts";
import { headlineEligibleRows, toObservations } from "./v3/headline.ts";
import { computeVisibility } from "./v3/metrics.ts";
import { aggregateVisibility } from "./aggregator.ts";
import { buildRankingFromSamples } from "./dashboard-builder.ts";
import {
  buildLeaderboard,
  computeMentionTotals,
  type TrackedCompetitor,
} from "@/lib/competitor-analysis";
import { buildPresenceScore, rollingCohorts } from "@/lib/insights";
import type { V3ReadRow } from "./v3/read-model.ts";

// The invariant these tests guard: for ONE reporting cohort, every comparable visibility surface
// returns the same numerator (brand-mentioned answers), the same denominator (eligible analysed
// answers) and the same percentage. If a future edit makes one surface read a different window,
// formula or answer set, one of these fails. Reporting scope: [[Reporting Scope]].

const NOW = new Date("2026-09-14T18:00:00Z");
const BRAND = "Acme";
const COMPETITORS: TrackedCompetitor[] = [
  { name: "Rival", id: "c1", createdAt: "2026-08-01T00:00:00Z" },
  { name: "Other", id: "c2", createdAt: "2026-08-01T00:00:00Z" },
];

interface RowSpec {
  mentioned?: boolean;
  position?: number | null;
  branded?: boolean;
  indeterminate?: boolean;
  status?: string;
  engine?: string;
  competitors?: string[];
  at?: string;
  method?: string;
}

function row(spec: RowSpec = {}): V3ReadRow {
  const status = spec.status ?? "ok";
  return {
    raw: {
      id: `raw-${Math.random()}`,
      engine: spec.engine ?? "chatgpt",
      status,
      collection_method: spec.method ?? "api",
      is_branded: spec.branded ?? false,
      prompt_text: "best crm for startups",
      prompt_id: "p1",
      generated_at: spec.at ?? "2026-09-14T09:00:00Z",
      market: "IN",
      citations: [],
    },
    analysis:
      status === "no_surface"
        ? null
        : {
            status: "ok",
            brand_mentioned: spec.mentioned ?? false,
            brand_position: spec.position ?? null,
            indeterminate: spec.indeterminate ?? false,
            competitor_names: spec.competitors ?? [],
            brand_sentiment: null,
          },
    run: { kind: "scheduled", status: "completed", batch_id: "batch-1" },
  } as unknown as V3ReadRow;
}

// A cohort with a known answer: 4 of 9 eligible answers mention Acme. Discovery 3 of 8 = 37.5%,
// Branded 1 of 1 = 100%, no Comparison prompt, so Visibility = (0.8 x 37.5 + 0.1 x 100) / 0.9 = 44.44%.
function cohort() {
  const rows = [
    row({ mentioned: true, position: 1, competitors: ["Rival"] }),
    row({ mentioned: true, position: 2, competitors: ["Rival", "Other"] }),
    row({ mentioned: true, position: 3, engine: "claude" }),
    row({ mentioned: false, competitors: ["Rival"] }),
    row({ mentioned: false, competitors: ["Other"] }),
    row({ mentioned: false, engine: "claude" }),
    row({ status: "no_surface", engine: "claude" }),
    row({ mentioned: false, engine: "perplexity" }),
    row({ indeterminate: true }), // dropped from the denominator
    row({ branded: true, mentioned: true, position: 1 }), // counts, and also on Brand Battle
  ];
  return cohortFromRows(rows, new Map(), { start: null, end: null, batchKey: "batch-1" });
}

test("every comparable surface reports the same numerator, denominator and percentage", () => {
  const c = cohort();
  const win = coveringWindowDays(c.samples, NOW);

  // Source of truth: the headline, computed exactly as publication computes it.
  const headline = computeVisibility(toObservations(headlineEligibleRows(c.rows)));
  assert.equal(headline.mentionedAnswers, 4, "fixture sanity: 4 mentions");
  assert.equal(headline.analysedAnswers, 9, "fixture sanity: 9 eligible");
  const NUM = headline.mentionedAnswers;
  const DEN = headline.analysedAnswers;
  const PCT = Number(headline.visibility!.toFixed(2));
  assert.equal(PCT, 44.44, "fixture sanity: 80 / 10 / 10 blend");
  assert.deepEqual(headline.byClass, { discovery: 37.5, comparison: null, branded: 100 });

  // Visibility-page headline aggregate.
  const agg = aggregateVisibility(c.samples, { windowDays: win, now: NOW });
  assert.equal(agg.eligibleCount, DEN, "aggregate denominator");
  assert.equal(agg.score, PCT, "aggregate percentage");
  assert.deepEqual(agg.byClass, headline.byClass, "aggregate class breakdown");

  // Overview ranking row.
  const ranking = buildRankingFromSamples({
    brandName: BRAND,
    samples: c.samples,
    competitors: COMPETITORS.map((x) => ({ name: x.name, count: 0 })),
    windowDays: win,
    now: NOW,
  });
  const rankYou = ranking.find((r) => r.isYou)!;
  assert.equal(rankYou.mentions, NUM, "ranking numerator");
  assert.equal(rankYou.visibility, PCT, "ranking percentage");
  assert.ok(ranking.every((r) => r.change === null), "no row claims a zero change without a comparable prior cohort");

  // Competitor leaderboard (Overview + Competitors page).
  const leaderboard = buildLeaderboard(c.samples, BRAND, COMPETITORS, win, NOW);
  const lbYou = leaderboard.find((r) => r.isYou)!;
  const totals = computeMentionTotals(c.samples, BRAND, COMPETITORS, win, NOW);
  assert.equal(lbYou.mentions, NUM, "leaderboard numerator");
  assert.equal(totals.eligibleResponses, DEN, "leaderboard denominator");
  assert.equal(lbYou.visibility, PCT, "leaderboard percentage");

  // Insights headline (presence = visibility over the cohort).
  const { current, previous } = rollingCohorts(c.samples, win, NOW);
  const presence = buildPresenceScore(current, previous, lbYou.sov, NOW);
  assert.equal(presence.score, PCT, "insights percentage");

  // Everything agrees.
  assert.deepEqual(
    { num: rankYou.mentions, den: totals.eligibleResponses, pct: rankYou.visibility },
    { num: NUM, den: DEN, pct: PCT },
    "one numerator, one denominator, one percentage across surfaces"
  );
});

test("an all-indeterminate cohort is null everywhere, never a fabricated zero", () => {
  const rows = [row({ indeterminate: true }), row({ indeterminate: true, engine: "claude" })];
  const c = cohortFromRows(rows, new Map(), { start: null, end: null, batchKey: "b" });
  const win = coveringWindowDays(c.samples, NOW) || 7;
  const headline = computeVisibility(toObservations(headlineEligibleRows(c.rows)));
  assert.equal(headline.visibility, null);
  assert.equal(aggregateVisibility(c.samples, { windowDays: win, now: NOW }).score, null);
  const ranking = buildRankingFromSamples({ brandName: BRAND, samples: c.samples, competitors: [], windowDays: win, now: NOW });
  assert.equal(ranking.find((r) => r.isYou)!.visibility, null);
});
