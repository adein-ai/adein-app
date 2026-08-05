import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteNav } from "@/app/components/site/SiteChrome";
import { href, liveEngineSentence, rollingOutSentence } from "@/app/components/site/site-config";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "ClerAEO AI pricing is scoped to your answer-engine footprint — prompts, engines and competitors — and quoted on request. Start with a free scan.",
  alternates: { canonical: "/pricing" },
};

/**
 * Pricing — implemented from the Claude Design "Pricing.dc.html" page.
 * All tiers are quoted on request (user decision). Feature bullets are limited
 * to shipped capability per the claims table in the website plan doc: no email
 * digests, Slack exports, SSO or SOC 2 until those exist.
 */

const PLANS = [
  {
    kicker: "FOR SINGLE BRANDS",
    name: "Growth",
    note: "Scoped to your prompt & engine coverage",
    featured: false,
    cta: { label: "Get a quote", href: href("/#contact") },
    features: [
      `Track one brand across ${liveEngineSentence()} — ${rollingOutSentence()} as they ship`,
      "Share of voice, sentiment & citation sources",
      "Competitors benchmarked against every prompt",
      "Twice-daily sampling, scored baseline by day 3",
      "Built-in optimization recommendations",
    ],
  },
  {
    kicker: "FOR SCALING TEAMS",
    name: "Scale",
    note: "Most popular for in-house marketing teams",
    featured: true,
    badge: "MOST POPULAR",
    cta: { label: "Talk to us", href: href("/#contact") },
    features: [
      "Everything in Growth",
      "Higher prompt volume (up to 80 tracked prompts)",
      "Prompt-level position tracking",
      "Action plans: pages to write, sources to earn",
      "Day-28 measured verdicts on every shipped fix",
    ],
  },
  {
    kicker: "FOR ENTERPRISE & AGENCIES",
    name: "Enterprise",
    note: "Multi-brand workspaces and custom scoping",
    featured: false,
    cta: { label: "Contact us", href: href("/#contact") },
    features: [
      "Everything in Scale",
      "Multi-brand & multi-market workspaces",
      "Data controls and access review",
      "Dedicated onboarding",
      "Agency & reseller options",
    ],
  },
];

const REASONS = [
  {
    title: "Your footprint isn't average",
    body: "A regional SaaS tracking 40 prompts and a global brand tracking hundreds shouldn't pay the same — or be forced into the same tier. We size to what you actually monitor.",
  },
  {
    title: "No paying for engines you don't need",
    body: "Coverage scales with the answer engines and markets that matter to your buyers, so budget goes to signal, not shelfware.",
  },
  {
    title: "Value first, contract second",
    body: "Start with a free scan and a scoping call. You see real data about your brand before any number is discussed.",
  },
];

const FAQS = [
  {
    q: "Why isn't pricing published?",
    a: "Because a fixed tier almost always over- or under-serves. AEO footprints vary enormously by prompt volume, engine coverage and market count, so we scope each plan to your real needs and quote accordingly — usually within the same call.",
  },
  {
    q: "Is there a free way to try ClerAEO AI?",
    a: "Yes. The free scan checks how AI answer engines describe your brand and returns a scorecard, so you see the product's value before talking pricing.",
  },
  {
    q: "Which engines are included?",
    a: `${liveEngineSentence()} are wired today; ${rollingOutSentence()} are rolling out and join your plan as they ship, at no change to your quote.`,
  },
  {
    q: "What contract length do you require?",
    a: "Monthly and annual options are available. We'll recommend the fit during scoping — there's no forced multi-year commitment to get started.",
  },
];

export default function PricingPage() {
  return (
    <main className="site-root site-page">
      <div className="site-page-glow" aria-hidden />
      <SiteNav active="Pricing" />

      <section className="site-page-head site-page-head--center">
        <p className="site-page-eyebrow site-mono">PRICING / BUILT AROUND YOUR FOOTPRINT</p>
        <h1 className="site-page-title">Priced to your answer surface.</h1>
        <p className="site-page-lead">
          Every brand&rsquo;s answer-engine footprint is different — the prompts that
          matter, the markets you sell in, the competitors you track. We scope a plan
          to yours rather than boxing you into a tier that doesn&rsquo;t fit.
        </p>
      </section>

      <section className="site-page-section">
        <div className="site-plans">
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
              <div className="site-plan-price">On request</div>
              <p className="site-plan-note">{plan.note}</p>
              <div className="site-plan-rule" />
              {plan.features.map((f) => (
                <div className="site-plan-feature" key={f}>
                  <span>✦</span>
                  <span>{f}</span>
                </div>
              ))}
              <Link
                href={plan.cta.href}
                className={`site-plan-cta${plan.featured ? " site-plan-cta--solid" : ""}`}
                style={{ marginTop: 28 }}
              >
                {plan.cta.label}
              </Link>
            </div>
          ))}
        </div>
        <p
          style={{
            margin: "24px auto 0",
            textAlign: "center",
            fontSize: 13.5,
            color: "rgba(250,250,251,.6)",
          }}
        >
          Not sure which fits?{" "}
          <Link href={href("/first-scan")} style={{ color: "var(--mint)", borderBottom: "1px solid rgba(169,222,214,.3)" }}>
            Run a free scan
          </Link>{" "}
          — we&rsquo;ll scope from your real footprint.
        </p>
      </section>

      <section className="site-page-section" style={{ paddingTop: 80, maxWidth: 1000 }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: 50,
            alignItems: "center",
          }}
        >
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
            >
              A fair price beats a fixed one.
            </h2>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {REASONS.map((r) => (
              <div key={r.title}>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 500, color: "var(--white)" }}>
                  {r.title}
                </h3>
                <p
                  style={{
                    margin: "8px 0 0",
                    color: "rgba(250,250,251,.68)",
                    lineHeight: 1.65,
                    fontSize: 14.5,
                  }}
                >
                  {r.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="site-page-section" style={{ paddingTop: 70, maxWidth: 820 }}>
        <p className="site-page-eyebrow site-mono">PRICING FAQ</p>
        <h2
          style={{
            margin: "12px 0 20px",
            fontSize: "clamp(26px,3vw,38px)",
            lineHeight: 1.05,
            letterSpacing: "-0.03em",
            fontWeight: 400,
            color: "var(--white)",
          }}
        >
          Common questions
        </h2>
        {FAQS.map((f) => (
          <div className="site-dark-faq-row" key={f.q}>
            <h3>{f.q}</h3>
            <p>{f.a}</p>
          </div>
        ))}
      </section>

      <section className="site-page-section" style={{ paddingTop: 70, paddingBottom: 40, maxWidth: 1000 }}>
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
