import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteNav } from "@/app/components/site/SiteChrome";
import {
  BRAND,
  ENGINES,
  href,
  liveEngineSentence,
  rollingOutSentence,
} from "@/app/components/site/site-config";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Two plans — Standard and Pro — scoped to your answer-engine footprint and quoted on request. Start with a free scan, no signup.",
  alternates: { canonical: "/pricing" },
};

/**
 * Pricing — two tiers only (Standard, Pro), both quoted on request.
 *
 * Feature lists are bounded by the claims table in the website plan doc:
 * no email digests, Slack exports, SSO or SOC 2 until those actually exist.
 * Prompt quotas mirror the product's real tiers.
 */

type Plan = {
  name: string;
  kicker: string;
  who: string;
  note: string;
  featured: boolean;
  badge?: string;
  cta: string;
  features: string[];
};

const PLANS: Plan[] = [
  {
    name: "Standard",
    kicker: "FOR A SINGLE BRAND",
    who: "One brand, one market, a focused prompt set.",
    note: "Scoped to your prompt and competitor coverage",
    featured: false,
    cta: "Get a quote",
    features: [
      "40 tracked prompts",
      "Every engine we query, included",
      "Share of voice, position, sentiment and citation sources",
      "Competitor benchmarking on every prompt",
      "Twice-daily sampling · scored baseline by day 3",
      "Prioritised recommendations",
    ],
  },
  {
    name: "Pro",
    kicker: "FOR TEAMS SHIPPING FIXES",
    who: "Bigger prompt surface, and proof that the work moved something.",
    note: "Most teams doing this seriously start here",
    featured: true,
    badge: "MOST POPULAR",
    cta: "Talk to us",
    features: [
      "Everything in Standard",
      "80 tracked prompts",
      "Prompt-level position tracking",
      "Action plans: pages to write, sources to earn",
      "Day-28 measured verdict on every shipped fix",
      "Multi-brand workspaces",
    ],
  },
];

const INCLUDED = [
  "The free scan, always",
  "Every engine we query — no per-engine upcharge",
  "Unlimited seats",
  "Your data exportable, deletable on request",
];

const REASONS = [
  {
    title: "Your footprint isn’t average",
    body: "A regional SaaS tracking 40 prompts and a global brand tracking hundreds shouldn’t pay the same. We size to what you actually monitor.",
  },
  {
    title: "No paying for engines you don’t need",
    body: "Coverage scales with the answer engines and markets your buyers actually use, so budget goes to signal rather than shelfware.",
  },
  {
    title: "Value first, contract second",
    body: "Start with a free scan and a scoping call. You see real data about your brand before any number is discussed.",
  },
];

const FAQS = [
  {
    q: "Why isn’t pricing published?",
    a: "Because a fixed tier almost always over- or under-serves. AEO footprints vary a lot by prompt volume, engine coverage and market count, so we scope each plan and quote it — usually within the same call.",
  },
  {
    q: "Is there a free way to try ClerAEO AI?",
    a: "Yes. The free scan checks how AI answer engines describe your brand and returns a scorecard by email. No signup, no card, no obligation.",
  },
  {
    q: "Which engines are included?",
    a: `${liveEngineSentence()} are wired today. ${rollingOutSentence()} are rolling out and join your plan as they ship, at no change to your quote. Both plans include every engine we query — we don’t charge per engine.`,
  },
  {
    q: "What’s the real difference between Standard and Pro?",
    a: "Prompt volume and the measurement loop. Standard tells you where you stand and what to fix. Pro doubles the tracked prompt surface and adds the day-28 verdict on each fix you ship, so you can prove whether the work moved the number.",
  },
  {
    q: "What contract length do you require?",
    a: "Monthly and annual are both available. We’ll recommend the fit during scoping — there’s no forced multi-year commitment to get started.",
  },
];

