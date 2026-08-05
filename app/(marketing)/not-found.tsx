import Link from "next/link";
import { SiteFooter, SiteNav } from "@/app/components/site/SiteChrome";
import { href } from "@/app/components/site/site-config";

export default function NotFound() {
  return (
    <main className="site-root site-page">
      <div className="site-page-glow" aria-hidden />
      <SiteNav />

      <section className="site-page-head" style={{ maxWidth: 760 }}>
        <p className="site-page-eyebrow site-mono">404 / NO SUCH ANSWER</p>
        <h1 className="site-page-title" style={{ maxWidth: "16ch" }}>
          This answer doesn&rsquo;t exist yet.
        </h1>
        <p className="site-page-lead">
          The page you were looking for isn&rsquo;t here. Fitting, really — being
          missing from the answer is the whole problem we solve.
        </p>
        <div className="site-cta-card-actions" style={{ justifyContent: "flex-start", marginTop: 34 }}>
          <Link href={href("/first-scan")} className="site-pill-btn site-pill-btn--solid">
            Run a free scan
          </Link>
          <Link href={href("/resources")} className="site-pill-btn">
            Read the resources
          </Link>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
