import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GLOSSARY } from "@/app/components/site/glossary";
import { SiteFooter, SiteNav } from "@/app/components/site/SiteChrome";
import { BRAND, href } from "@/app/components/site/site-config";

interface Params {
  slug: string;
}

export function generateStaticParams(): Params[] {
  return GLOSSARY.map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { slug } = await params;
  const term = GLOSSARY.find((t) => t.slug === slug);
  if (!term) return {};
  return {
    title: `${term.term} — definition`,
    description: term.short,
    alternates: { canonical: `/glossary/${term.slug}` },
    openGraph: { type: "article", title: term.term, description: term.short },
  };
}

export default async function GlossaryTermPage({
  params,
}: {
  params: Promise<Params>;
}) {
  const { slug } = await params;
  const term = GLOSSARY.find((t) => t.slug === slug);
  if (!term) notFound();

  const related = term.related
    .map((r) => GLOSSARY.find((t) => t.slug === r))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        // DefinedTerm is the exact semantic type for a glossary entry and is
        // barely used in this category — cheap differentiation for retrieval.
        "@type": "DefinedTerm",
        "@id": `${BRAND.url}/glossary/${term.slug}`,
        name: term.term,
        description: term.definition,
        inDefinedTermSet: {
          "@type": "DefinedTermSet",
          "@id": `${BRAND.url}/glossary`,
          name: "ClerAEO AI answer engine optimization glossary",
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: BRAND.url },
          { "@type": "ListItem", position: 2, name: "Glossary", item: `${BRAND.url}/glossary` },
          { "@type": "ListItem", position: 3, name: term.term },
        ],
      },
    ],
  });

  return (
    <main className="site-root site-page">
      <div className="site-page-glow" aria-hidden />
      <SiteNav />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />

      <article className="site-article">
        <nav className="site-crumbs site-mono" aria-label="Breadcrumb">
          <Link href={href("/glossary")}>GLOSSARY</Link>
          <span aria-hidden>/</span>
          <span>{term.category.toUpperCase()}</span>
        </nav>

        <h1>{term.term}</h1>

        {/* The canonical definition, first and self-contained. */}
        <p className="site-article-answer">{term.definition}</p>

        {term.body.map((p, i) => (
          <p key={i}>{p}</p>
        ))}

        {related.length ? (
          <div className="site-related">
            <p className="site-takeaways-title site-mono">RELATED TERMS</p>
            <div className="site-related-list">
              {related.map((r) => (
                <Link key={r.slug} href={href(`/glossary/${r.slug}`)}>
                  {r.term}
                </Link>
              ))}
            </div>
          </div>
        ) : null}

        <div style={{ marginTop: 48 }}>
          <div className="site-cta-card">
            <h2>See where you stand.</h2>
            <p>Run a free scan and get your own answer-engine scorecard.</p>
            <div className="site-cta-card-actions">
              <Link href={href("/first-scan")} className="site-pill-btn site-pill-btn--solid">
                Run your first scan
              </Link>
              <Link href={href("/glossary")} className="site-pill-btn">
                Back to glossary
              </Link>
            </div>
          </div>
        </div>
      </article>

      <SiteFooter />
    </main>
  );
}
