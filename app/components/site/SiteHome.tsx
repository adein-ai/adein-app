import Link from "next/link";
import { DashboardShowcase } from "./DashboardShowcase";
import { DemoSection } from "./DemoSection";
import { EngineSlopeChart } from "./EngineSlopeChart";
import { FaqAccordion } from "./FaqAccordion";
import { NewBadge, SiteNav, Wordmark } from "./SiteChrome";
import { StageMount } from "./StageMount";
import { StatsStrip } from "./StatsStrip";
import { href } from "./site-config";
import {
  BOARDS,
  FAQS,
  FEATURES,
  FINALE,
  HERO,
  HERO_CHIPS,
  LOGOS,
  MEMORY,
  PRESENCE,
  QUOTES,
} from "./site-data";

/**
 * Home page — implementation of "CleraEO Website (Motion).dc.html".
 *
 * Server component: all copy is server-rendered so crawlers and AI answer
 * engines read the full page without executing WebGL or hydrating anything.
 * Only the stage, the stat count-up, the FAQ accordion and the demo form are
 * client islands.
 */
export function SiteHome() {
  return (
    <main className="site-root">
      <StageMount />
      <NewBadge />
      <SiteNav active="Platform" />

      {/* ------------------------------------------------------------ hero */}
      <section id="top" className="site-section">
        <div className="site-hero-chips" aria-hidden>
          {HERO_CHIPS.map((chip) => (
            <div key={chip.label} className="site-hero-chip" style={chip.style}>
              <div
                className="site-chip"
                style={{ animationDelay: `${chip.delay}s` }}
              >
                <span
                  className="site-chip-dot"
                  style={{ background: chip.dot, boxShadow: `0 0 10px ${chip.dot}` }}
                />
                {chip.label} <em>{chip.value}</em>
              </div>
            </div>
          ))}
        </div>

        <p className="site-eyebrow site-mono">{HERO.eyebrow}</p>
        <h1 className="site-display">{HERO.title}</h1>

        <div className="site-hero-foot">
          <div className="site-hero-lead">
            <p className="site-hero-pillars site-mono">{HERO.pillars}</p>
          </div>
          <div className="site-hero-actions">
            <div className="site-hero-actions-row">
              <Link href={href("/first-scan")} className="site-btn-solid">
                Run your first scan ↗
              </Link>
              <Link href={href("/#contact")} className="site-btn-ghost">
                Book a demo
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* -------------------------------------------------------- presence */}
      <section id="platform" className="site-section site-section--centered">
        <p className="site-eyebrow site-mono">{PRESENCE.eyebrow}</p>
        <h2 className="site-display">
          {PRESENCE.title[0]}
          <br />
          {PRESENCE.title[1]}
        </h2>
        <p className="site-section-copy">{PRESENCE.body}</p>
      </section>

      {/* ---------------------------------------------------------- memory */}
      <section className="site-section site-section--middle">
        <p className="site-eyebrow site-mono">{MEMORY.eyebrow}</p>
        <h2 className="site-display" style={{ maxWidth: 820 }}>
          {MEMORY.title[0]}
          <br />
          {MEMORY.title[1]}
        </h2>
        <p className="site-section-copy" style={{ marginTop: 28 }}>
          {MEMORY.body}
        </p>
      </section>

      {/* --------------------------------------------------- light content */}
      <div className="site-content">
        <div className="site-logos">
          <span className="site-logos-label site-mono">
            TRUSTED BY GROWTH &amp; CONTENT TEAMS AT
          </span>
          <div className="site-logos-list">
            {LOGOS.map((l) => (
              <span key={l}>{l}</span>
            ))}
          </div>
        </div>

        <StatsStrip />

        {/* features */}
        <section className="site-features">
          <p className="site-eyebrow site-mono">WHAT CLERAEO AI MEASURES</p>
          <h2 className="site-heading">
            The metrics that decide
            <br />
            if AI recommends you.
          </h2>
          <div className="site-feature-grid">
            {FEATURES.map((f) => (
              <div className="site-feature" key={f.num}>
                <span className="site-feature-num site-mono">{f.num}</span>
                <h3>{f.t}</h3>
                <p>{f.d}</p>
              </div>
            ))}
          </div>
        </section>

        {/* product boards */}
        <section className="site-boards-section" id="product">
          <p className="site-eyebrow site-mono">INSIDE THE PLATFORM</p>
          <h2 className="site-heading">
            One workspace for
            <br />
            answer-engine growth.
          </h2>
          <div className="site-boards">
            {BOARDS.map((b) => (
              <div className="site-board" key={b.num}>
                <span className="site-feature-num site-mono">
                  {b.num} · {b.kicker}
                </span>
                <h3>{b.t}</h3>
                <p>{b.d}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Real product surfaces, printed onto the page rather than framed in a
            device mockup — the dashboard's own canvas is within a few points of
            this section's background, so it reads as one surface. */}
        <section className="site-surface">
          <DashboardShowcase />
        </section>

        <section className="site-surface site-surface--tight">
          <EngineSlopeChart />
        </section>

        {/* testimonials */}
        <section className="site-quotes">
          {QUOTES.map((q) => (
            <blockquote className="site-quote" key={q.who}>
              <p>&ldquo;{q.text}&rdquo;</p>
              <footer>{q.who}</footer>
            </blockquote>
          ))}
        </section>

        {/* faq */}
        <section className="site-faq" aria-labelledby="faq-title">
          <div>
            <p className="site-eyebrow site-mono">THE PRACTICAL QUESTIONS</p>
            <h2 className="site-faq-title" id="faq-title">
              Answer
              <br />
              engines, clear.
            </h2>
            <p className="site-faq-intro">
              Everything you need to know about tracking and improving your brand&rsquo;s
              presence in AI-generated answers.
            </p>
          </div>
          <FaqAccordion items={FAQS} />
        </section>

        {/* scan finale */}
        <section className="site-finale" id="scan-finale">
          <div className="site-finale-head">
            <p className="site-finale-eyebrow site-mono">{FINALE.eyebrow}</p>
            <h2>{FINALE.title}</h2>
            <p>{FINALE.body}</p>
          </div>
          <div className="site-finale-slot">
            <p className="site-mono">
              THE LIVE SCAN RUNS ON ITS OWN PAGE WHILE THE ENDPOINT IS WIRED
            </p>
            <Link href={href("/first-scan")} className="site-btn-solid">
              Open the scanner ↗
            </Link>
          </div>
        </section>

        <DemoSection />

        <footer className="site-footer">
          <span>
            <Wordmark accent="var(--teal)" />
          </span>
          <span>Answer-engine intelligence · 2026</span>
        </footer>
      </div>
    </main>
  );
}
