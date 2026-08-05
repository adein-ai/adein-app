import type { Metadata } from "next";
import Link from "next/link";
import { GLOSSARY, type GlossaryTerm } from "@/app/components/site/glossary";
import { SiteFooter, SiteNav } from "@/app/components/site/SiteChrome";
import { BRAND, href } from "@/app/components/site/site-config";

export const metadata: Metadata = {
  title: "AEO glossary — answer engine optimization terms",
  description:
    "Plain-English definitions for answer engine optimization: share of voice, grounding, retrieval, llms.txt, model-recalled citations and more.",
  alternates: { canonical: "/glossary" },
};

const ORDER: GlossaryTerm["category"][] = [
  "Foundations",
  "Metrics",
  "Mechanics",
  "Technical",
];

export default function GlossaryIndexPage() {
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "DefinedTermSet",
    "@id": `${BRAND.url}/glossary`,
    name: "ClerAEO AI answer engine optimization glossary",
    hasDefinedTerm: GLOSSARY.map((t) => ({
      "@type": "DefinedTerm",
      "@id": `${BRAND.url}/glossary/${t.slug}`,
      name: t.term,
      description: t.definition,
    })),
  });

  return (
    <main className="site-root site-page">
      <div className="site-page-glow" aria-hidden />
      <SiteNav />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />

      <section className="site-page-head" style={{ maxWidth: 1100 }}>
        <p className="site-page-eyebrow site-mono">GLOSSARY / THE VOCABULARY</p>
        <h1 className="site-page-title" style={{ maxWidth: "14ch" }}>
          Answer engines, defined.
        </h1>
        <p className="site-page-lead">
          {GLOSSARY.length}&nbsp;terms behind AI search, in plain English — what each
          one means, how it&rsquo;s measured, and where people usually get it wrong.
        </p>
      </section>

      <section className="site-page-section" style={{ maxWidth: 1100, paddingBottom: 40 }}>
        {ORDER.map((category) => {
          const terms = GLOSSARY.filter((t) => t.category === category);
          if (!terms.length) return null;
          return (
            <div key={category} style={{ marginBottom: 48 }}>
              <p className="site-glossary-cat site-mono">{category.toUpperCase()}</p>
              <div className="site-glossary-grid">
                {terms.map((t) => (
                  <Link
                    key={t.slug}
                    href={href(`/glossary/${t.slug}`)}
                    className="site-glossary-item"
                  >
                    <h2>{t.term}</h2>
                    <p>{t.short}</p>
                  </Link>
                ))}
              </div>
            </div>
          );
        })}

        <div className="site-cta-card" style={{ marginTop: 24 }}>
          <h2>Know the words. Now see your numbers.</h2>
          <p>Run a free scan and find out how AI answer engines describe your brand.</p>
          <div className="site-cta-card-actions">
            <Link href={href("/first-scan")} className="site-pill-btn site-pill-btn--solid">
              Run your first scan
            </Link>
            <Link href={href("/resources")} className="site-pill-btn">
              Read the guides
            </Link>
          </div>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
