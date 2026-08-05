import Link from "next/link";
import { OrbitMark, Wordmark } from "./SiteChrome";
import { BRAND, CONTACT, SITE_BASE, href } from "./site-config";

/**
 * Four-column site footer.
 *
 * This is the site's internal-linking backbone: every column here is a crawl
 * path, and the Free tools column is the top-of-funnel surface competitors in
 * this category all run (Otterly, Peec, Goodie) and we previously lacked.
 */
const COLUMNS: Array<{ title: string; links: Array<{ label: string; href: string; soon?: boolean }> }> = [
  {
    title: "Product",
    links: [
      { label: "How it works", href: href("/#platform") },
      { label: "What we measure", href: href("/#product") },
      { label: "Pricing", href: href("/pricing") },
      { label: "Compare platforms", href: href("/compare") },
      { label: "Book a demo", href: href("/#contact") },
    ],
  },
  {
    title: "Free tools",
    links: [
      { label: "AI visibility scan", href: href("/first-scan") },
      { label: "llms.txt file", href: "/llms.txt" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "All articles", href: href("/resources") },
      { label: "AEO glossary", href: href("/glossary") },
      { label: "Best AEO tools 2026", href: href("/resources/best-aeo-tools-2026") },
      { label: "AEO vs GEO vs SEO", href: href("/resources/aeo-vs-geo-vs-seo-one-job-each") },
      {
        label: "Why you're missing from ChatGPT",
        href: href("/resources/why-your-brand-doesnt-appear-in-chatgpt-answers"),
      },
      { label: "Our methodology", href: href("/resources/what-we-get-wrong-a-methodology-note-on-model-recalled-citations") },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "Contact", href: `mailto:${CONTACT.general}` },
      { label: "Privacy", href: href("/privacy") },
      { label: "Terms", href: href("/terms") },
    ],
  },
];

export function SiteFooterFull() {
  return (
    <footer className="site-foot">
      <div className="site-foot-grid">
        <div className="site-foot-brand">
          <Link href={SITE_BASE || "/"} className="site-nav-brand">
            <OrbitMark size={20} spin={false} />
            <Wordmark />
          </Link>
          <p>
            Track how AI answer engines describe your brand, fix what&rsquo;s wrong,
            and measure whether it moved.
          </p>
          <Link href={href("/first-scan")} className="site-foot-cta">
            Run a free scan ↗
          </Link>
        </div>

        {COLUMNS.map((col) => (
          <nav className="site-foot-col" key={col.title} aria-label={col.title}>
            <p className="site-foot-col-title site-mono">{col.title.toUpperCase()}</p>
            <ul>
              {col.links.map((l) => (
                <li key={l.label}>
                  <Link href={l.href}>{l.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <div className="site-foot-base">
        <span className="site-mono">© 2026 {BRAND.name.toUpperCase()}</span>
        <span className="site-mono">ANSWER-ENGINE INTELLIGENCE</span>
      </div>
    </footer>
  );
}
