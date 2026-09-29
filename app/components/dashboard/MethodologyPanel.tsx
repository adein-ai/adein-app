"use client";

import type { V3DashboardExtras } from "@/lib/types";
import { cadenceCopy } from "@/lib/visibility/v3/plans";

/* Methodology: how every number on the dashboard was collected, in plain
   words. Static by design; only the cadence line and the market read the live
   payload so the page never claims a setup the workspace does not have. */

interface MethodologyPanelProps {
  v3: V3DashboardExtras | null | undefined;
  plan: string;
  onOpenBrandSettings: () => void;
}

export function MethodologyPanel({ v3, plan, onOpenBrandSettings }: MethodologyPanelProps) {
  const planKey = v3?.plan ?? (plan === "pro" ? "pro" : "standard");
  const cadence = v3?.cadenceCopy ?? cadenceCopy(planKey);
  const market = v3?.market ?? null;
  const windowDays = v3?.windowDays ?? null;

  return (
    <div className="dash-prompts-page mt-page">
      <header className="dash-page-header">
        <h1 className="dash-page-title">Methodology</h1>
        <p className="dash-page-sub">
          How ClerAEO collects the AI answers behind your numbers, what counts, and what does not. Nothing on the
          dashboard is inferred from a summary; every visibility figure is computed from stored answers.
        </p>
      </header>

      <div className="dash-card mt-card">
        <div className="dash-card-title">Cadence and window</div>
        <p className="mt-p">
          Your workspace is {cadence}
          {windowDays ? `, and the dashboard reads a rolling ${windowDays}-day window` : ""}
          {market ? `, located in ${market}` : ""}. A prompt is asked once per refresh, so the sample behind visibility is
          the number of stored answers in the window, which is always printed next to it. On-demand runs add preview answers on
          top of the schedule; wherever they appear they are labelled &ldquo;preview&rdquo; plus the collection path that
          produced them (API-based, or consumer interface for engines with no API).
        </p>
      </div>

      <div className="dash-card mt-card">
        <div className="dash-card-title">Three collection paths, kept apart</div>
        <p className="mt-p">
          <b>Consumer interface, via a browser collector.</b> A vendor-operated browser opens the public chat or search
          interface, types the prompt exactly as a person would, and returns the rendered answer. The session is located
          by country, so a workspace in {market ?? "its market"} sees what a person there would see. The interface is
          not asked to reveal its model, so the tile reads &ldquo;model not disclosed by interface&rdquo; unless the page
          itself shows one.
        </p>
        <p className="mt-p">
          <b>Official APIs.</b> ChatGPT, Gemini, Perplexity and Claude are also reachable through their vendors&rsquo;
          APIs. The request carries only a neutral system line, the market, the language and the buyer prompt; the brand
          is never named before the answer exists. Location is set where the API allows it and shown on the tile as it
          was actually applied; where the API has no location control the tile says &ldquo;vendor default
          location&rdquo;.
        </p>
        <p className="mt-p">
          <b>&ldquo;Collected via API&rdquo; fallback.</b> When the collector delivers less than nine in ten of a
          scheduled batch inside its window, the missing prompts are re-collected through the API and stored as their own
          series, labelled &ldquo;collected via API&rdquo;. Fallback rows never merge into the consumer-interface series.
          Engines with no API (Google AI Overviews, AI Mode, Copilot) are marked missing instead of substituted.
        </p>
        <p className="mt-p mt-caveat">
          Caveat on the collector: on ChatGPT, where web search is optional, the collector asks with search switched on
          so the answer reflects live retrieval; a person leaving search off may see a different, model-only answer.
          The other interfaces are asked as they come, with whatever retrieval they run by default.
        </p>
        <p className="mt-p">
          Visibility across the two paths is not directly comparable. The dashboard marks the timeline wherever an
          engine&rsquo;s collection method changed, and it never averages a consumer-interface series with an API series.
        </p>
      </div>

      <div className="dash-card mt-card">
        <div className="dash-card-title">What counts as a mention, a card and a citation</div>
        <p className="mt-p">
          A <b>mention</b> is the brand name or one of its saved aliases found in the answer text by the analysis stage,
          which is the only stage that knows the brand. <b>Shopping cards</b> and product carousels are counted
          separately from the text and shown as their own flag; a card is not a mention. <b>Sponsored</b> or ad
          placements are never counted, in either series. Marketplaces and retailers are not treated as brands unless
          the workspace itself is one.
        </p>
        <p className="mt-p">
          A <b>citation</b> is a link the answer points at. <b>Verified</b> means the engine itself returned the link as a
          source; <b>extracted</b> means the link was found inside the answer text. Both are stored, the chip on the
          Mentions page tells you which one you are looking at.
        </p>
      </div>

      <div className="dash-card mt-card mt-diagnostic-internal">
        <div className="dash-card-title">Visibility and position diagnostics</div>
        <p className="mt-p">
          <b>Visibility</b> is how often analysed answers mention you, inside the reporting window. Each prompt is
          Discovery, Comparison or Branded, and the share of answers mentioning you in each is blended:{" "}
          <code>Discovery × 80% + Comparison × 10% + Branded × 10%</code>. A type with no prompts is left out and the
          other weights are scaled up. First mention (the share of answers naming you first), average position, top 3
          share and position strength are blended the same way.
        </p>
        <p className="mt-p">
          <b>Prominence</b> is a separate index:{" "}
          <code>100 × Σ(1 ÷ position) ÷ analysed answers</code>. An earlier mention counts for more, an answer with no
          mention counts as zero. It measures how often you appear near the beginning of answers, not how often you
          appear overall. It is kept as a diagnostic and never blended into visibility.
        </p>
        <p className="mt-p">
          A mention we can see but cannot place in the answer is counted in visibility and left out of prominence,
          with the count shown, rather than being scored as if you were absent.
        </p>
        <p className="mt-p">
          The published figure updates on schedule, from a complete batch. A fresh check you run yourself has its own
          result, its own timestamp and its own evidence, and does not move it, so repeating a check cannot drift your
          published number.
        </p>
        <p className="mt-p">
          A movement of ten percentage points or more is checked before it is published: sample composition,
          completion, collection method, detection and the raw answers. While that happens the previous verified
          result stays on screen with its timestamp, marked <b>Update being verified</b>. A movement the answers
          support is then published in full; it is never capped or hidden. If the check finds a collection problem
          instead, we say so.
        </p>
        <p className="mt-p">
          Where a change rests on periods measured on very different numbers of answers, the value is shown and the
          direction is not asserted: it reads <b>Change not yet confirmed</b>, with the exact difference in the
          details. We do not claim that any change is or is not meaningful beyond what the answer counts
          support.
        </p>
        <p className="mt-p">
          The smoothed prominence trend carries 30% of the newest published value and 70% of the previous trend. It is
          not a rolling average over a fixed number of days, and the unsmoothed values stay available.
        </p>
        <p className="mt-p">
          Figures print to two decimal places so a small real move is visible. That is a display choice, not a claim of
          precision to a hundredth of a point: the answer counts behind every figure are shown next to it.
        </p>
      </div>

      <div className="dash-card mt-card">
        <div className="dash-card-title">Detecting a mention</div>
        <p className="mt-p">
          A brand name that is also an ordinary word only counts when the text supports reading it as a name. &ldquo;A
          minimalist formula&rdquo; is not a mention of a brand called Minimalist. Capitalisation alone is not enough,
          because a sentence can start with the ordinary word too.
        </p>
        <p className="mt-p">
          Every counted mention keeps the sentence it came from and the reason it counted. The Mentions page shows the
          most recent answers with that evidence attached; older answers stay stored and are not shown there. When we
          correct how detection works, previous results are kept as they were rather than rewritten, and the periods
          either side of the change are marked as not directly comparable.
        </p>
      </div>

      <div className="dash-card mt-card">
        <div className="dash-card-title">Branded prompts and causation</div>
        <p className="mt-p">
          Every tracked prompt counts toward visibility, including prompts that already name your brand or compare it
          with a competitor. Those are also shown in Branded query checks.
        </p>
        <p className="mt-p">
          Every change on the timeline is observed movement, not proven causation. Visibility moving after a content
          change is evidence worth watching, not proof that the change caused it.
        </p>
      </div>

      <div className="dash-card mt-card">
        <div className="dash-card-title">Language, models and privacy</div>
        <p className="mt-p">
          Prompts are asked in English only at launch (language <code>en</code>). Where a vendor discloses the model that
          produced an answer, the tile shows it; where it does not, the tile says so instead of guessing.
        </p>
        <p className="mt-p">
          Your tracked prompts are sent to third-party collection vendors and AI providers to be answered. Those vendors
          may retain them under their own terms. You can opt your workspace out of the browser collector in{" "}
          <button type="button" className="ov8-link mt-link" onClick={onOpenBrandSettings}>
            Brand settings
          </button>
          ; answers are then collected through official APIs only. Google AI Overviews, Google AI Mode and Copilot
          have no API, so with the collector off they are not collected at all: their tiles read &ldquo;missing&rdquo;
          with the reason, they leave the coverage denominator, and nothing is substituted for them.
        </p>
      </div>
    </div>
  );
}
