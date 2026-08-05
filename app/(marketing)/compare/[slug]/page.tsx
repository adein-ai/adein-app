import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { COMPARE_PAGES } from "@/app/components/site/compare-data";
import { SiteFooter, SiteNav } from "@/app/components/site/SiteChrome";
import { BRAND, href } from "@/app/components/site/site-config";

interface Params {
  slug: string;
}

export function generateStaticParams(): Params[] {
  return COMPARE_PAGES.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = COMPARE_PAGES.find((p) => p.slug === slug);
  if (!page) return {};
  return {
    title: { absolute: page.metaTitle },
    description: page.metaDescription,
    // Canonical points at this direction only; the reverse phrasing
    // ("profound-vs-cleraeo") is deliberately not a separate URL.
    alternates: { canonical: `/compare/${page.slug}` },
    openGraph: {
      type: "article",
      title: page.metaTitle,
      description: page.metaDescription,
    },
  };
}

export default async function ComparePage({
  params,
}: {
  params: Promise<Params>;
}) {
  const { slug } = await params;
  const page = COMPARE_PAGES.find((p) => p.slug === slug);
  if (!page) notFound();

  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        headline: page.title,
        description: page.metaDescription,
        author: { "@type": "Organization", name: BRAND.name, url: BRAND.url },
        publisher: { "@id": `${BRAND.url}/#org` },
        mainEntityOfPage: `${BRAND.url}/compare/${page.slug}`,
      },
      {
        "@type": "FAQPage",
        mainEntity: page.faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: BRAND.url },
          { "@type": "ListItem", position: 2, name: "Compare", item: `${BRAND.url}/compare` },
          { "@type": "ListItem", position: 3, name: page.title },
        ],
      },
    ],
  });

  return (
    <main className="site-root site-page">
      <div className="site-page-glow" aria-hidden />
      <SiteNav />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />

      <section className="site-page-head" style={{ maxWidth: 1000 }}>
        <nav className="site-crumbs site-mono" aria-label="Breadcrumb">
          <Link href={href("/compare")}>COMPARE</Link>
          <span aria-hidden>/</span>
          <span>{page.competitor.toUpperCase()}</span>
        </nav>
        <h1 className="site-page-title" style={{ maxWidth: "16ch" }}>
          {page.title}
        </h1>
        <p className="site-article-answer" style={{ maxWidth: 720 }}>
          {page.verdict}
        </p>
        <p className="site-page-lead" style={{ maxWidth: 720 }}>
          {page.positioning}
        </p>
      </section>

      {/* capability matrix */}
      <section className="site-page-section" style={{ maxWidth: 1000 }}>
        <p className="site-page-eyebrow site-mono">CAPABILITY BY CAPABILITY</p>
        <div className="site-compare-table-wrap">
          <table className="site-compare-table">
            <thead>
              <tr>
                <th scope="col">Capability</th>
                <th scope="col">ClerAEO AI</th>
                <th scope="col">{page.competitor}</th>
              </tr>
            </thead>
            <tbody>
              {page.rows.map((row) => (
                <tr key={row.capability}>
                  <th scope="row">{row.capability}</th>
                  <td data-edge={row.edge === "us" ? "win" : undefined}>{row.us}</td>
                  <td data-edge={row.edge === "them" ? "win" : undefined}>{row.them}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="site-compare-note site-mono">
          COMPETITOR PRICING &amp; FEATURES FROM PUBLIC SOURCES · VERIFIED JUL 2026 ·
          SUBJECT TO CHANGE
        </p>
      </section>

      {/* honest split */}
      <section className="site-page-section" style={{ maxWidth: 1000, paddingTop: 60 }}>
        <div className="site-choose-grid">
          <div className="site-choose">
            <p className="site-page-eyebrow site-mono">
              CHOOSE {page.competitor.toUpperCase()} IF
            </p>
            <ul>
              {page.chooseThem.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
          <div className="site-choose site-choose--us">
            <p className="site-page-eyebrow site-mono">CHOOSE CLERAEO AI IF</p>
            <ul>
              {page.chooseUs.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="site-page-section" style={{ maxWidth: 820, paddingTop: 60 }}>
        <p className="site-page-eyebrow site-mono">QUESTIONS BUYERS ASK</p>
        <h2 className="site-compare-h2">Frequently asked</h2>
        {page.faqs.map((f) => (
          <div className="site-dark-faq-row" key={f.q}>
            <h3>{f.q}</h3>
            <p>{f.a}</p>
          </div>
        ))}
      </section>

      <section
        className="site-page-section"
        style={{ maxWidth: 1000, paddingTop: 60, paddingBottom: 40 }}
      >
        <div className="site-cta-card">
          <h2>See your own numbers first.</h2>
          <p>
            A free scan beats any comparison table — it tells you where you actually
            stand today.
          </p>
          <div className="site-cta-card-actions">
            <Link href={href("/first-scan")} className="site-pill-btn site-pill-btn--solid">
              Run your first scan
            </Link>
            <Link href={href("/compare")} className="site-pill-btn">
              All comparisons
            </Link>
          </div>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
