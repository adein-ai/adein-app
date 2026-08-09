import type { Metadata } from "next";
import { AiReadinessCheck } from "./AiReadinessCheck";
import { SiteFooter, SiteNav } from "@/app/components/site/SiteChrome";

/* Public lead magnet — /ai-readiness. Static checks only, no LLM calls
   (see /api/public/ai-readiness). Lives inside the (marketing) route group so
   it inherits the site layout's pre-paint theme script and site.css; the route
   group parentheses keep the URL at /ai-readiness. */

export const metadata: Metadata = {
  title: "Free AI readiness check",
  description:
    "Is AI recommending your brand — or your competitor? Free 30-second readiness check of any website. No account, no credit card.",
  alternates: { canonical: "/ai-readiness" },
};

export default function AiReadinessPage() {
  return (
    <main className="site-root site-page">
      <div className="site-page-glow" aria-hidden />
      <SiteNav active="Free check" />

      <section className="site-page-head">
        <p className="site-page-eyebrow site-mono">FREE · NO ACCOUNT · 30 SECONDS</p>
        <h1 className="site-page-title">
          Is AI recommending your brand — or your competitor?
        </h1>
        <p className="site-page-lead">
          We read your site the way an AI assistant does — crawler access, llms.txt,
          structured data, freshness — and score how easily you can be found and cited.
        </p>
      </section>

      <section className="site-page-section" style={{ maxWidth: 900 }}>
        <AiReadinessCheck />
      </section>

      <SiteFooter />
    </main>
  );
}
