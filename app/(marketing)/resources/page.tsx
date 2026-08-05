import type { Metadata } from "next";
import Link from "next/link";
import { BLOG_POSTS } from "@/app/components/site/blog-posts";
import { TAG_ACCENTS } from "@/app/components/site/post-accents";
import { ResourcesExplorer } from "@/app/components/site/ResourcesExplorer";
import { SiteFooter, SiteNav } from "@/app/components/site/SiteChrome";
import { href } from "@/app/components/site/site-config";

export const metadata: Metadata = {
  title: "Resources — learn to win the answer",
  description:
    "Field notes, playbooks and methodology on answer engine optimization: how AI engines decide who gets cited, and how to become that source.",
  alternates: { canonical: "/resources" },
};

/**
 * Editorial arrangement (not just reverse-chronological):
 * 1. START HERE — the category primer, pinned. First-visit readers need the
 *    map before the field notes.
 * 2. Explorer — every post, filterable by category.
 * The methodology posts carry a distinct band inside the grid via their tag.
 */
const START_HERE_SLUG = "aeo-vs-geo-vs-seo-one-job-each";

export default function ResourcesPage() {
  const posts = [...BLOG_POSTS].sort((a, b) => b.date.localeCompare(a.date));
  const featured =
    posts.find((p) => p.slug.startsWith("aeo-vs-geo-vs-seo")) ?? posts[0];
  const rest = posts.filter((p) => p.slug !== featured.slug);
  const accent = TAG_ACCENTS[featured.tag];

  return (
    <main className="site-root site-page">
      <div className="site-page-glow" aria-hidden />
      <SiteNav active="Resources" />

      <section className="site-page-head" style={{ maxWidth: 1200 }}>
        <p className="site-page-eyebrow site-mono">RESOURCES / THE ANSWER LAYER</p>
        <h1 className="site-page-title" style={{ maxWidth: "14ch" }}>
          Learn to win the answer.
        </h1>
        <p className="site-page-lead">
          Field notes, playbooks and methodology on answer engine optimization — how
          AI engines decide who gets cited, and how to become that source.
        </p>
      </section>

      {/* START HERE — split feature card */}
      <section className="site-page-section" style={{ maxWidth: 1200 }}>
        <Link href={href(`/resources/${featured.slug}`)} className="site-featured-card">
          <div className="site-featured-art" style={{ background: accent.art }}>
            <svg width="150" height="150" viewBox="0 0 100 100" fill="none" aria-hidden style={{ opacity: 0.9 }}>
              <circle cx="50" cy="50" r="31" stroke="#FAFAFB" strokeWidth="2.5" opacity="0.3" />
              <circle cx="50" cy="50" r="13" fill="#21BCA9" />
              <circle cx="50" cy="19" r="8" fill="#FAFAFB" />
              <circle cx="77" cy="65" r="8" fill="#FAFAFB" opacity="0.55" />
              <circle cx="23" cy="65" r="8" fill="#FAFAFB" opacity="0.55" />
            </svg>
            <span className="site-post-tag site-mono">START HERE</span>
          </div>
          <div className="site-featured-body">
            <p className="site-post-meta site-mono">
              {featured.tag} · {featured.minutes} MIN READ
            </p>
            <h2>{featured.title}</h2>
            <p>{featured.excerpt}</p>
            <span className="site-post-read">
              Read <span className="site-post-arrow">→</span>
            </span>
          </div>
        </Link>
      </section>

      <section
        className="site-page-section"
        style={{ maxWidth: 1200, paddingTop: 44, paddingBottom: 40 }}
      >
        <ResourcesExplorer posts={rest} />
      </section>

      <SiteFooter />
    </main>
  );
}
