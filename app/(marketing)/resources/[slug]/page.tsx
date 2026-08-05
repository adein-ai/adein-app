import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BLOG_POSTS } from "@/app/components/site/blog-posts";
import { SiteFooter, SiteNav } from "@/app/components/site/SiteChrome";
import { BRAND, href } from "@/app/components/site/site-config";

interface Params {
  slug: string;
}

export function generateStaticParams(): Params[] {
  return BLOG_POSTS.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = BLOG_POSTS.find((p) => p.slug === slug);
  if (!post) return {};
  return {
    title: post.title,
    description: post.excerpt,
    alternates: { canonical: `/resources/${post.slug}` },
    openGraph: {
      type: "article",
      title: post.title,
      description: post.excerpt,
      publishedTime: post.date,
    },
  };
}

export default async function ArticlePage({
  params,
}: {
  params: Promise<Params>;
}) {
  const { slug } = await params;
  const post = BLOG_POSTS.find((p) => p.slug === slug);
  if (!post) notFound();

  const graph: Record<string, unknown>[] = [
    {
      "@type": "Article",
      headline: post.title,
      description: post.excerpt,
      datePublished: post.date,
      dateModified: post.date,
      author: { "@type": "Organization", name: BRAND.name, url: BRAND.url },
      publisher: { "@id": `${BRAND.url}/#org` },
      mainEntityOfPage: `${BRAND.url}/resources/${post.slug}`,
    },
  ];

  if (post.faqs?.length) {
    graph.push({
      "@type": "FAQPage",
      mainEntity: post.faqs.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    });
  }

  const jsonLd = JSON.stringify({ "@context": "https://schema.org", "@graph": graph });

  return (
    <main className="site-root site-page">
      <div className="site-page-glow" aria-hidden />
      <SiteNav active="Resources" />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd }}
      />

      <article className="site-article">
        <p className="site-page-eyebrow site-mono">
          {post.tag} · {post.minutes} MIN READ
        </p>
        <h1>{post.title}</h1>
        <p className="site-article-meta site-mono">
          CLERAEO RESEARCH ·{" "}
          {new Date(post.date).toLocaleDateString("en-US", {
            year: "numeric",
            month: "short",
            day: "numeric",
          }).toUpperCase()}
        </p>

        {/* the direct answer leads — the block an answer engine should lift */}
        <p className="site-article-answer">{post.answerFirst}</p>

        {post.keyTakeaways?.length ? (
          <aside className="site-takeaways" aria-label="Key takeaways">
            <p className="site-takeaways-title site-mono">KEY TAKEAWAYS</p>
            <ul>
              {post.keyTakeaways.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </aside>
        ) : null}

        {post.body.map((block, i) => {
          if (block.t === "h2") return <h2 key={i}>{block.text}</h2>;
          if (block.t === "ul")
            return (
              <ul key={i}>
                {block.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            );
          return <p key={i}>{block.text}</p>;
        })}

        {post.faqs?.length ? (
          <section aria-labelledby="post-faq" style={{ marginTop: 48 }}>
            <h2 id="post-faq">Frequently asked</h2>
            {post.faqs.map((f) => (
              <div className="site-dark-faq-row" key={f.q}>
                <h3>{f.q}</h3>
                <p>{f.a}</p>
              </div>
            ))}
          </section>
        ) : null}

        <div style={{ marginTop: 56 }}>
          <div className="site-cta-card">
            <h2>See where you stand.</h2>
            <p>Run a free scan and get your own answer-engine scorecard.</p>
            <div className="site-cta-card-actions">
              <Link href={href("/first-scan")} className="site-pill-btn site-pill-btn--solid">
                Run your first scan
              </Link>
              <Link href={href("/resources")} className="site-pill-btn">
                More resources
              </Link>
            </div>
          </div>
        </div>
      </article>

      <SiteFooter />
    </main>
  );
}
