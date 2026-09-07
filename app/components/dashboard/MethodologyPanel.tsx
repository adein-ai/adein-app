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
          dashboard is inferred from a summary; every score is computed from stored answers.
        </p>
      </header>

      <div className="dash-card mt-card">
        <div className="dash-card-title">Cadence and window</div>
        <p className="mt-p">
          Your workspace is {cadence}
          {windowDays ? `, and the dashboard reads a rolling ${windowDays}-day window` : ""}
          {market ? `, located in ${market}` : ""}. A prompt is asked once per refresh, so the sample behind a score is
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
          Scores across the two paths are not directly comparable. The dashboard marks the timeline wherever an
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

      <div className="dash-card mt-card">
        <div className="dash-card-title">Branded prompts and causation</div>
        <p className="mt-p">
          Prompts that already name your brand or compare it with a competitor are measured in Brand Battle, a
          separate series. They are never mixed into the visibility score, because a mention there is expected rather
          than earned.
        </p>
        <p className="mt-p">
          Every change on the timeline is observed movement, not proven causation. A score moving after a content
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
