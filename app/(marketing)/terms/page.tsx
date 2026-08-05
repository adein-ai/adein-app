import type { Metadata } from "next";
import { SiteFooter, SiteNav } from "@/app/components/site/SiteChrome";
import { CONTACT, LEGAL } from "@/app/components/site/site-config";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "The terms that govern use of ClerAEO AI.",
  alternates: { canonical: "/terms" },
};

/**
 * Baseline terms. Factually scoped to today's product. Not a substitute for
 * counsel review — flagged to the owner at launch.
 */
export default function TermsPage() {
  return (
    <main className="site-root site-page">
      <div className="site-page-glow" aria-hidden />
      <SiteNav />
      <div className="site-legal">
        <h1>Terms of Service</h1>
        <p>
          Effective {LEGAL.effectiveDate}. These terms govern your use of
          cleraeoai.com and the ClerAEO AI product operated by {LEGAL.entity}. By
          using the service you agree to them.
        </p>

        <h2>The service</h2>
        <p>
          ClerAEO AI monitors how AI answer engines describe and rank brands,
          generates recommendations, and measures change over time. Coverage,
          sampling cadence and features are as described on this site at the time
          you use them and may evolve.
        </p>

        <h2>Important limits — read this one</h2>
        <ul>
          <li>
            Scan results reflect what AI models said when we asked. Model outputs
            vary between runs, regions and model versions; a score is a sampled
            estimate, not a guarantee of what any user sees.
          </li>
          <li>
            Citations we report are model-recalled: they are the sources a model
            names when answering, which is not always the same as the pages it
            browsed.
          </li>
          <li>
            We measure movement after changes you ship, but we do not guarantee
            any particular visibility outcome. Nobody honestly can.
          </li>
        </ul>

        <h2>Your responsibilities</h2>
        <ul>
          <li>Only scan brands and domains you own or are authorized to analyze.</li>
          <li>Keep your account credentials secure.</li>
          <li>
            Don&rsquo;t abuse the service: no scraping it, reselling it without an
            agency agreement, reverse-engineering it, or using it to violate law.
          </li>
        </ul>

        <h2>Your data</h2>
        <p>
          You own your workspace data. We use it to provide the service as
          described in the <a href="/privacy">Privacy Policy</a>. You can request
          deletion at any time.
        </p>

        <h2>Fees</h2>
        <p>
          Paid plans are quoted individually and invoiced as agreed in your order.
          The free scan is free, with no obligation.
        </p>

        <h2>Disclaimers and liability</h2>
        <p>
          The service is provided &ldquo;as is&rdquo;. To the maximum extent
          permitted by law, {LEGAL.entity} disclaims implied warranties and is not
          liable for indirect or consequential damages. Our total liability for
          any claim is capped at the amount you paid us in the twelve months
          before the claim arose.
        </p>

        <h2>Termination</h2>
        <p>
          You can stop using the service at any time. We may suspend accounts that
          violate these terms, with notice where practicable.
        </p>

        <h2>Governing law</h2>
        <p>These terms are governed by the laws of {LEGAL.jurisdiction}.</p>

        <h2>Contact</h2>
        <p>
          Questions about these terms:{" "}
          <a href={`mailto:${CONTACT.general}`}>{CONTACT.general}</a>
        </p>
      </div>
      <SiteFooter />
    </main>
  );
}
