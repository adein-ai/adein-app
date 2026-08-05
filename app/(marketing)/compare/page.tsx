import type { Metadata } from "next";
import Link from "next/link";
import { COMPARE_PAGES } from "@/app/components/site/compare-data";
import { SiteFooter, SiteNav } from "@/app/components/site/SiteChrome";
import { href } from "@/app/components/site/site-config";

export const metadata: Metadata = {
  title: "Compare AEO platforms",
  description:
    "Honest head-to-head comparisons of ClerAEO AI against Profound, Peec AI, Otterly and Scrunch — including where each competitor wins.",
  alternates: { canonical: "/compare" },
};

export default function CompareHubPage() {
  return (
    <main className="site-root site-page">
      <div className="site-page-glow" aria-hidden />
      <SiteNav />

      <section className="site-page-head" style={{ maxWidth: 1200 }}>
        <p className="site-page-eyebrow site-mono">COMPARE / AEO &amp; GEO PLATFORMS 2026</p>
        <h1 className="site-page-title" style={{ maxWidth: "15ch" }}>
          ClerAEO AI vs the field.
        </h1>
        <p className="site-page-lead">
          Head-to-head against the platforms buyers actually shortlist. Each page
          says plainly where the other tool wins — because a comparison that
          declares one winner in every row isn&rsquo;t worth reading.
        </p>
      </section>

      <section className="site-page-section" style={{ maxWidth: 1200, paddingBottom: 40 }}>
        <div className="site-post-grid">
          {COMPARE_PAGES.map((page) => (
            <Link
              key={page.slug}
              href={href(`/compare/${page.slug}`)}
              className="site-post-card"
            >
              <div className="site-post-body" style={{ paddingTop: 26 }}>
                <p className="site-post-meta site-mono">HEAD TO HEAD</p>
                <h2 style={{ fontSize: 22 }}>vs {page.competitor}</h2>
                <p>{page.verdict}</p>
                <span className="site-post-read">
                  Read the comparison <span className="site-post-arrow">→</span>
                </span>
              </div>
            </Link>
          ))}
        </div>

        <div className="site-cta-card" style={{ marginTop: 56 }}>
          <h2>The fastest comparison is your own data.</h2>
          <p>
            Run a free scan and see how visible your brand actually is — then judge
            for yourself.
          </p>
          <div className="site-cta-card-actions">
            <Link href={href("/first-scan")} className="site-pill-btn site-pill-btn--solid">
              Run your first scan
            </Link>
            <Link href={href("/pricing")} className="site-pill-btn">
              See pricing
            </Link>
          </div>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