export default function PricingPage() {
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        name: BRAND.name,
        applicationCategory: "BusinessApplication",
        description: BRAND.description,
        url: `${BRAND.url}/pricing`,
        offers: PLANS.map((p) => ({
          "@type": "Offer",
          name: p.name,
          // Deliberately no price: quoted on request. Emitting a fake number
          // here would be a lie to both buyers and search engines.
          availability: "https://schema.org/InStock",
          url: `${BRAND.url}/pricing`,
        })),
      },
      {
        "@type": "FAQPage",
        mainEntity: FAQS.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
  });

  return (
    <main className="site-root site-page">
      <div className="site-page-glow" aria-hidden />
      <SiteNav active="Pricing" />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />

      <section className="site-page-head site-page-head--center">
        <p className="site-page-eyebrow site-mono">PRICING / BUILT AROUND YOUR FOOTPRINT</p>
        <h1 className="site-page-title">Two plans. Quoted to fit.</h1>
        <p className="site-page-lead">
          Every brand&rsquo;s answer-engine footprint is different — the prompts that
          matter, the markets you sell in, the competitors you track. We scope to
          yours instead of boxing you into a tier that doesn&rsquo;t fit.
        </p>
      </section>

      {/* two-up plans */}
      <section className="site-page-section" style={{ maxWidth: 880 }}>
        <div className="site-plans site-plans--duo">
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              className={`site-plan${plan.featured ? " site-plan--featured" : ""}`}
            >
              {plan.badge ? (
                <div className="site-plan-badge site-mono">{plan.badge}</div>
              ) : null}
              <p className="site-plan-kicker site-mono">{plan.kicker}</p>
              <h2>{plan.name}</h2>
              <p className="site-plan-who">{plan.who}</p>
              <div className="site-plan-price">On request</div>
              <p className="site-plan-note">{plan.note}</p>
              <div className="site-plan-rule" />
              {plan.features.map((f) => (
                <div className="site-plan-feature" key={f}>
                  <span aria-hidden>✦</span>
                  <span>{f}</span>
                </div>
              ))}
              <Link
                href={href("/#contact")}
                className={`site-plan-cta${plan.featured ? " site-plan-cta--solid" : ""}`}
                style={{ marginTop: 28 }}
              >
                {plan.cta}
              </Link>
            </div>
          ))}
        </div>

        {/* in every plan */}
        <div className="site-included">
          <p className="site-page-eyebrow site-mono">IN BOTH PLANS</p>
          <div className="site-included-list">
            {INCLUDED.map((i) => (
              <span key={i}>
                <b aria-hidden>✦</b> {i}
              </span>
            ))}
          </div>
        </div>

        <p className="site-plans-footnote">
          Not sure which fits?{" "}
          <Link href={href("/first-scan")}>Run a free scan</Link> — we&rsquo;ll scope
          from your real footprint.
        </p>
      </section>

      {/* engines included */}
      <section className="site-page-section" style={{ maxWidth: 880, paddingTop: 70 }}>
        <p className="site-page-eyebrow site-mono">ENGINE COVERAGE</p>
        <h2 className="site-compare-h2" style={{ marginBottom: 18 }}>
          Every engine, in both plans.
        </h2>
        <div className="site-engine-row">
          {ENGINES.map((e) => (
            <div className="site-engine-pill" key={e.id} data-status={e.status}>
              <span className="site-engine-dot" style={{ background: e.color }} />
              {e.name}
              <span className="site-engine-state site-mono">
                {e.status === "live" ? "LIVE" : "SOON"}
              </span>
            </div>
          ))}
        </div>
        <p className="site-compare-note site-mono">
          ENGINES MARKED SOON JOIN YOUR PLAN AS THEY SHIP · NO CHANGE TO YOUR QUOTE
        </p>
      </section>

      {/* why we quote */}
      <section className="site-page-section" style={{ paddingTop: 70, maxWidth: 1000 }}>
        <div className="site-why-grid">
          <div>
            <p className="site-page-eyebrow site-mono">WHY WE QUOTE</p>
            <h2
              style={{
                margin: "14px 0 0",
                fontSize: "clamp(30px,4vw,50px)",
                lineHeight: 0.98,
                letterSpacing: "-0.04em",
                fontWeight: 300,
                color: "var(--white)",
              }}
              className="site-why-title"
            >
              A fair price beats a fixed one.
            </h2>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {REASONS.map((r) => (
              <div key={r.title}>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 500 }} className="site-why-h3">
                  {r.title}
                </h3>
                <p className="site-why-body">{r.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="site-page-section" style={{ paddingTop: 70, maxWidth: 820 }}>
        <p className="site-page-eyebrow site-mono">PRICING FAQ</p>
        <h2 className="site-compare-h2">Common questions</h2>
        {FAQS.map((f) => (
          <div className="site-dark-faq-row" key={f.q}>
            <h3>{f.q}</h3>
            <p>{f.a}</p>
          </div>
        ))}
      </section>

      <section
        className="site-page-section"
        style={{ paddingTop: 70, paddingBottom: 40, maxWidth: 1000 }}
      >
        <div className="site-cta-card">
          <h2>Let&rsquo;s scope your plan.</h2>
          <p>A 20-minute call, a scan of your footprint, and a quote — no obligation.</p>
          <div className="site-cta-card-actions">
            <Link href={href("/#contact")} className="site-pill-btn site-pill-btn--solid">
              Book a demo
            </Link>
            <Link href={href("/first-scan")} className="site-pill-btn">
              Run a free scan ↗
            </Link>
          </div>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
