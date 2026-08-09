import type { MetadataRoute } from "next";
import { BLOG_POSTS } from "@/app/components/site/blog-posts";
import { COMPARE_PAGES } from "@/app/components/site/compare-data";
import { GLOSSARY } from "@/app/components/site/glossary";
import { BRAND } from "@/app/components/site/site-config";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  const staticPages: MetadataRoute.Sitemap = [
    { url: `${BRAND.url}/`, lastModified: now, priority: 1, changeFrequency: "weekly" },
    { url: `${BRAND.url}/pricing`, lastModified: now, priority: 0.9 },
    { url: `${BRAND.url}/ai-readiness`, lastModified: now, priority: 0.9 },
    { url: `${BRAND.url}/first-scan`, lastModified: now, priority: 0.9 },
    { url: `${BRAND.url}/compare`, lastModified: now, priority: 0.9 },
    { url: `${BRAND.url}/resources`, lastModified: now, priority: 0.8, changeFrequency: "weekly" },
    { url: `${BRAND.url}/glossary`, lastModified: now, priority: 0.8 },
    { url: `${BRAND.url}/privacy`, lastModified: now, priority: 0.2 },
    { url: `${BRAND.url}/terms`, lastModified: now, priority: 0.2 },
  ];

  const posts: MetadataRoute.Sitemap = BLOG_POSTS.map((p) => ({
    url: `${BRAND.url}/resources/${p.slug}`,
    lastModified: new Date(p.date),
    priority: 0.7,
  }));

  const compares: MetadataRoute.Sitemap = COMPARE_PAGES.map((p) => ({
    url: `${BRAND.url}/compare/${p.slug}`,
    lastModified: now,
    priority: 0.8,
  }));

  const terms: MetadataRoute.Sitemap = GLOSSARY.map((t) => ({
    url: `${BRAND.url}/glossary/${t.slug}`,
    lastModified: now,
    priority: 0.6,
  }));

  return [...staticPages, ...compares, ...posts, ...terms];
}
